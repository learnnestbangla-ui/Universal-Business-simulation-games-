/* Office Empire — Serializable data models & new-game factory */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util;

  function makeEmployee(rng, overrides) {
    const prof = U.pick(rng, C.PROFESSIONS);
    const female = rng() < 0.5;
    const name = U.pick(rng, female ? C.NAMES_F : C.NAMES_M) + ' ' + U.pick(rng, C.SURNAMES);
    const age = U.randInt(rng, 21, 42);
    const exp = U.randInt(rng, 1, 8);
    const skills = {};
    C.SKILLS.forEach(s => { skills[s] = U.clamp(Math.round(20 + rng() * 30 + (s === prof.skill ? 15 : 0)), 10, 95); });
    return Object.assign({
      id: U.uid('emp'), name, age, gender: female ? 'F' : 'M',
      profession: prof.id, professionName: prof.name, dept: prof.dept,
      companyId: null, roomId: null,
      experience: exp, level: 1, stars: 1,
      skills,
      productivity: U.clamp(55 + Math.round(rng() * 25), 40, 90),
      happiness: 82, energy: 92, health: 95, salary: prof.salary + exp * 120,
      loyalty: 75, workload: 30, status: 'active', onDuty: true,
      x: 6, y: 7, tx: 6, ty: 7, path: [], fsm: 'idle', fsmUntil: 0,
      task: 'General office work', history: [], hiredAt: 0
    }, overrides || {});
  }

  function makeRoom(type, buildingId, floor, slot, rng) {
    const def = C.ROOM_TYPES.find(r => r.id === type) || C.ROOM_TYPES[0];
    return {
      id: U.uid('room'), type: def.id, name: def.name, buildingId, floor,
      slot, x: 0, y: 0, w: C.ROOM_GRID_W, h: C.ROOM_GRID_H,
      level: 1, furniture: [], employees: [],
      valuation: def.cost, revenue: 0, mood: 70, condition: 100,
      createdAt: (typeof OE.now === 'function' ? OE.now() : Date.now())
    };
  }

  function makeBuilding(type, district, x, y, now) {
    const def = C.BUILDINGS.find(b => b.id === type) || C.BUILDINGS[0];
    return {
      id: U.uid('bld'), type: def.id, name: def.name, district,
      x, y, level: 1, floors: 1, built: false,
      constructionStart: now, constructionEnds: now + 12,
      rooms: [], managerId: null, renovationLevel: 0, condition: 100,
      createdAt: now
    };
  }

  function makeCompany(rng, typeId, name, now) {
    const def = C.COMPANY_TYPES.find(c => c.id === typeId) || C.COMPANY_TYPES[0];
    return {
      id: U.uid('co'), name: name || def.name + ' Inc.', type: def.id,
      typeName: def.name, icon: def.icon, level: 1, reputation: 20,
      satisfaction: 80, upgradeLevel: 1, createdAt: now,
      departments: C.DEPARTMENTS.map(d => ({ id: d.id, name: d.name, headId: null, level: 1 })),
      revenue: 0, expenses: 0, profit: 0, history: []
    };
  }

  function createNewGame() {
    const now = Date.now();
    const rng = U.makeRng(0x0ff1ce55);
    const s = {
      version: C.VERSION, createdAt: now, savedAt: now,
      rngSeed: U.randInt(rng, 1, 1e9),
      clock: { elapsed: 0, paused: false, speed: 1, lastWall: now },
      player: {
        name: 'CEO', level: 1, xp: 0, money: 25000, gems: 250,
        energy: 120, maxEnergy: 120, powerLevel: 1, managerOfficeLevel: 1,
        totalEarned: 0, totalSpent: 0, advisorIndex: 0,
        piggy: { gems: 0, level: 1, cap: 350 },
        spin: { freeAt: 0, tickets: 1, lastReward: null },
        freeGemsAt: 0
      },
      world: { district: 'oak', unlocked: ['oak'], buildings: [], placement: null, camera: { x: 0, y: 0, zoom: 1 } },
      rooms: [], employees: [], trainings: [],
      companies: [], activeCompanyId: null,
      projects: [],
      economy: {
        transactions: [], cycleIncome: 0, cycleExpense: 0,
        todayIncome: 0, todayExpense: 0, weekIncome: 0, weekExpense: 0,
        totalIncome: 0, totalExpense: 0, lastTaxDay: 0,
        chart: []
      },
      missions: { claimed: {}, progress: {}, resetAt: now + 86400 * 1000, weekResetAt: now + 7 * 86400 * 1000 },
      achievements: { unlocked: {} },
      research: { completed: {}, active: null },
      events: { active: null, log: [], nextAt: 90, boostUntil: 0, boostMult: 1, lastId: null },
      notifications: [],
      inventory: { solid_desk: 2, plant: 1 },
      settings: { graphics: 'AUTO', quality: 'MEDIUM', sound: true, music: true, language: 'en', saveSlot: 1, confirmExit: true },
      stats: { counters: {}, buildingsBuilt: 0, roomsBuilt: 0, employeesHired: 0, furnitureBought: 0, furniturePlaced: 0, trainingsDone: 0, projectsCompleted: 0, shopPurchases: 0, researchDone: 0, districtsUnlocked: 1, missionsClaimed: 0, spins: 0, saveCount: 0 }
    };

    // Starting company, HQ building & two starter rooms
    const co = makeCompany(rng, 'software', 'Office Empire LLC', now);
    s.companies.push(co); s.activeCompanyId = co.id;

    const b = makeBuilding('starter', 'oak', 5, 5, now);
    b.built = true; b.constructionEnds = now; b.floors = 1;
    s.world.buildings.push(b);
    s.stats.buildingsBuilt = 1;

    const r1 = makeRoom('office', b.id, 1, 0, rng);
    r1.name = 'Office Room 1';
    r1.furniture = [
      { id: U.uid('f'), type: 'solid_desk', x: 1, y: 1, rot: 0, condition: 100, level: 1 },
      { id: U.uid('f'), type: 'solid_desk', x: 3, y: 1, rot: 0, condition: 100, level: 1 },
      { id: U.uid('f'), type: 'ergo_chair', x: 1, y: 2, rot: 0, condition: 100, level: 1 },
      { id: U.uid('f'), type: 'plant', x: 6, y: 0, rot: 0, condition: 100, level: 1 }
    ];
    const r2 = makeRoom('meeting', b.id, 1, 1, rng);
    r2.name = 'Meeting Room';
    r2.furniture = [{ id: U.uid('f'), type: 'meeting_table', x: 3, y: 2, rot: 0, condition: 100, level: 1 }];
    s.rooms.push(r1, r2); b.rooms = [r1.id, r2.id];
    s.stats.roomsBuilt = 2;

    const e1 = makeEmployee(rng, { name: 'Rahim Khan', profession: 'developer', professionName: 'Developer', dept: 'developers', companyId: co.id, roomId: r1.id, salary: 1800, x: 6, y: 7, tx: 6, ty: 7, skills: { Programming: 62, Design: 38, Marketing: 25, Management: 40, Communication: 55, Analytics: 48 }, hiredAt: now });
    const e2 = makeEmployee(rng, { name: 'Sadia Ahmed', profession: 'designer', professionName: 'Designer', dept: 'designers', companyId: co.id, roomId: r1.id, salary: 1650, x: 8, y: 7, tx: 8, ty: 7, skills: { Programming: 30, Design: 68, Marketing: 44, Management: 36, Communication: 60, Analytics: 42 }, hiredAt: now });
    s.employees.push(e1, e2); r1.employees = [e1.id, e2.id];
    s.stats.employeesHired = 2;

    s.notifications.push({ id: U.uid('n'), title: 'Welcome to Office Empire!', body: 'Build rooms, hire a team and complete contracts to grow your business.', at: now, read: false });
    return s;
  }

  function getStateStats(s) {
    const c = s.stats.counters;
    return {
      employeesHired: s.stats.employeesHired,
      employeesHiredCount: s.stats.employeesHired,
      roomsBuilt: s.stats.roomsBuilt,
      furnitureBought: s.stats.furnitureBought,
      furniturePlaced: s.stats.furniturePlaced,
      projectsCompleted: s.stats.projectsCompleted,
      trainingsDone: s.stats.trainingsDone,
      shopPurchases: s.stats.shopPurchases,
      researchDone: s.stats.researchDone,
      buildingsBuilt: s.stats.buildingsBuilt,
      companies: s.companies.length,
      employeeCount: s.employees.filter(e => e.status === 'active').length,
      totalEarned: s.player.totalEarned,
      dailyIncome: s.economy.todayIncome,
      weeklyIncome: s.economy.weekIncome,
      districtsUnlocked: s.world.unlocked.length,
      level: s.player.level,
      reputation: s.companies.reduce((a, b) => a + b.reputation, 0) / Math.max(1, s.companies.length),
      levelUp: c.levelUp || 0,
      purchases: s.stats.shopPurchases
    };
  }

  OE.state = { createNewGame, makeEmployee, makeRoom, makeBuilding, makeCompany, getStateStats };
})(typeof globalThis !== 'undefined' ? globalThis : this);
