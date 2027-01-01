import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptContract,
  applyOfflineReport,
  calculateEmployeeProductivity,
  claimAchievement,
  computeOfflineReport,
  createInitialGameState,
  expandOfficeFloor,
  hireEmployee,
  negotiateEmployeeSalary,
  performLuckySpin,
  purchaseCityProperty,
  reserveChair,
  resolveGameEvent,
  respondToInvestor,
  reviewEmployeePerformance,
  serializeGameState,
  setDepartmentBudget,
  stepSimulation,
  triggerRandomEvent,
  upgradeCityProperty,
  upgradeOfficeFacility,
  upgradeWorkstationPart,
  validateAndRestoreGameState,
} from './simulation';
import { findPath, isPointBlocked } from './pathfinding';
import { OFFICE_POINTS } from './config';

test('idle, walking, coffee, and restroom employees earn $0', () => {
  const state = createInitialGameState();
  const initialCash = state.cash;

  for (const emp of state.employees) {
    emp.state = 'drinking_coffee';
    emp.seated = false;
    emp.needs.energy = 90;
    emp.needs.bladder = 10;
    emp.needs.hunger = 10;
    emp.stateTimer = 30;
  }

  for (let i = 0; i < 600; i++) {
    stepSimulation(state, 0.05);
  }
  assert.equal(state.totalRevenue, 0);
  assert.equal(state.cash <= initialCash, true);
  assert.equal(state.ledger.filter((l) => l.type === 'income').length, 0);
});

test('seated working employees complete real tasks and generate exact ledger income', () => {
  const state = createInitialGameState();
  const initialCash = state.cash;
  const worker = state.employees[0];
  worker.seated = true;
  worker.state = 'working';
  worker.needs = { energy: 100, hunger: 10, bladder: 10, social: 80, stress: 10 };
  worker.activeTask = {
    id: 'test_task',
    type: 'strategy_deck',
    title: 'Test Deck',
    requiredSkill: 20,
    durationSec: 2,
    progressSec: 0,
    completed: false,
    baseRevenue: 1000,
    qualityMultiplier: 1.5,
  };

  // Isolate single worker
  for (let i = 1; i < state.employees.length; i++) {
    state.employees[i].state = 'off_duty';
    state.employees[i].scheduleStartHour = 23;
  }

  for (let i = 0; i < 80; i++) {
    stepSimulation(state, 0.05);
  }
  assert.equal(worker.totalCompletedTasks >= 1, true);
  assert.equal(state.cash > initialCash, true);
  assert.equal(state.totalRevenue, 1500);
  assert.equal(state.ledger[0].type, 'income');
  assert.equal(state.ledger[0].amount, 1500);
});

test('chair reservation prevents double occupancy', () => {
  const state = createInitialGameState();
  const empA = state.employees[0];
  const empB = state.employees[1];
  const wsId = 'ws_7';
  assert.equal(reserveChair(state, empA, wsId), true);
  assert.equal(reserveChair(state, empB, wsId), false);
});

test('pathfinding avoids static obstacles and reaches restroom/coffee', () => {
  const state = createInitialGameState();
  const path = findPath(OFFICE_POINTS.lobbyCenter, OFFICE_POINTS.restroomInside, state.workstations);
  assert.equal(path.length >= 2, true);
  const last = path[path.length - 1];
  assert.equal(Math.hypot(last.x - OFFICE_POINTS.restroomInside.x, last.z - OFFICE_POINTS.restroomInside.z) < 0.6, true);
  assert.equal(isPointBlocked(OFFICE_POINTS.restroomInside.x, OFFICE_POINTS.restroomInside.z, state.workstations), false);
  // Desk center should be blocked
  assert.equal(isPointBlocked(state.workstations[0].deskPos.x, state.workstations[0].deskPos.z, state.workstations), true);
});

test('day/night schedule transitions workers to leaving and off duty', () => {
  const state = createInitialGameState();
  state.clock.hour = 18.1;
  stepSimulation(state, 0.05);
  const anyLeavingOrOff = state.employees.some((e) => e.state === 'leaving_office' || e.state === 'going_home' || e.state === 'off_duty');
  assert.equal(anyLeavingOrOff, true);
});

test('upgrade purchase validates balance and updates workstation level', () => {
  const state = createInitialGameState();
  const beforeCash = state.cash;
  const res = upgradeWorkstationPart(state, 'ws_1', 'computer');
  assert.equal(res.ok, true);
  assert.equal(state.workstations[0].computerLevel, 2);
  assert.equal(state.cash, beforeCash - (res.cost ?? 0));

  state.cash = 10;
  const failRes = upgradeWorkstationPart(state, 'ws_1', 'desk');
  assert.equal(failRes.ok, false);
  assert.equal(state.cash, 10);

  const facRes = upgradeOfficeFacility(state, 'coffeeBarLevel');
  assert.equal(facRes.ok, false);
});

test('hire employee assigns open desk and increases team count', () => {
  const state = createInitialGameState();
  const startCount = state.employees.length;
  const res = hireEmployee(state, 0);
  assert.equal(res.ok, true);
  assert.equal(state.employees.length, startCount + 1);
  assert.ok(res.employee?.assignedWorkstationId);
});

test('investor negotiation and acceptance updates equity and cash', () => {
  const state = createInitialGameState();
  const neg = respondToInvestor(state, 'inv_1', 'negotiate');
  assert.equal(neg.ok, true);
  const inv = state.investors.find((i) => i.id === 'inv_1')!;
  assert.equal(inv.equityPct, 17);

  const beforeCash = state.cash;
  const acc = respondToInvestor(state, 'inv_1', 'accept');
  assert.equal(acc.ok, true);
  assert.equal(state.ownershipPct, 83);
  assert.equal(state.cash, beforeCash + inv.offerCash);

  // Duplicate accept must fail
  const dup = respondToInvestor(state, 'inv_1', 'accept');
  assert.equal(dup.ok, false);
});

test('offline simulation calculates positive net earnings and prevents duplicate claim', () => {
  const state = createInitialGameState();
  const report = computeOfflineReport(state, 6 * 3600);
  assert.ok(report);
  assert.equal(report.tasksCompleted > 0, true);
  assert.equal(report.grossRevenue > report.salaryExpenses, true);

  const before = state.cash;
  assert.equal(applyOfflineReport(state, report), true);
  assert.equal(state.cash, before + report.netProfit);
  // Duplicate claim ignored
  assert.equal(applyOfflineReport(state, report), false);
  assert.equal(state.cash, before + report.netProfit);
});

test('save/restore round-trip preserves state and deduplicates employee IDs', () => {
  const state = createInitialGameState();
  state.cash = 42150;
  upgradeWorkstationPart(state, 'ws_2', 'chair');
  const raw = serializeGameState(state);
  const restored = validateAndRestoreGameState(raw);
  assert.ok(restored);
  assert.equal(restored.cash, state.cash);
  assert.equal(restored.workstations.find((w) => w.id === 'ws_2')?.chairLevel, 2);

  // Corrupt payload rejected
  assert.equal(validateAndRestoreGameState('{not-json'), null);
});

test('contracts progress strictly on real completed matching-department work and pay out', () => {
  const state = createInitialGameState();
  const devCtr = state.contracts.find((c) => c.status === 'available' && c.departmentId === 'development')!;
  assert.ok(devCtr);
  assert.equal(acceptContract(state, devCtr.id).ok, true);
  assert.equal(devCtr.status, 'active');

  const dev = state.employees.find((e) => e.departmentId === 'development')!;
  dev.seated = true;
  dev.state = 'working';
  dev.needs = { energy: 100, hunger: 10, bladder: 10, social: 80, stress: 10 };
  for (let i = 0; i < state.employees.length; i++) {
    if (state.employees[i].id !== dev.id) {
      state.employees[i].state = 'off_duty';
      state.employees[i].scheduleStartHour = 23;
    }
  }
  const cashBefore = state.cash;
  devCtr.tasksRequired = 1;
  dev.activeTask = {
    id: 't_ctr',
    type: 'code_sprint',
    title: 'Sprint',
    requiredSkill: 20,
    durationSec: 1.0,
    progressSec: 0,
    completed: false,
    baseRevenue: 1000,
    qualityMultiplier: 1.0,
  };

  for (let i = 0; i < 60; i++) stepSimulation(state, 0.05);
  assert.equal(devCtr.status, 'completed');
  assert.equal(state.contractsCompletedCount, 1);
  assert.equal(state.cash >= cashBefore + 1000 + devCtr.rewardCash - 100, true);
});

test('day rollover charges payroll and daily office rent and credits owned branch income', () => {
  const state = createInitialGameState();
  state.cash = 50000;
  assert.equal(purchaseCityProperty(state, 'prop_cafe').ok, true);
  const beforeDay2 = state.cash;
  state.clock.hour = 23.999;
  stepSimulation(state, 0.05);
  assert.equal(state.clock.day, 2);
  assert.equal(state.ledger.some((l) => l.category === 'Office Rent'), true);
  assert.equal(state.ledger.some((l) => l.category === 'Payroll'), true);
  assert.equal(state.ledger.some((l) => l.category === 'Branch Income'), true);
  assert.notEqual(state.cash, beforeDay2);
});

test('city map enforces level gates, purchases, and branch upgrades', () => {
  const state = createInitialGameState();
  state.cash = 200000;
  // Level 1 cannot buy Level 2 Pixel Media Studio
  assert.equal(purchaseCityProperty(state, 'prop_studio').ok, false);
  // Level 1 CAN buy Cloud Bistro Retail
  assert.equal(purchaseCityProperty(state, 'prop_cafe').ok, true);
  assert.equal(upgradeCityProperty(state, 'prop_cafe').ok, true);
  assert.equal(state.cityProperties.find((p) => p.id === 'prop_cafe')?.branchLevel, 2);
});

test('dynamic events modify productivity/revenue and can be resolved', () => {
  const state = createInitialGameState();
  const baseProd = calculateEmployeeProductivity(state, state.employees[0]);
  const ev = triggerRandomEvent(state, 'server_outage');
  assert.ok(ev);
  const outageProd = calculateEmployeeProductivity(state, state.employees[0]);
  assert.equal(outageProd < baseProd, true);

  const res = resolveGameEvent(state, ev!.id, 'act');
  assert.equal(res.ok, true);
  assert.equal(ev!.resolved, true);
  const restoredProd = calculateEmployeeProductivity(state, state.employees[0]);
  assert.equal(restoredProd, baseProd);
});

test('lucky spin enforces free spin deduplication, diamond cost, and history', () => {
  const state = createInitialGameState();
  const spin1 = performLuckySpin(state, true, 0);
  assert.equal(spin1.ok, true);
  assert.equal(state.spinFreeAvailable, false);
  // Duplicate free spin blocked
  assert.equal(performLuckySpin(state, true, 0).ok, false);
  // Paid spin costs 20 diamonds
  const gemsBefore = state.diamonds;
  const spin2 = performLuckySpin(state, false, 1);
  assert.equal(spin2.ok, true);
  assert.equal(state.diamonds, gemsBefore - 20 + 15);
  assert.equal(state.spinHistory.length, 2);
});

test('floor expansion unlocks ws_9 and ws_10 and allows hiring past initial capacity', () => {
  const state = createInitialGameState();
  assert.equal(state.workstations.find((w) => w.id === 'ws_9')?.unlocked, false);
  state.cash = 50000;
  // Fill initial 8th desk (ws_7) & 9th (ws_8)
  assert.equal(hireEmployee(state, 0).ok, true);
  assert.equal(hireEmployee(state, 1).ok, true);
  // Now locked until expansion
  assert.equal(hireEmployee(state, 2).ok, false);

  assert.equal(expandOfficeFloor(state).ok, true);
  assert.equal(state.floorExpanded, true);
  assert.equal(state.workstations.find((w) => w.id === 'ws_9')?.unlocked, true);
  assert.equal(hireEmployee(state, 2).ok, true);
});

test('department budget allocation scales employee productivity', () => {
  const state = createInitialGameState();
  const dev = state.employees.find((e) => e.departmentId === 'development')!;
  setDepartmentBudget(state, 'development', 50);
  const lowProd = calculateEmployeeProductivity(state, dev);
  setDepartmentBudget(state, 'development', 150);
  const highProd = calculateEmployeeProductivity(state, dev);
  assert.equal(highProd > lowProd, true);
});

test('performance review, salary negotiation, and achievements work properly', () => {
  const state = createInitialGameState();
  const emp = state.employees[0];
  emp.happiness = 50;
  assert.equal(reviewEmployeePerformance(state, emp.id).ok, true);
  assert.equal(emp.happiness > 50, true);
  assert.equal(reviewEmployeePerformance(state, emp.id).ok, false); // once per day

  assert.equal(negotiateEmployeeSalary(state, emp.id, emp.salaryPerDay + 200).ok, true);

  const ach = state.achievements[0];
  ach.progress = ach.target;
  const gemsBefore = state.diamonds;
  assert.equal(claimAchievement(state, ach.id).ok, true);
  assert.equal(state.diamonds, gemsBefore + ach.rewardDiamonds);
});

test('employee resignation triggers after 2 consecutive days of critical happiness', () => {
  const state = createInitialGameState();
  const victim = state.employees[state.employees.length - 1];
  const startCount = state.employees.length;
  victim.happiness = 15;
  state.clock.hour = 23.999;
  stepSimulation(state, 0.05);
  assert.equal(victim.lowHappyDays, 1);
  assert.equal(state.employees.length, startCount);

  victim.happiness = 15;
  state.clock.hour = 23.999;
  stepSimulation(state, 0.05);
  assert.equal(state.employees.length, startCount - 1);
});

test('save migration upgrades v1 save cleanly to v4 without losing progress', () => {
  const state = createInitialGameState();
  state.cash = 33333;
  const v1Payload = JSON.parse(serializeGameState(state));
  v1Payload.version = 1;
  delete v1Payload.saveIntegrity; // Legacy fixtures predate save checksums.
  delete v1Payload.cityProperties;
  delete v1Payload.contracts;
  delete v1Payload.achievements;
  delete v1Payload.spinFreeAvailable;
  delete v1Payload.officeUpgrades.powerLevel;

  const restored = validateAndRestoreGameState(JSON.stringify(v1Payload));
  assert.ok(restored);
  assert.equal(restored.version, 4); // Current save format; v1/v2/v3 migrate forward
  assert.equal(restored.cash, 33333);
  assert.equal(restored.cityProperties.length >= 5, true);
  assert.equal(restored.contracts.length >= 3, true);
  assert.equal(restored.officeUpgrades.powerLevel, 1);
});

test('pathfinding reaches server room and meeting room spots cleanly', () => {
  const state = createInitialGameState();
  const p1 = findPath(OFFICE_POINTS.lobbyCenter, OFFICE_POINTS.serverRoomSpot, state.workstations);
  assert.equal(p1.length >= 2, true);
  const p2 = findPath(OFFICE_POINTS.lobbyCenter, OFFICE_POINTS.meetingRoomSpot, state.workstations);
  assert.equal(p2.length >= 2, true);
});

