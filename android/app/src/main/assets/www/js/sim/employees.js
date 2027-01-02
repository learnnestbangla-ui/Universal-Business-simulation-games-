/* Office Empire — Employee management & finite-state-machine AI */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util, E = OE.economy, S = OE.state, W = OE.world;

  let candidateCache = null;

  function rngFor(s) { return U.makeRng(s.rngSeed + s.stats.employeesHired * 7919 + s.stats.counters.hireRolls * 97); }
  function candidates(s) {
    if (!candidateCache || candidateCache.seed !== s.rngSeed + s.stats.counters.hireRolls) {
      const r = U.makeRng(s.rngSeed + s.stats.counters.hireRolls * 313);
      const list = [];
      for (let i = 0; i < 6; i++) list.push(S.makeEmployee(r, { id: 'cand_' + i, hiredAt: 0 }));
      candidateCache = { seed: s.rngSeed + s.stats.counters.hireRolls, list };
    }
    return candidateCache.list;
  }
  function refreshCandidates(s) { s.stats.counters.hireRolls = (s.stats.counters.hireRolls || 0) + 1; candidateCache = null; return candidates(s); }
  function maxEmployees(s) {
    return C.MAX_EMPLOYEES_BASE + s.world.buildings.reduce((a, b) => a + (b.built ? b.level * 4 : 0), 0);
  }
  function hireCost(cand) { return Math.round(cand.salary * 1.4); }
  function hire(s, candId) {
    const list = candidates(s);
    const cand = list.find(c => c.id === candId);
    if (!cand) return { ok: false, reason: 'Candidate unavailable' };
    const active = s.employees.filter(e => e.status === 'active');
    if (active.length >= maxEmployees(s)) return { ok: false, reason: 'Employee limit reached — build or upgrade offices' };
    const cost = hireCost(cand);
    if (!E.spend(s, cost, 0, 'Hire ' + cand.name, 'payroll')) return { ok: false, reason: 'Not enough cash' };
    const room = s.rooms.find(r => r.type === 'office' || r.type === 'development') || s.rooms[0];
    const emp = Object.assign({}, cand, {
      id: U.uid('emp'), companyId: s.activeCompanyId, roomId: room ? room.id : null,
      hiredAt: s.clock.elapsed, status: 'active', onDuty: true, fsm: 'walking'
    });
    if (room) room.employees.push(emp.id);
    s.employees.push(emp);
    s.stats.employeesHired++;
    E.addXp(s, 25);
    refreshCandidates(s);
    OE.bus.emit('employeeHired', emp);
    return { ok: true, employee: emp, cost };
  }
  function fire(s, id) {
    const e = s.employees.find(x => x.id === id);
    if (!e) return { ok: false, reason: 'Employee not found' };
    const room = s.rooms.find(r => r.id === e.roomId);
    if (room) room.employees = room.employees.filter(x => x !== id);
    s.trainings = s.trainings.filter(t => t.employeeId !== id);
    e.status = 'fired';
    return { ok: true };
  }
  function promote(s, id) {
    const e = s.employees.find(x => x.id === id && x.status === 'active');
    if (!e) return { ok: false, reason: 'Employee not found' };
    const cost = 3000 * e.level;
    if (!E.spend(s, cost, 0, 'Promote ' + e.name, 'payroll')) return { ok: false, reason: 'Not enough cash' };
    e.level++; e.stars = Math.min(5, e.level); e.salary = Math.round(e.salary * 1.2);
    e.productivity = U.clamp(e.productivity + 8, 0, 100); e.loyalty = Math.min(100, e.loyalty + 10);
    e.history.unshift({ at: s.clock.elapsed, text: 'Promoted to Level ' + e.level });
    E.addXp(s, 40);
    return { ok: true };
  }
  function giveBonus(s, id, amount) {
    const e = s.employees.find(x => x.id === id && x.status === 'active');
    if (!e) return { ok: false, reason: 'Not found' };
    amount = amount || Math.round(e.salary * 0.5);
    if (!E.spend(s, amount, 0, 'Bonus for ' + e.name, 'payroll')) return { ok: false, reason: 'Not enough cash' };
    e.happiness = Math.min(100, e.happiness + 12); e.loyalty = Math.min(100, e.loyalty + 8);
    e.history.unshift({ at: s.clock.elapsed, text: 'Received bonus ' + U.fmtMoney(amount) });
    return { ok: true };
  }
  function setSalary(s, id, salary) {
    const e = s.employees.find(x => x.id === id && x.status === 'active');
    if (!e) return { ok: false, reason: 'Not found' };
    salary = Math.max(400, Math.round(salary));
    const delta = salary - e.salary;
    e.salary = salary;
    e.happiness = U.clamp(e.happiness + Math.sign(delta) * 5, 10, 100);
    return { ok: true };
  }
  function assignRoom(s, id, roomId) {
    const e = s.employees.find(x => x.id === id && x.status === 'active');
    const r = s.rooms.find(x => x.id === roomId);
    if (!e || !r) return { ok: false, reason: 'Invalid assignment' };
    const roomDef = C.ROOM_TYPES.find(t => t.id === r.type);
    if (e.roomId) { const old = s.rooms.find(x => x.id === e.roomId); if (old) old.employees = old.employees.filter(x => x !== id); }
    if (!r.employees.includes(id)) r.employees.push(id);
    e.roomId = r.id; e.fsm = 'walking'; e.path = [];
    e.history.unshift({ at: s.clock.elapsed, text: 'Assigned to ' + r.name });
    return { ok: true, roomDef };
  }
  function assignDept(s, id, dept) {
    const e = s.employees.find(x => x.id === id && x.status === 'active');
    if (!e) return { ok: false, reason: 'Not found' };
    if (!C.DEPARTMENTS.some(d => d.id === dept)) return { ok: false, reason: 'Unknown department' };
    e.dept = dept;
    return { ok: true };
  }
  function startTraining(s, id, courseId) {
    const e = s.employees.find(x => x.id === id && x.status === 'active');
    const course = C.TRAININGS.find(c => c.id === courseId);
    if (!e || !course) return { ok: false, reason: 'Invalid training' };
    if (s.trainings.some(t => t.employeeId === id)) return { ok: false, reason: 'Already in training' };
    if (!E.spend(s, course.cost, 0, 'Training: ' + course.name, 'training')) return { ok: false, reason: 'Not enough cash' };
    const hrBonus = s.rooms.some(r => r.type === 'hr') ? 0.8 : 1;
    const duration = course.hours * 20 * hrBonus; // 1 hour = 20 game seconds
    s.trainings.push({ id: U.uid('tr'), employeeId: id, courseId, start: s.clock.elapsed, ends: s.clock.elapsed + duration, duration });
    e.fsm = 'training';
    OE.bus.emit('trainingStarted', { employee: e, course });
    return { ok: true, ends: duration };
  }
  function tickTraining(s) {
    for (let i = s.trainings.length - 1; i >= 0; i--) {
      const t = s.trainings[i];
      if (s.clock.elapsed < t.ends) continue;
      const e = s.employees.find(x => x.id === t.employeeId);
      const course = C.TRAININGS.find(c => c.id === t.courseId);
      if (e && course) {
        const before = e.skills[course.skill] || 20;
        e.skills[course.skill] = Math.min(100, before + course.gain);
        e.productivity = U.clamp(e.productivity + 6, 0, 100);
        e.experience++;
        e.history.unshift({ at: s.clock.elapsed, text: 'Completed ' + course.name + ' (' + course.skill + ' +' + course.gain + ')' });
        s.stats.trainingsDone++;
        E.addXp(s, 45);
        OE.bus.emit('trainingCompleted', { employee: e, course, before, after: e.skills[course.skill] });
      }
      s.trainings.splice(i, 1);
      if (e) e.fsm = 'idle';
    }
  }

  function walkable(room, x, y) {
    if (x < 0 || y < 0 || x >= C.ROOM_GRID_W || y >= C.ROOM_GRID_H) return false;
    for (const f of room.furniture) {
      const def = C.FURNITURE.find(z => z.id === f.type);
      const sz = def ? def.size : 1;
      if (x >= f.x && x < f.x + sz && y >= f.y && y < f.y + sz) return false;
    }
    return true;
  }
  function setDestination(s, e, tx, ty, fsm) {
    const room = s.rooms.find(r => r.id === e.roomId);
    if (!room) return false;
    const sx = U.clamp(Math.round(e.x), 0, C.ROOM_GRID_W - 1);
    const sy = U.clamp(Math.round(e.y), 0, C.ROOM_GRID_H - 1);
    const dest = walkable(room, tx, ty) ? { x: tx, y: ty } : findNearbyFree(room, tx, ty);
    if (!dest) return false;
    const path = U.findPath({ x: sx, y: sy }, dest, C.ROOM_GRID_W, C.ROOM_GRID_H, (x, y) => walkable(room, x, y));
    if (!path || path.length < 2) { e.fsm = fsm; return false; }
    e.path = path.slice(1); e.tx = dest.x; e.ty = dest.y; e.fsm = 'walking'; e.nextFsm = fsm;
    return true;
  }
  function findNearbyFree(room, x, y) {
    for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (walkable(room, x + dx, y + dy)) return { x: x + dx, y: y + dy };
    }
    return null;
  }
  function deskSpot(room, index) {
    const desks = room.furniture.filter(f => { const d = C.FURNITURE.find(z => z.id === f.type); return d && d.tag === 'Desk'; });
    if (desks.length) {
      const d = desks[index % desks.length];
      const spot = findNearbyFree(room, d.x, d.y + 1) || findNearbyFree(room, d.x + 1, d.y);
      if (spot) return spot;
    }
    return findNearbyFree(room, 1 + (index * 2) % 6, 1 + (index % 4)) || { x: 4, y: 4 };
  }

  // Throttled AI tick (called every AI_INTERVAL seconds, not every frame)
  function tickAI(s, dt) {
    const now = s.clock.elapsed;
    for (const e of s.employees) {
      if (e.status !== 'active') continue;
      const room = s.rooms.find(r => r.id === e.roomId) || s.rooms[0];
      if (!room) continue;
      const training = s.trainings.find(t => t.employeeId === e.id);
      if (training) { e.fsm = 'training'; continue; }

      // Needs drift
      e.energy = U.clamp(e.energy - dt * 0.055, 0, 100);
      e.happiness = U.clamp(e.happiness - dt * 0.02 + (room.mood - 65) * dt * 0.003, 5, 100);
      e.health = U.clamp(e.health - dt * 0.006 + (room.type === 'gym' ? dt * 0.1 : 0), 20, 100);
      e.loyalty = U.clamp(e.loyalty - dt * 0.004 + (e.salary > 1800 ? dt * 0.008 : 0), 5, 100);
      e.workload = U.clamp(e.workload + (e.fsm === 'typing' || e.fsm === 'working' ? dt * 0.15 : -dt * 0.1), 0, 100);

      if (e.fsm === 'walking' && e.path && e.path.length) {
        const step = e.path.shift();
        e.x = step.x; e.y = step.y;
        if (!e.path.length) { e.fsm = e.nextFsm || 'working'; e.fsmUntil = now + 6 + (e.id.length % 5); }
        continue;
      }
      if (now < (e.fsmUntil || 0)) {
        if (e.fsm === 'typing' || e.fsm === 'working' || e.fsm === 'training') {
          e.productivity = U.clamp(e.productivity + dt * 0.04, 10, 100);
        }
        continue;
      }
      // State transition via needs & schedule
      if (e.energy < 28) {
        const cafe = s.rooms.find(r => r.type === 'cafeteria') || s.rooms.find(r => r.type === 'rest');
        if (cafe && cafe.id !== room.id) {
          assignRoom(s, e.id, cafe.id);
          setDestination(s, e, 3, 3, 'eating');
          e.fsmUntil = now + 8; e.energy = Math.min(100, e.energy + 45); e.happiness = Math.min(100, e.happiness + 8);
          continue;
        }
        e.fsm = 'resting'; e.fsmUntil = now + 8; e.energy = Math.min(100, e.energy + 30); continue;
      }
      if (e.happiness < 40 && s.rooms.some(r => r.type === 'gym')) {
        const gym = s.rooms.find(r => r.type === 'gym');
        if (gym.id !== room.id) { assignRoom(s, e.id, gym.id); setDestination(s, e, 3, 3, 'resting'); e.fsmUntil = now + 8; e.happiness += 18; continue; }
      }
      const idx = s.employees.filter(x => x.roomId === room.id).findIndex(x => x.id === e.id);
      const spot = deskSpot(room, Math.max(0, idx));
      const roll = (now * 13 + e.id.charCodeAt(4) * 7 + s.stats.employeesHired) % 10;
      if (roll < 2) { e.fsm = 'meeting'; e.fsmUntil = now + 6; }
      else if (roll < 3) { e.fsm = 'talking'; e.fsmUntil = now + 4; }
      else if (roll < 4) { e.fsm = 'sitting'; e.fsmUntil = now + 5; }
      else {
        const targetFsm = e.profession === 'developer' || e.profession === 'researcher' ? 'typing' : 'working';
        if (Math.abs(e.x - spot.x) + Math.abs(e.y - spot.y) > 0) setDestination(s, e, spot.x, spot.y, targetFsm);
        else { e.fsm = targetFsm; e.fsmUntil = now + 9 + (idx % 4); }
      }
    }
  }
  function overallProductivity(s) {
    const list = s.employees.filter(e => e.status === 'active');
    if (!list.length) return 0;
    let bonus = 1;
    if (E.researchBonus(s, 'employee_productivity')) bonus *= 1.15;
    if (E.researchBonus(s, 'artificial_intelligence')) bonus *= 1.1;
    return U.clamp(list.reduce((a, e) => a + e.productivity * (0.5 + e.happiness / 200) * (0.5 + e.energy / 200), 0) / list.length * bonus, 0, 120);
  }

  OE.employees = {
    candidates, refreshCandidates, maxEmployees, hireCost, hire, fire, promote, giveBonus,
    setSalary, assignRoom, assignDept, startTraining, tickTraining, tickAI, overallProductivity, walkable, setDestination
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
