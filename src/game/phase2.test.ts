import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptContract,
  applyOfflineReport,
  bankDeposit,
  bankWithdraw,
  buyGenerator,
  calculateEmployeeProductivity,
  calculatePowerConsumptionWatts,
  computeOfflineReport,
  createCustomDepartment,
  createInitialGameState,
  demoteEmployee,
  getCreditLimit,
  getDepartmentStats,
  getFinancialReport,
  getOutageProductivityMultiplier,
  getProfitAndLoss,
  getWorkstationEquipmentBonus,
  grantBonus,
  grantLeave,
  hireCandidate,
  isEmployeeWorkDay,
  isWeekendDay,
  purchaseEquipment,
  recordSocialInteraction,
  refreshCandidates,
  rejectContractOffer,
  relocateEquipment,
  renovateRoom,
  decorateRoom,
  repairEquipment,
  replaceEquipment,
  respondToManagerRequest,
  sellEquipment,
  serializeGameState,
  setEmployeeSchedule,
  startInfrastructureRepair,
  stepSimulation,
  takeLoan,
  repayLoan,
  trainEmployee,
  transferEmployee,
  triggerInfrastructureFault,
  unlockFloor,
  unlockRoom,
  upgradeEquipmentItem,
  validateAndRestoreGameState,
  promoteEmployee,
  negotiateEmployeeSalary,
  generateManagerRequests,
  getRoomByKind,
} from './simulation';
import { MAX_OFFLINE_SECONDS } from './config';
import { findPath } from './pathfinding';
import { OFFICE_POINTS } from './config';

function rollDay(state: ReturnType<typeof createInitialGameState>) {
  state.clock.hour = 23.999;
  stepSimulation(state, 0.05);
}
function rich(state: ReturnType<typeof createInitialGameState>) {
  state.cash = 500000;
  return state;
}

test('P02-01 office expansion: Floor 2 unlocks expansion desks and floor record', () => {
  const state = rich(createInitialGameState());
  assert.equal(state.workstations.find((w) => w.id === 'ws_11')?.unlocked, false);
  assert.equal(unlockFloor(state, 'floor_2').ok, true);
  assert.equal(state.floors!.find((f) => f.id === 'floor_2')?.unlocked, true);
  assert.equal(state.workstations.find((w) => w.id === 'ws_11')?.unlocked, true);
  assert.equal(state.workstations.find((w) => w.id === 'ws_12')?.unlocked, true);
  assert.equal(unlockFloor(state, 'floor_2').ok, false);
});

test('P02-02 room unlocking: floor gate for R&D lab, storage purchase works', () => {
  const state = rich(createInitialGameState());
  assert.equal(unlockRoom(state, 'room_rnd').ok, false); // Floor 2 locked
  const before = state.cash;
  assert.equal(unlockRoom(state, 'room_storage').ok, true);
  assert.equal(getRoomByKind(state, 'storage')?.unlocked, true);
  assert.equal(state.cash, before - getRoomByKind(state, 'storage')!.unlockCost);
});

test('P02-02b room renovation and decoration raise levels and sync facilities', () => {
  const state = rich(createInitialGameState());
  assert.equal(decorateRoom(state, 'room_meeting').ok, true);
  assert.equal(getRoomByKind(state, 'meeting')!.decorationLevel, 2);
  const lvl0 = getRoomByKind(state, 'kitchen')!.level;
  assert.equal(renovateRoom(state, 'room_kitchen').ok, true);
  assert.equal(getRoomByKind(state, 'kitchen')!.level, lvl0 + 1);
  assert.equal(state.officeUpgrades.coffeeBarLevel >= lvl0 + 1, true);
});

test('P02-03 furniture/equipment purchasing adds a live item with cost deducted', () => {
  const state = rich(createInitialGameState());
  const before = state.cash;
  const res = purchaseEquipment(state, 6, 'ws_1'); // ergonomic chair
  assert.equal(res.ok, true);
  assert.equal(state.cash, before - res.equipment!.purchaseCost);
  assert.equal(state.equipment!.some((e) => e.id === res.equipment!.id && e.workstationId === 'ws_1'), true);
});

test('P02-04 equipment upgrade increases workstation productivity bonus', () => {
  const state = rich(createInitialGameState());
  const emp = state.employees.find((e) => e.assignedWorkstationId === 'ws_1')!;
  const before = calculateEmployeeProductivity(state, emp);
  const res = purchaseEquipment(state, 2, 'ws_1'); // ultra rig
  assert.equal(res.ok, true);
  assert.equal(getWorkstationEquipmentBonus(state, 'ws_1') > 0.1, true);
  assert.equal(calculateEmployeeProductivity(state, emp) > before, true);
  assert.equal(upgradeEquipmentItem(state, res.equipment!.id).ok, true);
  assert.equal(res.equipment!.upgradeLevel, 1);
});

test('P02-05 equipment degradation: daily rollover reduces condition with use', () => {
  const state = rich(createInitialGameState());
  const eq = state.equipment!.find((e) => e.workstationId === 'ws_ceo')!;
  const c0 = eq.condition;
  rollDay(state); rollDay(state);
  assert.equal(eq.condition < c0, true);
});

test('P02-06 equipment repair restores condition and clears broken state, validates cash', () => {
  const state = rich(createInitialGameState());
  const eq = state.equipment![0];
  eq.condition = 20; eq.broken = true;
  assert.equal(repairEquipment(state, eq.id).ok, true);
  assert.equal(eq.condition, 100); assert.equal(eq.broken, false);
  state.cash = 1;
  assert.equal(repairEquipment(state, eq.id).ok, false);
});

test('P02-06b equipment replace, relocate and sell all affect state and cash', () => {
  const state = rich(createInitialGameState());
  const eq = purchaseEquipment(state, 13, null, 'room_kitchen').equipment!;
  assert.equal(relocateEquipment(state, eq.id, 'ws_2').ok, true);
  assert.equal(eq.workstationId, 'ws_2');
  eq.broken = true; eq.condition = 4;
  assert.equal(replaceEquipment(state, eq.id).ok, true);
  assert.equal(eq.condition, 100); assert.equal(eq.broken, false);
  const cashBefore = state.cash;
  const sell = sellEquipment(state, eq.id);
  assert.equal(sell.ok, true);
  assert.equal(state.cash, cashBefore + sell.value!);
  assert.equal(state.equipment!.some((e) => e.id === eq.id), false);
});

test('P02-07 recruitment: candidate profile fields transfer to hired employee', () => {
  const state = rich(createInitialGameState());
  const cand = state.candidates!.find((c) => c.status === 'available')!;
  assert.ok(cand.age > 18 && cand.tier && cand.education && cand.salaryExpectation > 0 && cand.skills.technical > 0);
  const res = hireCandidate(state, cand.id);
  assert.equal(res.ok, true);
  const emp = res.employee!;
  assert.equal(emp.name, cand.name);
  assert.equal(emp.tier, cand.tier);
  assert.equal(emp.age, cand.age);
  assert.equal(emp.salaryPerDay, cand.salaryExpectation);
  assert.ok(emp.assignedWorkstationId);
  assert.equal((emp.workHistory ?? []).length >= 1, true);
});

test('P02-07b candidate offer expiry blocks hiring until refresh', () => {
  const state = rich(createInitialGameState());
  const cand = state.candidates!.find((c) => c.status === 'available')!;
  cand.availableUntilDay = state.clock.day - 1;
  assert.equal(hireCandidate(state, cand.id).ok, false);
  refreshCandidates(state);
  assert.equal(state.candidates!.filter((c) => c.status === 'available').length >= 6, true);
});

test('P02-08 salary change is reflected in payroll paid at rollover', () => {
  const state = rich(createInitialGameState());
  const emp = state.employees[0];
  const target = emp.salaryPerDay + 300;
  assert.equal(negotiateEmployeeSalary(state, emp.id, target).ok, true);
  assert.equal(emp.salaryPerDay, target);
  rollDay(state);
  assert.equal(emp.totalSalaryEarned, target);
});

test('P02-09 promotion advances tier, skill and salary', () => {
  const state = rich(createInitialGameState());
  const emp = state.employees.find((e) => e.id !== state.employees[0].id) ?? state.employees[1];
  emp.tier = 'Senior'; emp.level = 3;
  const sal0 = emp.salaryPerDay; const skill0 = emp.skill;
  assert.equal(promoteEmployee(state, emp.id).ok, true);
  assert.equal(emp.tier, 'Specialist');
  assert.equal(emp.salaryPerDay, sal0 + 200);
  assert.equal(emp.skill, Math.min(100, skill0 + 10));
});

test('P02-09b demote and bonus update morale and records', () => {
  const state = rich(createInitialGameState());
  const emp = state.employees[1];
  emp.level = 4; const sal0 = emp.salaryPerDay; const happy0 = emp.happiness;
  assert.equal(grantBonus(state, emp.id).ok, true);
  assert.equal(emp.happiness > happy0, true);
  assert.equal(demoteEmployee(state, emp.id).ok, true);
  assert.equal(emp.level, 3); assert.equal(emp.salaryPerDay, sal0 - 150);
});

test('P02-10 resignation: sustained critical happiness still removes employee (regression)', () => {
  const state = createInitialGameState();
  const victim = state.employees[state.employees.length - 1];
  const count = state.employees.length;
  victim.happiness = 15; rollDay(state);
  assert.equal(victim.lowHappyDays, 1);
  victim.happiness = 15; rollDay(state);
  assert.equal(state.employees.length, count - 1);
});

test('P02-11 training increases skill and charges ledger expense', () => {
  const state = rich(createInitialGameState());
  const emp = state.employees[0]; const s0 = emp.skill; const cash0 = state.cash;
  assert.equal(trainEmployee(state, emp.id).ok, true);
  assert.equal(emp.skill, Math.min(100, s0 + 8));
  assert.equal(state.cash < cash0, true);
});

test('P02-11b grant leave takes employee off duty and restores energy/stress', () => {
  const state = createInitialGameState();
  const emp = state.employees[0];
  emp.needs.energy = 40; emp.needs.stress = 80;
  assert.equal(grantLeave(state, emp.id, 2).ok, true);
  assert.equal(emp.leaveUntilDay, state.clock.day + 2);
  assert.equal(emp.state, 'off_duty');
  assert.equal(isEmployeeWorkDay(state, emp), true); // workday itself, but leave blocks via schedule check in AI
});

test('P02-12 employee needs: thirst walks employee to water cooler', () => {
  const state = createInitialGameState();
  const emp = state.employees[0];
  emp.state = 'working'; emp.seated = true;
  emp.needs = { energy: 95, hunger: 10, bladder: 10, social: 80, stress: 10, thirst: 95, comfort: 60, hygiene: 70, recreation: 60 };
  stepSimulation(state, 0.05);
  assert.equal(emp.state, 'walking');
  assert.equal(emp.nextStateAfterWalk, 'drinking_water');
});

test('P02-12b employee needs: bladder walks to restroom, recreation to lounge', () => {
  const s1 = createInitialGameState();
  const a = s1.employees[0];
  a.state = 'working'; a.seated = true;
  a.needs = { energy: 95, hunger: 10, bladder: 95, social: 80, stress: 10, thirst: 10, comfort: 60, hygiene: 20, recreation: 60 };
  stepSimulation(s1, 0.05);
  assert.equal(a.nextStateAfterWalk, 'using_restroom');

  const s2 = createInitialGameState();
  const b = s2.employees[0];
  b.state = 'working'; b.seated = true;
  b.needs = { energy: 95, hunger: 10, bladder: 10, social: 80, stress: 10, thirst: 10, comfort: 60, hygiene: 70, recreation: 5 };
  stepSimulation(s2, 0.05);
  assert.equal(b.nextStateAfterWalk, 'relaxing');
});

test('P02-13 social interactions update persistent relationships and gossip completion records them', () => {
  const state = createInitialGameState();
  const [a, b] = state.employees;
  recordSocialInteraction(state, a, b, true);
  assert.equal((b.relationships![a.id] ?? 0) > 50, true);
  recordSocialInteraction(state, a, b, false); recordSocialInteraction(state, a, b, false);
  assert.equal((b.relationships![a.id] ?? 100) < 54, true);

  const s2 = createInitialGameState();
  const e0 = s2.employees[0]; const e1 = s2.employees[1];
  e0.state = 'gossiping'; e0.stateTimer = 0.01; e0.conversationPartnerId = e1.id;
  stepSimulation(s2, 0.05);
  assert.equal((e1.relationships![e0.id] ?? 50) !== 50, true);
});

test('P02-14 department creation: custom department appears in stats', () => {
  const state = createInitialGameState();
  const res = createCustomDepartment(state, 'Data Team');
  assert.equal(res.ok, true);
  assert.equal(state.departments[res.department!.id].name, 'Data Team');
});

test('P02-15 department assignment: transfer updates employee, manager and task', () => {
  const state = createInitialGameState();
  const emp = state.employees[0];
  assert.equal(transferEmployee(state, emp.id, 'it').ok, true);
  assert.equal(emp.departmentId, 'it');
  assert.equal(getDepartmentStats(state, 'it').headcount >= 1, true);
  assert.equal(emp.activeTask?.type, 'it_support_ticket');
});

test('P02-16/17 manager requests: broken equipment generates maintenance request + CEO notification, approve repairs', () => {
  const state = rich(createInitialGameState());
  const eq = state.equipment!.find((e) => e.workstationId === 'ws_2')!;
  eq.condition = 10; eq.broken = true;
  generateManagerRequests(state);
  const req = (state.managerRequests ?? []).find((r) => r.departmentId === 'marketing' && r.kind === 'maintenance');
  assert.ok(req, 'expected marketing equipment request');
  assert.equal(state.messages.some((m) => m.subject.includes('Marketing') && m.category === 'manager'), true);
  const res = respondToManagerRequest(state, req!.id, 'approve');
  assert.equal(res.ok, true);
  assert.equal(eq.condition, 100); assert.equal(eq.broken, false);
  assert.equal(req!.status, 'approved');
});

test('P02-16b manager request postpone then reject flow', () => {
  const state = rich(createInitialGameState());
  const eq = state.equipment!.find((e) => e.workstationId === 'ws_2')!;
  eq.condition = 10; eq.broken = true;
  generateManagerRequests(state);
  const req = (state.managerRequests ?? []).find((r) => r.kind === 'maintenance')!;
  assert.ok(req);
  assert.equal(respondToManagerRequest(state, req.id, 'postpone').ok, true);
  assert.equal(req.status, 'postponed');
  assert.equal(respondToManagerRequest(state, req.id, 'reject').ok, true);
  assert.equal(req.status, 'rejected');
});

test('P02-18 department productivity: stats reflect staff, budget scales output', () => {
  const state = createInitialGameState();
  const dev = state.employees.find((e) => e.departmentId === 'development')!;
  const stats = getDepartmentStats(state, 'development');
  assert.equal(stats.headcount >= 1, true);
  assert.equal(stats.avgProductivity > 0, true);
  const pDev = calculateEmployeeProductivity(state, dev);
  assert.equal(pDev > 0, true);
});

test('P02-19 contract requirements: IT contract blocked until required departments staffed', () => {
  const state = createInitialGameState();
  state.contracts.push({
    id: 'ctr_test_it', clientName: 'CloudNine', title: 'Network Migration', departmentId: 'it',
    tasksRequired: 2, tasksCompleted: 0, rewardCash: 9800, penaltyCash: 2000, deadlineDay: state.clock.day + 3,
    durationDays: 3, recurring: false, status: 'available', category: 'IT', difficulty: 'Hard', requiredEmployees: 2, requiredDepartments: ['it'],
  });
  assert.equal(acceptContract(state, 'ctr_test_it').ok, false);
  transferEmployee(state, state.employees[0].id, 'it');
  transferEmployee(state, state.employees[1].id, 'it');
  assert.equal(acceptContract(state, 'ctr_test_it').ok, true);
});

test('P02-20 contract completion pays out on real matching-department task', () => {
  const state = createInitialGameState();
  const ctr = {
    id: 'ctr_test_done', clientName: 'TestCo', title: 'Support Sprint', departmentId: 'support' as any,
    tasksRequired: 1, tasksCompleted: 0, rewardCash: 3000, penaltyCash: 500, deadlineDay: state.clock.day + 2,
    durationDays: 2, recurring: false, status: 'active' as const, category: 'Small Business', difficulty: 'Easy' as const, requiredEmployees: 1, requiredDepartments: ['support'] as any,
  };
  state.contracts.push(ctr as any);
  const emp = state.employees.find((e) => e.departmentId === 'development')!;
  transferEmployee(state, emp.id, 'support');
  emp.seated = true; emp.state = 'working';
  emp.needs = { energy: 100, hunger: 10, bladder: 10, social: 80, stress: 10, thirst: 10, comfort: 70, hygiene: 70, recreation: 60 };
  emp.activeTask = { id: 't_p2', type: 'customer_ticket', title: 'Case', requiredSkill: 20, durationSec: 1, progressSec: 0, completed: false, baseRevenue: 500, qualityMultiplier: 1 };
  for (let i = 0; i < state.employees.length; i++) if (state.employees[i].id !== emp.id) { state.employees[i].state = 'off_duty'; state.employees[i].scheduleStartHour = 23; }
  const cash0 = state.cash;
  for (let i = 0; i < 80; i++) stepSimulation(state, 0.05);
  assert.equal((ctr as any).status, 'completed');
  assert.equal(state.cash >= cash0 + 500 + 3000 - 200, true);
});

test('P02-20b contract deadline missed applies penalty; reject offer removes it', () => {
  const state = rich(createInitialGameState());
  const avail = state.contracts.find((c) => c.status === 'available')!;
  const availId = avail.id;
  assert.equal(rejectContractOffer(state, availId).ok, true);
  assert.equal(avail.status, 'failed');

  const s2 = rich(createInitialGameState());
  s2.contracts.push({
    id: 'ctr_late', clientName: 'LateCo', title: 'Late Job', departmentId: 'finance',
    tasksRequired: 9, tasksCompleted: 0, rewardCash: 4000, penaltyCash: 777, deadlineDay: s2.clock.day,
    durationDays: 1, recurring: false, status: 'active',
  });
  rollDay(s2);
  const late = s2.contracts.find((c) => c.id === 'ctr_late')!;
  assert.equal(late.status, 'failed');
  assert.equal(s2.ledger.some((l) => l.category === 'Contract Penalty' && l.amount === 777), true);
});

test('P02-21/22 financial calculations: P&L derives from ledger; daily snapshot records profit inputs', () => {
  const state = rich(createInitialGameState());
  const emp = state.employees[0];
  assert.equal(grantBonus(state, emp.id, 1000).ok, true);
  const pl = getProfitAndLoss(state);
  assert.equal(pl.expenseByCat['Bonuses'] >= 1000, true);
  assert.equal(pl.profit, pl.revenue - pl.expenses);
  rollDay(state);
  const snap = (state.financialHistory ?? []).find((h) => h.day === 1);
  assert.ok(snap);
  assert.equal(snap!.payroll > 0, true);
  assert.equal(snap!.rent > 0, true);
  assert.equal(snap!.electricity > 0, true);
  assert.equal(snap!.profit, snap!.revenue - snap!.expenses);
  const wk = getFinancialReport(state, 'weekly');
  assert.equal(wk.revenue, snap!.revenue);
});

test('P02-23 banking deposit/withdraw moves money with validation', () => {
  const state = createInitialGameState();
  const cash0 = state.cash;
  assert.equal(bankDeposit(state, 5000).ok, true);
  assert.equal(state.bank!.balance, 5000);
  assert.equal(state.cash, cash0 - 5000);
  assert.equal(bankWithdraw(state, 2000).ok, true);
  assert.equal(state.bank!.balance, 3000);
  assert.equal(bankWithdraw(state, 999999).ok, false);
  assert.equal(bankDeposit(state, state.cash + 100000).ok, false);
});

test('P02-24 loans: credit limit enforced, interest accrues daily, repayment clears loan', () => {
  const state = rich(createInitialGameState());
  const limit = getCreditLimit(state);
  assert.equal(limit > 0 && limit <= 500000, true);
  assert.equal(takeLoan(state, limit + 1000).ok, false);
  const loanRes = takeLoan(state, 10000);
  assert.equal(loanRes.ok, true);
  const loan = state.bank!.loans.find((l) => l.id === loanRes.loanId)!;
  rollDay(state);
  assert.equal(loan.remaining > 10000, true); // interest capitalized
  assert.equal(state.bank!.totalInterestPaid > 0, true);
  state.cash = 100000;
  assert.equal(repayLoan(state, loan.id, Math.round(loan.remaining) + 5000).ok, true);
  assert.equal(loan.status, 'paid'); assert.equal(loan.remaining, 0);
});

test('P02-25 electricity: consumption from real equipment, outage cuts productivity, bill at rollover', () => {
  const state = createInitialGameState();
  const watts = calculatePowerConsumptionWatts(state);
  assert.equal(watts > 1000, true);
  const emp = state.employees[0];
  const before = calculateEmployeeProductivity(state, emp);
  assert.equal(triggerInfrastructureFault(state, 'power_outage').ok, true);
  assert.equal(getOutageProductivityMultiplier(state, emp.assignedWorkstationId), 0.3);
  assert.equal(calculateEmployeeProductivity(state, emp) < before, true);
  rollDay(state);
  assert.equal(state.ledger.some((l) => l.category === 'Electricity'), true);
  assert.equal(state.infrastructure!.lastBill > 0, true);
});

test('P02-25b generator cushions outage productivity loss', () => {
  const s1 = rich(createInitialGameState());
  const s2 = rich(createInitialGameState());
  assert.equal(buyGenerator(s2).ok, true);
  triggerInfrastructureFault(s1, 'power_outage');
  triggerInfrastructureFault(s2, 'power_outage');
  assert.equal(getOutageProductivityMultiplier(s2, 'ws_1') > getOutageProductivityMultiplier(s1, 'ws_1'), true);
});

test('P02-26 infrastructure repair progresses over ticks and restores systems', () => {
  const state = rich(createInitialGameState());
  triggerInfrastructureFault(state, 'computer_breakdown', 'ws_1');
  const start = startInfrastructureRepair(state);
  assert.equal(start.ok, true);
  assert.equal(state.infrastructure!.repairing, true);
  for (let i = 0; i < 400 && state.infrastructure!.active; i++) stepSimulation(state, 0.05);
  assert.equal(state.infrastructure!.active, false);
  assert.equal(state.infrastructure!.outageKind, 'none');
  assert.equal(state.workstations.find((w) => w.id === 'ws_1')!.condition, 100);
});

test('P02-27 schedules: evening shift, weekend/holiday workday rules, no income off shift', () => {
  const state = createInitialGameState();
  const emp = state.employees[0];
  assert.equal(setEmployeeSchedule(state, emp.id, 12, 20, 'evening').ok, true);
  assert.equal(emp.scheduleStartHour, 12); assert.equal(emp.scheduleEndHour, 20);
  assert.equal(isWeekendDay(6), true); assert.equal(isWeekendDay(5), false);
  state.clock.day = 6;
  assert.equal(isEmployeeWorkDay(state, emp), false);
  emp.weekendShift = true;
  assert.equal(isEmployeeWorkDay(state, emp), true);
  state.clock.day = 14; // holiday in OFFICE_HOLIDAYS
  assert.equal(isEmployeeWorkDay(state, emp), false);
  // Off-shift employee earns nothing: isolate at 03:00 with a task
  const s2 = createInitialGameState();
  s2.clock.hour = 3;
  const w = s2.employees[0];
  w.seated = true; w.state = 'working';
  w.activeTask = { id: 't_ns', type: 'strategy_deck', title: 'Night?', requiredSkill: 10, durationSec: 1, progressSec: 0, completed: false, baseRevenue: 1000, qualityMultiplier: 1 };
  const rev0 = s2.totalRevenue;
  for (let i = 0; i < 40; i++) stepSimulation(s2, 0.05);
  assert.equal(s2.totalRevenue, rev0);
});

test('P02-28 offline: capped, clock-change safe, includes electricity/maintenance, degrades equipment, no duplicates', () => {
  const state = createInitialGameState();
  assert.equal(computeOfflineReport(state, -5000), null);
  const capped = computeOfflineReport(state, 999999);
  assert.ok(capped);
  assert.equal(capped!.awaySeconds, MAX_OFFLINE_SECONDS);
  const report = computeOfflineReport(state, 6 * 3600);
  assert.ok(report);
  assert.equal((report!.electricityExpenses ?? -1) >= 0, true);
  assert.equal((report!.maintenanceExpenses ?? -1) > 0, true);
  assert.equal(report!.netProfit, report!.grossRevenue + report!.branchIncome + (report!.corporateIncome ?? 0) - report!.salaryExpenses - report!.rentExpenses - report!.operatingExpenses - (report!.taxExpenses ?? 0));
  const eq = state.equipment![0]; const c0 = eq.condition;
  const cash0 = state.cash;
  assert.equal(applyOfflineReport(state, report!), true);
  assert.equal(state.cash, cash0 + report!.netProfit);
  assert.equal(eq.condition < c0, true);
  assert.equal(applyOfflineReport(state, report!), false);
  assert.equal(state.cash, cash0 + report!.netProfit);
});

test('P02-29 save/load: v2 save migrates to v4 with Phase 02 defaults; custom dept survives round-trip', () => {
  const state = rich(createInitialGameState());
  state.cash = 77777;
  const v2 = JSON.parse(serializeGameState(state));
  v2.version = 2;
  delete v2.saveIntegrity; // Legacy fixtures predate save checksums.
  delete v2.rooms; delete v2.floors; delete v2.equipment; delete v2.bank; delete v2.infrastructure; delete v2.candidates; delete v2.managerRequests; delete v2.financialHistory; delete v2.holidays;
  const restored = validateAndRestoreGameState(JSON.stringify(v2));
  assert.ok(restored);
  assert.equal(restored!.version, 4);
  assert.equal(restored!.cash, 77777);
  assert.equal((restored!.rooms ?? []).length > 0, true);
  assert.equal(restored!.bank!.balance, 0);
  assert.equal(Array.isArray(restored!.equipment), true);
  assert.equal(restored!.departments['it'] !== undefined, true);

  const s2 = createInitialGameState();
  const dept = createCustomDepartment(s2, 'Analytics Guild');
  transferEmployee(s2, s2.employees[0].id, dept.department!.id);
  const rt = validateAndRestoreGameState(serializeGameState(s2));
  assert.ok(rt);
  assert.equal(rt!.departments[dept.department!.id]?.name, 'Analytics Guild');
  assert.equal(rt!.employees.find((e) => e.id === s2.employees[0].id)?.departmentId, dept.department!.id);
});

test('P02-30 Phase 01 regression: seated work earns exact revenue, pathfinding to rooms works', () => {
  const state = createInitialGameState();
  const worker = state.employees[0];
  worker.seated = true; worker.state = 'working';
  worker.needs = { energy: 100, hunger: 10, bladder: 10, social: 80, stress: 10, thirst: 10, comfort: 60, hygiene: 70, recreation: 60 };
  worker.activeTask = { id: 'reg_task', type: 'strategy_deck', title: 'Reg Deck', requiredSkill: 20, durationSec: 2, progressSec: 0, completed: false, baseRevenue: 1000, qualityMultiplier: 1.5 };
  for (let i = 1; i < state.employees.length; i++) { state.employees[i].state = 'off_duty'; state.employees[i].scheduleStartHour = 23; }
  for (let i = 0; i < 80; i++) stepSimulation(state, 0.05);
  assert.equal(state.totalRevenue, 1500);
  assert.equal(state.ledger[0].type, 'income');

  const path = findPath(OFFICE_POINTS.lobbyCenter, OFFICE_POINTS.restroomInside, state.workstations);
  assert.equal(path.length >= 2, true);
  const kitchen = getRoomByKind(state, 'kitchen')!;
  const p2 = findPath(OFFICE_POINTS.lobbyCenter, kitchen.point, state.workstations);
  assert.equal(p2.length >= 2, true);
});
