/* Office Empire — World grid, buildings, rooms & furniture management */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util, E = OE.economy, S = OE.state;

  function buildingAt(s, x, y, district) {
    return s.world.buildings.find(b => b.district === (district || s.world.district) && b.x <= x && x < b.x + 2 && b.y <= y && y < b.y + 2);
  }
  function canPlaceBuilding(s, type, x, y, district) {
    const def = C.BUILDINGS.find(b => b.id === type);
    if (!def) return { ok: false, reason: 'Unknown building' };
    const d = district || s.world.district;
    if (!s.world.unlocked.includes(d)) return { ok: false, reason: 'District locked' };
    if (def.req && !s.world.buildings.some(b => b.type === def.req && b.built)) return { ok: false, reason: 'Requires ' + (C.BUILDINGS.find(b => b.id === def.req) || {}).name };
    if (x < 1 || y < 1 || x + 1 >= C.GRID_W - 1 || y + 1 >= C.GRID_H - 1) return { ok: false, reason: 'Out of district bounds' };
    // Roads run along x=0, y=0 and central avenues; keep building away from roads
    if (x <= 2 && y <= 2) return { ok: false, reason: 'Road / plaza reserved' };
    for (const b of s.world.buildings) {
      if (b.district !== d) continue;
      if (x < b.x + 2.5 && x + 2.5 > b.x && y < b.y + 2.5 && y + 2.5 > b.y) return { ok: false, reason: 'Overlaps another building' };
    }
    if (!E.canAfford(s, def.cost, 0)) return { ok: false, reason: 'Not enough cash' };
    return { ok: true, def };
  }
  function startConstruction(s, type, x, y, instant) {
    const check = canPlaceBuilding(s, type, x, y);
    if (!check.ok) return check;
    if (!E.spend(s, check.def.cost, 0, 'Construct ' + check.def.name, 'construction')) return { ok: false, reason: 'Not enough cash' };
    const b = S.makeBuilding(type, s.world.district, x, y, s.clock.elapsed);
    if (instant) { b.built = true; b.constructionEnds = s.clock.elapsed; }
    s.world.buildings.push(b);
    s.stats.buildingsBuilt++;
    s.stats.counters[check.def.id] = (s.stats.counters[check.def.id] || 0) + 1;
    OE.bus.emit('buildingPlaced', b);
    if (instant) finishConstruction(s, b);
    return { ok: true, building: b };
  }
  function finishConstruction(s, b) {
    if (b.built) return;
    b.built = true;
    b.constructionEnds = s.clock.elapsed;
    const def = C.BUILDINGS.find(x => x.id === b.type);
    const office = C.ROOM_TYPES.find(r => r.id === 'office');
    const first = S.makeRoom('office', b.id, 1, 0, U.makeRng(s.rngSeed + b.x * 31 + b.y));
    first.name = 'Office Room ' + (s.rooms.length + 1);
    s.rooms.push(first); b.rooms.push(first.id);
    s.stats.roomsBuilt++;
    OE.bus.emit('constructionDone', { building: b, room: first });
    OE.bus.emit('notify', { title: 'Construction Complete', body: b.name + ' is ready! Office room included.', kind: 'success', popup: 'construction' });
  }
  function tickConstruction(s) {
    for (const b of s.world.buildings) if (!b.built && s.clock.elapsed >= b.constructionEnds) finishConstruction(s, b);
  }
  function buildingUpgradeCost(s, b) {
    const def = C.BUILDINGS.find(x => x.id === b.type) || C.BUILDINGS[0];
    const mult = E.researchBonus(s, 'financial_tech') ? 0.9 : 1;
    return Math.round(def.cost * (0.45 + b.level * 0.35) * mult);
  }
  function upgradeBuilding(s, id) {
    const b = s.world.buildings.find(x => x.id === id);
    if (!b || !b.built) return { ok: false, reason: 'Building unavailable' };
    const def = C.BUILDINGS.find(x => x.id === b.type);
    if (b.level >= def.maxFloors) return { ok: false, reason: 'Maximum level reached' };
    const cost = buildingUpgradeCost(s, b);
    if (!E.spend(s, cost, 0, 'Upgrade ' + b.name, 'upgrade')) return { ok: false, reason: 'Not enough cash' };
    b.level++; b.floors = b.level; b.condition = 100;
    const newRoom = S.makeRoom('office', b.id, b.floors, b.rooms.length, U.makeRng(s.rngSeed + b.level * 17));
    newRoom.name = 'Office Room ' + (s.rooms.length + 1);
    s.rooms.push(newRoom); b.rooms.push(newRoom.id);
    s.stats.roomsBuilt++;
    E.addXp(s, 75 * b.level);
    OE.bus.emit('buildingUpgraded', b);
    return { ok: true, cost, room: newRoom };
  }
  function relocateBuilding(s, id, x, y) {
    const b = s.world.buildings.find(x => x.id === id);
    if (!b) return { ok: false, reason: 'Building not found' };
    if (x < 1 || y < 1 || x + 2.5 >= C.GRID_W - 1 || y + 2.5 >= C.GRID_H - 1) return { ok: false, reason: 'Out of bounds' };
    const other = s.world.buildings.find(o => o.id !== id && o.district === b.district && x < o.x + 2.5 && x + 2.5 > o.x && y < o.y + 2.5 && y + 2.5 > o.y);
    if (other) return { ok: false, reason: 'Space occupied' };
    const cost = 1500;
    if (!E.spend(s, cost, 0, 'Relocate ' + b.name, 'construction')) return { ok: false, reason: 'Not enough cash' };
    b.x = x; b.y = y;
    return { ok: true };
  }
  function renovateBuilding(s, id) {
    const b = s.world.buildings.find(x => x.id === id);
    if (!b || !b.built) return { ok: false, reason: 'Unavailable' };
    const cost = 4000 * (b.renovationLevel + 1);
    if (!E.spend(s, cost, 0, 'Renovate ' + b.name, 'upgrade')) return { ok: false, reason: 'Not enough cash' };
    b.renovationLevel++; b.condition = 100;
    for (const rid of b.rooms) { const r = s.rooms.find(x => x.id === rid); if (r) { r.mood = Math.min(100, r.mood + 10); r.condition = 100; } }
    return { ok: true };
  }

  function addRoom(s, buildingId, type, floor) {
    const b = s.world.buildings.find(x => x.id === buildingId);
    if (!b || !b.built) return { ok: false, reason: 'Building unavailable' };
    const def = C.ROOM_TYPES.find(r => r.id === type);
    if (!def) return { ok: false, reason: 'Unknown room' };
    const maxRooms = (C.BUILDINGS.find(x => x.id === b.type) || C.BUILDINGS[0]).rooms * b.level;
    if (b.rooms.length >= maxRooms) return { ok: false, reason: 'Building is full — upgrade it first' };
    if (def.req && !b.rooms.some(rid => { const r = s.rooms.find(x => x.id === rid); return r && r.type === def.req; })) {
      return { ok: false, reason: 'Requires ' + (C.ROOM_TYPES.find(x => x.id === def.req) || {}).name };
    }
    if (!E.spend(s, def.cost, 0, 'Build ' + def.name, 'rooms')) return { ok: false, reason: 'Not enough cash' };
    const room = S.makeRoom(type, buildingId, Math.min(floor || b.floors, b.floors), b.rooms.length, U.makeRng(s.rngSeed + b.rooms.length * 7));
    room.name = def.name + ' ' + (b.rooms.length + 1);
    s.rooms.push(room); b.rooms.push(room.id);
    s.stats.roomsBuilt++;
    E.addXp(s, 35);
    OE.bus.emit('roomAdded', room);
    return { ok: true, room };
  }
  function upgradeRoom(s, roomId) {
    const r = s.rooms.find(x => x.id === roomId);
    if (!r) return { ok: false, reason: 'Room not found' };
    if (r.level >= 5) return { ok: false, reason: 'Max room level' };
    const cost = 3000 * r.level * r.level;
    if (!E.spend(s, cost, 0, 'Upgrade ' + r.name, 'rooms')) return { ok: false, reason: 'Not enough cash' };
    r.level++; r.valuation = Math.round(r.valuation * 1.3); r.mood = Math.min(100, r.mood + 8);
    E.addXp(s, 30);
    return { ok: true };
  }

  function furnitureFits(s, room, type, x, y, rot, ignoreId) {
    const def = C.FURNITURE.find(f => f.id === type);
    if (!def) return false;
    const w = rot % 2 === 1 ? def.size : def.size, h = rot % 2 === 1 ? def.size : def.size;
    if (x < 0 || y < 0 || x + w > C.ROOM_GRID_W || y + h > C.ROOM_GRID_H) return false;
    for (const f of room.furniture) {
      if (f.id === ignoreId) continue;
      const fd = C.FURNITURE.find(z => z.id === f.type) || { size: 1 };
      const fw = fd.size, fh = fd.size;
      if (x < f.x + fw && x + w > f.x && y < f.y + fh && y + h > f.y) return false;
    }
    return true;
  }
  function buyFurniture(s, type, qty) {
    const def = C.FURNITURE.find(f => f.id === type);
    qty = Math.max(1, qty || 1);
    if (!def) return { ok: false, reason: 'Unknown item' };
    if (s.player.level < def.reqLevel) return { ok: false, reason: 'Requires player Lv.' + def.reqLevel };
    const cost = def.cost * qty;
    if (!E.spend(s, cost, 0, 'Buy ' + def.name + ' x' + qty, 'shop')) return { ok: false, reason: 'Not enough cash' };
    s.inventory[type] = (s.inventory[type] || 0) + qty;
    s.stats.furnitureBought += qty;
    s.stats.shopPurchases++;
    OE.bus.emit('purchase', { item: def, qty, cost });
    return { ok: true, cost };
  }
  function placeFurniture(s, roomId, type, x, y, rot) {
    const r = s.rooms.find(z => z.id === roomId);
    const def = C.FURNITURE.find(z => z.id === type);
    if (!r || !def) return { ok: false, reason: 'Invalid target' };
    if ((s.inventory[type] || 0) < 1) return { ok: false, reason: 'Item not in inventory' };
    if (!furnitureFits(s, r, type, x, y, rot || 0)) return { ok: false, reason: 'Blocked or out of room' };
    const f = { id: U.uid('f'), type, x, y, rot: rot || 0, condition: 100, level: 1 };
    r.furniture.push(f); s.inventory[type]--;
    r.valuation += Math.round(def.cost * 0.8);
    r.mood = U.clamp(r.mood + def.mood, 0, 100);
    s.stats.furniturePlaced++;
    OE.bus.emit('furniturePlaced', { room: r, furniture: f });
    return { ok: true, furniture: f };
  }
  function moveFurniture(s, roomId, furnitureId, x, y, rot) {
    const r = s.rooms.find(z => z.id === roomId);
    if (!r) return { ok: false, reason: 'Room not found' };
    const f = r.furniture.find(z => z.id === furnitureId);
    if (!f) return { ok: false, reason: 'Furniture not found' };
    const nr = rot === undefined ? f.rot : rot;
    if (!furnitureFits(s, r, f.type, x, y, nr, f.id)) return { ok: false, reason: 'Invalid placement' };
    f.x = x; f.y = y; f.rot = nr;
    return { ok: true };
  }
  function removeFurniture(s, roomId, furnitureId, toInventory) {
    const r = s.rooms.find(z => z.id === roomId);
    if (!r) return { ok: false, reason: 'Room not found' };
    const idx = r.furniture.findIndex(z => z.id === furnitureId);
    if (idx < 0) return { ok: false, reason: 'Furniture not found' };
    const f = r.furniture[idx];
    const def = C.FURNITURE.find(z => z.id === f.type);
    r.furniture.splice(idx, 1);
    r.valuation = Math.max(0, r.valuation - Math.round((def ? def.cost : 0) * 0.6));
    if (toInventory) s.inventory[f.type] = (s.inventory[f.type] || 0) + 1;
    else if (def) E.credit(s, Math.round(def.cost * 0.4), 'Sold ' + def.name, 'sale');
    return { ok: true };
  }
  function upgradeFurniture(s, roomId, furnitureId) {
    const r = s.rooms.find(z => z.id === roomId);
    if (!r) return { ok: false, reason: 'Room not found' };
    const f = r.furniture.find(z => z.id === furnitureId);
    if (!f) return { ok: false, reason: 'Not found' };
    if (f.level >= 3) return { ok: false, reason: 'Max furniture level' };
    const def = C.FURNITURE.find(z => z.id === f.type);
    const cost = Math.round((def ? def.cost : 500) * 0.7 * f.level);
    if (!E.spend(s, cost, 0, 'Upgrade ' + (def ? def.name : 'furniture'), 'upgrade')) return { ok: false, reason: 'Not enough cash' };
    f.level++; f.condition = 100; r.mood = Math.min(100, r.mood + 2);
    return { ok: true };
  }
  function repairFurniture(s, roomId, furnitureId) {
    const r = s.rooms.find(z => z.id === roomId);
    const f = r && r.furniture.find(z => z.id === furnitureId);
    if (!f) return { ok: false, reason: 'Not found' };
    const cost = Math.max(50, Math.round((100 - f.condition) * 12));
    if (!E.spend(s, cost, 0, 'Repair furniture', 'upkeep')) return { ok: false, reason: 'Not enough cash' };
    f.condition = 100;
    return { ok: true };
  }
  function tickRooms(s, dt) {
    const totalCapacity = s.rooms.reduce((a, r) => a + (C.ROOM_TYPES.find(t => t.id === r.type) || { cap: 4 }).cap, 0);
    const assigned = s.employees.filter(e => e.status === 'active' && e.roomId).length;
    const crowd = totalCapacity > 0 ? assigned / totalCapacity : 1;
    for (const r of s.rooms) {
      const facilities = r.furniture.length;
      const targetMood = U.clamp(72 + Math.min(22, facilities * 2) - Math.max(0, crowd - 0.7) * 25 + (r.condition - 100) * 0.2, 25, 100);
      r.mood = U.lerp(r.mood, targetMood, Math.min(1, dt * 0.05));
      r.condition = Math.max(40, r.condition - dt * 0.002);
      for (const f of r.furniture) f.condition = Math.max(30, f.condition - dt * 0.004);
    }
  }
  function facilityRequirements(s, room) {
    const def = C.ROOM_TYPES.find(t => t.id === room.type) || C.ROOM_TYPES[0];
    const desired = room.type === 'office' || room.type === 'development'
      ? [{ type: 'solid_desk', need: Math.min(4, Math.max(1, room.employees.length)), label: 'Solid Wood Desk' },
         { type: 'ergo_chair', need: Math.min(4, Math.max(1, room.employees.length)), label: 'Ergo Chair' },
         { type: 'plant', need: 2, label: 'Office Plant' },
         { type: 'printer', need: 1, label: 'Printer' },
         { type: 'coffee_machine', need: 1, label: 'Coffee Machine' }]
      : [{ type: def.id === 'training' ? 'whiteboard' : 'meeting_table', need: 1, label: def.id === 'training' ? 'Smart Whiteboard' : 'Conference Table' },
         { type: 'plant', need: 2, label: 'Office Plant' }];
    return desired.map(d => ({
      ...d,
      have: room.furniture.filter(f => f.type === d.type || (d.type === 'solid_desk' && ['dual_desk', 'ceo_desk'].includes(f.type))).length
    }));
  }

  OE.world = {
    buildingAt, canPlaceBuilding, startConstruction, finishConstruction, tickConstruction,
    buildingUpgradeCost, upgradeBuilding, relocateBuilding, renovateBuilding,
    addRoom, upgradeRoom, furnitureFits, buyFurniture, placeFurniture, moveFurniture,
    removeFurniture, upgradeFurniture, repairFurniture, tickRooms, facilityRequirements
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
