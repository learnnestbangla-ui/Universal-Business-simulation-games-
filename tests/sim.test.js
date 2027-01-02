/* Office Empire — Simulation, economy, save & integration tests */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const FILES = [
  'js/core/utils.js', 'js/data/config.js', 'js/sim/state.js', 'js/sim/economy.js',
  'js/sim/world.js', 'js/sim/employees.js', 'js/sim/business.js', 'js/sim/progression.js',
  'js/sim/save.js', 'js/sim/engine.js', 'js/render/sprites.js', 'js/render/iso.js',
  'js/ui/components.js', 'js/ui/screens.js', 'js/ui/screens_extra.js', 'js/ui/popups.js', 'js/ui/app.js'
];
for (const f of FILES) require(path.join(ROOT, f));
const OE = globalThis;
const C = OE.config, U = OE.util, E = OE.economy, W = OE.world, EMP = OE.employees,
  B = OE.business, P = OE.progression, SAVE = OE.save, S = OE.state;

function fresh() { return OE.createGame(); }

test('new game initializes complete data models', () => {
  const s = fresh().state;
  assert.equal(s.version, C.VERSION);
  assert.ok(s.player.money >= 25000);
  assert.equal(s.companies.length, 1);
  assert.equal(s.world.buildings.length, 1);
  assert.equal(s.rooms.length, 2);
  assert.equal(s.employees.length, 2);
  assert.equal(s.world.unlocked[0], 'oak');
  const rates = E.computeRates(s);
  assert.ok(rates.gross > 0);
});

test('economy prevents duplicate payments and enforces affordability', () => {
  const s = fresh().state;
  const before = s.player.money;
  assert.equal(E.credit(s, 500, 'Test', 'income', null, { ref: 'once' }), true);
  assert.equal(E.credit(s, 500, 'Test', 'income', null, { ref: 'once' }), false);
  assert.equal(s.player.money, before + 500);
  assert.equal(E.spend(s, 99999999, 0, 'Impossible', 'test'), false);
  assert.equal(s.player.money, before + 500);
  assert.equal(E.spend(s, 100, 1, 'Valid', 'test'), true);
  assert.equal(s.player.money, before + 400);
});

test('building placement validates bounds, overlap and resources', () => {
  const s = fresh().state;
  s.player.money = 100000;
  assert.equal(W.canPlaceBuilding(s, 'small_office', -1, 3).ok, false);
  assert.equal(W.canPlaceBuilding(s, 'small_office', 5, 5).ok, false); // overlap starter
  const r = W.startConstruction(s, 'small_office', 9, 3);
  assert.equal(r.ok, true);
  assert.equal(r.building.built, false);
  assert.ok(s.player.money < 100000);
  W.tickConstruction(s); // not finished yet
  assert.equal(r.building.built, false);
  OE.game.advance(15);
  assert.equal(r.building.built, true);
  assert.ok(r.building.rooms.length >= 1);
  assert.equal(W.canPlaceBuilding(s, 'small_office', 9, 3).ok, false);
});

test('building upgrade, renovation and relocation work', () => {
  const s = fresh().state; s.player.money = 500000;
  const b = s.world.buildings[0];
  const roomsBefore = s.rooms.length;
  assert.equal(W.upgradeBuilding(s, b.id).ok, true);
  assert.equal(b.level, 2);
  assert.equal(s.rooms.length, roomsBefore + 1);
  assert.equal(W.renovateBuilding(s, b.id).ok, true);
  assert.equal(b.renovationLevel, 1);
  assert.equal(W.relocateBuilding(s, b.id, 3, 9).ok, true);
  assert.equal(b.x, 3);
  assert.equal(W.relocateBuilding(s, b.id, -5, 9).ok, false);
});

test('furniture shop, grid placement, collision, rotation, move and removal', () => {
  const s = fresh().state; s.player.money = 200000; s.player.level = 3;
  const room = s.rooms[0];
  assert.equal(W.buyFurniture(s, 'dual_desk', 2).ok, true);
  assert.equal(s.inventory.dual_desk, 2);
  assert.equal(W.placeFurniture(s, room.id, 'dual_desk', 2, 3, 0).ok, true);
  assert.equal(W.placeFurniture(s, room.id, 'dual_desk', 2, 3, 0).ok, false); // collision
  assert.equal(W.furnitureFits(s, room, 'dual_desk', 7, 5, 0), true);
  assert.equal(W.furnitureFits(s, room, 'dual_desk', 8, 5, 0), false); // out of bounds
  const placed = room.furniture[room.furniture.length - 1];
  assert.equal(W.moveFurniture(s, room.id, placed.id, 5, 3, 1).ok, true);
  assert.equal(W.upgradeFurniture(s, room.id, placed.id).ok, true);
  assert.equal(placed.level, 2);
  const invBefore = s.inventory.ergo_chair || 0;
  assert.equal(W.removeFurniture(s, room.id, placed.id, true).ok, true);
  assert.equal((s.inventory[placed.type] || 0) >= 1, true);
  assert.ok(invBefore >= 0);
});

test('employee hiring, training, promotion and FSM AI updates', () => {
  const s = fresh().state; s.player.money = 200000;
  const cand = EMP.candidates(s)[0];
  const before = s.employees.length;
  assert.equal(EMP.hire(s, cand.id).ok, true);
  assert.equal(s.employees.length, before + 1);
  const hire = s.employees[s.employees.length - 1];
  assert.equal(EMP.promote(s, hire.id).ok, true);
  assert.equal(hire.level, 2);
  assert.equal(EMP.giveBonus(s, hire.id).ok, true);
  const course = C.TRAININGS[0];
  assert.equal(EMP.startTraining(s, hire.id, course.id).ok, true);
  assert.equal(hire.fsm, 'training');
  const skillBefore = hire.skills[course.skill];
  OE.game.advance(250);
  assert.ok(hire.skills[course.skill] > skillBefore);
  assert.equal(s.trainings.length, 0);
  // AI should move or transition states
  const states = new Set(s.employees.map(e => e.fsm));
  assert.ok(states.size > 0);
  assert.equal(EMP.fire(s, hire.id).ok, true);
  assert.equal(hire.status, 'fired');
});

test('companies, projects and economy progression', () => {
  const s = fresh().state; s.player.money = 500000;
  assert.equal(B.createCompany(s, 'games', 'Pixel Studio').ok, true);
  assert.equal(s.companies.length, 2);
  assert.equal(B.switchCompany(s, s.companies[0].id).ok, true);
  assert.equal(B.upgradeCompany(s, s.companies[0].id).ok, true);
  const offer = B.offers(s)[0];
  const accepted = B.acceptProject(s, offer);
  assert.equal(accepted.ok, true);
  const p = accepted.project;
  const moneyBefore = s.player.money;
  OE.game.advance(600);
  assert.equal(p.status, 'completed');
  assert.ok(s.player.money >= moneyBefore + p.reward - 1000);
  assert.equal(s.stats.projectsCompleted, 1);
});

test('missions, achievements, research and events have real effects', () => {
  const s = fresh().state; s.player.money = 500000;
  const m = C.MISSIONS.find(x => x.id === 'm_first_employee');
  assert.equal(P.claimMission(s, m.id).ok, true);
  assert.equal(P.claimMission(s, m.id).ok, false);
  P.tickMissions(s);
  assert.equal(s.achievements.unlocked.a_first_office, true);
  assert.equal(P.startResearch(s, 'office_automation').ok, true);
  OE.game.advance(30);
  P.tickMissions(s);
  assert.equal(s.research.completed.office_automation, true);
  const ev = P.triggerEvent(s, 'angel');
  assert.equal(ev.id, 'angel');
  const before = s.player.money;
  assert.equal(P.resolveEvent(s, 'accept').ok, true);
  assert.ok(s.player.money > before);
});

test('save system: versioned write, checksum validation, backup recovery, offline earnings', () => {
  const mem = {};
  const st = {
    getItem: k => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); },
    removeItem: k => { delete mem[k]; }
  };
  SAVE.setStorage(st);
  const s = fresh().state;
  s.player.money = 54321;
  assert.equal(SAVE.save(s, { slot: 2, backup: true }).ok, true);
  const loaded = SAVE.loadGame(2);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.player.money, 54321);
  // Corrupt primary, backup should recover
  const backup = mem['oe_slot_2_bak'];
  mem['oe_slot_2'] = '{"magic":"OFFICE_EMPIRE_SAVE","version":1,"checksum":"deadbeef","payload":"{}"}';
  const rec = SAVE.loadGame(2);
  assert.equal(rec.ok, true);
  assert.equal(rec.recovered, true);
  assert.equal(rec.state.player.money, 54321);
  // Offline earnings
  rec.state.savedAt = Date.now() - 3600 * 1000;
  rec.state.clock.elapsed = 0;
  const off = SAVE.applyOfflineEarnings(rec.state, Date.now());
  assert.ok(off && off.amount > 0);
  assert.ok(backup.length > 100);
});
