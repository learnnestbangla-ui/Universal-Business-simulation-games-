import {
  BASE_DAILY_OFFICE_RENT,
  CHARACTER_APPEARANCES,
  CONTRACT_POOL,
  DAILY_REWARDS,
  ELEVATOR_POINT,
  FLOOR_EXPANSION_COST,
  floorHeightFor,
  floorIndexFor,
  HIRE_CANDIDATE_POOL,
  HIRE_COST,
  INITIAL_ACHIEVEMENTS,
  INITIAL_CITY_PROPERTIES,
  INITIAL_DEPARTMENTS,
  INITIAL_INVESTORS,
  INITIAL_MISSIONS,
  INITIAL_STAFF_SEED,
  INITIAL_WORKSTATIONS,
  LUCKY_SPIN_SLICES,
  MAINTENANCE_PER_HOUR,
  MAX_OFFLINE_SECONDS,
  MAX_UPGRADE_LEVEL,
  OFFICE_POINTS,
  PROMOTE_COST,
  SAVE_STORAGE_KEY,
  SAVE_BACKUP_KEY,
  SAVE_LEGACY_BACKUP_KEY,
  SAVE_RECOVERY_KEY,
  SAVE_CORRUPTED_KEY,
  SAVE_VERSION,
  SIM_SECONDS_PER_HOUR,
  SPIN_DIAMOND_COST,
  TASK_TEMPLATES,
  TRAIN_COST,
  BONUS_AMOUNT,
  ELECTRICITY_RATE_PER_KWH,
  EQUIPMENT_CATALOG,
  GENERATOR_COST,
  INITIAL_FLOORS,
  INITIAL_ROOMS,
  LOAN_DAILY_RATE,
  OFFICE_HOLIDAYS,
  getBranchUpgradeCost,
  getChairUpgradeCost,
  getComputerUpgradeCost,
  getDeskUpgradeCost,
  getOfficeUpgradeCost,
} from './config';
import { findPath } from './pathfinding';
import { createSaveIntegrity, verifySaveIntegrity } from './saveCodec';
import { creditCash, debitCash, inferFinancialClass } from './economy';
import {
  advanceCorporateMarket,
  ensureCorporate,
  getCorporateDailyProjection,
  getCorporateMarketMultiplier,
  settleCorporateDay,
} from './corporate';
import type {
  ActiveGameEvent,
  BankAccount,
  BusinessContract,
  CandidateProfile,
  EmployeeTier,
  EquipmentItem,
  FinancialSnapshot,
  InfrastructureState,
  ManagerRequest,
  OfficeFloor,
  OfficeRoom,
  OutageKind,
  ShiftPattern,
  CityProperty,
  DepartmentId,
  Employee,
  EmployeeBubble,
  EmployeeRequest,
  GameEventKind,
  GameState,
  OfficeUpgrades,
  OfflineReport,
  SpinSlice,
  Vec2,
  WorkTask,
  Workstation,
} from './types';

import {
  addLedger,
  clamp,
  formatClockTime,
  formatCompactMoney,
  formatMoney,
  nextId,
  pushMessage,
} from './core';
import {
  ensurePhase3,
  getExecutiveFinanceMultiplier,
  getPhase3ProductivityMultiplier,
  getPhase3RevenueMultiplier,
  isEmployeeInMeeting,
  noteSocialInteraction,
  phase3Offline,
  recordLegacyInvestorStake,
  rolloverPhase3,
  stepPhase3,
} from './phase3';

let saveSequence = 0;
function createSaveId(): string {
  saveSequence += 1;
  return `save_${Date.now().toString(36)}_${saveSequence.toString(36)}`;
}

export { formatClockTime, formatMoney, formatCompactMoney, addLedger, pushMessage, nextId } from './core';

export function getActiveEventMultipliers(state: GameState): { revenueMul: number; productivityMul: number; outageActive: boolean } {
  let revenueMul = 1;
  let productivityMul = 1;
  let outageActive = false;
  for (const ev of state.activeEvents) {
    if (ev.resolved) continue;
    let rev = ev.revenueMultiplier;
    let prod = ev.productivityMultiplier;
    // Security level softens negative market dips; power level softens outages
    if (rev < 1 && state.officeUpgrades.securityLevel > 1) {
      rev = Math.min(1, rev + (state.officeUpgrades.securityLevel - 1) * 0.04);
    }
    if (ev.kind === 'server_outage') {
      outageActive = true;
      if (state.officeUpgrades.powerLevel > 1) {
        prod = Math.min(1, prod + (state.officeUpgrades.powerLevel - 1) * 0.05);
      }
    }
    revenueMul *= rev;
    productivityMul *= prod;
  }
  return {
    revenueMul: Number(clamp(revenueMul, 0.5, 2.2).toFixed(2)),
    productivityMul: Number(clamp(productivityMul, 0.5, 2.2).toFixed(2)),
    outageActive,
  };
}

/** Combined market effect from the Phase 03 enterprise market and Phase 04 portfolio index. */
export function getOperatingRevenueMultiplier(state: GameState): number {
  return getPhase3RevenueMultiplier(state) * getCorporateMarketMultiplier(state);
}

export function getBranchDailyIncome(prop: CityProperty, marketMultiplier = 1): number {
  if (!prop.owned || prop.isHeadquarters) return 0;
  const levelMul = 1 + (prop.branchLevel - 1) * 0.35;
  const mgrMul = prop.managerAssigned ? 1.15 : 1;
  return Math.round(prop.baseIncomePerDay * levelMul * mgrMul * marketMultiplier);
}

export function getBranchDailyExpense(prop: CityProperty): number {
  if (!prop.owned || prop.isHeadquarters) return 0;
  const levelMul = 1 + (prop.branchLevel - 1) * 0.22;
  const mgrFee = prop.managerAssigned ? 450 : 0;
  return Math.round(prop.dailyExpense * levelMul + mgrFee);
}

export function createTaskForEmployee(state: GameState, emp: Employee): WorkTask {
  const deptTemplates = TASK_TEMPLATES.filter((t) => t.departmentId === emp.departmentId);
  const tpl = deptTemplates[0] ?? TASK_TEMPLATES[0];
  const ws = state.workstations.find((w) => w.id === emp.assignedWorkstationId);
  const pcBonus = ws ? (ws.computerLevel - 1) * 0.22 : 0;
  const deskBonus = ws ? (ws.deskLevel - 1) * 0.1 : 0;
  const skillFactor = 0.75 + emp.skill / 100;
  const qualityMultiplier = Number((skillFactor + pcBonus + deskBonus).toFixed(2));
  return {
    id: nextId(state, 'task'),
    type: tpl.type,
    title: tpl.title,
    requiredSkill: tpl.requiredSkill,
    durationSec: tpl.durationSec,
    progressSec: 0,
    completed: false,
    baseRevenue: tpl.baseRevenue,
    qualityMultiplier,
    departmentId: emp.departmentId,
  };
}

export function calculateEmployeeProductivity(state: GameState, emp: Employee): number {
  const phase3ProdMul = getPhase3ProductivityMultiplier(state);
  const ws = state.workstations.find((w) => w.id === emp.assignedWorkstationId);
  const dept = state.departments[emp.departmentId];
  const skillMul = 0.65 + emp.skill / 110;
  const equipMul = ws
    ? 1 + (ws.computerLevel - 1) * 0.18 + (ws.deskLevel - 1) * 0.08 + (ws.chairLevel - 1) * 0.06
    : 0.7;
  const energyMul = 0.45 + (emp.needs.energy / 100) * 0.65;
  const happyMul = 0.55 + (emp.happiness / 100) * 0.55;
  const deptBudgetMul = 0.7 + ((dept?.budgetPct ?? 100) / 100) * 0.3; // 50% -> 0.85x, 100% -> 1.0x, 150% -> 1.15x
  const deptMul = (1 + (dept?.efficiencyBonus ?? 0)) * deptBudgetMul;
  const officeMul =
    1 +
    (state.officeUpgrades.decorLevel - 1) * 0.05 +
    (state.officeUpgrades.lightingLevel - 1) * 0.04 +
    (state.officeUpgrades.powerLevel - 1) * 0.04 +
    (state.officeUpgrades.meetingRoomLevel - 1) * 0.03;
  const { productivityMul } = getActiveEventMultipliers(state);
  const equipBonus = getWorkstationEquipmentBonus(state, ws?.id ?? emp.assignedWorkstationId);
  const roomBonus = getRoomProductivityBonus(state, emp.departmentId);
  const motivationMul = 0.85 + ((emp.motivation ?? 70) / 100) * 0.3;
  const outageMul = getOutageProductivityMultiplier(state, ws?.id ?? emp.assignedWorkstationId);
  return Math.round(
    clamp(
      skillMul * equipMul * energyMul * happyMul * deptMul * officeMul * productivityMul * motivationMul * outageMul * phase3ProdMul * (1 + equipBonus + roomBonus) * 100,
      5,
      360
    )
  );
}


// ---------- Phase 02 helpers (rooms, equipment, infrastructure, profiles) ----------
export function getRoomByKind(state: GameState, kind: OfficeRoom['kind']): OfficeRoom | undefined {
  return (state.rooms ?? []).find((r) => r.kind === kind);
}
export function isRoomUnlocked(state: GameState, kind: OfficeRoom['kind']): boolean {
  return Boolean(getRoomByKind(state, kind)?.unlocked);
}
export function getRoomProductivityBonus(state: GameState, departmentId?: string): number {
  let bonus = 0;
  const meeting = getRoomByKind(state, 'meeting');
  if (meeting?.unlocked) bonus += (meeting.level - 1) * 0.02 + meeting.decorationLevel * 0.005;
  const rnd = getRoomByKind(state, 'rnd');
  if (rnd?.unlocked && departmentId === 'rnd') bonus += 0.08 + (rnd.level - 1) * 0.03;
  const server = getRoomByKind(state, 'server');
  if (server?.unlocked && (departmentId === 'it' || departmentId === 'development')) bonus += (server.level - 1) * 0.02;
  const exec = getRoomByKind(state, 'executive');
  if (exec?.unlocked && departmentId === 'management') bonus += 0.02 + (exec.level - 1) * 0.02;
  return bonus;
}
export function getWorkstationEquipmentBonus(state: GameState, workstationId: string | null | undefined): number {
  if (!workstationId) return 0;
  let bonus = 0;
  for (const eq of state.equipment ?? []) {
    if (eq.workstationId !== workstationId || eq.broken) continue;
    const condMul = eq.condition / 100;
    bonus += (eq.productivityBonus + eq.upgradeLevel * 0.02) * condMul;
  }
  return Math.min(0.45, bonus);
}
export function getWorkstationComfortBonus(state: GameState, workstationId: string | null | undefined): number {
  if (!workstationId) return 0;
  let bonus = 0;
  for (const eq of state.equipment ?? []) {
    if (eq.workstationId !== workstationId || eq.broken) continue;
    bonus += eq.comfortBonus * (eq.condition / 100);
  }
  return Math.min(0.5, bonus);
}
export function calculatePowerConsumptionWatts(state: GameState): number {
  let watts = 0;
  // Server room base load scales with its level
  const serverLevel = getRoomByKind(state, 'server')?.level ?? 1;
  watts += 300 * serverLevel;
  for (const ws of state.workstations) {
    if (!ws.unlocked) continue;
    watts += ws.computerLevel * 140 + ws.deskLevel * 15;
  }
  for (const eq of state.equipment ?? []) {
    if (!eq.broken) watts += eq.energyWatts;
  }
  if ((state.infrastructure?.generatorOwned)) watts += 0; // generator capability is not a load
  return Math.round(watts);
}
export function getOutageProductivityMultiplier(state: GameState, workstationId?: string | null): number {
  const infra = state.infrastructure;
  if (!infra?.active) return 1;
  const gen = infra.generatorOwned ? 0.55 : 1;
  if (infra.outageKind === 'computer_breakdown') {
    return workstationId && infra.workstationId === workstationId ? 0.25 * gen + (infra.generatorOwned ? 0.35 : 0) : 1;
  }
  if (infra.outageKind === 'server_failure' || infra.outageKind === 'network_failure') return 0.55 * gen + (infra.generatorOwned ? 0.3 : 0);
  return 0.3 * gen + (infra.generatorOwned ? 0.3 : 0); // full power outage: PCs stop
}
export function isHolidayDay(state: GameState): boolean {
  return (state.holidays ?? []).includes(state.clock.day);
}
export function isWeekendDay(day: number): boolean {
  const dow = ((Math.floor(day) - 1) % 7 + 7) % 7; // Day1 = Monday
  return dow >= 5;
}
export function isEmployeeWorkDay(state: GameState, emp: Employee): boolean {
  if (isHolidayDay(state)) return false;
  if (isWeekendDay(state.clock.day)) return Boolean(emp.weekendShift || emp.shiftPattern === 'weekend');
  return true;
}
export function defaultBank(): BankAccount { return { balance: 0, loans: [], totalInterestPaid: 0 }; }
export function defaultInfrastructure(): InfrastructureState {
  return { outageKind: 'none', active: false, workstationId: null, startedDay: 0, repairProgress: 0, repairing: false, repairCost: 0, generatorOwned: false, lastConsumptionKwh: 0, lastBill: 0 };
}
export function makeEquipment(state: GameState, tplIdx: number, workstationId: string | null, roomId: string | null = null): EquipmentItem {
  const tpl = EQUIPMENT_CATALOG[Math.max(0, tplIdx % EQUIPMENT_CATALOG.length)];
  return { id: nextId(state, 'eq'), name: tpl.name, category: tpl.category, workstationId, roomId, quality: tpl.quality, condition: 100, upgradeLevel: 0, energyWatts: tpl.energyWatts, productivityBonus: tpl.productivityBonus, comfortBonus: tpl.comfortBonus, purchaseCost: tpl.purchaseCost, maintenancePerDay: tpl.maintenancePerDay, broken: false };
}
export function seedInitialEquipment(state: GameState) {
  // One modest item per starting desk so bonuses exist but stay small (regression-safe).
  const map: Record<string, number> = { ws_1: 0, ws_2: 3, ws_3: 0, ws_4: 0, ws_5: 3, ws_6: 0, ws_7: 1, ws_8: 0, ws_ceo: 4 };
  for (const [wsId, idx] of Object.entries(map)) state.equipment!.push(makeEquipment(state, idx, wsId));
  state.equipment!.push(makeEquipment(state, 8, null, 'room_server')); // network rack
  state.equipment!.push(makeEquipment(state, 10, null, 'room_kitchen')); // espresso machine (kitchen)
  state.equipment!.push(makeEquipment(state, 13, null, 'room_kitchen')); // water dispenser
}
export function normalizeEmployeeProfile(emp: Employee, seed = 0) {
  emp.age = emp.age ?? 24 + ((seed * 7 + emp.name.length * 3) % 28);
  emp.education = emp.education ?? ['BSc Computer Science','MBA Business','BBA Marketing','BEng Engineering','BA Psychology','Certified Professional'][seed % 6];
  emp.personality = emp.personality ?? ['Analytical','Creative','Collaborative','Driven','Calm','Ambitious'][seed % 6];
  emp.tier = emp.tier ?? (emp.isManager ? 'Department Manager' : seed % 5 === 0 ? 'Senior' : 'Regular');
  emp.skills = emp.skills ?? { technical: emp.skill, communication: Math.max(20, emp.skill - 8), leadership: emp.isManager ? emp.skill : Math.max(10, emp.skill - 25), creativity: Math.max(20, emp.skill - 5) };
  emp.motivation = emp.motivation ?? clamp(Math.round(emp.happiness * 0.7 + emp.skill * 0.3), 10, 100);
  emp.careerSatisfaction = emp.careerSatisfaction ?? clamp(Math.round(emp.happiness), 10, 100);
  emp.workEthic = emp.workEthic ?? clamp(55 + (seed % 4) * 10, 30, 98);
  emp.potential = emp.potential ?? clamp(60 + (seed % 5) * 7, 30, 100);
  emp.experienceYears = emp.experienceYears ?? Math.max(1, Math.round((emp.skill - 30) / 8) + (emp.isManager ? 3 : 0));
  emp.managerId = emp.managerId ?? null;
  emp.relationships = emp.relationships ?? {};
  emp.workHistory = emp.workHistory ?? [`Joined as ${emp.position}`];
  emp.floorId = emp.floorId ?? 'floor_1';
  emp.targetFloorId = emp.targetFloorId ?? null;
  emp.elevatorFromFloorId = emp.elevatorFromFloorId ?? null;
  emp.elevatorToFloorId = emp.elevatorToFloorId ?? null;
  emp.rideProgress = emp.rideProgress ?? 0;
  emp.pendingDestPos = emp.pendingDestPos ?? null;
  emp.pendingAfterState = emp.pendingAfterState ?? null;
  emp.shiftPattern = emp.shiftPattern ?? 'standard';
  emp.weekendShift = emp.weekendShift ?? false;
  emp.overtimeApproved = emp.overtimeApproved ?? false;
  emp.leaveUntilDay = emp.leaveUntilDay ?? 0;
  emp.totalSalaryEarned = emp.totalSalaryEarned ?? 0;
  emp.needs.thirst = emp.needs.thirst ?? 25;
  emp.needs.comfort = emp.needs.comfort ?? 60;
  emp.needs.hygiene = emp.needs.hygiene ?? 70;
  emp.needs.recreation = emp.needs.recreation ?? 60;
}
let _phase2TickGuard = 0;
export function ensurePhase2Light(state: GameState) {
  // Cheap guard called from AI every tick: full ensure only when a field is missing.
  if (!state.rooms || !state.equipment || !state.bank || !state.infrastructure || !state.candidates || !state.corporate || !state.tutorial || !state.dailyTotals) ensurePhase2(state);
  _phase2TickGuard++;
}
export function advanceTutorial(state: GameState, step: number): void {
  if (!state.tutorial || !state.settings.tutorialEnabled) return;
  const totalSteps = 4;
  const next = Math.max(0, Math.min(totalSteps, Math.floor(step)));
  state.tutorial.step = next;
  state.tutorial.completed = next >= totalSteps;
  state.tutorial.active = !state.tutorial.completed;
  state.tutorial.dismissed = state.tutorial.completed;
  if (next > 0 && !state.tutorial.completedSteps.includes(String(next - 1))) state.tutorial.completedSteps.push(String(next - 1));
  state.tutorial.updatedAtDay = state.clock.day;
}

export function dismissTutorial(state: GameState): void {
  if (!state.tutorial) return;
  state.tutorial.active = false;
  state.tutorial.dismissed = true;
  state.tutorial.updatedAtDay = state.clock.day;
}

export function ensurePhase2(state: GameState): GameState {
  if (!state.rooms || state.rooms.length === 0) state.rooms = JSON.parse(JSON.stringify(INITIAL_ROOMS)) as OfficeRoom[];
  if (!state.floors || state.floors.length === 0) state.floors = JSON.parse(JSON.stringify(INITIAL_FLOORS)) as OfficeFloor[];
  if (state.floorExpanded) { const f = state.floors.find((x) => x.id === 'floor_2'); if (f) f.unlocked = true; }
  if (!state.equipment) state.equipment = [];
  if (!state.candidates || state.candidates.length === 0) state.candidates = seedCandidates(state);
  if (!state.managerRequests) state.managerRequests = [];
  if (!state.bank) state.bank = defaultBank();
  if (!state.infrastructure) state.infrastructure = defaultInfrastructure();
  if (!state.financialHistory) state.financialHistory = [];
  if (!state.holidays) state.holidays = [...OFFICE_HOLIDAYS];
  if (state.customDepartmentCounter === undefined) state.customDepartmentCounter = 0;
  // Ensure new departments exist on migrated saves
  const extra: Record<string, any> = {
    it: { id: 'it', name: 'IT & Infrastructure', color: '#0ea5e9', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.09, budgetPct: 100, kind: 'it', description: 'Servers, networks and staff devices.' },
    rnd: { id: 'rnd', name: 'Research & Development', color: '#8b5cf6', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.07, budgetPct: 100, kind: 'rnd', description: 'Product research and innovation sprints.' },
    support: { id: 'support', name: 'Customer Support', color: '#14b8a6', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.06, budgetPct: 100, kind: 'support', description: 'Client care, tickets and retention.' },
  };
  for (const [id, def] of Object.entries(extra)) if (!(state.departments as any)[id]) (state.departments as any)[id] = { ...def };
  // Ensure floor-2 workstations exist on migrated saves
  for (const def of INITIAL_WORKSTATIONS) {
    if (!state.workstations.some((w) => w.id === def.id)) state.workstations.push({ ...def, deskPos: { ...def.deskPos }, chairPos: { ...def.chairPos }, standPos: { ...def.standPos } });
  }
  for (const ws of state.workstations) ws.floorId = ws.floorId ?? 'floor_1';
  for (const emp of state.employees) {
    const ws = state.workstations.find((w) => w.id === emp.assignedWorkstationId);
    if (ws && !emp.floorId) emp.floorId = ws.floorId ?? 'floor_1';
    if (!emp.floorId) emp.floorId = ws?.floorId ?? 'floor_1';
  }
  if (!state.viewFloorId || !state.floors.some((f) => f.id === state.viewFloorId && f.unlocked)) state.viewFloorId = 'floor_1';
  state.employees.forEach((e, i) => normalizeEmployeeProfile(e, i));
  ensureCorporate(state);
  if (!state.tutorial) {
    state.tutorial = { active: true, completed: false, step: 0, completedSteps: [], dismissed: false, updatedAtDay: state.clock.day };
  }
  if (!state.dailyTotals) state.dailyTotals = {};
  return state;
}
const CANDIDATE_NAMES = ['Aisha Rahman','Felix Grant','Nadia Islam','Marco Rossi','Priya Sharma','Jonas Weber','Lena Fischer','Omar Farouk','Grace Liu','Hassan Ali','Emma Novak','Diego Fuentes','Yuki Tanaka','Sara Lindqvist','Arif Chowdhury','Mia Thompson'];
const CANDIDATE_ROLES: Record<string, string[]> = {
  development: ['Frontend Developer','Backend Engineer','QA Engineer','Full-stack Developer'],
  marketing: ['Growth Marketer','Brand Designer','Content Strategist'],
  finance: ['Accountant','Budget Analyst','Finance Associate'],
  sales: ['Account Executive','Sales Associate','Business Developer'],
  hr: ['HR Coordinator','Talent Specialist','People Partner'],
  operations: ['Ops Coordinator','Logistics Analyst','Process Specialist'],
  it: ['IT Support Engineer','Network Administrator','Systems Engineer'],
  rnd: ['Research Scientist','Product Researcher','Innovation Fellow'],
  support: ['Support Specialist','Customer Success Rep','Helpdesk Agent'],
  management: ['Operations Manager','Team Lead','Executive Assistant'],
};
export function seedCandidates(state: GameState): CandidateProfile[] {
  const tiers: Array<{ tier: EmployeeTier; skill: [number, number]; salary: [number, number]; hire: number; exp: [number, number] }> = [
    { tier: 'Junior', skill: [28, 45], salary: [520, 700], hire: 1800, exp: [0, 2] },
    { tier: 'Regular', skill: [46, 62], salary: [720, 980], hire: 3200, exp: [2, 5] },
    { tier: 'Senior', skill: [63, 78], salary: [1000, 1350], hire: 4800, exp: [5, 9] },
    { tier: 'Specialist', skill: [68, 85], salary: [1150, 1550], hire: 5600, exp: [6, 11] },
    { tier: 'Team Leader', skill: [70, 84], salary: [1250, 1650], hire: 6200, exp: [7, 12] },
    { tier: 'Department Manager', skill: [76, 90], salary: [1500, 2000], hire: 8000, exp: [9, 15] },
    { tier: 'Executive', skill: [85, 98], salary: [2000, 2800], hire: 12000, exp: [12, 20] },
  ];
  const deptIds = ['development','marketing','finance','sales','hr','operations','it','rnd','support','management'];
  const out: CandidateProfile[] = [];
  for (let i = 0; i < 8; i++) {
    const t = tiers[(state.nextIdCounter + i) % tiers.length];
    const deptId = deptIds[(state.nextIdCounter + i) % deptIds.length];
    const roles = CANDIDATE_ROLES[deptId] ?? ['Specialist'];
    const role = roles[(state.nextIdCounter + i) % roles.length];
    const rnd = (n: number) => ((state.nextIdCounter * 31 + i * 97 + n * 13) % 100) / 100;
    const skill = Math.round(t.skill[0] + rnd(1) * (t.skill[1] - t.skill[0]));
    const salary = Math.round(t.salary[0] + rnd(2) * (t.salary[1] - t.salary[0]));
    out.push({
      id: nextId(state, 'cand'), name: CANDIDATE_NAMES[(state.nextIdCounter + i * 3) % CANDIDATE_NAMES.length],
      age: Math.round(21 + rnd(3) * 24), role, departmentId: deptId, tier: t.tier,
      experienceYears: Math.round(t.exp[0] + rnd(4) * (t.exp[1] - t.exp[0])),
      skill, skills: { technical: skill, communication: clamp(skill - 6 + Math.round(rnd(5) * 14), 10, 99), leadership: clamp(Math.round(skill * (t.tier === 'Department Manager' || t.tier === 'Executive' || t.tier === 'Team Leader' ? 0.9 : 0.4)), 5, 99), creativity: clamp(skill - 3 + Math.round(rnd(6) * 10), 10, 99) },
      education: ['BSc','MSc','MBA','BBA','BEng','Professional Certificate'][(state.nextIdCounter + i) % 6] + [' Computer Science',' Business',' Engineering',' Marketing',' Data Science',' Design'][(state.nextIdCounter + i) % 6],
      salaryExpectation: salary, hireCost: t.hire, personality: ['Analytical','Creative','Collaborative','Driven','Calm','Ambitious','Pragmatic'][(state.nextIdCounter + i) % 7],
      potential: clamp(Math.round(55 + rnd(7) * 45), 30, 100), happiness: clamp(Math.round(65 + rnd(8) * 30), 40, 99), workEthic: clamp(Math.round(50 + rnd(9) * 48), 30, 99),
      appearance: { ...CHARACTER_APPEARANCES[(state.nextIdCounter + i) % CHARACTER_APPEARANCES.length] },
      availableUntilDay: state.clock.day + 3, status: 'available',
      strengths: [role + ' expertise', 'work ethic ' + clamp(Math.round(50 + rnd(9) * 48), 30, 99) + '/100'],
      weaknesses: [skill < 55 ? 'Limited experience' : 'Premium salary expectation', 'New to our culture'],
    });
  }
  return out;
}
export function refreshCandidates(state: GameState) {
  state.candidates = seedCandidates(state);
  for (const c of state.candidates) c.availableUntilDay = state.clock.day + 3;
}
export function recordSocialInteraction(state: GameState, a: Employee, b: Employee, positive: boolean) {
  noteSocialInteraction(state, { id: a.id, name: a.name, skill: a.skill }, { id: b.id, name: b.name, skill: b.skill }, positive);
  a.relationships = a.relationships ?? {}; b.relationships = b.relationships ?? {};
  const delta = positive ? 4 : -5;
  a.relationships[b.id] = clamp((a.relationships[b.id] ?? 50) + delta, 0, 100);
  b.relationships[a.id] = clamp((b.relationships[a.id] ?? 50) + delta, 0, 100);
  if (positive) { a.happiness = clamp(a.happiness + 3, 0, 100); b.happiness = clamp(b.happiness + 3, 0, 100); }
  else { a.happiness = clamp(a.happiness - 4, 0, 100); b.happiness = clamp(b.happiness - 4, 0, 100); }
}

export function calculateTotalAssets(state: GameState): number {
  const equipValue = state.workstations
    .filter((w) => w.unlocked)
    .reduce((acc, ws) => acc + ws.computerLevel * 3200 + ws.deskLevel * 2000 + ws.chairLevel * 1400, 0);
  const upgradeSum =
    state.officeUpgrades.decorLevel +
    state.officeUpgrades.coffeeBarLevel +
    state.officeUpgrades.restroomLevel +
    state.officeUpgrades.loungeLevel +
    state.officeUpgrades.lightingLevel +
    state.officeUpgrades.powerLevel +
    state.officeUpgrades.securityLevel +
    state.officeUpgrades.meetingRoomLevel;
  const propertyValue = state.cityProperties
    .filter((p) => p.owned && !p.isHeadquarters)
    .reduce((acc, p) => acc + Math.round(p.purchaseCost * (1 + (p.branchLevel - 1) * 0.45)), 0);
  const floorBonus = state.floorExpanded ? FLOOR_EXPANSION_COST : 0;
  const equipmentValue = (state.equipment ?? []).reduce((acc, eq) => acc + Math.round(eq.purchaseCost * (eq.condition / 100) * (1 + eq.upgradeLevel * 0.3)), 0);
  const roomValue = (state.rooms ?? []).filter((r) => r.unlocked).reduce((acc, r) => acc + r.unlockCost + r.level * 4000 + r.decorationLevel * 1500, 0);
  const bankCash = state.bank?.balance ?? 0;
  return Math.round(Math.max(0, state.cash) + bankCash + equipValue + roomValue + upgradeSum * 3400 + propertyValue + floorBonus);
}

export function calculateOfficeValuation(state: GameState): number {
  const assets = calculateTotalAssets(state);
  const staffValue = state.employees.reduce((acc, e) => acc + e.skill * 140 + e.level * 1200, 0);
  const branchBonus = state.cityProperties
    .filter((p) => p.owned && !p.isHeadquarters)
    .reduce((acc, p) => acc + getBranchDailyIncome(p, getOperatingRevenueMultiplier(state)) * 3, 0);
  return Math.max(
    10000,
    Math.round(assets + staffValue + branchBonus + state.totalRevenue * 0.55 + state.investorCapital * 0.25 - state.liabilities - (state.bank?.loans ?? []).reduce((a,l)=>a+(l.status==='active'?l.remaining:0),0))
  );
}

export function calculateDailyDepartmentBudgetCost(state: GameState): number {
  let extra = 0;
  for (const dept of Object.values(state.departments)) {
    const delta = dept.budgetPct - 100;
    if (delta > 0) {
      extra += Math.round(delta * 16); // e.g., 150% -> +$800/day per boosted department
    }
  }
  return extra;
}

export function calculateDailyNetProjection(state: GameState): {
  payroll: number;
  rent: number;
  deptOverhead: number;
  branchIncome: number;
  branchExpense: number;
  electricity: number;
  maintenance: number;
} {
  const payroll = state.employees.reduce((acc, e) => acc + e.salaryPerDay, 0);
  const rent = state.dailyOfficeRent;
  const deptOverhead = calculateDailyDepartmentBudgetCost(state);
  let branchIncome = 0;
  let branchExpense = 0;
  const marketMul = getOperatingRevenueMultiplier(state);
  for (const p of state.cityProperties) {
    branchIncome += getBranchDailyIncome(p, marketMul);
    branchExpense += getBranchDailyExpense(p);
  }
  const electricity = Math.round((calculatePowerConsumptionWatts(state) / 1000) * 10 * ELECTRICITY_RATE_PER_KWH);
  let maintenance = (state.equipment ?? []).reduce((a, eq) => a + (eq.broken ? 0 : eq.maintenancePerDay), 0);
  if (isRoomUnlocked(state, 'storage')) maintenance = Math.round(maintenance * 0.8);
  return { payroll, rent, deptOverhead, branchIncome, branchExpense, electricity, maintenance };
}

export function calculateIncomePerSec(state: GameState): number {
  const windowSec = 15;
  const cutoff = state.simTimeSec - windowSec;
  let sum = 0;
  for (let i = state.recentIncomeSamples.length - 1; i >= 0; i--) {
    if (state.recentIncomeSamples[i].timeSec >= cutoff) {
      sum += state.recentIncomeSamples[i].amount;
    } else {
      break;
    }
  }
  return Math.round(sum / windowSec);
}

export function calculateAverageProductivity(state: GameState): number {
  if (state.employees.length === 0) return 0;
  const total = state.employees.reduce((acc, e) => acc + calculateEmployeeProductivity(state, e), 0);
  return Math.round(total / state.employees.length);
}

function setBubble(
  emp: Employee,
  text: string,
  kind: EmployeeBubble['kind'],
  icon: EmployeeBubble['icon'],
  timer = 6.5
) {
  emp.bubble = { text, kind, icon, timer };
}

function getLevelUnlockNote(level: number): string {
  if (level === 2) return 'Unlocked Pixel Media Studio on City Map!';
  if (level === 3) return 'Unlocked Harbor Logistics Hub on City Map!';
  if (level === 4) return 'Unlocked Apex Tech Annex on City Map!';
  if (level === 5) return 'Unlocked Meridian Capital Office on City Map!';
  return 'Higher executive reputation & branch capacity!';
}

function grantPlayerXp(state: GameState, amount: number) {
  state.xp += Math.round(amount);
  while (state.xp >= state.xpToNext) {
    state.xp -= state.xpToNext;
    state.level += 1;
    state.xpToNext = Math.round(state.xpToNext * 1.35);
    const bonusCash = 2500 + state.level * 500;
    const bonusDiamonds = 15 + Math.min(35, state.level * 3);
    state.cash += bonusCash;
    state.diamonds += bonusDiamonds;
    state.energy = state.maxEnergy;
    addLedger(
      state,
      nextId(state, 'tx_lvl'),
      'income',
      'Milestone Bonus',
      `Reached CEO Level ${state.level}`,
      bonusCash
    );
    const unlockNote = getLevelUnlockNote(state.level);
    state.pendingLevelUp = {
      newLevel: state.level,
      bonusCash,
      bonusDiamonds,
      unlockNote,
    };
    state.toastText = `Level Up! CEO Level ${state.level} (+${formatMoney(bonusCash)} & +${bonusDiamonds} Gems)`;
    state.toastTimer = 5;
    updateAchievementProgress(state, 'level', state.level, true);
  }
}

function updateMissionProgress(
  state: GameState,
  metric: 'tasks' | 'cash_earned' | 'upgrades' | 'hire' | 'contracts' | 'properties' | 'spins' | 'events',
  deltaOrValue: number,
  isAbsolute = false
) {
  for (const m of state.missions) {
    if (m.claimed || m.metric !== metric) continue;
    m.progress = isAbsolute ? Math.min(m.target, deltaOrValue) : Math.min(m.target, m.progress + deltaOrValue);
  }
}

function updateAchievementProgress(
  state: GameState,
  metric: 'tasks' | 'cash_earned' | 'properties' | 'level' | 'upgrades' | 'contracts',
  deltaOrValue: number,
  isAbsolute = false
) {
  for (const a of state.achievements) {
    if (a.claimed || a.metric !== metric) continue;
    a.progress = isAbsolute ? Math.min(a.target, deltaOrValue) : Math.min(a.target, a.progress + deltaOrValue);
  }
}

function spawnContractFromPool(state: GameState, poolIdx: number): BusinessContract {
  const tpl = CONTRACT_POOL[poolIdx % CONTRACT_POOL.length];
  return {
    id: nextId(state, 'ctr'),
    ...tpl,
    tasksCompleted: 0,
    deadlineDay: state.clock.day + tpl.durationDays,
    status: 'available',
  };
}

function ensureAvailableContracts(state: GameState, minAvailable = 3) {
  let availableCount = state.contracts.filter((c) => c.status === 'available').length;
  let attempts = 0;
  while (availableCount < minAvailable && attempts < 10) {
    const idx = (state.nextIdCounter + attempts) % CONTRACT_POOL.length;
    const candidate = CONTRACT_POOL[idx];
    const dup = state.contracts.some(
      (c) => (c.status === 'available' || c.status === 'active') && c.title === candidate.title
    );
    if (!dup) {
      state.contracts.push(spawnContractFromPool(state, idx));
      availableCount += 1;
    }
    attempts += 1;
  }
  if (state.contracts.length > 18) {
    // Keep all active & available, trim oldest completed/failed
    const keep = state.contracts.filter((c) => c.status === 'active' || c.status === 'available');
    const history = state.contracts.filter((c) => c.status === 'completed' || c.status === 'failed').slice(0, 8);
    state.contracts = [...keep, ...history];
  }
}

export function releaseChair(state: GameState, emp: Employee) {
  for (const ws of state.workstations) {
    if (ws.occupantId === emp.id) {
      ws.occupantId = null;
    }
  }
  emp.seated = false;
}

export function reserveChair(state: GameState, emp: Employee, workstationId: string): boolean {
  const ws = state.workstations.find((w) => w.id === workstationId);
  if (!ws || !ws.unlocked) return false;
  if (ws.occupantId && ws.occupantId !== emp.id) {
    return false;
  }
  for (const other of state.workstations) {
    if (other.id !== workstationId && other.occupantId === emp.id) {
      other.occupantId = null;
    }
  }
  ws.occupantId = emp.id;
  return true;
}

export function getElevatorRoutePoints(fromFloorId?: string | null, toFloorId?: string | null): Vec2[] {
  const from = fromFloorId ?? 'floor_1';
  const to = toFloorId ?? 'floor_1';
  if (from === to) return [{ ...ELEVATOR_POINT }];
  return [{ ...ELEVATOR_POINT }, { ...ELEVATOR_POINT }];
}

function startWalkingTo(state: GameState, emp: Employee, target: Vec2, nextState: Employee['state'], destFloorId?: string) {
  if (emp.seated) {
    releaseChair(state, emp);
    const ws = state.workstations.find((w) => w.id === emp.assignedWorkstationId);
    if (ws) {
      emp.position2D = { x: ws.standPos.x, z: ws.standPos.z };
    }
  }
  const currentFloor = emp.floorId ?? 'floor_1';
  const wantedFloor = destFloorId ?? currentFloor;
  emp.target2D = { ...target };
  if (wantedFloor !== currentFloor) {
    // Walk to the elevator on this floor first — never teleport between floors.
    emp.targetFloorId = wantedFloor;
    emp.pendingDestPos = { ...target };
    emp.pendingAfterState = nextState;
    emp.waypoints = findPath(emp.position2D, { ...ELEVATOR_POINT }, state.workstations, currentFloor);
    emp.state = 'walking';
    emp.nextStateAfterWalk = 'using_elevator';
    return;
  }
  emp.waypoints = findPath(emp.position2D, target, state.workstations, currentFloor);
  emp.state = 'walking';
  emp.nextStateAfterWalk = nextState;
}

export function createInitialGameState(): GameState {
  const workstations: Workstation[] = INITIAL_WORKSTATIONS.map((ws) => ({
    ...ws,
    deskPos: { ...ws.deskPos },
    chairPos: { ...ws.chairPos },
    standPos: { ...ws.standPos },
  }));
  const departments = JSON.parse(JSON.stringify(INITIAL_DEPARTMENTS)) as GameState['departments'];

  const state: GameState = {
    version: SAVE_VERSION,
    saveId: createSaveId(),
    playerName: 'CEO Alex',
    companyName: 'Universal Business Empire',
    level: 1,
    xp: 120,
    xpToNext: 500,
    cash: 25000,
    diamonds: 120,
    energy: 100,
    maxEnergy: 120,
    ownershipPct: 100,
    investorCapital: 0,
    liabilities: 0,
    dailyOfficeRent: BASE_DAILY_OFFICE_RENT,
    floorExpanded: false,
    totalRevenue: 0,
    totalExpenses: 0,
    cleanliness: 92,
    upgradesPurchased: 0,
    contractsCompletedCount: 0,
    eventsResolvedCount: 0,
    spinsCount: 0,
    clock: { day: 1, hour: 9.25, speed: 1 },
    workstations,
    officeUpgrades: {
      decorLevel: 1,
      coffeeBarLevel: 1,
      restroomLevel: 1,
      loungeLevel: 1,
      lightingLevel: 1,
      powerLevel: 1,
      securityLevel: 1,
      meetingRoomLevel: 1,
    },
    departments,
    employees: [],
    cityProperties: JSON.parse(JSON.stringify(INITIAL_CITY_PROPERTIES)),
    contracts: [],
    activeEvents: [],
    eventHistory: [],
    requests: [],
    messages: [],
    investors: JSON.parse(JSON.stringify(INITIAL_INVESTORS)),
    ledger: [],
    missions: JSON.parse(JSON.stringify(INITIAL_MISSIONS)),
    achievements: JSON.parse(JSON.stringify(INITIAL_ACHIEVEMENTS)),
    spinFreeAvailable: true,
    lastFreeSpinDay: 0,
    spinHistory: [],
    dailyRewardDay: 1,
    dailyRewardClaimedToday: false,
    lastRewardDayNumber: 0,
    recentIncomeSamples: [],
    simTimeSec: 0,
    settings: {
      soundEnabled: true,
      musicEnabled: false,
      sfxVolume: 0.7,
      musicVolume: 0.3,
      graphicsQuality: 'balanced',
      masterVolume: 0.8,
      masterMuted: false,
      animationQuality: 'high',
      uiScale: 1,
      reduceMotion: false,
      language: 'en',
      tutorialEnabled: true,
      confirmDestructive: true,
      showBubbles: true,
    },
    lastSavedAtMs: Date.now(),
    pendingOfflineReport: null,
    pendingLevelUp: null,
    toastText: 'Welcome, CEO! Your team is starting the workday.',
    toastTimer: 4.5,
    nextIdCounter: 100,
    processedTxIds: [],
    lastDailyReportDay: 0,
    lastInvestorCheckDay: 0,
    lastEventHour: 9,
    rooms: JSON.parse(JSON.stringify(INITIAL_ROOMS)) as OfficeRoom[],
    floors: JSON.parse(JSON.stringify(INITIAL_FLOORS)) as OfficeFloor[],
    equipment: [],
    candidates: [],
    managerRequests: [],
    bank: defaultBank(),
    infrastructure: defaultInfrastructure(),
    financialHistory: [],
    holidays: [...OFFICE_HOLIDAYS],
    customDepartmentCounter: 0,
    viewFloorId: 'floor_1',
    tutorial: { active: true, completed: false, step: 0, completedSteps: [], dismissed: false, updatedAtDay: 1 },
    dailyTotals: {},
  };
  seedInitialEquipment(state);
  state.candidates = seedCandidates(state);
  state.employees.forEach((e, i) => normalizeEmployeeProfile(e, i));

  // Seed 3 initial available contracts matching active departments
  state.contracts.push(spawnContractFromPool(state, 0));
  state.contracts.push(spawnContractFromPool(state, 1));
  state.contracts.push(spawnContractFromPool(state, 3));

  // Seed 7 living employees — 5 seated working right away, 2 walking/grabbing coffee
  INITIAL_STAFF_SEED.forEach((seed, idx) => {
    const empId = `emp_${idx + 1}`;
    const ws = state.workstations.find((w) => w.id === seed.ws)!;
    const appearance = CHARACTER_APPEARANCES[seed.appIdx % CHARACTER_APPEARANCES.length];
    const startWorking = idx < 5;
    const isCoffee = idx === 5;

    const emp: Employee = {
      id: empId,
      name: seed.name,
      departmentId: seed.dept,
      position: seed.pos,
      isManager: seed.isManager,
      level: 1 + (seed.isManager && idx === 0 ? 2 : 0),
      skill: seed.skill,
      xp: 0,
      happiness: 78 + (idx % 3) * 5,
      salaryPerDay: seed.salary,
      appearance: { ...appearance },
      scheduleStartHour: 8,
      scheduleEndHour: 18,
      assignedWorkstationId: ws.id,
      state: startWorking ? 'working' : isCoffee ? 'walking' : 'entering_office',
      nextStateAfterWalk: isCoffee ? 'drinking_coffee' : null,
      stateTimer: 0,
      position2D: startWorking
        ? { x: ws.chairPos.x, z: ws.chairPos.z }
        : isCoffee
        ? { x: -3.2, z: 2.3 }
        : { x: OFFICE_POINTS.entranceInside.x, z: OFFICE_POINTS.entranceInside.z },
      target2D: null,
      facingRad: ws.facingRad,
      waypoints: [],
      seated: startWorking,
      needs: {
        energy: 78 + (idx % 3) * 6,
        hunger: 22 + idx * 5,
        bladder: 18 + idx * 6,
        social: 62 + (idx % 2) * 14,
        stress: 18 + (idx % 4) * 5,
      },
      activeTask: null,
      completedTasksToday: 0,
      totalCompletedTasks: 0,
      totalRevenueGenerated: 0,
      bubble: null,
      pendingRequestId: null,
      conversationPartnerId: null,
      walkPhase: idx * 0.8,
      workAnimTime: idx * 0.7,
      productivityCache: 100,
      lastPaidDay: 1,
      lowHappyDays: 0,
      lastReviewDay: 0,
    };

    if (startWorking) {
      reserveChair(state, emp, ws.id);
      emp.activeTask = createTaskForEmployee(state, emp);
      emp.activeTask.progressSec = (idx * 2.1) % (emp.activeTask.durationSec * 0.65);
      if (idx === 0) setBubble(emp, 'Grow our business!', 'thought', 'chart', 9);
      else if (idx === 1) setBubble(emp, 'Finish this report!', 'thought', 'idea', 8);
      else if (idx === 2) setBubble(emp, 'Shipping code sprint!', 'thought', 'bug', 7.5);
    } else if (isCoffee) {
      emp.waypoints = findPath(emp.position2D, OFFICE_POINTS.coffeeBar, state.workstations, 'floor_1');
      emp.target2D = { ...OFFICE_POINTS.coffeeBar };
      setBubble(emp, 'Coffee time!', 'thought', 'coffee', 7);
    } else {
      emp.waypoints = findPath(emp.position2D, ws.standPos, state.workstations, 'floor_1');
      emp.target2D = { ...ws.standPos };
      emp.nextStateAfterWalk = 'sitting_down';
      setBubble(emp, 'Morning team!', 'speech', 'clock', 6);
    }

    emp.productivityCache = calculateEmployeeProductivity(state, emp);
    state.employees.push(emp);
    if (seed.isManager && state.departments[seed.dept]) {
      state.departments[seed.dept].managerId = emp.id;
    }
  });

  // Seed initial welcome inbox items
  pushMessage(state, {
    senderName: 'Marcus Reid',
    senderRole: 'Operations Manager',
    category: 'manager',
    subject: 'Office Open & Team Active',
    body: 'Good morning, CEO! All 7 departments are active. Accept client contracts, explore the City Map for branches, and expand the floor when ready.',
  });
  pushMessage(state, {
    senderName: 'Victor Sterling',
    senderRole: 'Summit Angel Capital',
    category: 'investor',
    subject: 'Seed Investment Proposal ($100K)',
    body: 'I have reviewed your business potential. I am interested in investing $100,000 in exchange for a 20% ownership share. Open Investors to accept, negotiate, or decline.',
    linkedInvestorId: 'inv_1',
  });
  pushMessage(state, {
    senderName: 'NovaTech Labs',
    senderRole: 'Client Partner',
    category: 'contract',
    subject: 'New Contract Available ($6,500)',
    body: 'We have a Mobile Dashboard Launch contract open for your Development team. Open Contracts to review deadlines and accept.',
    linkedContractId: state.contracts[0]?.id,
  });
  state.employees.forEach((e, i) => normalizeEmployeeProfile(e, i));
  // Wire manager relationships: each department member reports to dept manager if any
  for (const emp of state.employees) {
    const mgr = state.departments[emp.departmentId]?.managerId;
    emp.managerId = mgr && mgr !== emp.id ? mgr : null;
  }
  ensurePhase2(state);
  ensurePhase3(state);
  return state;
}

export interface SimulationEvents {
  taskCompleted?: Array<{ employeeId: string; revenue: number; x: number; z: number; y?: number; title: string }>;
  notification?: string;
  eventSpawned?: ActiveGameEvent;
  levelUp?: boolean;
}

function moveEmployeeAlongWaypoints(emp: Employee, dt: number): boolean {
  if (emp.waypoints.length === 0) return true;
  const speed = emp.needs.energy < 25 ? 1.55 : 2.35;
  const next = emp.waypoints[0];
  const dx = next.x - emp.position2D.x;
  const dz = next.z - emp.position2D.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.14) {
    emp.position2D.x = next.x;
    emp.position2D.z = next.z;
    emp.waypoints.shift();
    return emp.waypoints.length === 0;
  }
  const step = Math.min(dist, speed * dt);
  emp.position2D.x += (dx / dist) * step;
  emp.position2D.z += (dz / dist) * step;
  emp.facingRad = Math.atan2(dx, dz);
  emp.walkPhase += step * 5.2;
  return false;
}

function applyWalkingCollisionSeparation(employees: Employee[], dt: number) {
  const minDist = 0.62;
  for (let i = 0; i < employees.length; i++) {
    const a = employees[i];
    if (a.seated || a.state === 'off_duty' || a.state === 'going_home') continue;
    for (let j = i + 1; j < employees.length; j++) {
      const b = employees[j];
      if (b.seated || b.state === 'off_duty' || b.state === 'going_home') continue;
      if ((a.floorId ?? 'floor_1') !== (b.floorId ?? 'floor_1') || a.state === 'using_elevator' || b.state === 'using_elevator') continue;
      const dx = b.position2D.x - a.position2D.x;
      const dz = b.position2D.z - a.position2D.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < minDist) {
        const push = ((minDist - d) * 0.5) * Math.min(1, dt * 6);
        const nx = dx / d;
        const nz = dz / d;
        a.position2D.x -= nx * push;
        a.position2D.z -= nz * push;
        b.position2D.x += nx * push;
        b.position2D.z += nz * push;
      }
    }
  }
}

function maybeCreateEmployeeRequest(state: GameState, emp: Employee) {
  if (emp.pendingRequestId) return;
  if (state.requests.filter((r) => r.status === 'pending').length >= 3) return;
  const ws = state.workstations.find((w) => w.id === emp.assignedWorkstationId);
  if (!ws) return;

  let kind: EmployeeRequest['kind'] | null = null;
  let message = '';
  let cost = 0;

  if (ws.computerLevel < 2 && state.clock.day >= 1 && emp.totalCompletedTasks >= 2) {
    kind = 'computer_upgrade';
    message = `My PC is outdated! Can we upgrade ${ws.label} computer to Level ${ws.computerLevel + 1}?`;
    cost = getComputerUpgradeCost(ws.computerLevel);
  } else if (ws.chairLevel < 2 && emp.happiness < 72) {
    kind = 'chair_upgrade';
    message = `My chair is uncomfortable. Upgrading it would help me work longer!`;
    cost = getChairUpgradeCost(ws.chairLevel);
  } else if (emp.happiness < 60) {
    kind = 'salary_raise';
    message = `I've been delivering strong work — could I request a $150/day raise?`;
    cost = 150;
  } else if (ws.deskLevel < 3 && emp.totalCompletedTasks >= 6) {
    kind = 'desk_upgrade';
    message = `A better desk would organize our ${state.departments[emp.departmentId].name} work nicely.`;
    cost = getDeskUpgradeCost(ws.deskLevel);
  }

  if (!kind) return;
  const reqId = nextId(state, 'req');
  state.requests.unshift({
    id: reqId,
    employeeId: emp.id,
    employeeName: emp.name,
    kind,
    message,
    cost,
    createdAtDay: state.clock.day,
    status: 'pending',
  });
  emp.pendingRequestId = reqId;
  setBubble(emp, kind === 'salary_raise' ? 'Need a raise!' : 'Need upgrade!', 'request', kind === 'salary_raise' ? 'money' : 'pc', 9);
  pushMessage(state, {
    senderName: emp.name,
    senderRole: emp.position,
    category: 'employee',
    subject: kind === 'salary_raise' ? 'Salary Raise Request' : 'Equipment Request',
    body: message,
    linkedRequestId: reqId,
  });
}

function advanceContractsForTask(state: GameState, deptId: DepartmentId, events: SimulationEvents) {
  for (const ctr of state.contracts) {
    if (ctr.status !== 'active') continue;
    if (ctr.departmentId !== deptId) continue;
    ctr.tasksCompleted += 1;
    if (ctr.tasksCompleted >= ctr.tasksRequired) {
      ctr.status = 'completed';
      state.contractsCompletedCount += 1;
      state.cash += ctr.rewardCash;
      state.totalRevenue += ctr.rewardCash;
      state.recentIncomeSamples.push({ timeSec: state.simTimeSec, amount: ctr.rewardCash });
      addLedger(
        state,
        nextId(state, 'tx_ctr'),
        'income',
        'Contract Payout',
        `${ctr.clientName}: ${ctr.title}`,
        ctr.rewardCash
      );
      grantPlayerXp(state, 90);
      updateMissionProgress(state, 'contracts', 1);
      updateAchievementProgress(state, 'contracts', state.contractsCompletedCount, true);
      updateMissionProgress(state, 'cash_earned', ctr.rewardCash);
      updateAchievementProgress(state, 'cash_earned', state.totalRevenue, true);
      pushMessage(state, {
        senderName: ctr.clientName,
        senderRole: 'Client Partner',
        category: 'contract',
        subject: `Contract Completed! (+${formatMoney(ctr.rewardCash)})`,
        body: `Great execution on "${ctr.title}". Payout of ${formatMoney(ctr.rewardCash)} has been deposited into company cash.`,
      });
      if (ctr.recurring) {
        state.contracts.push({
          id: nextId(state, 'ctr'),
          clientName: ctr.clientName,
          title: ctr.title,
          departmentId: ctr.departmentId,
          tasksRequired: ctr.tasksRequired,
          tasksCompleted: 0,
          rewardCash: ctr.rewardCash,
          penaltyCash: ctr.penaltyCash,
          deadlineDay: state.clock.day + ctr.durationDays,
          durationDays: ctr.durationDays,
          recurring: true,
          status: 'available',
        });
      }
      state.toastText = `Contract Complete! +${formatMoney(ctr.rewardCash)} from ${ctr.clientName}`;
      state.toastTimer = 5;
      events.notification = state.toastText;
    }
    break; // one matching active contract advances per completed task
  }
}

function isProductiveWorkplace(state: GameState, emp: Employee, ws: Workstation | undefined, task: WorkTask): boolean {
  if (!ws || !ws.unlocked || ws.condition <= 5) return false;
  if (ws.occupantId !== emp.id) return false;
  if ((ws.floorId ?? 'floor_1') !== (emp.floorId ?? 'floor_1')) return false;
  if (task.departmentId) return task.departmentId === emp.departmentId;
  const template = TASK_TEMPLATES.find((item) => item.type === task.type);
  return template?.departmentId === emp.departmentId;
}

function stepEmployeeAI(state: GameState, emp: Employee, dt: number, events: SimulationEvents) {
  ensurePhase2Light(state);
  const hour = state.clock.hour;
  const onLeave = (emp.leaveUntilDay ?? 0) >= state.clock.day;
  const isWorkHours = hour >= emp.scheduleStartHour && hour < emp.scheduleEndHour && !onLeave && isEmployeeWorkDay(state, emp);
  const isLunchHour = hour >= 12.0 && hour < 13.0;
  const ws = state.workstations.find((w) => w.id === emp.assignedWorkstationId);

  // Phase 03: employees attending a corporate meeting are unavailable for normal work.
  if (isEmployeeInMeeting(state, emp.id)) {
    const walkingToMeeting = emp.state === 'walking' && emp.nextStateAfterWalk === 'meeting_manager';
    if (walkingToMeeting) {
      // Keep walking — the walking branch below completes navigation.
    } else if (emp.state !== 'meeting_manager') {
      releaseChair(state, emp);
      startWalkingTo(state, emp, OFFICE_POINTS.meetingRoomSpot, 'meeting_manager', 'floor_1');
      setBubble(emp, 'Heading to the meeting', 'speech', 'chart', 4);
      return;
    } else {
      if (emp.bubble) {
        emp.bubble.timer -= dt;
        if (emp.bubble.timer <= 0) emp.bubble = null;
      }
      emp.state = 'meeting_manager';
      emp.stateTimer = Math.max(emp.stateTimer, 0.5);
      emp.needs.stress = clamp(emp.needs.stress - dt * 6, 0, 100);
      emp.needs.social = clamp(emp.needs.social + dt * 8, 0, 100);
      return;
    }
  }

  if (emp.bubble) {
    emp.bubble.timer -= dt;
    if (emp.bubble.timer <= 0) emp.bubble = null;
  }

  if (emp.state !== 'off_duty' && emp.state !== 'going_home') {
    const workMult = emp.state === 'working' ? 1.45 : 0.7;
    emp.needs.energy = clamp(emp.needs.energy - dt * 0.45 * workMult, 0, 100);
    emp.needs.hunger = clamp(emp.needs.hunger + dt * 0.55, 0, 100);
    emp.needs.bladder = clamp(emp.needs.bladder + dt * 0.62, 0, 100);
    emp.needs.social = clamp(emp.needs.social - dt * 0.35, 0, 100);
    emp.needs.thirst = clamp((emp.needs.thirst ?? 25) + dt * 0.5, 0, 100);
    emp.needs.hygiene = clamp((emp.needs.hygiene ?? 70) - dt * 0.18, 0, 100);
    emp.needs.recreation = clamp((emp.needs.recreation ?? 60) - dt * 0.22, 0, 100);
    const comfortTarget = clamp(45 + (ws ? (ws.chairLevel + ws.deskLevel) * 6 : 0) + getWorkstationComfortBonus(state, ws?.id) * 60 + (state.officeUpgrades.loungeLevel - 1) * 6, 0, 100);
    emp.needs.comfort = clamp((emp.needs.comfort ?? 60) + (comfortTarget - (emp.needs.comfort ?? 60)) * dt * 0.15, 0, 100);
    emp.motivation = clamp(Math.round((emp.motivation ?? 70) + (emp.happiness - 65) * dt * 0.02), 5, 100);
    const stressDelta = emp.state === 'working' ? 0.35 : -0.65;
    emp.needs.stress = clamp(emp.needs.stress + dt * stressDelta, 0, 100);

    const equipComfort = ws ? (ws.chairLevel + ws.deskLevel + ws.computerLevel) * 2.5 : 0;
    const deptBudgetBonus = ((state.departments[emp.departmentId]?.budgetPct ?? 100) - 100) * 0.14;
    const targetHappy = clamp(
      62 +
        equipComfort +
        deptBudgetBonus +
        state.officeUpgrades.decorLevel * 3 +
        state.officeUpgrades.meetingRoomLevel * 1.5 -
        (emp.needs.energy < 30 ? 18 : 0) -
        (emp.needs.hunger > 75 ? 16 : 0) -
        (emp.needs.bladder > 80 ? 20 : 0) -
        (emp.needs.stress > 70 ? 15 : 0) -
        ((emp.needs.thirst ?? 0) > 75 ? 10 : 0) -
        ((emp.needs.comfort ?? 60) < 35 ? 8 : 0) -
        ((emp.needs.hygiene ?? 70) < 30 ? 8 : 0) -
        ((emp.needs.recreation ?? 60) < 25 ? 7 : 0),
      10,
      100
    );
    emp.happiness = clamp(emp.happiness + (targetHappy - emp.happiness) * dt * 0.08, 10, 100);
  } else {
    emp.needs.energy = clamp(emp.needs.energy + dt * 4.5, 0, 100);
    emp.needs.hunger = clamp(emp.needs.hunger - dt * 2.5, 0, 100);
    emp.needs.bladder = clamp(emp.needs.bladder - dt * 3.0, 0, 100);
    emp.needs.stress = clamp(emp.needs.stress - dt * 3.5, 0, 100);
  }

  emp.productivityCache = calculateEmployeeProductivity(state, emp);

  if (!isWorkHours && emp.state !== 'leaving_office' && emp.state !== 'going_home' && emp.state !== 'off_duty' && emp.state !== 'using_elevator' && emp.nextStateAfterWalk !== 'using_elevator') {
    setBubble(emp, 'See you tomorrow!', 'speech', 'clock', 5);
    emp.conversationPartnerId = null;
    startWalkingTo(state, emp, OFFICE_POINTS.entranceOutside, 'going_home', 'floor_1');
    emp.state = 'leaving_office';
    return;
  }

  if (isWorkHours && emp.state === 'off_duty') {
    emp.position2D = { ...OFFICE_POINTS.entranceOutside };
    emp.floorId = 'floor_1'; emp.targetFloorId = null; emp.pendingDestPos = null; emp.pendingAfterState = null; emp.rideProgress = 0;
    emp.state = 'entering_office';
    emp.stateTimer = 0.6;
    emp.needs.energy = clamp(Math.max(emp.needs.energy, 85), 0, 100);
    emp.needs.bladder = 15;
    emp.needs.hunger = 20;
    emp.completedTasksToday = 0;
    setBubble(emp, 'Ready to work!', 'thought', 'idea', 5);
    return;
  }

  switch (emp.state) {
    case 'off_duty':
      return;

    case 'entering_office': {
      emp.stateTimer -= dt;
      if (emp.stateTimer <= 0) {
        if (ws && ws.unlocked && (!ws.occupantId || ws.occupantId === emp.id)) {
          startWalkingTo(state, emp, ws.standPos, 'sitting_down', ws.floorId ?? 'floor_1');
        } else {
          emp.state = 'finding_workstation';
        }
      }
      return;
    }

    case 'finding_workstation': {
      const openWs =
        state.workstations.find((w) => w.unlocked && !w.occupantId && (!w.isExecutive || emp.departmentId === 'management')) ??
        state.workstations.find((w) => w.unlocked && !w.occupantId);
      if (openWs) {
        emp.assignedWorkstationId = openWs.id;
        startWalkingTo(state, emp, openWs.standPos, 'sitting_down', openWs.floorId ?? 'floor_1');
      } else {
        emp.state = 'checking_phone';
        emp.stateTimer = 4;
        setBubble(emp, 'Need a free desk!', 'complaint', 'alert', 5);
      }
      return;
    }

    case 'walking':
    case 'leaving_office': {
      const arrived = moveEmployeeAlongWaypoints(emp, dt);
      if (arrived) {
        const nextState = emp.nextStateAfterWalk ?? 'sitting_down';
        emp.nextStateAfterWalk = null;
        if (nextState === 'sitting_down') {
          if (ws && reserveChair(state, emp, ws.id)) {
            emp.state = 'sitting_down';
            emp.stateTimer = 0.7;
            emp.facingRad = ws.facingRad;
          } else {
            emp.state = 'finding_workstation';
          }
        } else if (nextState === 'going_home') {
          emp.state = 'going_home';
          emp.stateTimer = 0.5;
        } else if (nextState === 'using_elevator') {
          const fromF = emp.floorId ?? 'floor_1';
          const toF = emp.targetFloorId ?? fromF;
          emp.elevatorFromFloorId = fromF;
          emp.elevatorToFloorId = toF;
          emp.position2D = { ...ELEVATOR_POINT };
          emp.facingRad = Math.PI;
          emp.state = 'using_elevator';
          emp.stateTimer = 1.5 * Math.max(1, Math.abs(floorIndexFor(toF) - floorIndexFor(fromF)));
          emp.rideProgress = 0;
          setBubble(emp, toF === 'floor_1' ? 'Elevator down...' : 'Elevator up...', 'thought', 'clock', 3);
        } else {
          emp.state = nextState;
          if (nextState === 'drinking_coffee') {
            emp.stateTimer = 4.2;
            setBubble(emp, 'Fresh coffee!', 'thought', 'coffee', 4);
          } else if (nextState === 'eating') {
            emp.stateTimer = 5.5;
            setBubble(emp, 'Lunch break!', 'thought', 'food', 4.5);
          } else if (nextState === 'using_restroom') {
            emp.stateTimer = 4.0;
            setBubble(emp, 'Brb...', 'thought', 'restroom', 3.5);
          } else if (nextState === 'talking' || nextState === 'gossiping') {
            emp.stateTimer = 4.8;
          } else if (nextState === 'taking_break') {
            emp.stateTimer = 4.5;
            setBubble(emp, 'Short break!', 'thought', 'clock', 4);
          } else if (nextState === 'meeting_manager') {
            emp.stateTimer = 4.6;
            setBubble(emp, 'Team strategy sync!', 'speech', 'chart', 4.5);
          } else if (nextState === 'drinking_water') {
            emp.stateTimer = 3.2;
            setBubble(emp, 'Refreshing water!', 'thought', 'coffee', 3.5);
          } else if (nextState === 'relaxing') {
            emp.stateTimer = 5.0;
            setBubble(emp, 'Lounge break...', 'thought', 'chat', 4);
          } else {
            emp.stateTimer = 3.5;
          }
        }
      }
      return;
    }

    case 'using_elevator': {
      emp.stateTimer -= dt;
      const fromF = emp.elevatorFromFloorId ?? emp.floorId ?? 'floor_1';
      const toF = emp.elevatorToFloorId ?? emp.targetFloorId ?? fromF;
      const total = 1.5 * Math.max(1, Math.abs(floorIndexFor(toF) - floorIndexFor(fromF)));
      emp.rideProgress = clamp(1 - emp.stateTimer / total, 0, 1);
      if (emp.stateTimer <= 0) {
        emp.floorId = toF;
        emp.rideProgress = 1;
        const dest = emp.pendingDestPos;
        const after = emp.pendingAfterState ?? 'sitting_down';
        emp.targetFloorId = null; emp.pendingDestPos = null; emp.pendingAfterState = null;
        emp.elevatorFromFloorId = null; emp.elevatorToFloorId = null;
        if (dest) {
          startWalkingTo(state, emp, dest, after as Employee['state'], toF);
        } else {
          emp.state = after as Employee['state'];
          emp.stateTimer = 1.2;
        }
      }
      return;
    }

    case 'going_home': {
      emp.stateTimer -= dt;
      if (emp.stateTimer <= 0) {
        emp.state = 'off_duty';
        emp.bubble = null;
      }
      return;
    }

    case 'sitting_down': {
      emp.stateTimer -= dt;
      if (ws) {
        emp.position2D.x += (ws.chairPos.x - emp.position2D.x) * Math.min(1, dt * 8);
        emp.position2D.z += (ws.chairPos.z - emp.position2D.z) * Math.min(1, dt * 8);
        emp.facingRad = ws.facingRad;
      }
      if (emp.stateTimer <= 0 && ws) {
        emp.position2D = { x: ws.chairPos.x, z: ws.chairPos.z };
        emp.seated = true;
        emp.state = 'working';
        if (!emp.activeTask || emp.activeTask.completed) {
          emp.activeTask = createTaskForEmployee(state, emp);
        }
      }
      return;
    }

    case 'working': {
      // STRICT REAL WORK RULE: Must be seated at a workstation with an active task!
      if (!emp.seated || !ws) {
        emp.state = 'finding_workstation';
        return;
      }
      emp.workAnimTime += dt;

      if (!emp.activeTask || emp.activeTask.completed) {
        emp.activeTask = createTaskForEmployee(state, emp);
      }
      if (!isProductiveWorkplace(state, emp, ws, emp.activeTask)) {
        emp.state = 'requesting_assistance';
        emp.stateTimer = 1.5;
        setBubble(emp, 'Workplace needs attention', 'complaint', 'alert', 3);
        return;
      }

      if (emp.needs.bladder >= 82) {
        setBubble(emp, 'Need restroom!', 'thought', 'restroom', 4);
        startWalkingTo(state, emp, OFFICE_POINTS.restroomInside, 'using_restroom', 'floor_1');
        return;
      }
      if ((emp.needs.thirst ?? 0) >= 80) {
        setBubble(emp, 'Need water!', 'thought', 'coffee', 4);
        startWalkingTo(state, emp, OFFICE_POINTS.waterCooler, 'drinking_water', 'floor_1');
        return;
      }
      if ((emp.needs.recreation ?? 60) <= 22 && isRoomUnlocked(state, 'lounge')) {
        setBubble(emp, 'Need a lounge break!', 'thought', 'chat', 4);
        startWalkingTo(state, emp, OFFICE_POINTS.loungeSpotA, 'relaxing', 'floor_1');
        return;
      }
      if (state.infrastructure?.active && !emp.bubble) {
        setBubble(emp, state.infrastructure.generatorOwned ? 'Generator running...' : 'Power outage!', 'complaint', 'alert', 4);
      }
      if (emp.needs.energy <= 24) {
        setBubble(emp, 'Need coffee!', 'thought', 'coffee', 4);
        startWalkingTo(state, emp, OFFICE_POINTS.coffeeBar, 'drinking_coffee', 'floor_1');
        return;
      }
      if (emp.needs.hunger >= 78 || (isLunchHour && emp.needs.hunger >= 48)) {
        const spot = emp.id.charCodeAt(emp.id.length - 1) % 2 === 0 ? OFFICE_POINTS.lunchTableA : OFFICE_POINTS.lunchTableB;
        setBubble(emp, 'Lunch time!', 'thought', 'food', 4);
        startWalkingTo(state, emp, spot, 'eating', 'floor_1');
        return;
      }
      if (emp.needs.social <= 26 && state.employees.length > 1) {
        const idx = Math.floor((state.simTimeSec + emp.name.length) % (OFFICE_POINTS.chatSpots.length + 1));
        if (idx === OFFICE_POINTS.chatSpots.length) {
          setBubble(emp, 'Heading to meeting!', 'speech', 'chart', 4);
          startWalkingTo(state, emp, OFFICE_POINTS.meetingRoomSpot, 'meeting_manager', 'floor_1');
        } else {
          const spot = OFFICE_POINTS.chatSpots[idx];
          setBubble(emp, 'Quick chat!', 'speech', 'chat', 4);
          const nearest = state.employees.filter((e) => e.id !== emp.id && e.state !== 'off_duty').sort((a2, b2) => Math.hypot(a2.position2D.x - spot.x, a2.position2D.z - spot.z) - Math.hypot(b2.position2D.x - spot.x, b2.position2D.z - spot.z))[0];
          emp.conversationPartnerId = nearest?.id ?? null;
          startWalkingTo(state, emp, spot, 'gossiping', 'floor_1');
        }
        return;
      }
      if (emp.needs.stress >= 82) {
        emp.state = 'complaining';
        emp.stateTimer = 3.2;
        setBubble(emp, 'Too much work!', 'complaint', 'alert', 4);
        return;
      }

      const prodFactor = emp.productivityCache / 100;
      emp.activeTask.progressSec += dt * prodFactor;

      if (emp.activeTask.progressSec >= emp.activeTask.durationSec) {
        const task = emp.activeTask;
        task.completed = true;
        const { revenueMul } = getActiveEventMultipliers(state);
        const revenue = Math.round(task.baseRevenue * task.qualityMultiplier * revenueMul * getOperatingRevenueMultiplier(state));
        state.cash += revenue;
        state.totalRevenue += revenue;
        emp.totalRevenueGenerated += revenue;
        emp.completedTasksToday += 1;
        emp.totalCompletedTasks += 1;
        emp.xp += 22;
        if (emp.xp >= 100) {
          emp.xp -= 100;
          emp.level += 1;
          emp.skill = Math.min(100, emp.skill + 3);
        }
        const dept = state.departments[emp.departmentId];
        if (dept) {
          dept.revenueTotal += revenue;
          dept.completedTasks += 1;
        }
        state.recentIncomeSamples.push({ timeSec: state.simTimeSec, amount: revenue });
        addLedger(state, nextId(state, 'tx_task'), 'income', dept?.name ?? 'Operations', `${emp.name}: ${task.title}`, revenue);
        const prevLevel = state.level;
        grantPlayerXp(state, 18);
        if (state.level > prevLevel) events.levelUp = true;
        updateMissionProgress(state, 'tasks', 1);
        updateAchievementProgress(state, 'tasks', 1);
        updateMissionProgress(state, 'cash_earned', revenue);
        updateAchievementProgress(state, 'cash_earned', state.totalRevenue, true);

        // Advance any matching active client contract STRICTLY on real completed work
        advanceContractsForTask(state, emp.departmentId, events);

        if (events.taskCompleted) {
          events.taskCompleted.push({
            employeeId: emp.id,
            revenue,
            x: ws.deskPos.x,
            z: ws.deskPos.z,
            y: floorHeightFor(emp.floorId ?? ws.floorId),
            title: task.title,
          });
        }

        if (!emp.bubble) {
          setBubble(emp, `+${formatMoney(revenue)} done!`, 'thought', 'chart', 4.5);
        }
        maybeCreateEmployeeRequest(state, emp);

        emp.activeTask = createTaskForEmployee(state, emp);
        emp.state = 'thinking';
        emp.stateTimer = 1.6;
      }
      return;
    }

    case 'thinking': {
      emp.stateTimer -= dt;
      if (emp.stateTimer <= 0) {
        emp.state = emp.seated ? 'working' : 'finding_workstation';
      }
      return;
    }

    case 'drinking_coffee': {
      emp.stateTimer -= dt;
      const coffeeBonus = 1 + (state.officeUpgrades.coffeeBarLevel - 1) * 0.25;
      emp.needs.energy = clamp(emp.needs.energy + dt * 14 * coffeeBonus, 0, 100);
      emp.needs.stress = clamp(emp.needs.stress - dt * 8, 0, 100);
      if (emp.stateTimer <= 0) {
        if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down', ws.floorId ?? 'floor_1');
        else emp.state = 'finding_workstation';
      }
      return;
    }

    case 'eating': {
      emp.stateTimer -= dt;
      emp.needs.hunger = clamp(emp.needs.hunger - dt * 17, 0, 100);
      emp.needs.energy = clamp(emp.needs.energy + dt * 6, 0, 100);
      emp.needs.stress = clamp(emp.needs.stress - dt * 5, 0, 100);
      if (emp.stateTimer <= 0) {
        if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down', ws.floorId ?? 'floor_1');
        else emp.state = 'finding_workstation';
      }
      return;
    }

    case 'using_restroom': {
      emp.stateTimer -= dt;
      const rrBonus = 1 + (state.officeUpgrades.restroomLevel - 1) * 0.25;
      emp.needs.bladder = clamp(emp.needs.bladder - dt * 28 * rrBonus, 0, 100);
      emp.needs.hygiene = clamp((emp.needs.hygiene ?? 70) + dt * 18 * rrBonus, 0, 100);
      if (emp.stateTimer <= 0) {
        if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down', ws.floorId ?? 'floor_1');
        else emp.state = 'finding_workstation';
      }
      return;
    }

    case 'talking':
    case 'gossiping': {
      emp.stateTimer -= dt;
      emp.needs.social = clamp(emp.needs.social + dt * 18, 0, 100);
      emp.needs.stress = clamp(emp.needs.stress - dt * 8, 0, 100);
      if (!emp.bubble) {
        setBubble(emp, 'Great teamwork!', 'speech', 'chat', 3.5);
      }
      if (emp.stateTimer <= 0) {
        if (emp.conversationPartnerId) {
          const partner = state.employees.find((e) => e.id === emp.conversationPartnerId);
          if (partner) recordSocialInteraction(state, emp, partner, emp.needs.stress < 75);
        }
        emp.conversationPartnerId = null;
        if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down', ws.floorId ?? 'floor_1');
        else emp.state = 'finding_workstation';
      }
      return;
    }

    case 'drinking_water': {
      emp.stateTimer -= dt;
      emp.needs.thirst = clamp((emp.needs.thirst ?? 25) - dt * 22, 0, 100);
      emp.needs.hygiene = clamp((emp.needs.hygiene ?? 70) + dt * 4, 0, 100);
      if (emp.stateTimer <= 0) {
        if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down', ws.floorId ?? 'floor_1');
        else emp.state = 'finding_workstation';
      }
      return;
    }

    case 'relaxing': {
      emp.stateTimer -= dt;
      const loungeBonus = 1 + (state.officeUpgrades.loungeLevel - 1) * 0.3 + (getRoomByKind(state, 'lounge')?.level ?? 1) * 0.1;
      emp.needs.recreation = clamp((emp.needs.recreation ?? 60) + dt * 14 * loungeBonus, 0, 100);
      emp.needs.social = clamp(emp.needs.social + dt * 8, 0, 100);
      emp.needs.stress = clamp(emp.needs.stress - dt * 10, 0, 100);
      emp.needs.energy = clamp(emp.needs.energy + dt * 3, 0, 100);
      if (emp.stateTimer <= 0) {
        if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down', ws.floorId ?? 'floor_1');
        else emp.state = 'finding_workstation';
      }
      return;
    }

    case 'on_leave':
      return;

    case 'taking_break':
    case 'checking_phone':
    case 'requesting_assistance':
    case 'complaining':
    case 'meeting_manager': {
      emp.stateTimer -= dt;
      emp.needs.stress = clamp(emp.needs.stress - dt * 10, 0, 100);
      emp.needs.energy = clamp(emp.needs.energy + dt * 4, 0, 100);
      if (emp.state === 'meeting_manager') {
        emp.needs.social = clamp(emp.needs.social + dt * 12, 0, 100);
      }
      if (emp.stateTimer <= 0) {
        if (emp.seated && ws) emp.state = 'working';
        else if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down', ws.floorId ?? 'floor_1');
        else emp.state = 'finding_workstation';
      }
      return;
    }
  }
}

// ---------- Dynamic Events Engine ----------

const EVENT_TEMPLATES: Array<{
  kind: GameEventKind;
  title: string;
  description: string;
  category: 'positive' | 'negative' | 'opportunity';
  durationHours: number;
  revenueMultiplier: number;
  productivityMultiplier: number;
  actionLabel?: string;
  actionCost?: number;
}> = [
  {
    kind: 'demand_surge',
    title: 'Client Demand Surge',
    description: 'Industry demand spiked! All completed tasks generate +25% bonus revenue.',
    category: 'positive',
    durationHours: 6,
    revenueMultiplier: 1.25,
    productivityMultiplier: 1,
  },
  {
    kind: 'server_outage',
    title: 'Server Rack Overheat',
    description: 'The power/server room needs cooling maintenance. Productivity drops 25% until repaired.',
    category: 'negative',
    durationHours: 5,
    revenueMultiplier: 1,
    productivityMultiplier: 0.75,
    actionLabel: 'Repair Servers',
    actionCost: 1800,
  },
  {
    kind: 'team_morale',
    title: 'Viral Praise Post',
    description: 'A customer raved about your brand online! Team productivity boosted +15%.',
    category: 'positive',
    durationHours: 6,
    revenueMultiplier: 1.05,
    productivityMultiplier: 1.15,
  },
  {
    kind: 'market_dip',
    title: 'Temporary Market Dip',
    description: 'Client budgets tightened briefly (-15% task revenue). Upgrade Security to cushion future dips.',
    category: 'negative',
    durationHours: 5,
    revenueMultiplier: 0.85,
    productivityMultiplier: 1,
  },
  {
    kind: 'grant_bonus',
    title: 'Small Business Grant',
    description: 'Your growing company qualifies for a $4,500 innovation grant!',
    category: 'opportunity',
    durationHours: 8,
    revenueMultiplier: 1,
    productivityMultiplier: 1,
    actionLabel: 'Claim $4,500',
    actionCost: 0,
  },
  {
    kind: 'equipment_sale',
    title: 'Tech Workshop Offer',
    description: 'Host a quick $1,500 skills bootcamp to grant a team member +6 skill and +10% team speed.',
    category: 'opportunity',
    durationHours: 7,
    revenueMultiplier: 1,
    productivityMultiplier: 1,
    actionLabel: 'Host Workshop',
    actionCost: 1500,
  },
  {
    kind: 'vip_client',
    title: 'VIP Rush Order',
    description: 'Invest $900 in fast-track prep to win an immediate $3,800 client payout!',
    category: 'opportunity',
    durationHours: 6,
    revenueMultiplier: 1,
    productivityMultiplier: 1,
    actionLabel: 'Accept VIP Order',
    actionCost: 900,
  },
];

export function triggerRandomEvent(state: GameState, forcedKind?: GameEventKind): ActiveGameEvent | null {
  if (state.activeEvents.filter((e) => !e.resolved).length >= 2 && !forcedKind) return null;
  const idx = forcedKind
    ? Math.max(0, EVENT_TEMPLATES.findIndex((e) => e.kind === forcedKind))
    : Math.floor((state.nextIdCounter + Math.round(state.clock.hour * 10) + state.clock.day * 3) % EVENT_TEMPLATES.length);
  const tpl = EVENT_TEMPLATES[idx];
  const discount = tpl.kind === 'server_outage' ? Math.max(0.55, 1 - (state.officeUpgrades.powerLevel - 1) * 0.12) : 1;
  const ev: ActiveGameEvent = {
    id: nextId(state, 'evt'),
    kind: tpl.kind,
    title: tpl.title,
    description: tpl.description,
    category: tpl.category,
    remainingHours: tpl.durationHours,
    revenueMultiplier: tpl.revenueMultiplier,
    productivityMultiplier: tpl.productivityMultiplier,
    actionLabel: tpl.actionLabel,
    actionCost: tpl.actionCost !== undefined ? Math.round(tpl.actionCost * discount) : undefined,
    resolved: false,
    createdAtDay: state.clock.day,
  };
  state.activeEvents.unshift(ev);
  if (ev.kind === 'team_morale') {
    for (const emp of state.employees) emp.happiness = clamp(emp.happiness + 10, 0, 100);
  }
  pushMessage(state, {
    senderName: 'Market Watch',
    senderRole: 'Live Business Events',
    category: 'event',
    subject: `${ev.category === 'negative' ? 'Alert' : 'News'}: ${ev.title}`,
    body: ev.description,
  });
  state.toastText = `Event: ${ev.title}!`;
  state.toastTimer = 5;
  return ev;
}

export function resolveGameEvent(
  state: GameState,
  eventId: string,
  choice: 'act' | 'dismiss'
): { ok: boolean; error?: string; outcome?: string } {
  const ev = state.activeEvents.find((e) => e.id === eventId && !e.resolved);
  if (!ev) return { ok: false, error: 'Event is no longer active.' };

  if (choice === 'dismiss') {
    ev.resolved = true;
    state.eventHistory.unshift({
      id: nextId(state, 'evlog'),
      day: state.clock.day,
      title: ev.title,
      outcome: 'Dismissed',
      category: ev.category,
    });
    state.eventsResolvedCount += 1;
    updateMissionProgress(state, 'events', 1);
    return { ok: true, outcome: 'Dismissed event.' };
  }

  // Handle interactive action
  const cost = ev.actionCost ?? 0;
  if (cost > 0 && state.cash < cost) {
    return { ok: false, error: `Need ${formatMoney(cost)} cash.` };
  }
  if (cost > 0) {
    state.cash -= cost;
    state.totalExpenses += cost;
    addLedger(state, nextId(state, 'tx_ev'), 'expense', 'Events', `${ev.actionLabel}: ${ev.title}`, cost);
  }

  let outcome = 'Resolved.';
  if (ev.kind === 'server_outage') {
    outcome = `Repaired server rack for ${formatMoney(cost)}. Productivity restored!`;
  } else if (ev.kind === 'grant_bonus') {
    state.cash += 4500;
    state.totalRevenue += 4500;
    addLedger(state, nextId(state, 'tx_grt'), 'income', 'Grant Bonus', ev.title, 4500);
    outcome = 'Claimed $4,500 business grant!';
  } else if (ev.kind === 'equipment_sale') {
    const emp = state.employees[0];
    if (emp) {
      emp.skill = Math.min(100, emp.skill + 6);
      emp.happiness = clamp(emp.happiness + 12, 0, 100);
      setBubble(emp, '+6 Skill from workshop!', 'thought', 'idea', 5);
    }
    state.activeEvents.push({
      id: nextId(state, 'evt'),
      kind: 'team_morale',
      title: 'Workshop Boost',
      description: 'Team skills workshop is paying off (+10% speed).',
      category: 'positive',
      remainingHours: 4,
      revenueMultiplier: 1,
      productivityMultiplier: 1.1,
      resolved: false,
      createdAtDay: state.clock.day,
    });
    outcome = 'Workshop boosted team skill & speed!';
  } else if (ev.kind === 'vip_client') {
    state.cash += 3800;
    state.totalRevenue += 3800;
    addLedger(state, nextId(state, 'tx_vip'), 'income', 'VIP Order', ev.title, 3800);
    outcome = 'VIP rush order delivered! Earned $3,800.';
  }

  ev.resolved = true;
  state.eventsResolvedCount += 1;
  updateMissionProgress(state, 'events', 1);
  grantPlayerXp(state, 35);
  state.eventHistory.unshift({
    id: nextId(state, 'evlog'),
    day: state.clock.day,
    title: ev.title,
    outcome,
    category: ev.category,
  });
  if (state.eventHistory.length > 30) state.eventHistory.length = 30;
  state.toastText = outcome;
  state.toastTimer = 4.5;
  return { ok: true, outcome };
}

function processDayRollover(state: GameState, events: SimulationEvents) {
  state.clock.hour -= 24;
  state.clock.day += 1;
  state.dailyRewardClaimedToday = false;
  state.spinFreeAvailable = true;
  const prevDay = state.clock.day - 1;
  const addDayLedger = (
    _state: GameState,
    txId: string,
    type: 'income' | 'expense',
    category: string,
    description: string,
    amount: number,
    financialClass?: 'operating' | 'financing' | 'transfer' | 'reward' | 'other',
  ) => addLedger(_state, txId, type, category, description, amount, financialClass, prevDay);

  // 1. Check active contract deadlines
  for (const ctr of state.contracts) {
    if (ctr.status === 'active' && state.clock.day > ctr.deadlineDay) {
      ctr.status = 'failed';
      const paid = Math.min(state.cash, ctr.penaltyCash);
      state.cash -= paid;
      if (ctr.penaltyCash > paid) {
        state.liabilities += ctr.penaltyCash - paid;
      }
      state.totalExpenses += ctr.penaltyCash;
      addDayLedger(
        state,
        nextId(state, 'tx_pen'),
        'expense',
        'Contract Penalty',
        `Missed deadline: ${ctr.title}`,
        ctr.penaltyCash
      );
      pushMessage(state, {
        senderName: ctr.clientName,
        senderRole: 'Client Partner',
        category: 'contract',
        subject: `Contract Missed (-${formatMoney(ctr.penaltyCash)})`,
        body: `Deadline passed for "${ctr.title}". Penalty of ${formatMoney(ctr.penaltyCash)} applied.`,
      });
    }
  }
  ensureAvailableContracts(state, 3);

  // 2. Payroll + Office Rent + Department Budget Overhead + Branch Finances
  let payroll = 0;
  for (const emp of state.employees) {
    if (emp.lastPaidDay < state.clock.day) {
      payroll += emp.salaryPerDay;
      emp.lastPaidDay = state.clock.day;
      const dept = state.departments[emp.departmentId];
      if (dept) dept.expensesTotal += emp.salaryPerDay;
      emp.totalSalaryEarned = (emp.totalSalaryEarned ?? 0) + emp.salaryPerDay;
    }
  }
  const rent = state.dailyOfficeRent;
  const deptOverhead = calculateDailyDepartmentBudgetCost(state);
  let branchIncome = 0;
  let branchExpense = 0;
  const marketMul = getOperatingRevenueMultiplier(state);
  for (const p of state.cityProperties) {
    branchIncome += getBranchDailyIncome(p, marketMul);
    branchExpense += getBranchDailyExpense(p);
  }

  if (branchIncome > 0) {
    state.cash += branchIncome;
    state.totalRevenue += branchIncome;
    addDayLedger(
      state,
      nextId(state, 'tx_brinc'),
      'income',
      'Branch Income',
      `Day ${state.clock.day - 1} owned City Properties revenue`,
      branchIncome
    );
    updateMissionProgress(state, 'cash_earned', branchIncome);
    updateAchievementProgress(state, 'cash_earned', state.totalRevenue, true);
  }

  const totalBills = payroll + rent + deptOverhead + branchExpense;
  if (totalBills > 0) {
    const actualPaid = Math.min(state.cash, totalBills);
    state.cash -= actualPaid;
    if (totalBills > actualPaid) {
      state.liabilities += totalBills - actualPaid;
    }
    state.totalExpenses += totalBills;
    if (payroll > 0) {
      addDayLedger(
        state,
        nextId(state, 'tx_pay'),
        'expense',
        'Payroll',
        `Day ${state.clock.day - 1} staff salaries (${state.employees.length} employees)`,
        payroll
      );
    }
    if (rent > 0) {
      addDayLedger(state, nextId(state, 'tx_rnt'), 'expense', 'Office Rent', `Day ${state.clock.day - 1} HQ lease`, rent);
    }
    if (deptOverhead > 0) {
      addDayLedger(
        state,
        nextId(state, 'tx_dept'),
        'expense',
        'Dept Budgets',
        `Boosted department budgets overhead`,
        deptOverhead
      );
    }
    if (branchExpense > 0) {
      addDayLedger(
        state,
        nextId(state, 'tx_brexp'),
        'expense',
        'Branch Costs',
        `Owned City Properties daily upkeep`,
        branchExpense
      );
    }
  }


  // 2b. Phase 02 daily infrastructure, equipment, loans & financial snapshot
  ensurePhase2Light(state);
  const projNow = calculateDailyNetProjection(state);
  const electricityBill = projNow.electricity;
  const equipmentMaintenance = projNow.maintenance;
  let loanInterestToday = 0;
  if (state.bank) {
    for (const loan of state.bank.loans) {
      if (loan.status !== 'active') continue;
      const interest = Math.round(loan.remaining * loan.dailyRate * getExecutiveFinanceMultiplier(state));
      loanInterestToday += interest;
      // Interest is accrued into the loan balance, not also deducted from cash.
      // This keeps debt, expense and cash flow from counting the same interest twice.
      loan.remaining += interest;
      state.bank.totalInterestPaid += interest;
      if (interest > 0) {
        state.totalExpenses += interest;
        addDayLedger(state, nextId(state, 'tx_int'), 'expense', 'Loan Interest', `Daily interest accrued on loan ${loan.id}`, interest);
      }
    }
  }
  state.infrastructure!.lastConsumptionKwh = Math.round((calculatePowerConsumptionWatts(state) / 1000) * 10);
  state.infrastructure!.lastBill = electricityBill;
  {
    const bills = electricityBill + equipmentMaintenance;
    if (bills > 0) {
      const paidBills = Math.min(state.cash, bills);
      state.cash -= paidBills;
      if (bills > paidBills) state.liabilities += bills - paidBills;
      state.totalExpenses += bills;
    }
    if (electricityBill > 0) addDayLedger(state, nextId(state, 'tx_elec'), 'expense', 'Electricity', `Day ${prevDay} power bill (${state.infrastructure!.lastConsumptionKwh} kWh)`, electricityBill);
    if (equipmentMaintenance > 0) addDayLedger(state, nextId(state, 'tx_mnt'), 'expense', 'Equipment Maintenance', `Day ${prevDay} equipment upkeep${isRoomUnlocked(state, 'storage') ? ' (storage discount)' : ''}`, equipmentMaintenance);
  }
  // Equipment degradation from actual daily usage
  for (const eq of state.equipment ?? []) {
    let wear = 0.7;
    if (eq.workstationId) {
      const occ = state.employees.find((e) => e.assignedWorkstationId === eq.workstationId);
      wear = occ ? 2.2 : 0.6;
    }
    eq.condition = clamp(Math.round((eq.condition - wear) * 10) / 10, 0, 100);
    if (eq.condition <= 5 && !eq.broken) {
      eq.broken = true;
      pushMessage(state, { senderName: 'Facilities', senderRole: 'Infrastructure Alert', category: 'manager', subject: `${eq.name} Broken`, body: `${eq.name} condition reached ${eq.condition}%. Repair it from the Upgrades / Infrastructure panel.` });
    }
  }
  for (const ws of state.workstations) {
    const occ = state.employees.find((e) => e.assignedWorkstationId === ws.id);
    if (occ) ws.condition = clamp(Math.round((ws.condition - 0.8) * 10) / 10, 0, 100);
  }
  // Corporate portfolio operations settle before tax, using the same ledger model.
  settleCorporateDay(state);
  const operatingClass = (entry: (typeof state.ledger)[number]) =>
    (entry.financialClass ?? inferFinancialClass(entry.type, entry.category)) === 'operating';
  const expenseClass = (entry: (typeof state.ledger)[number]) => {
    const classification = entry.financialClass ?? inferFinancialClass(entry.type, entry.category);
    return entry.type === 'expense' && classification !== 'financing' && classification !== 'transfer' && classification !== 'reward';
  };
  const ledgerRevenue = state.ledger.filter((entry) => entry.day === prevDay && entry.type === 'income' && operatingClass(entry)).reduce((sum, entry) => sum + entry.amount, 0);
  const ledgerExpenses = state.ledger.filter((entry) => entry.day === prevDay && expenseClass(entry)).reduce((sum, entry) => sum + entry.amount, 0);
  const dailyTotal = state.dailyTotals?.[String(prevDay)];
  const revenueSnap = dailyTotal?.revenue ?? ledgerRevenue;
  const manualExpenses = payroll + rent + deptOverhead + branchExpense + electricityBill + equipmentMaintenance + loanInterestToday;
  const expensesBeforeTax = dailyTotal?.expenses ?? Math.max(manualExpenses, ledgerExpenses);
  // Phase 03 owns the integrated tax cadence through configurable filings in
  // rolloverPhase3. Do not also charge the Phase 04 daily tax helper here.
  const tax = 0;
  const expensesSnap = state.dailyTotals?.[String(prevDay)]?.expenses ?? expensesBeforeTax + tax;
  const snap: FinancialSnapshot = {
    day: prevDay,
    revenue: revenueSnap,
    expenses: expensesSnap,
    payroll,
    rent,
    electricity: electricityBill,
    maintenance: equipmentMaintenance,
    profit: revenueSnap - expensesSnap,
    cash: Math.round(state.cash),
    tax,
    branchIncome,
  };
  state.financialHistory = state.financialHistory ?? [];
  if (!state.financialHistory.some((h) => h.day === prevDay)) state.financialHistory.push(snap);
  if (state.financialHistory.length > 90) state.financialHistory.splice(0, state.financialHistory.length - 90);
  // Candidate expiry/refresh (weekly) + manager AI review
  if (state.candidates) {
    let changed = false;
    for (const c of state.candidates) if (c.status === 'available' && state.clock.day > c.availableUntilDay) { c.status = 'expired'; changed = true; }
    if (changed || state.clock.day % 3 === 0) {
      state.candidates = state.candidates.filter((c) => c.status !== 'expired');
      while (state.candidates.filter((c) => c.status === 'available').length < 6) state.candidates.push(...seedCandidates(state).slice(0, 6 - state.candidates.length));
    }
  }
  generateManagerRequests(state);
  // Random infrastructure fault chance (deterministic-ish, reduced by power/server levels & generator)
  if (!state.infrastructure!.active && state.clock.day >= 2 && ((state.clock.day * 7 + state.nextIdCounter) % 9 === 0)) {
    const kinds: OutageKind[] = ['server_failure', 'network_failure', 'power_outage', 'computer_breakdown'];
    const kind = kinds[(state.clock.day + state.nextIdCounter) % kinds.length];
    triggerInfrastructureFault(state, kind, kind === 'computer_breakdown' ? (state.workstations.find((w) => w.unlocked && !w.isExecutive)?.id ?? null) : null);
  }

  // 2c. Phase 03 corporate rollover: market, competitors, investors, executives,
  // companies, branches, partnerships, governance, dividends, corporate events.
  rolloverPhase3(state);

  // 3. Employee happiness / resignation risk check
  for (let i = state.employees.length - 1; i >= 0; i--) {
    const emp = state.employees[i];
    if (emp.happiness < 25) {
      emp.lowHappyDays += 1;
      if (emp.lowHappyDays === 1) {
        pushMessage(state, {
          senderName: emp.name,
          senderRole: emp.position,
          category: 'employee',
          subject: 'Low Morale Warning',
          body: `I am feeling burnt out and dissatisfied. Please improve my workspace, schedule a performance review, or adjust budget/salary.`,
        });
      } else if (emp.lowHappyDays >= 2 && state.employees.length > 1) {
        releaseChair(state, emp);
        if (state.departments[emp.departmentId].managerId === emp.id) {
          state.departments[emp.departmentId].managerId = null;
        }
        state.employees.splice(i, 1);
        pushMessage(state, {
          senderName: 'HR Department',
          senderRole: 'Staff Alert',
          category: 'employee',
          subject: `${emp.name} Resigned`,
          body: `Due to sustained low happiness, ${emp.name} left the company. Consider keeping team morale healthy.`,
        });
      }
    } else {
      emp.lowHappyDays = 0;
    }
  }

  // 4. Daily manager summary message
  if (state.lastDailyReportDay < state.clock.day) {
    state.lastDailyReportDay = state.clock.day;
    pushMessage(state, {
      senderName: 'Liam Brooks',
      senderRole: 'Finance Analyst',
      category: 'manager',
      subject: `Day ${state.clock.day - 1} Financial Summary`,
      body: `Payroll: ${formatMoney(payroll)} | Rent: ${formatMoney(rent)} | Branch Income: ${formatMoney(branchIncome)} | Cash: ${formatMoney(state.cash)}.`,
    });
    events.notification = `Day ${state.clock.day}! Payroll ${formatMoney(payroll)}, Rent ${formatMoney(rent)}`;
  }
  advanceCorporateMarket(state);
}

export function stepSimulation(state: GameState, rawDt: number): SimulationEvents {
  const events: SimulationEvents = { taskCompleted: [] };
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  if (state.toastTimer > 0) {
    state.toastTimer = Math.max(0, state.toastTimer - dt);
  }

  if (state.clock.speed === 0) return events;
  const simDt = dt * state.clock.speed;
  state.simTimeSec += simDt;

  const cutoff = state.simTimeSec - 20;
  while (state.recentIncomeSamples.length > 0 && state.recentIncomeSamples[0].timeSec < cutoff) {
    state.recentIncomeSamples.shift();
  }

  const prevHour = state.clock.hour;
  state.clock.hour += simDt / SIM_SECONDS_PER_HOUR;
  const hourDelta = state.clock.hour - prevHour;

  // Tick down active events
  if (hourDelta > 0) {
    for (const ev of state.activeEvents) {
      if (ev.resolved) continue;
      ev.remainingHours -= hourDelta;
      if (ev.remainingHours <= 0) {
        ev.resolved = true;
        state.eventHistory.unshift({
          id: nextId(state, 'evlog'),
          day: state.clock.day,
          title: ev.title,
          outcome: 'Ended naturally',
          category: ev.category,
        });
      }
    }
    if (state.activeEvents.length > 10) {
      state.activeEvents = state.activeEvents.filter((e) => !e.resolved).concat(
        state.activeEvents.filter((e) => e.resolved).slice(0, 4)
      );
    }
  }

  // Hourly operating maintenance
  if (Math.floor(state.clock.hour) !== Math.floor(prevHour) && state.clock.hour >= 8 && state.clock.hour < 19) {
    debitCash(state, nextId(state, 'tx_hourly'), 'Hourly Maintenance', 'Office operating maintenance', MAINTENANCE_PER_HOUR, 'operating');
    // Check periodic dynamic business event every 5 in-game hours
    const currentTotalHour = state.clock.day * 24 + Math.floor(state.clock.hour);
    if (currentTotalHour - state.lastEventHour >= 5 && state.clock.hour >= 10 && state.clock.hour < 17) {
      state.lastEventHour = currentTotalHour;
      const spawned = triggerRandomEvent(state);
      if (spawned) {
        events.eventSpawned = spawned;
      }
    }
  }

  // Day rollover at 24:00
  if (state.clock.hour >= 24) {
    processDayRollover(state, events);
  }

  // Check if new investor should approach on Day 2
  if (state.clock.day >= 2 && state.lastInvestorCheckDay < 2) {
    state.lastInvestorCheckDay = 2;
    const inv2 = state.investors.find((i) => i.id === 'inv_2' && i.status === 'active');
    if (inv2) {
      pushMessage(state, {
        senderName: inv2.investorName,
        senderRole: inv2.firmName,
        category: 'investor',
        subject: 'Growth Capital Offer ($60K)',
        body: `Your team is executing well. I can offer ${formatMoney(inv2.offerCash)} for ${inv2.equityPct}% equity.`,
        linkedInvestorId: inv2.id,
      });
    }
  }

  // Infrastructure repair progress (repair crew working)
  if (state.infrastructure?.active && state.infrastructure.repairing) {
    state.infrastructure.repairProgress = clamp(state.infrastructure.repairProgress + simDt * 0.14, 0, 1);
    if (state.infrastructure.repairProgress >= 1) {
      const kind = state.infrastructure.outageKind;
      const wsId = state.infrastructure.workstationId;
      state.infrastructure.active = false; state.infrastructure.outageKind = 'none'; state.infrastructure.repairing = false; state.infrastructure.repairProgress = 0; state.infrastructure.workstationId = null;
      if (wsId) {
        const ws = state.workstations.find((w) => w.id === wsId); if (ws) ws.condition = 100;
        for (const eq of state.equipment ?? []) if (eq.workstationId === wsId) { eq.condition = Math.max(eq.condition, 85); eq.broken = false; }
      }
      for (const eq of state.equipment ?? []) if (eq.roomId === 'room_server') { eq.condition = Math.max(eq.condition, 85); eq.broken = false; }
      pushMessage(state, { senderName: 'Repair Crew', senderRole: 'Infrastructure', category: 'manager', subject: 'Infrastructure Restored', body: `${kind.replace(/_/g, ' ')} repaired. Office systems are back to normal.` });
      state.toastText = 'Infrastructure repaired! Systems normal.'; state.toastTimer = 4; events.notification = state.toastText;
      for (const emp of state.employees) if (emp.state === 'working') emp.productivityCache = calculateEmployeeProductivity(state, emp);
    }
  }

  for (const emp of state.employees) {
    stepEmployeeAI(state, emp, simDt, events);
  }
  applyWalkingCollisionSeparation(state.employees, simDt);

  // Phase 03 per-frame pulse: CEO presence in the 3D office + meeting lifecycle.
  const p3Tick = stepPhase3(state, simDt);
  if (p3Tick.toastText) {
    state.toastText = p3Tick.toastText;
    state.toastTimer = 4;
  }

  if (state.clock.hour >= 8 && state.clock.hour < 18) {
    state.cleanliness = clamp(state.cleanliness - simDt * 0.04, 40, 100);
  }

  return events;
}

// ---------- Player Actions ----------

export function upgradeWorkstationPart(
  state: GameState,
  workstationId: string,
  part: 'computer' | 'desk' | 'chair'
): { ok: boolean; error?: string; cost?: number; newLevel?: number } {
  const ws = state.workstations.find((w) => w.id === workstationId);
  if (!ws || !ws.unlocked) return { ok: false, error: 'Workstation is locked.' };

  const curLevel = part === 'computer' ? ws.computerLevel : part === 'desk' ? ws.deskLevel : ws.chairLevel;
  if (curLevel >= MAX_UPGRADE_LEVEL) return { ok: false, error: 'Already at maximum level.' };

  const cost =
    part === 'computer'
      ? getComputerUpgradeCost(curLevel)
      : part === 'desk'
      ? getDeskUpgradeCost(curLevel)
      : getChairUpgradeCost(curLevel);

  if (state.cash < cost) return { ok: false, error: `Need ${formatMoney(cost)} cash.` };

  state.cash -= cost;
  state.totalExpenses += cost;
  state.upgradesPurchased += 1;

  if (part === 'computer') ws.computerLevel += 1;
  else if (part === 'desk') ws.deskLevel += 1;
  else ws.chairLevel += 1;
  ws.condition = 100;

  const newLevel = curLevel + 1;
  addLedger(state, nextId(state, 'tx_upg'), 'expense', 'Upgrades', `${ws.label} ${part} Lv.${newLevel}`, cost);
  updateMissionProgress(state, 'upgrades', 1);
  updateAchievementProgress(state, 'upgrades', state.upgradesPurchased, true);
  grantPlayerXp(state, 35);

  const occ = state.employees.find((e) => e.assignedWorkstationId === ws.id);
  if (occ) {
    occ.happiness = clamp(occ.happiness + 12, 0, 100);
    setBubble(occ, `Love the new ${part}!`, 'thought', part === 'chair' ? 'chair' : 'pc', 5);
  }

  state.toastText = `Upgraded ${ws.label} ${part} to Lv.${newLevel}!`;
  state.toastTimer = 4;
  return { ok: true, cost, newLevel };
}

export function upgradeOfficeFacility(
  state: GameState,
  kind: keyof OfficeUpgrades
): { ok: boolean; error?: string; cost?: number; newLevel?: number } {
  const curLevel = state.officeUpgrades[kind];
  if (curLevel >= MAX_UPGRADE_LEVEL) return { ok: false, error: 'Already at maximum level.' };
  const cost = getOfficeUpgradeCost(kind, curLevel);
  if (state.cash < cost) return { ok: false, error: `Need ${formatMoney(cost)} cash.` };
  state.cash -= cost;
  state.totalExpenses += cost;
  state.officeUpgrades[kind] += 1;
  state.upgradesPurchased += 1;
  if (kind === 'restroomLevel') state.cleanliness = 100;

  const labels: Record<keyof OfficeUpgrades, string> = {
    decorLevel: 'Office Decor',
    coffeeBarLevel: 'Coffee & Break Bar',
    restroomLevel: 'Restroom Facilities',
    loungeLevel: 'Executive Lounge',
    lightingLevel: 'Smart Lighting',
    powerLevel: 'Power & Server Room',
    securityLevel: 'Security Systems',
    meetingRoomLevel: 'Meeting Room',
  };
  addLedger(state, nextId(state, 'tx_fac'), 'expense', 'Facilities', `${labels[kind]} Lv.${curLevel + 1}`, cost);
  updateMissionProgress(state, 'upgrades', 1);
  updateAchievementProgress(state, 'upgrades', state.upgradesPurchased, true);
  grantPlayerXp(state, 45);
  for (const emp of state.employees) {
    emp.happiness = clamp(emp.happiness + 6, 0, 100);
  }
  state.toastText = `Upgraded ${labels[kind]} to Lv.${curLevel + 1}!`;
  state.toastTimer = 4;
  return { ok: true, cost, newLevel: curLevel + 1 };
}

export function expandOfficeFloor(state: GameState): { ok: boolean; error?: string } {
  if (state.floorExpanded) return { ok: false, error: 'Floor expansion already unlocked.' };
  if (state.cash < FLOOR_EXPANSION_COST) {
    return { ok: false, error: `Need ${formatMoney(FLOOR_EXPANSION_COST)} cash.` };
  }
  state.cash -= FLOOR_EXPANSION_COST;
  state.totalExpenses += FLOOR_EXPANSION_COST;
  state.floorExpanded = true;
  if (state.floors) { const f2 = state.floors.find((f) => f.id === 'floor_2'); if (f2) f2.unlocked = true; }
  state.dailyOfficeRent += 600;
  for (const ws of state.workstations) {
    if ((ws.floorId ?? 'floor_1') !== 'floor_3') ws.unlocked = true;
  }
  state.upgradesPurchased += 1;
  addLedger(
    state,
    nextId(state, 'tx_exp'),
    'expense',
    'Expansion',
    'Expanded office floor (+2 new workstations)',
    FLOOR_EXPANSION_COST
  );
  updateMissionProgress(state, 'upgrades', 1);
  updateAchievementProgress(state, 'upgrades', state.upgradesPurchased, true);
  grantPlayerXp(state, 120);
  state.toastText = 'Office Expanded! 2 new workstations unlocked (Growth G1 & Tech T2).';
  state.toastTimer = 5;
  return { ok: true };
}

export function setDepartmentBudget(
  state: GameState,
  deptId: DepartmentId,
  budgetPct: number
): { ok: boolean; budgetPct?: number } {
  const dept = state.departments[deptId];
  if (!dept) return { ok: false };
  const clamped = Math.round(clamp(budgetPct, 50, 150));
  dept.budgetPct = clamped;
  for (const emp of state.employees) {
    if (emp.departmentId === deptId) {
      emp.productivityCache = calculateEmployeeProductivity(state, emp);
    }
  }
  return { ok: true, budgetPct: clamped };
}

export function hireEmployee(
  state: GameState,
  candidateIndex: number
): { ok: boolean; error?: string; employee?: Employee } {
  const openWs = state.workstations.find(
    (ws) => ws.unlocked && !ws.isExecutive && !state.employees.some((e) => e.assignedWorkstationId === ws.id)
  );
  if (!openWs) {
    return {
      ok: false,
      error: state.floorExpanded
        ? 'All open-office desks are assigned.'
        : 'All unlocked desks full. Expand Floor to add 2 more desks!',
    };
  }
  if (state.cash < HIRE_COST) return { ok: false, error: `Need ${formatMoney(HIRE_COST)} signing bonus.` };
  const tpl = HIRE_CANDIDATE_POOL[candidateIndex % HIRE_CANDIDATE_POOL.length];
  const appearance = CHARACTER_APPEARANCES[tpl.appIdx % CHARACTER_APPEARANCES.length];

  state.cash -= HIRE_COST;
  state.totalExpenses += HIRE_COST;

  const emp: Employee = {
    id: nextId(state, 'emp'),
    name: `${tpl.name}`,
    departmentId: tpl.dept,
    position: tpl.pos,
    isManager: false,
    level: 1,
    skill: tpl.skill,
    xp: 0,
    happiness: 86,
    salaryPerDay: tpl.salary,
    appearance: { ...appearance },
    scheduleStartHour: 8,
    scheduleEndHour: 18,
    assignedWorkstationId: openWs.id,
    state: 'entering_office',
    nextStateAfterWalk: null,
    stateTimer: 0.4,
    position2D: { ...OFFICE_POINTS.entranceOutside },
    target2D: null,
    facingRad: Math.PI,
    waypoints: [],
    seated: false,
    needs: { energy: 95, hunger: 15, bladder: 10, social: 75, stress: 10 },
    activeTask: null,
    completedTasksToday: 0,
    totalCompletedTasks: 0,
    totalRevenueGenerated: 0,
    bubble: { text: 'Happy to join!', kind: 'speech', icon: 'idea', timer: 6 },
    pendingRequestId: null,
    conversationPartnerId: null,
    walkPhase: 0,
    workAnimTime: 0,
    productivityCache: 100,
    lastPaidDay: state.clock.day,
    lowHappyDays: 0,
    lastReviewDay: 0,
  };
  normalizeEmployeeProfile(emp, candidateIndex + 11);
  emp.workHistory = [...(emp.workHistory ?? []), `Hired as ${emp.position}`];
  emp.productivityCache = calculateEmployeeProductivity(state, emp);
  state.employees.push(emp);
  addLedger(state, nextId(state, 'tx_hire'), 'expense', 'Recruitment', `Hired ${emp.name} (${emp.position})`, HIRE_COST);
  updateMissionProgress(state, 'hire', state.employees.length, true);
  grantPlayerXp(state, 55);
  state.toastText = `Hired ${emp.name}! Walking into the office now.`;
  state.toastTimer = 4.5;
  return { ok: true, employee: emp };
}

export function trainEmployee(state: GameState, employeeId: string): { ok: boolean; error?: string } {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Employee not found.' };
  if (state.cash < TRAIN_COST) return { ok: false, error: `Need ${formatMoney(TRAIN_COST)}.` };
  if (emp.skill >= 100) return { ok: false, error: 'Skill already maxed.' };

  state.cash -= TRAIN_COST;
  state.totalExpenses += TRAIN_COST;
  emp.skill = Math.min(100, emp.skill + 8);
  emp.xp += 40;
  emp.happiness = clamp(emp.happiness + 8, 0, 100);
  emp.productivityCache = calculateEmployeeProductivity(state, emp);
  setBubble(emp, 'Learned a new skill!', 'thought', 'idea', 5);
  addLedger(state, nextId(state, 'tx_trn'), 'expense', 'Training', `Trained ${emp.name} (+8 skill)`, TRAIN_COST);
  grantPlayerXp(state, 25);
  return { ok: true };
}

export function reviewEmployeePerformance(state: GameState, employeeId: string): { ok: boolean; error?: string } {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Employee not found.' };
  if (emp.lastReviewDay >= state.clock.day) {
    return { ok: false, error: 'Already reviewed today. Try again tomorrow!' };
  }
  const bonus = 450;
  if (state.cash < bonus) return { ok: false, error: `Need ${formatMoney(bonus)} feedback bonus.` };
  state.cash -= bonus;
  state.totalExpenses += bonus;
  emp.lastReviewDay = state.clock.day;
  emp.happiness = clamp(emp.happiness + 16, 0, 100);
  emp.lowHappyDays = 0;
  emp.xp += 55;
  if (emp.xp >= 100) {
    emp.xp -= 100;
    emp.level += 1;
    emp.skill = Math.min(100, emp.skill + 3);
  }
  emp.needs.stress = clamp(emp.needs.stress - 20, 0, 100);
  emp.productivityCache = calculateEmployeeProductivity(state, emp);
  setBubble(emp, 'Great review! Motivated!', 'speech', 'chart', 5);
  addLedger(state, nextId(state, 'tx_rev'), 'expense', 'Reviews', `Performance review bonus: ${emp.name}`, bonus);
  grantPlayerXp(state, 25);
  state.toastText = `Reviewed ${emp.name}! Morale +16 & Stress -20.`;
  state.toastTimer = 4;
  return { ok: true };
}

export function negotiateEmployeeSalary(
  state: GameState,
  employeeId: string,
  newSalary: number
): { ok: boolean; error?: string; message?: string } {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Employee not found.' };
  const target = Math.max(400, Math.round(newSalary));
  const diff = target - emp.salaryPerDay;
  if (diff === 0) return { ok: false, error: 'Choose a different salary amount.' };

  if (diff > 0) {
    emp.salaryPerDay = target;
    emp.happiness = clamp(emp.happiness + Math.min(24, Math.round(diff / 15)), 0, 100);
    emp.lowHappyDays = 0;
    setBubble(emp, 'Thanks for the raise!', 'speech', 'money', 5);
    return { ok: true, message: `Raised ${emp.name} salary to ${formatMoney(target)}/day.` };
  }

  // Pay cut risk: only tolerated if morale is high
  if (emp.happiness < 45 && Math.abs(diff) > 100) {
    return { ok: false, error: `${emp.name} rejected the pay cut — morale is too low.` };
  }
  emp.salaryPerDay = target;
  emp.happiness = clamp(emp.happiness - Math.min(22, Math.round(Math.abs(diff) / 12)), 10, 100);
  setBubble(emp, 'Ouch, pay cut...', 'complaint', 'alert', 5);
  return { ok: true, message: `Adjusted ${emp.name} salary to ${formatMoney(target)}/day.` };
}

export function promoteEmployee(state: GameState, employeeId: string): { ok: boolean; error?: string } {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Employee not found.' };
  if (state.cash < PROMOTE_COST) return { ok: false, error: `Need ${formatMoney(PROMOTE_COST)}.` };

  state.cash -= PROMOTE_COST;
  state.totalExpenses += PROMOTE_COST;
  emp.level += 1;
  emp.skill = Math.min(100, emp.skill + 10);
  emp.salaryPerDay += 200;
  emp.isManager = true;
  const tierLadder: EmployeeTier[] = ['Junior','Regular','Senior','Specialist','Team Leader','Department Manager','Executive'];
  const curTierIdx = Math.max(0, tierLadder.indexOf((emp.tier ?? 'Regular') as EmployeeTier));
  emp.tier = tierLadder[Math.min(tierLadder.length - 1, curTierIdx + 1)];
  emp.workHistory = [...(emp.workHistory ?? []), `Promoted to Lv.${emp.level + 1} (${emp.tier})`];
  emp.motivation = clamp((emp.motivation ?? 70) + 12, 5, 100);
  emp.happiness = clamp(emp.happiness + 20, 0, 100);
  if (!emp.position.includes('Lead') && !emp.position.includes('Manager')) {
    emp.position = `Lead ${emp.position}`;
  }
  state.departments[emp.departmentId].managerId = emp.id;
  emp.productivityCache = calculateEmployeeProductivity(state, emp);
  setBubble(emp, 'Promoted! Thank you!', 'speech', 'chart', 6);
  addLedger(state, nextId(state, 'tx_prm'), 'expense', 'Promotions', `Promoted ${emp.name} to Lv.${emp.level}`, PROMOTE_COST);
  grantPlayerXp(state, 60);
  return { ok: true };
}

export function reassignEmployeeDepartment(state: GameState, employeeId: string, departmentId: DepartmentId): { ok: boolean; error?: string } {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp || !state.departments[departmentId]) return { ok: false, error: 'Employee or department not found.' };
  let ws = state.workstations.find((item) => item.id === emp.assignedWorkstationId);
  if (!ws?.unlocked) {
    ws = state.workstations.find((item) => item.unlocked && !item.isExecutive && !state.employees.some((other) => other.id !== emp.id && other.assignedWorkstationId === item.id && item.departmentId === departmentId))
      ?? state.workstations.find((item) => item.unlocked && !item.isExecutive && !state.employees.some((other) => other.id !== emp.id && other.assignedWorkstationId === item.id));
  }
  if (!ws) return { ok: false, error: 'No unlocked workstation is available for this transfer.' };
  if (ws.id !== emp.assignedWorkstationId) {
    releaseChair(state, emp);
    emp.assignedWorkstationId = ws.id;
    emp.floorId = ws.floorId ?? 'floor_1';
    if (emp.state !== 'off_duty' && emp.state !== 'going_home') startWalkingTo(state, emp, ws.standPos, 'sitting_down', ws.floorId ?? 'floor_1');
  }
  emp.departmentId = departmentId;
  emp.activeTask = createTaskForEmployee(state, emp);
  emp.productivityCache = calculateEmployeeProductivity(state, emp);
  return { ok: true };
}

export function reassignEmployeeWorkstation(state: GameState, employeeId: string, workstationId: string): { ok: boolean; error?: string } {
  const emp = state.employees.find((e) => e.id === employeeId);
  const targetWs = state.workstations.find((w) => w.id === workstationId);
  if (!emp || !targetWs || !targetWs.unlocked) return { ok: false, error: 'Invalid or locked desk.' };
  const takenBy = state.employees.find((e) => e.id !== emp.id && e.assignedWorkstationId === workstationId);
  if (takenBy) return { ok: false, error: `Assigned to ${takenBy.name}.` };
  releaseChair(state, emp);
  emp.assignedWorkstationId = workstationId;
  if (emp.state !== 'off_duty' && emp.state !== 'going_home') {
    startWalkingTo(state, emp, targetWs.standPos, 'sitting_down', targetWs.floorId ?? 'floor_1');
  }
  return { ok: true };
}

export function fireEmployee(state: GameState, employeeId: string): { ok: boolean; error?: string } {
  if (state.employees.length <= 1) return { ok: false, error: 'Keep at least 1 employee.' };
  const idx = state.employees.findIndex((e) => e.id === employeeId);
  if (idx === -1) return { ok: false, error: 'Employee not found.' };
  const emp = state.employees[idx];
  releaseChair(state, emp);
  state.employees.splice(idx, 1);
  if (state.departments[emp.departmentId].managerId === emp.id) {
    state.departments[emp.departmentId].managerId = null;
  }
  state.toastText = `Released ${emp.name} from the team.`;
  state.toastTimer = 3.5;
  return { ok: true };
}

export function respondToEmployeeRequest(
  state: GameState,
  requestId: string,
  action: 'accept' | 'reject' | 'postpone'
): { ok: boolean; error?: string } {
  const req = state.requests.find((r) => r.id === requestId);
  if (!req || req.status !== 'pending') return { ok: false, error: 'Request already resolved.' };
  const emp = state.employees.find((e) => e.id === req.employeeId);

  if (action === 'postpone') {
    req.status = 'postponed';
    if (emp) emp.pendingRequestId = null;
    return { ok: true };
  }

  if (action === 'reject') {
    req.status = 'rejected';
    if (emp) {
      emp.happiness = clamp(emp.happiness - 10, 10, 100);
      emp.pendingRequestId = null;
      setBubble(emp, 'Maybe next time...', 'complaint', 'alert', 5);
    }
    return { ok: true };
  }

  if (req.kind === 'salary_raise') {
    if (emp) {
      emp.salaryPerDay += req.cost;
      emp.happiness = clamp(emp.happiness + 18, 0, 100);
      emp.lowHappyDays = 0;
      emp.pendingRequestId = null;
      setBubble(emp, 'Raise approved!', 'speech', 'money', 5);
    }
    req.status = 'accepted';
    return { ok: true };
  }

  if (emp?.assignedWorkstationId && (req.kind === 'computer_upgrade' || req.kind === 'chair_upgrade' || req.kind === 'desk_upgrade')) {
    const part = req.kind === 'computer_upgrade' ? 'computer' : req.kind === 'chair_upgrade' ? 'chair' : 'desk';
    const res = upgradeWorkstationPart(state, emp.assignedWorkstationId, part);
    if (!res.ok) return res;
    req.status = 'accepted';
    emp.pendingRequestId = null;
    return { ok: true };
  }

  req.status = 'accepted';
  if (emp) emp.pendingRequestId = null;
  return { ok: true };
}

export function respondToInvestor(
  state: GameState,
  investorId: string,
  action: 'accept' | 'reject' | 'negotiate'
): { ok: boolean; error?: string; message?: string } {
  const inv = state.investors.find((i) => i.id === investorId);
  if (!inv || inv.status !== 'active') return { ok: false, error: 'Proposal is no longer active.' };

  if (action === 'reject') {
    inv.status = 'rejected';
    return { ok: true, message: `Declined ${inv.investorName}'s offer.` };
  }

  if (action === 'negotiate') {
    if (inv.counterOfferCount >= 2 || inv.equityPct <= inv.minEquityPct) {
      inv.status = 'withdrawn';
      return { ok: false, error: `${inv.investorName} withdrew after negotiations stalled.` };
    }
    inv.counterOfferCount += 1;
    inv.equityPct = Math.max(inv.minEquityPct, inv.equityPct - 3);
    inv.offerCash = Math.round(inv.offerCash * 1.05);
    return { ok: true, message: `Counter accepted! New terms: ${formatMoney(inv.offerCash)} for ${inv.equityPct}% equity.` };
  }

  if (state.ownershipPct - inv.equityPct < 25) {
    return { ok: false, error: 'CEO must retain at least 25% ownership.' };
  }
  inv.status = 'accepted';
  state.cash += inv.offerCash;
  state.investorCapital += inv.offerCash;
  state.ownershipPct -= inv.equityPct;
  addLedger(
    state,
    nextId(state, 'tx_inv'),
    'income',
    'Investment',
    `${inv.firmName} (${inv.equityPct}% equity)`,
    inv.offerCash
  );
  recordLegacyInvestorStake(state, inv.investorName, inv.firmName, inv.offerCash, inv.equityPct);
  grantPlayerXp(state, 120);
  state.toastText = `Investment closed! +${formatMoney(inv.offerCash)} from ${inv.firmName}.`;
  state.toastTimer = 5;
  return { ok: true, message: `Closed ${formatMoney(inv.offerCash)} for ${inv.equityPct}% equity.` };
}

// ---------- City Map & Branches ----------

export function purchaseCityProperty(state: GameState, propertyId: string): { ok: boolean; error?: string } {
  const prop = state.cityProperties.find((p) => p.id === propertyId);
  if (!prop) return { ok: false, error: 'Property not found.' };
  if (prop.owned) return { ok: false, error: 'Already owned.' };
  if (state.level < prop.requiredLevel) {
    return { ok: false, error: `Requires CEO Level ${prop.requiredLevel}.` };
  }
  if (state.cash < prop.purchaseCost) {
    return { ok: false, error: `Need ${formatMoney(prop.purchaseCost)} cash.` };
  }
  state.cash -= prop.purchaseCost;
  state.totalExpenses += prop.purchaseCost;
  prop.owned = true;
  prop.branchLevel = 1;
  addLedger(state, nextId(state, 'tx_prop'), 'expense', 'Expansion', `Purchased ${prop.name} (${prop.district})`, prop.purchaseCost);
  const ownedCount = state.cityProperties.filter((p) => p.owned).length;
  updateMissionProgress(state, 'properties', ownedCount, true);
  updateAchievementProgress(state, 'properties', ownedCount, true);
  grantPlayerXp(state, 140);
  state.toastText = `Acquired ${prop.name}! Generates ${formatMoney(getBranchDailyIncome(prop, getOperatingRevenueMultiplier(state)))}/day.`;
  state.toastTimer = 5;
  return { ok: true };
}

export function upgradeCityProperty(state: GameState, propertyId: string): { ok: boolean; error?: string } {
  const prop = state.cityProperties.find((p) => p.id === propertyId);
  if (!prop || !prop.owned || prop.isHeadquarters) return { ok: false, error: 'Select an owned branch.' };
  if (prop.branchLevel >= MAX_UPGRADE_LEVEL) return { ok: false, error: 'Branch at max level.' };
  const cost = getBranchUpgradeCost(prop);
  if (state.cash < cost) return { ok: false, error: `Need ${formatMoney(cost)} cash.` };
  state.cash -= cost;
  state.totalExpenses += cost;
  prop.branchLevel += 1;
  state.upgradesPurchased += 1;
  addLedger(state, nextId(state, 'tx_brupg'), 'expense', 'Branch Upgrade', `${prop.name} Lv.${prop.branchLevel}`, cost);
  updateMissionProgress(state, 'upgrades', 1);
  updateAchievementProgress(state, 'upgrades', state.upgradesPurchased, true);
  grantPlayerXp(state, 70);
  state.toastText = `Upgraded ${prop.name} to Lv.${prop.branchLevel}!`;
  state.toastTimer = 4.5;
  return { ok: true };
}

export function togglePropertyManager(state: GameState, propertyId: string): { ok: boolean; error?: string } {
  const prop = state.cityProperties.find((p) => p.id === propertyId);
  if (!prop || !prop.owned || prop.isHeadquarters) return { ok: false, error: 'Select an owned branch.' };
  prop.managerAssigned = !prop.managerAssigned;
  state.toastText = prop.managerAssigned
    ? `Assigned branch manager to ${prop.name} (+15% income, +$450/day).`
    : `Removed branch manager from ${prop.name}.`;
  state.toastTimer = 4;
  return { ok: true };
}

// ---------- Business Contracts ----------

export function acceptContract(state: GameState, contractId: string): { ok: boolean; error?: string } {
  const ctr = state.contracts.find((c) => c.id === contractId);
  if (!ctr || ctr.status !== 'available') return { ok: false, error: 'Contract unavailable.' };
  if (state.contracts.filter((c) => c.status === 'active').length >= 3) {
    return { ok: false, error: 'Max 3 active contracts at once.' };
  }
  if (ctr.requiredDepartments) {
    for (const rd of ctr.requiredDepartments) {
      if (!state.employees.some((e) => e.departmentId === rd)) return { ok: false, error: `Requires at least 1 employee in ${state.departments[rd]?.name ?? rd}.` };
    }
  }
  if ((ctr.requiredEmployees ?? 1) > 1) {
    const inDept = state.employees.filter((e) => e.departmentId === ctr.departmentId).length;
    if (inDept < (ctr.requiredEmployees ?? 1)) return { ok: false, error: `Requires ${ctr.requiredEmployees} employees in ${state.departments[ctr.departmentId]?.name ?? ctr.departmentId} (you have ${inDept}).` };
  }
  ctr.status = 'active';
  ctr.deadlineDay = state.clock.day + ctr.durationDays;
  ctr.tasksCompleted = 0;
  // Phase 03: contract economics move with the market + CEO/executive commercial performance.
  const marketMultiplier = getOperatingRevenueMultiplier(state);
  if (Math.abs(marketMultiplier - 1) > 0.01) {
    ctr.rewardCash = Math.max(100, Math.round(ctr.rewardCash * marketMultiplier));
  }
  ensureAvailableContracts(state, 3);
  state.toastText = `Accepted "${ctr.title}" (${ctr.tasksRequired} ${ctr.departmentId} tasks).`;
  state.toastTimer = 4.5;
  return { ok: true };
}

export function cancelContract(state: GameState, contractId: string): { ok: boolean; error?: string } {
  const ctr = state.contracts.find((c) => c.id === contractId);
  if (!ctr || ctr.status !== 'active') return { ok: false, error: 'Contract not active.' };
  ctr.status = 'failed';
  const fee = Math.round(ctr.penaltyCash * 0.5);
  const paid = Math.min(state.cash, fee);
  state.cash -= paid;
  if (fee > paid) state.liabilities += fee - paid;
  state.totalExpenses += fee;
  addLedger(state, nextId(state, 'tx_cnl'), 'expense', 'Contract Fee', `Cancelled: ${ctr.title}`, fee);
  ensureAvailableContracts(state, 3);
  return { ok: true };
}

// ---------- Lucky Spin ----------

export function performLuckySpin(
  state: GameState,
  useFree: boolean,
  fixedIndex?: number
): { ok: boolean; error?: string; sliceIndex?: number; slice?: SpinSlice } {
  if (useFree) {
    if (!state.spinFreeAvailable) {
      return { ok: false, error: 'Free daily spin already used! Reset tomorrow.' };
    }
    state.spinFreeAvailable = false;
    state.lastFreeSpinDay = state.clock.day;
  } else {
    if (state.diamonds < SPIN_DIAMOND_COST) {
      return { ok: false, error: `Need ${SPIN_DIAMOND_COST} Diamonds.` };
    }
    state.diamonds -= SPIN_DIAMOND_COST;
  }

  const sliceIndex =
    typeof fixedIndex === 'number' && fixedIndex >= 0 && fixedIndex < LUCKY_SPIN_SLICES.length
      ? fixedIndex
      : Math.floor(Math.random() * LUCKY_SPIN_SLICES.length);
  const slice = LUCKY_SPIN_SLICES[sliceIndex];

  if (slice.kind === 'cash') {
    state.cash += slice.amount;
    addLedger(state, nextId(state, 'tx_spn'), 'income', 'Lucky Spin', `Won ${slice.label}`, slice.amount, 'reward');
  } else if (slice.kind === 'diamonds') {
    state.diamonds += slice.amount;
  } else if (slice.kind === 'energy') {
    state.energy = Math.min(state.maxEnergy, state.energy + slice.amount);
  } else if (slice.kind === 'xp') {
    grantPlayerXp(state, slice.amount);
  }

  state.spinsCount += 1;
  state.spinHistory.unshift({ id: nextId(state, 'sph'), day: state.clock.day, label: slice.label });
  if (state.spinHistory.length > 10) state.spinHistory.length = 10;
  updateMissionProgress(state, 'spins', 1);
  return { ok: true, sliceIndex, slice };
}

// ---------- Missions, Achievements, Daily Rewards, Level Up ----------

export function claimMissionReward(state: GameState, missionId: string): { ok: boolean } {
  const m = state.missions.find((x) => x.id === missionId);
  if (!m || m.claimed || m.progress < m.target) return { ok: false };
  m.claimed = true;
  state.cash += m.rewardCash;
  state.diamonds += m.rewardDiamonds;
  addLedger(state, nextId(state, 'tx_mis'), 'income', 'Mission Reward', m.title, m.rewardCash, 'reward');
  grantPlayerXp(state, 50);
  return { ok: true };
}

export function claimAchievement(state: GameState, achievementId: string): { ok: boolean } {
  const a = state.achievements.find((x) => x.id === achievementId);
  if (!a || a.claimed || a.progress < a.target) return { ok: false };
  a.claimed = true;
  state.diamonds += a.rewardDiamonds;
  grantPlayerXp(state, 60);
  state.toastText = `Achievement Unlocked: ${a.title} (+${a.rewardDiamonds} Gems)!`;
  state.toastTimer = 4.5;
  return { ok: true };
}

export function claimDailyReward(state: GameState): { ok: boolean; cash?: number; diamonds?: number } {
  if (state.dailyRewardClaimedToday) return { ok: false };
  const idx = (state.dailyRewardDay - 1) % DAILY_REWARDS.length;
  const r = DAILY_REWARDS[idx];
  state.dailyRewardClaimedToday = true;
  state.lastRewardDayNumber = state.clock.day;
  state.dailyRewardDay = (state.dailyRewardDay % DAILY_REWARDS.length) + 1;
  state.cash += r.cash;
  state.diamonds += r.diamonds;
  addLedger(state, nextId(state, 'tx_daily'), 'income', 'Daily Reward', `Day ${r.day} login bonus`, r.cash);
  return { ok: true, cash: r.cash, diamonds: r.diamonds };
}

export function dismissLevelUpBanner(state: GameState) {
  state.pendingLevelUp = null;
}

// ---------- Phase 02: Expansion, Equipment, Recruitment, Departments, Bank, Infrastructure ----------

export function unlockFloor(state: GameState, floorId: string): { ok: boolean; error?: string } {
  ensurePhase2Light(state);
  const floor = state.floors!.find((f) => f.id === floorId);
  if (!floor) return { ok: false, error: 'Floor not found.' };
  if (floor.unlocked) return { ok: false, error: 'Floor already unlocked.' };
  if (floorId === 'floor_2') return expandOfficeFloor(state);
  if (floorId === 'floor_3') {
    if (!state.floors!.find((f) => f.id === 'floor_2')?.unlocked) return { ok: false, error: 'Unlock Floor 2 first.' };
    if (state.cash < floor.unlockCost) return { ok: false, error: `Need ${formatMoney(floor.unlockCost)} cash.` };
    state.cash -= floor.unlockCost; state.totalExpenses += floor.unlockCost;
    floor.unlocked = true; state.dailyOfficeRent += 900; state.upgradesPurchased += 1;
    for (const ws of state.workstations) if ((ws.floorId ?? 'floor_1') === 'floor_3') ws.unlocked = true;
    for (const r of state.rooms ?? []) if (r.floorId === 'floor_3') { r.unlocked = true; r.level = Math.max(1, r.level); }
    addLedger(state, nextId(state, 'tx_fl3'), 'expense', 'Expansion', 'Unlocked Floor 3 Executive Deck', floor.unlockCost);
    grantPlayerXp(state, 150); state.toastText = 'Floor 3 Executive Deck unlocked!'; state.toastTimer = 5;
    return { ok: true };
  }
  return { ok: false, error: 'Unknown floor.' };
}

export function unlockRoom(state: GameState, roomId: string): { ok: boolean; error?: string } {
  ensurePhase2Light(state);
  const room = state.rooms!.find((r) => r.id === roomId);
  if (!room) return { ok: false, error: 'Room not found.' };
  if (room.unlocked) return { ok: false, error: 'Room already unlocked.' };
  const floor = state.floors!.find((f) => f.id === room.floorId);
  if (floor && !floor.unlocked) return { ok: false, error: `Unlock ${floor.name} first.` };
  if (state.cash < room.unlockCost) return { ok: false, error: `Need ${formatMoney(room.unlockCost)} cash.` };
  state.cash -= room.unlockCost; state.totalExpenses += room.unlockCost;
  room.unlocked = true; room.level = Math.max(1, room.level);
  addLedger(state, nextId(state, 'tx_room'), 'expense', 'Room Unlock', `Unlocked ${room.name}`, room.unlockCost);
  for (const emp of state.employees) emp.happiness = clamp(emp.happiness + 4, 0, 100);
  grantPlayerXp(state, 60); state.toastText = `${room.name} unlocked!`; state.toastTimer = 4;
  return { ok: true };
}

function syncRoomToFacade(state: GameState, room: OfficeRoom) {
  if (room.kind === 'meeting') state.officeUpgrades.meetingRoomLevel = Math.max(state.officeUpgrades.meetingRoomLevel, room.level);
  if (room.kind === 'kitchen') state.officeUpgrades.coffeeBarLevel = Math.max(state.officeUpgrades.coffeeBarLevel, room.level);
  if (room.kind === 'restroom') state.officeUpgrades.restroomLevel = Math.max(state.officeUpgrades.restroomLevel, room.level);
  if (room.kind === 'lounge') state.officeUpgrades.loungeLevel = Math.max(state.officeUpgrades.loungeLevel, room.level);
  if (room.kind === 'server') state.officeUpgrades.powerLevel = Math.max(state.officeUpgrades.powerLevel, room.level);
}

export function renovateRoom(state: GameState, roomId: string): { ok: boolean; error?: string; cost?: number } {
  ensurePhase2Light(state);
  const room = state.rooms!.find((r) => r.id === roomId);
  if (!room || !room.unlocked) return { ok: false, error: 'Room locked.' };
  if (room.level >= MAX_UPGRADE_LEVEL) return { ok: false, error: 'Room at max renovation level.' };
  const cost = Math.round(room.renovateCost * Math.pow(1.4, room.level - 1));
  if (state.cash < cost) return { ok: false, error: `Need ${formatMoney(cost)} cash.` };
  state.cash -= cost; state.totalExpenses += cost; room.level += 1; syncRoomToFacade(state, room);
  if (room.kind === 'restroom') state.cleanliness = 100;
  addLedger(state, nextId(state, 'tx_reno'), 'expense', 'Renovation', `${room.name} renovated to Lv.${room.level}`, cost);
  for (const emp of state.employees) emp.happiness = clamp(emp.happiness + 5, 0, 100);
  grantPlayerXp(state, 50); state.toastText = `${room.name} renovated to Lv.${room.level}!`; state.toastTimer = 4;
  return { ok: true, cost };
}

export function decorateRoom(state: GameState, roomId: string): { ok: boolean; error?: string; cost?: number } {
  ensurePhase2Light(state);
  const room = state.rooms!.find((r) => r.id === roomId);
  if (!room || !room.unlocked) return { ok: false, error: 'Room locked.' };
  if (room.decorationLevel >= MAX_UPGRADE_LEVEL) return { ok: false, error: 'Decoration at max.' };
  const cost = 1200 + room.decorationLevel * 900;
  if (state.cash < cost) return { ok: false, error: `Need ${formatMoney(cost)} cash.` };
  state.cash -= cost; state.totalExpenses += cost; room.decorationLevel += 1;
  state.officeUpgrades.decorLevel = Math.min(MAX_UPGRADE_LEVEL, state.officeUpgrades.decorLevel + (room.decorationLevel === 1 ? 1 : 0));
  addLedger(state, nextId(state, 'tx_deco'), 'expense', 'Decoration', `${room.name} decoration Lv.${room.decorationLevel}`, cost);
  for (const emp of state.employees) emp.happiness = clamp(emp.happiness + 4, 0, 100);
  grantPlayerXp(state, 35);
  return { ok: true, cost };
}

export function purchaseEquipment(state: GameState, catalogIndex: number, workstationId: string | null, roomId: string | null = null): { ok: boolean; error?: string; equipment?: EquipmentItem } {
  ensurePhase2Light(state);
  if (catalogIndex < 0 || catalogIndex >= EQUIPMENT_CATALOG.length) return { ok: false, error: 'Unknown equipment.' };
  if (workstationId && !state.workstations.some((w) => w.id === workstationId && w.unlocked)) return { ok: false, error: 'Workstation locked.' };
  const tpl = EQUIPMENT_CATALOG[catalogIndex];
  if (state.cash < tpl.purchaseCost) return { ok: false, error: `Need ${formatMoney(tpl.purchaseCost)} cash.` };
  state.cash -= tpl.purchaseCost; state.totalExpenses += tpl.purchaseCost; state.upgradesPurchased += 1;
  const eq = makeEquipment(state, catalogIndex, workstationId, roomId);
  state.equipment!.push(eq);
  addLedger(state, nextId(state, 'tx_eq'), 'expense', 'Equipment', `Purchased ${tpl.name}${workstationId ? ' for desk' : ''}`, tpl.purchaseCost);
  const occ = workstationId ? state.employees.find((e) => e.assignedWorkstationId === workstationId) : undefined;
  if (occ) { occ.happiness = clamp(occ.happiness + 5, 0, 100); occ.productivityCache = calculateEmployeeProductivity(state, occ); setBubble(occ, `New ${tpl.name}!`, 'thought', 'pc', 4); }
  updateMissionProgress(state, 'upgrades', 1); updateAchievementProgress(state, 'upgrades', state.upgradesPurchased, true);
  grantPlayerXp(state, 30);
  return { ok: true, equipment: eq };
}

export function repairEquipment(state: GameState, equipmentId: string): { ok: boolean; error?: string; cost?: number } {
  ensurePhase2Light(state);
  const eq = state.equipment!.find((e) => e.id === equipmentId);
  if (!eq) return { ok: false, error: 'Equipment not found.' };
  const cost = Math.round(250 + (100 - eq.condition) * 16);
  if (state.cash < cost) return { ok: false, error: `Need ${formatMoney(cost)} cash.` };
  const wasBroken = eq.broken;
  state.cash -= cost; state.totalExpenses += cost;
  eq.condition = 100; eq.broken = false;
  addLedger(state, nextId(state, 'tx_eqrep'), 'expense', 'Equipment Repair', `Repaired ${eq.name}`, cost);
  if (wasBroken) pushMessage(state, { senderName: 'Facilities', senderRole: 'Maintenance', category: 'manager', subject: `${eq.name} Repaired`, body: `${eq.name} is back to 100% condition.` });
  grantPlayerXp(state, 20);
  return { ok: true, cost };
}

export function upgradeEquipmentItem(state: GameState, equipmentId: string): { ok: boolean; error?: string; cost?: number } {
  ensurePhase2Light(state);
  const eq = state.equipment!.find((e) => e.id === equipmentId);
  if (!eq) return { ok: false, error: 'Equipment not found.' };
  if (eq.upgradeLevel >= MAX_UPGRADE_LEVEL) return { ok: false, error: 'Equipment at max upgrade.' };
  const cost = Math.round(eq.purchaseCost * 0.55 * (eq.upgradeLevel + 1));
  if (state.cash < cost) return { ok: false, error: `Need ${formatMoney(cost)} cash.` };
  state.cash -= cost; state.totalExpenses += cost;
  eq.upgradeLevel += 1; eq.productivityBonus = Number((eq.productivityBonus + 0.03).toFixed(3)); eq.quality = Math.min(100, eq.quality + 5); eq.condition = Math.min(100, eq.condition + 15); eq.broken = false;
  addLedger(state, nextId(state, 'tx_equpg'), 'expense', 'Equipment Upgrade', `Upgraded ${eq.name} to +${eq.upgradeLevel}`, cost);
  state.upgradesPurchased += 1; grantPlayerXp(state, 30);
  return { ok: true, cost };
}

export function replaceEquipment(state: GameState, equipmentId: string): { ok: boolean; error?: string; cost?: number } {
  ensurePhase2Light(state);
  const eq = state.equipment!.find((e) => e.id === equipmentId);
  if (!eq) return { ok: false, error: 'Equipment not found.' };
  const cost = Math.round(eq.purchaseCost * 0.8);
  if (state.cash < cost) return { ok: false, error: `Need ${formatMoney(cost)} cash.` };
  state.cash -= cost; state.totalExpenses += cost;
  eq.condition = 100; eq.broken = false; eq.upgradeLevel = 0; eq.quality = Math.min(100, eq.quality + 12);
  addLedger(state, nextId(state, 'tx_eqrpl'), 'expense', 'Equipment Replace', `Replaced ${eq.name}`, cost);
  grantPlayerXp(state, 25);
  return { ok: true, cost };
}

export function relocateEquipment(state: GameState, equipmentId: string, workstationId: string | null, roomId: string | null = null): { ok: boolean; error?: string } {
  ensurePhase2Light(state);
  const eq = state.equipment!.find((e) => e.id === equipmentId);
  if (!eq) return { ok: false, error: 'Equipment not found.' };
  if (workstationId && !state.workstations.some((w) => w.id === workstationId && w.unlocked)) return { ok: false, error: 'Workstation locked.' };
  eq.workstationId = workstationId; eq.roomId = roomId;
  state.toastText = `Relocated ${eq.name}.`; state.toastTimer = 3;
  return { ok: true };
}

export function sellEquipment(state: GameState, equipmentId: string): { ok: boolean; error?: string; value?: number } {
  ensurePhase2Light(state);
  const idx = state.equipment!.findIndex((e) => e.id === equipmentId);
  if (idx === -1) return { ok: false, error: 'Equipment not found.' };
  const eq = state.equipment![idx];
  const value = Math.max(50, Math.round(eq.purchaseCost * 0.35 * (eq.condition / 100) * (1 + eq.upgradeLevel * 0.2)));
  state.equipment!.splice(idx, 1);
  state.cash += value;
  addLedger(state, nextId(state, 'tx_eqsell'), 'income', 'Equipment Sale', `Sold ${eq.name}`, value, 'other');
  return { ok: true, value };
}

function createEmployeeFromCandidate(state: GameState, cand: CandidateProfile, wsId: string): Employee {
  const appearance = { ...cand.appearance };
  const isMgrTier = cand.tier === 'Department Manager' || cand.tier === 'Executive' || cand.tier === 'Team Leader';
  const emp: Employee = {
    id: nextId(state, 'emp'), name: cand.name, departmentId: cand.departmentId, position: cand.role,
    isManager: isMgrTier, level: cand.tier === 'Executive' ? 6 : cand.tier === 'Department Manager' ? 5 : cand.tier === 'Team Leader' ? 4 : cand.tier === 'Senior' || cand.tier === 'Specialist' ? 3 : cand.tier === 'Junior' ? 1 : 2,
    skill: cand.skill, xp: 0, happiness: cand.happiness, salaryPerDay: cand.salaryExpectation, appearance,
    scheduleStartHour: cand.tier === 'Executive' ? 9 : 8, scheduleEndHour: cand.tier === 'Executive' ? 19 : 18,
    assignedWorkstationId: wsId, state: 'entering_office', nextStateAfterWalk: null, stateTimer: 0.4,
    position2D: { ...OFFICE_POINTS.entranceOutside }, target2D: null, facingRad: Math.PI, waypoints: [], seated: false,
    needs: { energy: 95, hunger: 15, bladder: 10, social: 75, stress: 10, thirst: 20, comfort: 60, hygiene: 75, recreation: 65 },
    activeTask: null, completedTasksToday: 0, totalCompletedTasks: 0, totalRevenueGenerated: 0,
    bubble: { text: 'Happy to join!', kind: 'speech', icon: 'idea', timer: 6 },
    pendingRequestId: null, conversationPartnerId: null, walkPhase: 0, workAnimTime: 0, productivityCache: 100,
    lastPaidDay: state.clock.day, lowHappyDays: 0, lastReviewDay: 0,
    age: cand.age, education: cand.education, personality: cand.personality, tier: cand.tier,
    skills: { ...cand.skills }, motivation: clamp(Math.round(cand.happiness * 0.8), 10, 100), careerSatisfaction: cand.happiness,
    workEthic: cand.workEthic, potential: cand.potential, experienceYears: cand.experienceYears,
    managerId: state.departments[cand.departmentId]?.managerId ?? null, relationships: {}, workHistory: [`Hired as ${cand.role} (${cand.tier})`],
    shiftPattern: 'standard', weekendShift: false, overtimeApproved: false, leaveUntilDay: 0, totalSalaryEarned: 0,
    floorId: (state.workstations.find((w) => w.id === wsId)?.floorId ?? 'floor_1'),
  };
  emp.productivityCache = calculateEmployeeProductivity(state, emp);
  return emp;
}

export function hireCandidate(state: GameState, candidateId: string): { ok: boolean; error?: string; employee?: Employee } {
  ensurePhase2Light(state);
  const cand = (state.candidates ?? []).find((c) => c.id === candidateId && c.status === 'available');
  if (!cand) return { ok: false, error: 'Candidate unavailable.' };
  if (state.clock.day > cand.availableUntilDay) { cand.status = 'expired'; return { ok: false, error: 'Offer expired. Refresh candidates.' }; }
  const openWs = state.workstations.find((ws) => ws.unlocked && !ws.isExecutive && !state.employees.some((e) => e.assignedWorkstationId === ws.id) && ws.departmentId === cand.departmentId)
    ?? state.workstations.find((ws) => ws.unlocked && !ws.isExecutive && !state.employees.some((e) => e.assignedWorkstationId === ws.id));
  if (!openWs) return { ok: false, error: state.floorExpanded || (state.floors?.[1]?.unlocked) ? 'All open desks assigned.' : 'All unlocked desks full. Expand floor!' };
  if (state.cash < cand.hireCost) return { ok: false, error: `Need ${formatMoney(cand.hireCost)} hiring fee.` };
  state.cash -= cand.hireCost; state.totalExpenses += cand.hireCost;
  const emp = createEmployeeFromCandidate(state, cand, openWs.id);
  state.employees.push(emp);
  cand.status = 'hired';
  addLedger(state, nextId(state, 'tx_hire2'), 'expense', 'Recruitment', `Hired ${emp.name} (${cand.tier} ${cand.role})`, cand.hireCost);
  updateMissionProgress(state, 'hire', state.employees.length, true);
  if ((cand.tier === 'Department Manager' || cand.tier === 'Executive')) state.departments[cand.departmentId].managerId = emp.id;
  grantPlayerXp(state, 60);
  state.toastText = `Hired ${emp.name} (${cand.tier})!`; state.toastTimer = 4;
  return { ok: true, employee: emp };
}

export function demoteEmployee(state: GameState, employeeId: string): { ok: boolean; error?: string } {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Employee not found.' };
  if (emp.level <= 1) return { ok: false, error: 'Already at lowest level.' };
  emp.level -= 1; emp.skill = Math.max(10, emp.skill - 5); emp.salaryPerDay = Math.max(400, emp.salaryPerDay - 150);
  emp.happiness = clamp(emp.happiness - 14, 0, 100); emp.motivation = clamp((emp.motivation ?? 70) - 15, 5, 100);
  emp.careerSatisfaction = clamp((emp.careerSatisfaction ?? emp.happiness) - 15, 0, 100);
  emp.workHistory = [...(emp.workHistory ?? []), `Demoted to Lv.${emp.level}`];
  if (emp.isManager && emp.level < 4) { emp.isManager = false; if (state.departments[emp.departmentId]?.managerId === emp.id) state.departments[emp.departmentId].managerId = null; }
  emp.productivityCache = calculateEmployeeProductivity(state, emp);
  setBubble(emp, 'Demoted...', 'complaint', 'alert', 5);
  return { ok: true };
}

export function grantBonus(state: GameState, employeeId: string, amount: number = BONUS_AMOUNT): { ok: boolean; error?: string } {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Employee not found.' };
  const amt = Math.max(50, Math.round(amount));
  if (state.cash < amt) return { ok: false, error: `Need ${formatMoney(amt)} cash.` };
  state.cash -= amt; state.totalExpenses += amt;
  emp.happiness = clamp(emp.happiness + 12, 0, 100); emp.motivation = clamp((emp.motivation ?? 70) + 10, 5, 100); emp.careerSatisfaction = clamp((emp.careerSatisfaction ?? 65) + 8, 0, 100); emp.lowHappyDays = 0;
  emp.workHistory = [...(emp.workHistory ?? []), `Received bonus ${formatMoney(amt)}`];
  addLedger(state, nextId(state, 'tx_bonus'), 'expense', 'Bonuses', `Bonus for ${emp.name}`, amt);
  setBubble(emp, 'Bonus! Thank you!', 'speech', 'money', 5);
  grantPlayerXp(state, 20);
  return { ok: true };
}

export function grantLeave(state: GameState, employeeId: string, days: number = 2): { ok: boolean; error?: string } {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Employee not found.' };
  const d = clamp(Math.round(days), 1, 7);
  emp.leaveUntilDay = state.clock.day + d;
  emp.workHistory = [...(emp.workHistory ?? []), `Granted ${d}d leave`];
  emp.floorId = 'floor_1'; emp.targetFloorId = null; emp.pendingDestPos = null; emp.pendingAfterState = null; emp.rideProgress = 0;
  releaseChair(state, emp);
  emp.state = 'off_duty'; emp.position2D = { ...OFFICE_POINTS.entranceOutside }; emp.bubble = null;
  emp.needs.energy = clamp(emp.needs.energy + 25, 0, 100); emp.needs.stress = clamp(emp.needs.stress - 30, 0, 100);
  emp.happiness = clamp(emp.happiness + 8, 0, 100);
  state.toastText = `${emp.name} on leave for ${d} day(s).`; state.toastTimer = 3.5;
  return { ok: true };
}

export function setEmployeeSchedule(state: GameState, employeeId: string, startHour: number, endHour: number, pattern: ShiftPattern = 'standard'): { ok: boolean; error?: string } {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Employee not found.' };
  const s0 = clamp(Math.round(startHour), 0, 23); const e0 = clamp(Math.round(endHour), s0 + 1, 24);
  emp.scheduleStartHour = s0; emp.scheduleEndHour = e0; emp.shiftPattern = pattern; emp.weekendShift = pattern === 'weekend';
  emp.overtimeApproved = e0 > 18;
  emp.workHistory = [...(emp.workHistory ?? []), `Schedule set ${s0}:00-${e0}:00 (${pattern})`];
  return { ok: true };
}

export function transferEmployee(state: GameState, employeeId: string, departmentId: DepartmentId): { ok: boolean; error?: string } {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Employee not found.' };
  if (!state.departments[departmentId]) return { ok: false, error: 'Department not found.' };
  const from = state.departments[emp.departmentId]?.name ?? emp.departmentId;
  const res = reassignEmployeeDepartment(state, employeeId, departmentId);
  if (!res.ok) return res;
  emp.happiness = clamp(emp.happiness - 3, 0, 100);
  emp.workHistory = [...(emp.workHistory ?? []), `Transferred ${from} → ${state.departments[departmentId].name}`];
  emp.managerId = state.departments[departmentId]?.managerId ?? null;
  emp.activeTask = createTaskForEmployee(state, emp);
  return { ok: true };
}

export function createCustomDepartment(state: GameState, name: string): { ok: boolean; error?: string; department?: any } {
  ensurePhase2Light(state);
  const clean = name.trim().slice(0, 32);
  if (!clean) return { ok: false, error: 'Department name required.' };
  state.customDepartmentCounter = (state.customDepartmentCounter ?? 0) + 1;
  const id = `custom_${state.customDepartmentCounter}`;
  const colors = ['#64748b', '#db2777', '#0891b2', '#65a30d', '#9333ea'];
  const dept: any = { id, name: clean, color: colors[state.customDepartmentCounter % colors.length], managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.05, budgetPct: 100, kind: 'custom', custom: true, description: 'Player-created department.' };
  (state.departments as any)[id] = dept;
  pushMessage(state, { senderName: 'CEO Office', senderRole: 'Management', category: 'manager', subject: `New Department: ${clean}`, body: `Department "${clean}" created. Transfer employees into it from employee profiles.` });
  grantPlayerXp(state, 40);
  return { ok: true, department: dept };
}

export function switchViewFloor(state: GameState, floorId: string): { ok: boolean; error?: string } {
  ensurePhase2Light(state);
  const floor = state.floors!.find((f) => f.id === floorId);
  if (!floor) return { ok: false, error: 'Floor not found.' };
  if (!floor.unlocked) return { ok: false, error: `${floor.name} is locked. Unlock it in Expansion first.` };
  state.viewFloorId = floorId;
  state.toastText = `Viewing ${floor.name}`;
  state.toastTimer = 2.5;
  return { ok: true };
}

export function getViewFloorHeight(state: GameState): number {
  return floorHeightFor(state.viewFloorId ?? 'floor_1');
}

export function getDepartmentStats(state: GameState, departmentId: DepartmentId) {
  ensurePhase2Light(state);
  const dept: any = (state.departments as any)[departmentId];
  const members = state.employees.filter((e) => e.departmentId === departmentId);
  const avgProd = members.length ? Math.round(members.reduce((a, e) => a + calculateEmployeeProductivity(state, e), 0) / members.length) : 0;
  const workload = members.reduce((a, e) => a + e.completedTasksToday, 0);
  const wsIds = new Set(members.map((e) => e.assignedWorkstationId).filter(Boolean));
  const eqs = (state.equipment ?? []).filter((eq) => eq.workstationId && wsIds.has(eq.workstationId));
  const avgCond = eqs.length ? Math.round(eqs.reduce((a, e) => a + e.condition, 0) / eqs.length) : 100;
  const desks = state.workstations.filter((w) => w.departmentId === departmentId && w.unlocked).length;
  const activeCtr = state.contracts.filter((c) => c.departmentId === departmentId && c.status === 'active').length;
  return { department: dept, employees: members, headcount: members.length, avgProductivity: avgProd, workload, completedTasks: dept?.completedTasks ?? 0, revenueTotal: dept?.revenueTotal ?? 0, expensesTotal: dept?.expensesTotal ?? 0, equipmentCount: eqs.length, avgEquipmentCondition: avgCond, desks, activeContracts: activeCtr, budgetPct: dept?.budgetPct ?? 100, managerId: dept?.managerId ?? null };
}

export function assignDepartmentManager(state: GameState, departmentId: DepartmentId, employeeId: string | null): { ok: boolean; error?: string } {
  const dept: any = (state.departments as any)[departmentId];
  if (!dept) return { ok: false, error: 'Department not found.' };
  if (employeeId === null) { dept.managerId = null; return { ok: true }; }
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp || emp.departmentId !== departmentId) return { ok: false, error: 'Manager must belong to department.' };
  dept.managerId = emp.id; emp.isManager = true;
  for (const e of state.employees) if (e.departmentId === departmentId) e.managerId = emp.id;
  return { ok: true };
}

export function generateManagerRequests(state: GameState): ManagerRequest[] {
  ensurePhase2Light(state);
  state.managerRequests = state.managerRequests ?? [];
  const created: ManagerRequest[] = [];
  const pendingCount = state.managerRequests.filter((r) => r.status === 'pending').length;
  if (pendingCount >= 6) return created;
  for (const dept of Object.values(state.departments) as any[]) {
    if (created.length + pendingCount >= 6) break;
    const members = state.employees.filter((e) => e.departmentId === dept.id);
    const manager = dept.managerId ? state.employees.find((e) => e.id === dept.managerId) : members[0];
    const mgrName = manager?.name ?? `${dept.name} Lead`;
    const already = (kind: string) => state.managerRequests!.some((r) => r.departmentId === dept.id && r.kind === kind && r.createdAtDay >= state.clock.day - 1 && r.status !== 'rejected');
    const add = (kind: ManagerRequest['kind'], message: string, cost: number) => {
      const req: ManagerRequest = { id: nextId(state, 'mgr'), departmentId: dept.id, managerId: manager?.id ?? null, managerName: mgrName, kind, message, cost, status: 'pending', createdAtDay: state.clock.day };
      state.managerRequests!.unshift(req); created.push(req);
      pushMessage(state, { senderName: mgrName, senderRole: `${dept.name} Manager`, category: 'manager', subject: `${dept.name}: ${kind} request`, body: message });
    };
    if (members.length === 0) continue;
    // Broken/low equipment
    const wsIds = new Set(members.map((e) => e.assignedWorkstationId).filter(Boolean) as string[]);
    const eqs = (state.equipment ?? []).filter((eq) => eq.workstationId && wsIds.has(eq.workstationId));
    const brokenEq = eqs.find((eq) => eq.broken);
    const lowCond = eqs.length && eqs.reduce((a, e) => a + e.condition, 0) / eqs.length < 60;
    if (brokenEq && !already('maintenance')) add('maintenance', `Maintenance needed: our ${brokenEq.name} is broken and hurting output. Please authorize a repair visit.`, 1800);
    else if (lowCond && !already('equipment')) add('equipment', `Our computers are outdated (avg condition ${Math.round(eqs.reduce((a, e) => a + e.condition, 0) / eqs.length)}%). Productivity is decreasing — approve an equipment budget.`, 2600);
    // Active contract understaffed
    const ctr = state.contracts.find((c) => c.status === 'active' && c.departmentId === dept.id);
    if (ctr && members.length < (ctr.requiredEmployees ?? 1) && !already('hire')) add('hire', `Contract "${ctr.title}" needs ${(ctr.requiredEmployees ?? 1)} staff but we have ${members.length}. We need an additional employee.`, 3200);
    else if (members.length === 1 && state.clock.day > 1 && (state.clock.day * 3 + dept.name.length) % 5 === 0 && !already('hire')) add('hire', `Our ${dept.name} Department needs an additional employee to handle growing workload.`, 3200);
    // Budget
    if (dept.budgetPct < 100 && !already('budget')) add('budget', `We need an additional budget for the upcoming project. Current allocation is only ${dept.budgetPct}%.`, 1500);
    // Training when morale low
    const lowHappy = members.some((e) => e.happiness < 50);
    if (lowHappy && !already('training')) add('training', `Team morale is low in ${dept.name}. A training session would recommend boosting skills and motivation.`, TRAIN_COST);
    // Salary concern: unhappy member paid below the department average
    const unhappy = members.filter((e) => e.happiness < 58).sort((x, y) => x.salaryPerDay - y.salaryPerDay)[0];
    if (unhappy && !already('salary')) add('salary', `${unhappy.name} raised a salary concern (happiness ${Math.round(unhappy.happiness)}%, ${formatMoney(unhappy.salaryPerDay)}/day). A $150/day adjustment would retain them.`, 150);
    // Expansion: department has filled every desk assigned to it
    const deptDesks = state.workstations.filter((w) => w.departmentId === dept.id && w.unlocked).length;
    if (deptDesks > 0 && members.length >= deptDesks && !already('expansion')) add('expansion', `Our workspace is full (${members.length}/${deptDesks} desks). We request department expansion space.`, 8000);
    // Contract update: active contract making progress
    const progressCtr = state.contracts.find((c) => c.status === 'active' && c.departmentId === dept.id && c.tasksCompleted > 0);
    if (progressCtr && !already('contract')) add('contract', `Contract update: "${progressCtr.title}" is ${progressCtr.tasksCompleted}/${progressCtr.tasksRequired} tasks done. Team requests recognition for delivery.`, 0);
    // Infrastructure repair routed via IT/Ops
    if ((dept.id === 'it' || dept.id === 'operations') && state.infrastructure?.active && !already('repair')) add('repair', state.infrastructure.outageKind === 'power_outage' ? 'Power outage affecting the office. Please authorize repairs.' : `Infrastructure fault (${state.infrastructure.outageKind}) needs authorized repair.`, state.infrastructure.repairCost || 1800);
  }
  return created;
}

export function respondToManagerRequest(state: GameState, requestId: string, action: 'approve' | 'reject' | 'postpone'): { ok: boolean; error?: string; message?: string } {
  ensurePhase2Light(state);
  const req = (state.managerRequests ?? []).find((r) => r.id === requestId);
  if (!req || (req.status !== 'pending' && req.status !== 'postponed')) return { ok: false, error: 'Request already resolved.' };
  const manager = req.managerId ? state.employees.find((e) => e.id === req.managerId) : undefined;
  if (action === 'postpone') { req.status = 'postponed'; return { ok: true, message: 'Request postponed.' }; }
  if (action === 'reject') {
    req.status = 'rejected'; req.resolvedAtDay = state.clock.day;
    if (manager) { manager.happiness = clamp(manager.happiness - 6, 0, 100); setBubble(manager, 'Request declined...', 'complaint', 'alert', 4); }
    return { ok: true, message: 'Request rejected.' };
  }
  // approve
  if (state.cash < req.cost && req.kind !== 'budget') return { ok: false, error: `Need ${formatMoney(req.cost)} cash.` };
  let effect = '';
  if (req.kind === 'hire') {
    const cand = (state.candidates ?? []).find((c) => c.status === 'available' && c.departmentId === req.departmentId);
    if (cand) { const res = hireCandidate(state, cand.id); if (!res.ok) return res; effect = `Hired ${res.employee?.name} for ${state.departments[req.departmentId].name}.`; }
    else {
      // Spawn a dept-matched candidate and hire them if a desk is free
      refreshCandidates(state);
      const c2 = (state.candidates ?? []).find((c) => c.status === 'available' && c.departmentId === req.departmentId) ?? state.candidates?.[0];
      if (!c2) return { ok: false, error: 'No candidate available.' };
      const res = hireCandidate(state, c2.id); if (!res.ok) return res; effect = `Hired ${res.employee?.name}.`;
    }
  } else if (req.kind === 'equipment') {
    state.cash -= req.cost; state.totalExpenses += req.cost;
    const members = state.employees.filter((e) => e.departmentId === req.departmentId);
    const wsIds = new Set(members.map((e) => e.assignedWorkstationId).filter(Boolean) as string[]);
    let fixed = 0;
    for (const eq of state.equipment ?? []) if (eq.workstationId && wsIds.has(eq.workstationId)) { eq.condition = 100; eq.broken = false; fixed++; }
    if (fixed === 0) effect = 'Equipment budget allocated; desks serviced.';
    else effect = `Serviced ${fixed} equipment item(s) in ${state.departments[req.departmentId].name}.`;
    addLedger(state, nextId(state, 'tx_mgr_eq'), 'expense', 'Equipment', `${state.departments[req.departmentId].name} equipment service (${req.managerName})`, req.cost);
  } else if (req.kind === 'budget') {
    const dept: any = state.departments[req.departmentId];
    dept.budgetPct = clamp((dept.budgetPct ?? 100) + 25, 50, 150);
    effect = `${dept.name} budget raised to ${dept.budgetPct}%.`;
  } else if (req.kind === 'training') {
    state.cash -= req.cost; state.totalExpenses += req.cost;
    const members = state.employees.filter((e) => e.departmentId === req.departmentId).sort((a, b) => a.skill - b.skill);
    const target = members[0];
    if (target) { target.skill = Math.min(100, target.skill + 8); target.happiness = clamp(target.happiness + 10, 0, 100); target.motivation = clamp((target.motivation ?? 70) + 10, 5, 100); target.productivityCache = calculateEmployeeProductivity(state, target); setBubble(target, 'Training complete!', 'thought', 'idea', 5); }
    addLedger(state, nextId(state, 'tx_mgr_tr'), 'expense', 'Training', `${state.departments[req.departmentId].name} training session`, req.cost);
    effect = target ? `Trained ${target.name} (+8 skill).` : 'Training delivered.';
  } else if (req.kind === 'salary') {
    const members = state.employees.filter((e) => e.departmentId === req.departmentId).sort((x, y) => x.salaryPerDay - y.salaryPerDay);
    const target = members.find((e) => e.happiness < 58) ?? members[0];
    if (!target) return { ok: false, error: 'No employee to adjust.' };
    if (state.cash < req.cost) return { ok: false, error: `Need ${formatMoney(req.cost)} cash.` };
    // Salary raise is a recurring payroll commitment (no one-off charge beyond first-day goodwill is taken from cash)
    target.salaryPerDay += req.cost;
    target.happiness = clamp(target.happiness + 14, 0, 100);
    target.motivation = clamp((target.motivation ?? 70) + 8, 5, 100);
    target.careerSatisfaction = clamp((target.careerSatisfaction ?? 65) + 10, 0, 100);
    target.workHistory = [...(target.workHistory ?? []), `Salary raised to ${formatMoney(target.salaryPerDay)}/day after manager request`];
    setBubble(target, 'Raise approved!', 'speech', 'money', 5);
    effect = `Raised ${target.name} to ${formatMoney(target.salaryPerDay)}/day.`;
  } else if (req.kind === 'expansion') {
    const locked = (state.rooms ?? []).find((r) => !r.unlocked && state.floors?.find((f) => f.id === r.floorId)?.unlocked);
    if (locked && state.cash >= locked.unlockCost) {
      const res = unlockRoom(state, locked.id);
      if (!res.ok) return res;
      effect = `Expanded workspace: unlocked ${locked.name}.`;
    } else {
      const dept: any = state.departments[req.departmentId];
      dept.budgetPct = clamp((dept.budgetPct ?? 100) + 25, 50, 150);
      effect = `No room affordable right now — ${dept.name} budget raised to ${dept.budgetPct}% as expansion support.`;
    }
  } else if (req.kind === 'maintenance') {
    if (state.cash < req.cost) return { ok: false, error: `Need ${formatMoney(req.cost)} cash.` };
    state.cash -= req.cost; state.totalExpenses += req.cost;
    const members2 = state.employees.filter((e) => e.departmentId === req.departmentId);
    const wsIds2 = new Set(members2.map((e) => e.assignedWorkstationId).filter(Boolean) as string[]);
    let fixed2 = 0;
    for (const eq of state.equipment ?? []) if (eq.workstationId && wsIds2.has(eq.workstationId) && eq.broken) { eq.condition = 100; eq.broken = false; fixed2++; }
    addLedger(state, nextId(state, 'tx_mgr_mnt'), 'expense', 'Equipment Maintenance', `${state.departments[req.departmentId].name} maintenance visit`, req.cost);
    effect = fixed2 > 0 ? `Maintenance repaired ${fixed2} broken item(s) in ${state.departments[req.departmentId].name}.` : 'Maintenance visit completed; no broken items found.';
  } else if (req.kind === 'contract') {
    for (const e of state.employees) if (e.departmentId === req.departmentId) e.happiness = clamp(e.happiness + 4, 0, 100);
    effect = `Contract progress acknowledged — ${state.departments[req.departmentId].name} team morale boosted.`;
  } else if (req.kind === 'repair') {
    if (state.infrastructure?.active) { const r = startInfrastructureRepair(state); if (!r.ok) return r; effect = 'Infrastructure repair authorized and underway.'; }
    else effect = 'No active fault; facilities scheduled a check.';
  }
  req.status = 'approved'; req.resolvedAtDay = state.clock.day;
  pushMessage(state, { senderName: req.managerName, senderRole: `${state.departments[req.departmentId].name} Manager`, category: 'manager', subject: 'Request approved', body: effect || 'Your request was approved.' });
  state.toastText = effect || 'Manager request approved!'; state.toastTimer = 4;
  grantPlayerXp(state, 30);
  return { ok: true, message: effect };
}

export function getFinancialReport(state: GameState, period: 'daily' | 'weekly' | 'monthly' = 'weekly') {
  ensurePhase2Light(state);
  const days = period === 'daily' ? 1 : period === 'monthly' ? 30 : 7;
  const snaps = (state.financialHistory ?? []).slice(-days);
  const sum = (k: keyof FinancialSnapshot) => snaps.reduce((a, s) => a + (Number(s[k]) || 0), 0);
  // Daily totals include only operating income and remain accurate when the visible ledger is capped.
  const today = state.clock.day;
  const todayTotals = state.dailyTotals?.[String(today)];
  const todayIncome = todayTotals?.revenue ?? state.ledger
    .filter((l) => l.day === today && l.type === 'income' && (l.financialClass ?? inferFinancialClass(l.type, l.category)) === 'operating')
    .reduce((a, l) => a + l.amount, 0);
  const revenue = sum('revenue') + (period === 'daily' ? todayIncome : 0);
  const expenses = sum('expenses') + (period === 'daily' ? (todayTotals?.expenses ?? 0) : 0);
  return { period, days: snaps.length, revenue, expenses, payroll: sum('payroll'), rent: sum('rent'), electricity: sum('electricity'), maintenance: sum('maintenance'), profit: revenue - expenses, cash: Math.round(state.cash), snapshots: snaps };
}

export function getProfitAndLoss(state: GameState, maxEntries = 500) {
  const incomeByCat: Record<string, number> = {}; const expenseByCat: Record<string, number> = {};
  let revenue = 0, expenses = 0;
  for (const l of state.ledger.slice(0, maxEntries)) {
    const classification = l.financialClass ?? inferFinancialClass(l.type, l.category);
    if (classification === 'financing' || classification === 'transfer') continue;
    if (l.type === 'income') {
      if (classification !== 'operating') continue;
      revenue += l.amount; incomeByCat[l.category] = (incomeByCat[l.category] ?? 0) + l.amount;
    } else {
      if (classification === 'reward') continue;
      expenses += l.amount; expenseByCat[l.category] = (expenseByCat[l.category] ?? 0) + l.amount;
    }
  }
  return { revenue, expenses, profit: revenue - expenses, incomeByCat, expenseByCat, entries: state.ledger.length };
}

export function getCreditLimit(state: GameState): number {
  ensurePhase2Light(state);
  const propValue = state.cityProperties.filter((p) => p.owned && !p.isHeadquarters).reduce((a, p) => a + p.purchaseCost, 0);
  const base = 15000 + state.level * 15000 + Math.round(propValue * 0.25);
  return clamp(base, 10000, 500000);
}
export function getOutstandingLoanTotal(state: GameState): number {
  return (state.bank?.loans ?? []).filter((l) => l.status === 'active').reduce((a, l) => a + l.remaining, 0);
}
export function bankDeposit(state: GameState, amount: number): { ok: boolean; error?: string } {
  ensurePhase2Light(state);
  const amt = Math.floor(amount);
  if (!(amt > 0)) return { ok: false, error: 'Enter an amount.' };
  if (state.cash < amt) return { ok: false, error: 'Insufficient cash.' };
  state.cash -= amt; state.bank!.balance += amt;
  return { ok: true };
}
export function bankWithdraw(state: GameState, amount: number): { ok: boolean; error?: string } {
  ensurePhase2Light(state);
  const amt = Math.floor(amount);
  if (!(amt > 0)) return { ok: false, error: 'Enter an amount.' };
  if (state.bank!.balance < amt) return { ok: false, error: 'Insufficient bank balance.' };
  state.bank!.balance -= amt; state.cash += amt;
  return { ok: true };
}
export function takeLoan(state: GameState, amount: number): { ok: boolean; error?: string; loanId?: string } {
  ensurePhase2Light(state);
  const amt = Math.floor(amount);
  if (!(amt > 0)) return { ok: false, error: 'Enter an amount.' };
  const limit = getCreditLimit(state);
  if (getOutstandingLoanTotal(state) + amt > limit) return { ok: false, error: `Credit limit is ${formatMoney(limit)} (outstanding ${formatMoney(getOutstandingLoanTotal(state))}).` };
  const loan = { id: nextId(state, 'loan'), principal: amt, remaining: amt, dailyRate: LOAN_DAILY_RATE, startDay: state.clock.day, status: 'active' as const };
  state.bank!.loans.push(loan);
  state.cash += amt;
  addLedger(state, nextId(state, 'tx_loan'), 'income', 'Bank Loan', `Business loan ${loan.id} (${(LOAN_DAILY_RATE * 100).toFixed(1)}%/day interest)`, amt);
  state.totalRevenue += 0; // loans are liabilities, not revenue (ledger kept for audit)
  pushMessage(state, { senderName: 'Meridian Business Bank', senderRole: 'Banking', category: 'partner', subject: `Loan approved ${formatMoney(amt)}`, body: `Loan ${loan.id} disbursed. Daily interest ${(LOAN_DAILY_RATE * 100).toFixed(1)}% on outstanding balance. Repay from Banking.` });
  grantPlayerXp(state, 25);
  return { ok: true, loanId: loan.id };
}
export function repayLoan(state: GameState, loanId: string, amount: number): { ok: boolean; error?: string } {
  ensurePhase2Light(state);
  const loan = state.bank!.loans.find((l) => l.id === loanId && l.status === 'active');
  if (!loan) return { ok: false, error: 'Active loan not found.' };
  const amt = Math.min(Math.floor(amount), Math.round(loan.remaining));
  if (!(amt > 0)) return { ok: false, error: 'Enter an amount.' };
  // Repay from bank balance first, then cash
  let need = amt;
  const fromBank = Math.min(state.bank!.balance, need); state.bank!.balance -= fromBank; need -= fromBank;
  if (need > 0) {
    if (state.cash < need) return { ok: false, error: 'Insufficient cash + bank balance.' };
    state.cash -= need;
  }
  loan.remaining -= amt;
  if (loan.remaining <= 0) { loan.remaining = 0; loan.status = 'paid'; }
  addLedger(state, nextId(state, 'tx_repay'), 'expense', 'Loan Repayment', `Repaid loan ${loan.id}`, amt);
  return { ok: true };
}

export function triggerInfrastructureFault(state: GameState, kind: OutageKind, workstationId: string | null = null): { ok: boolean; error?: string } {
  ensurePhase2Light(state);
  if (kind === 'none') return { ok: false, error: 'No fault kind.' };
  const infra = state.infrastructure!;
  const serverLevel = getRoomByKind(state, 'server')?.level ?? state.officeUpgrades.powerLevel;
  const discount = Math.max(0.55, 1 - (serverLevel - 1) * 0.12);
  const baseCost = kind === 'power_outage' ? 2500 : kind === 'server_failure' ? 1800 : kind === 'network_failure' ? 1500 : 900;
  infra.active = true; infra.outageKind = kind; infra.workstationId = workstationId; infra.startedDay = state.clock.day;
  infra.repairProgress = 0; infra.repairing = false; infra.repairCost = Math.round(baseCost * discount);
  if (kind === 'computer_breakdown' && workstationId) {
    const ws = state.workstations.find((w) => w.id === workstationId);
    if (ws) ws.condition = Math.min(ws.condition, 18);
    const eq = (state.equipment ?? []).find((e) => e.workstationId === workstationId && e.category === 'computer');
    if (eq) { eq.condition = Math.min(eq.condition, 12); eq.broken = true; }
  }
  if (kind === 'server_failure') {
    const eq = (state.equipment ?? []).find((e) => e.roomId === 'room_server');
    if (eq) { eq.condition = Math.min(eq.condition, 15); eq.broken = true; }
  }
  const mgr = state.departments['it']?.managerId ? state.employees.find((e) => e.id === state.departments['it'].managerId) : state.employees.find((e) => e.departmentId === 'it') ?? state.employees.find((e) => e.departmentId === 'operations');
  pushMessage(state, { senderName: mgr?.name ?? 'Facilities Manager', senderRole: 'Infrastructure', category: 'manager', subject: `Fault: ${kind.replace(/_/g, ' ')}`, body: `An infrastructure fault occurred (${kind.replace(/_/g, ' ')}). Affected productivity${infra.generatorOwned ? ' is cushioned by the generator' : ' is reduced until repaired'}. Authorize repair (${formatMoney(infra.repairCost)}) from Infrastructure.` });
  if (mgr) setBubble(mgr, 'Infrastructure fault!', 'complaint', 'alert', 6);
  for (const emp of state.employees) if (emp.state === 'working') setBubble(emp, infra.generatorOwned ? 'On generator power...' : 'No power!', 'complaint', 'alert', 5);
  state.toastText = `Infrastructure fault: ${kind.replace(/_/g, ' ')}!`; state.toastTimer = 5;
  return { ok: true };
}

export function startInfrastructureRepair(state: GameState): { ok: boolean; error?: string; cost?: number } {
  ensurePhase2Light(state);
  const infra = state.infrastructure!;
  if (!infra.active) return { ok: false, error: 'No active fault.' };
  if (infra.repairing) return { ok: false, error: 'Repair already underway.' };
  if (state.cash < infra.repairCost) return { ok: false, error: `Need ${formatMoney(infra.repairCost)} cash.` };
  state.cash -= infra.repairCost; state.totalExpenses += infra.repairCost;
  infra.repairing = true; infra.repairProgress = 0;
  addLedger(state, nextId(state, 'tx_repair'), 'expense', 'Infrastructure Repair', `Repair authorized: ${infra.outageKind.replace(/_/g, ' ')}`, infra.repairCost);
  state.toastText = 'Repair crew dispatched...'; state.toastTimer = 4;
  return { ok: true, cost: infra.repairCost };
}

export function buyGenerator(state: GameState): { ok: boolean; error?: string } {
  ensurePhase2Light(state);
  if (state.infrastructure!.generatorOwned) return { ok: false, error: 'Generator already installed.' };
  if (state.cash < GENERATOR_COST) return { ok: false, error: `Need ${formatMoney(GENERATOR_COST)} cash.` };
  state.cash -= GENERATOR_COST; state.totalExpenses += GENERATOR_COST;
  state.infrastructure!.generatorOwned = true;
  addLedger(state, nextId(state, 'tx_gen'), 'expense', 'Infrastructure', 'Installed backup generator', GENERATOR_COST);
  grantPlayerXp(state, 60);
  state.toastText = 'Backup generator installed! Outages now cushioned.'; state.toastTimer = 4;
  return { ok: true };
}

export function rejectContractOffer(state: GameState, contractId: string): { ok: boolean; error?: string } {
  const ctr = state.contracts.find((c) => c.id === contractId);
  if (!ctr || ctr.status !== 'available') return { ok: false, error: 'Offer not available.' };
  ctr.status = 'failed';
  ensureAvailableContracts(state, 3);
  return { ok: true };
}


// ---------- Deterministic Offline Simulation ----------

const OFFLINE_RECEIPTS_KEY = 'ube_phase1_offline_receipts_v1';

function isOfflineWorkDay(state: GameState, day: number, emp: Employee): boolean {
  if ((state.holidays ?? []).includes(day)) return false;
  const weekend = ((day - 1) % 7 + 7) % 7 >= 5;
  return weekend ? Boolean(emp.weekendShift || emp.shiftPattern === 'weekend') : true;
}

function calculateOfflineWorkHours(state: GameState, emp: Employee, hours: number): number {
  let remaining = hours;
  let hour = ((state.clock.hour % 24) + 24) % 24;
  let day = state.clock.day;
  let workHours = 0;
  // Quarter-hour integration is deterministic and cheap for the capped offline window.
  while (remaining > 0.0001) {
    const step = Math.min(0.25, remaining);
    const midpoint = hour + step / 2;
    const dayAtMidpoint = day + Math.floor(midpoint / 24);
    const hourAtMidpoint = midpoint % 24;
    const inShift = hourAtMidpoint >= emp.scheduleStartHour && hourAtMidpoint < emp.scheduleEndHour;
    const onLeave = (emp.leaveUntilDay ?? 0) >= dayAtMidpoint;
    if (inShift && !onLeave && isOfflineWorkDay(state, dayAtMidpoint, emp)) workHours += step;
    remaining -= step;
    hour += step;
    if (hour >= 24) { hour -= 24; day += 1; }
  }
  return workHours;
}

function allocateOfflineContracts(state: GameState, tasksByDepartment: Record<string, number>) {
  const remainingByDepartment = { ...tasksByDepartment };
  const progress: Array<{ contractId: string; credit: number }> = [];
  const completed: Array<{ contractId: string; title: string; clientName: string; rewardCash: number }> = [];
  let payout = 0;
  const active = state.contracts
    .filter((contract) => contract.status === 'active')
    .sort((a, b) => a.deadlineDay - b.deadlineDay || a.id.localeCompare(b.id));
  for (const contract of active) {
    const available = remainingByDepartment[contract.departmentId] ?? 0;
    const needed = Math.max(0, contract.tasksRequired - contract.tasksCompleted);
    const credit = Math.min(available, needed);
    if (credit <= 0) continue;
    progress.push({ contractId: contract.id, credit });
    remainingByDepartment[contract.departmentId] = available - credit;
    if (contract.tasksCompleted + credit >= contract.tasksRequired) {
      completed.push({ contractId: contract.id, title: contract.title, clientName: contract.clientName, rewardCash: contract.rewardCash });
      payout += contract.rewardCash;
    }
  }
  return { progress, completed, payout };
}

type OfflineReceiptRecord = {
  key: string;
  saveId: string;
  startMs: number;
  endMs: number;
};
type OfflineReceipt = string | OfflineReceiptRecord;

function readOfflineReceipts(): OfflineReceipt[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_RECEIPTS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is OfflineReceipt => {
      if (typeof item === 'string') return true;
      if (!item || typeof item !== 'object') return false;
      const record = item as Partial<OfflineReceiptRecord>;
      return typeof record.key === 'string' && typeof record.saveId === 'string' && Number.isFinite(record.startMs) && Number.isFinite(record.endMs);
    });
  } catch {
    return [];
  }
}

function hasOfflineReceipt(key: string): boolean {
  return readOfflineReceipts().some((receipt) => typeof receipt === 'string' ? receipt === key : receipt.key === key);
}

function hasOverlappingOfflineReceipt(saveId: string, startMs: number, endMs: number): boolean {
  return readOfflineReceipts().some((receipt) => {
    if (typeof receipt === 'string' || receipt.saveId !== saveId) return false;
    // Touching periods are allowed; only a real overlap is a duplicate claim.
    return startMs < receipt.endMs && endMs > receipt.startMs;
  });
}

function markOfflineReceipt(key: string, saveId: string, startMs?: number, endMs?: number) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const receipts = readOfflineReceipts().filter((receipt) => (typeof receipt === 'string' ? receipt : receipt.key) !== key);
    if (Number.isFinite(startMs) && Number.isFinite(endMs)) {
      receipts.push({ key, saveId, startMs: startMs!, endMs: endMs! });
    } else {
      // Legacy exact-key receipt for reports created before period metadata existed.
      receipts.push(key);
    }
    window.localStorage.setItem(OFFLINE_RECEIPTS_KEY, JSON.stringify(receipts.slice(-100)));
  } catch {
    // The in-state receipt still prevents duplicates for this session.
  }
}

export function computeOfflineReport(state: GameState, elapsedSeconds: number): OfflineReport | null {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return null;
  const capped = Math.min(Math.max(0, Math.floor(elapsedSeconds)), MAX_OFFLINE_SECONDS);
  if (capped < 60) return null;
  ensureCorporate(state);

  // Keep the established game-time scale, but calculate actual shift overlap instead of
  // awarding a minimum task to every employee regardless of schedule or workplace.
  const awayHoursReal = capped / 3600;
  const simulatedWorkHours = Math.max(0.25, Number((awayHoursReal * 1.2).toFixed(1)));
  const marketMultiplier = getOperatingRevenueMultiplier(state);
  const tasksByDepartment: Record<string, number> = {};
  let tasksCompleted = 0;
  let taskRevenue = 0;

  for (const emp of state.employees) {
    const ws = state.workstations.find((item) => item.id === emp.assignedWorkstationId);
    if (!ws?.unlocked || ws.condition <= 5 || (ws.floorId ?? 'floor_1') !== (emp.floorId ?? 'floor_1')) continue;
    const duplicates = state.employees.filter((other) => other.assignedWorkstationId === ws.id).length;
    if (duplicates !== 1) continue;
    const workHours = calculateOfflineWorkHours(state, emp, simulatedWorkHours);
    if (workHours <= 0) continue;
    const template = TASK_TEMPLATES.find((item) => item.departmentId === emp.departmentId) ?? {
      type: 'ops_audit' as const,
      title: 'Custom Department Work',
      departmentId: emp.departmentId,
      requiredSkill: 1,
      durationSec: 12,
      baseRevenue: 600,
    };
    const productivity = calculateEmployeeProductivity(state, emp) / 100;
    const count = Math.floor(workHours * (SIM_SECONDS_PER_HOUR / template.durationSec) * productivity);
    if (count <= 0) continue;
    tasksCompleted += count;
    tasksByDepartment[emp.departmentId] = (tasksByDepartment[emp.departmentId] ?? 0) + count;
    taskRevenue += Math.round(count * template.baseRevenue * 0.85 * marketMultiplier);
  }

  const allocation = allocateOfflineContracts(state, tasksByDepartment);
  const contractPayout = allocation.payout;
  const grossRevenue = taskRevenue + contractPayout;
  const daysFraction = simulatedWorkHours / 24;
  const proj = calculateDailyNetProjection(state);
  const corporate = getCorporateDailyProjection(state);
  const branchIncome = Math.round(proj.branchIncome * daysFraction);
  const corporateIncome = Math.round(corporate.income * daysFraction);
  const corporateExpenses = Math.round(corporate.expenses * daysFraction);
  const salaryExpenses = Math.round(proj.payroll * daysFraction);
  const rentExpenses = Math.round(proj.rent * daysFraction);
  const electricityExpenses = Math.round(proj.electricity * daysFraction);
  const maintenanceExpenses = Math.round(proj.maintenance * daysFraction);
  const loanInterestById: Record<string, number> = {};
  let loanInterest = 0;
  for (const loan of state.bank?.loans ?? []) {
    if (loan.status !== 'active') continue;
    const interest = Math.round(loan.remaining * loan.dailyRate * daysFraction);
    loanInterestById[loan.id] = interest;
    loanInterest += interest;
  }
  const operatingExpenses = Math.round(
    MAINTENANCE_PER_HOUR * simulatedWorkHours +
    (proj.deptOverhead + proj.branchExpense) * daysFraction +
    corporateExpenses + electricityExpenses + maintenanceExpenses,
  );
  const taxableIncome = Math.max(0, grossRevenue + branchIncome + corporateIncome - salaryExpenses - rentExpenses - operatingExpenses - loanInterest);
  // Phase 03's configurable filing rate is authoritative once its slice exists;
  // legacy saves without it retain the Phase 04 corporate default.
  const integratedTaxRate = state.phase3?.taxConfig?.ratePct !== undefined
    ? state.phase3.taxConfig.ratePct / 100
    : state.corporate?.taxRate ?? 0.15;
  const taxExpenses = Math.round(taxableIncome * integratedTaxRate);
  // Loan interest is accrued into debt, not deducted from cash a second time.
  const netProfit = Math.round(grossRevenue + branchIncome + corporateIncome - salaryExpenses - rentExpenses - operatingExpenses - taxExpenses);
  const savedAt = Number.isFinite(state.lastSavedAtMs) ? state.lastSavedAtMs : Date.now() - capped * 1000;
  const periodStartMs = savedAt;
  const periodEndMs = savedAt + capped * 1000;
  const saveId = state.saveId || `legacy_${savedAt}`;
  const settlementKey = `offline:${saveId}:${periodStartMs}:${periodEndMs}`;

  return {
    awaySeconds: capped,
    simulatedWorkHours,
    tasksCompleted,
    grossRevenue,
    branchIncome,
    electricityExpenses,
    maintenanceExpenses,
    loanInterest,
    loanInterestById,
    accruedExpenses: loanInterest,
    equipmentConditionLoss: Math.min(18, Math.round(tasksCompleted * 0.04 * 10) / 10),
    salaryExpenses,
    rentExpenses,
    operatingExpenses,
    taxExpenses,
    corporateIncome,
    corporateExpenses,
    taskRevenue,
    contractPayout,
    marketMultiplier,
    settlementKey,
    periodStartMs,
    periodEndMs,
    tasksByDepartment,
    completedContracts: allocation.completed,
    contractProgress: allocation.progress,
    netProfit,
    claimed: false,
  };
}

export function applyOfflineReport(state: GameState, report: OfflineReport): boolean {
  if (!report) return false;
  if (report.claimed) {
    state.pendingOfflineReport = null;
    return false;
  }
  const nonNegativeFields = [
    report.awaySeconds, report.simulatedWorkHours, report.tasksCompleted, report.grossRevenue,
    report.branchIncome, report.salaryExpenses, report.rentExpenses, report.operatingExpenses,
    report.taskRevenue ?? 0, report.contractPayout ?? 0, report.taxExpenses ?? 0,
    report.corporateIncome ?? 0, report.corporateExpenses ?? 0, report.loanInterest ?? 0,
  ];
  if (nonNegativeFields.some((value) => !Number.isFinite(value) || value < 0) || !Number.isFinite(report.netProfit)) return false;
  if (!Number.isInteger(report.tasksCompleted) || !Number.isInteger(report.awaySeconds)) return false;
  const departmentCredits = Object.values(report.tasksByDepartment ?? {});
  if (departmentCredits.some((value) => !Number.isInteger(value) || value < 0)) return false;
  const hasStart = report.periodStartMs !== undefined;
  const hasEnd = report.periodEndMs !== undefined;
  if (hasStart !== hasEnd || (hasStart && (!Number.isFinite(report.periodStartMs) || !Number.isFinite(report.periodEndMs) || report.periodEndMs! <= report.periodStartMs!))) return false;
  const detailedAccounting = report.taskRevenue !== undefined || report.contractPayout !== undefined || report.corporateIncome !== undefined || report.taxExpenses !== undefined || hasStart;
  if (detailedAccounting) {
    const taskRevenue = report.taskRevenue ?? Math.max(0, report.grossRevenue - (report.contractPayout ?? 0));
    const expectedCashResult = taskRevenue + (report.contractPayout ?? 0) + report.branchIncome + (report.corporateIncome ?? 0)
      - report.salaryExpenses - report.rentExpenses - report.operatingExpenses - (report.taxExpenses ?? 0);
    if (report.netProfit !== expectedCashResult) return false;
  }
  const settlementKey = report.settlementKey ?? `offline:${state.saveId || 'legacy'}:${state.lastSavedAtMs || 'session'}:${state.clock.day}:${Math.round(state.simTimeSec * 100)}`;
  const hasPeriod = Number.isFinite(report.periodStartMs) && Number.isFinite(report.periodEndMs);
  const duplicate = state.lastOfflineSettlementKey === settlementKey || hasOfflineReceipt(settlementKey)
    || (hasPeriod && hasOverlappingOfflineReceipt(state.saveId || 'legacy', report.periodStartMs!, report.periodEndMs!));
  if (duplicate) {
    state.pendingOfflineReport = null;
    state.toastText = 'This offline period was already settled; no duplicate cash was awarded.';
    state.toastTimer = 4;
    return false;
  }

  const allocation = allocateOfflineContracts(state, report.tasksByDepartment ?? {});
  const progress = report.contractProgress ?? allocation.progress;
  const completed = report.completedContracts ?? allocation.completed;
  const progressByContract = new Map<string, number>();
  for (const item of progress) {
    const contract = state.contracts.find((entry) => entry.id === item.contractId);
    if (!contract || contract.status !== 'active' || !Number.isInteger(item.credit) || item.credit <= 0 || progressByContract.has(item.contractId)) return false;
    progressByContract.set(item.contractId, item.credit);
    if (item.credit > contract.tasksRequired - contract.tasksCompleted) return false;
  }
  const completedIds = new Set<string>();
  for (const item of completed) {
    const contract = state.contracts.find((entry) => entry.id === item.contractId);
    if (!contract || contract.status !== 'active' || completedIds.has(item.contractId) || !progressByContract.has(item.contractId)) return false;
    if (contract.tasksCompleted + (progressByContract.get(item.contractId) ?? 0) < contract.tasksRequired) return false;
    completedIds.add(item.contractId);
  }

  report.claimed = true;
  const taskRevenue = report.taskRevenue ?? Math.max(0, report.grossRevenue - (report.contractPayout ?? 0));
  const contractPayout = report.contractPayout ?? 0;
  const corporateIncome = report.corporateIncome ?? 0;
  const income = taskRevenue + contractPayout + report.branchIncome + corporateIncome;
  if (taskRevenue > 0) creditCash(state, nextId(state, 'tx_off_task'), 'Offline Task Revenue', `${report.tasksCompleted} productive tasks while away`, taskRevenue, { revenue: true, recentIncome: true });
  if (contractPayout > 0) creditCash(state, nextId(state, 'tx_off_contract'), 'Contract Payout', 'Contracts completed while away', contractPayout, { revenue: true, recentIncome: true });
  if (report.branchIncome > 0) creditCash(state, nextId(state, 'tx_off_branch'), 'Branch Income', 'Owned branches while away', report.branchIncome, { revenue: true, recentIncome: true });
  if (corporateIncome > 0) creditCash(state, nextId(state, 'tx_off_corp'), 'Corporate Portfolio Income', 'Acquired businesses and partnerships while away', corporateIncome, { revenue: true, recentIncome: true });

  if (report.salaryExpenses > 0) debitCash(state, nextId(state, 'tx_off_pay'), 'Payroll', 'Offline payroll settlement', report.salaryExpenses, 'operating');
  if (report.rentExpenses > 0) debitCash(state, nextId(state, 'tx_off_rent'), 'Office Rent', 'Offline office rent settlement', report.rentExpenses, 'operating');
  if (report.operatingExpenses > 0) debitCash(state, nextId(state, 'tx_off_opex'), 'Offline Operating Expenses', 'Utilities, maintenance, branches and portfolio costs', report.operatingExpenses, 'operating');
  if ((report.taxExpenses ?? 0) > 0) debitCash(state, nextId(state, 'tx_off_tax'), 'Corporate Tax', 'Offline corporate tax settlement', report.taxExpenses!, 'operating');

  // Accrued loan interest increases debt and expense, but is not deducted from cash again.
  let accruedInterest = 0;
  for (const loan of state.bank?.loans ?? []) {
    if (loan.status !== 'active') continue;
    const interest = report.loanInterestById?.[loan.id] ?? 0;
    if (interest <= 0) continue;
    loan.remaining += interest;
    accruedInterest += interest;
  }
  if (accruedInterest > 0 && state.bank) {
    state.bank.totalInterestPaid += accruedInterest;
    state.totalExpenses += accruedInterest;
    addLedger(state, nextId(state, 'tx_off_int'), 'expense', 'Loan Interest', 'Interest accrued while away', accruedInterest, 'operating');
  }

  for (const item of progress) {
    const contract = state.contracts.find((entry) => entry.id === item.contractId)!;
    contract.tasksCompleted = Math.min(contract.tasksRequired, contract.tasksCompleted + item.credit);
  }
  for (const item of completed) {
    const contract = state.contracts.find((entry) => entry.id === item.contractId)!;
    if (contract.status === 'completed') continue;
    contract.tasksCompleted = contract.tasksRequired;
    contract.status = 'completed';
    state.contractsCompletedCount += 1;
    updateMissionProgress(state, 'contracts', 1);
    updateAchievementProgress(state, 'contracts', state.contractsCompletedCount, true);
  }

  const conditionLoss = report.equipmentConditionLoss ?? 0;
  if (conditionLoss > 0) {
    for (const eq of state.equipment ?? []) {
      eq.condition = clamp(Math.round((eq.condition - conditionLoss) * 10) / 10, 0, 100);
      if (eq.condition <= 5) eq.broken = true;
    }
    for (const ws of state.workstations) if (ws.occupantId) ws.condition = clamp(ws.condition - conditionLoss * 0.15, 0, 100);
  }
  for (const event of state.activeEvents) {
    if (event.resolved) continue;
    event.remainingHours -= report.simulatedWorkHours;
    if (event.remainingHours <= 0) {
      event.resolved = true;
      state.eventHistory.unshift({ id: nextId(state, 'evlog'), day: state.clock.day, title: event.title, outcome: 'Ended during offline settlement', category: event.category });
    }
  }
  updateMissionProgress(state, 'tasks', report.tasksCompleted);
  updateAchievementProgress(state, 'tasks', report.tasksCompleted);
  updateMissionProgress(state, 'cash_earned', income);
  updateAchievementProgress(state, 'cash_earned', state.totalRevenue, true);
  state.lastOfflineSettlementKey = settlementKey;
  markOfflineReceipt(settlementKey, state.saveId || 'legacy', report.periodStartMs, report.periodEndMs);
  // Phase 03 corporate operations use their own cash/ledger path. The Phase 04 report
  // above remains the single office/accounting settlement and is never netted again.
  const p3Offline = phase3Offline(state, report.awaySeconds);
  if (p3Offline) {
    report.phase3Net = p3Offline.branchNet + p3Offline.partnershipNet + p3Offline.subsidiaryNet;
    report.phase3Summary = p3Offline.summary;
  }
  state.pendingOfflineReport = null;
  state.toastText = report.netProfit >= 0 ? `Offline cash result: +${formatMoney(report.netProfit)}!` : `Offline cash loss: ${formatMoney(report.netProfit)} — see report.`;
  state.toastTimer = 5;
  return true;
}


// ---------- Save & Restore (Local-First, v1 -> v2 migration!) ----------

export function serializeGameState(state: GameState): string {
  state.saveId = state.saveId || createSaveId();
  state.lastSavedAtMs = Date.now();
  state.saveVersion = SAVE_VERSION;
  state.saveIntegrity = createSaveIntegrity(state);
  return JSON.stringify(state);
}

function quarantineInvalidSave(raw: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SAVE_CORRUPTED_KEY, raw);
    window.localStorage.removeItem(SAVE_RECOVERY_KEY);
  } catch { /* Storage may be disabled; the caller still reports failure. */ }
}

function restorePhase4Fields(state: GameState, parsed: Partial<GameState>): void {
  const input = parsed as Partial<GameState>;
  state.saveId = input.saveId || `legacy_${input.lastSavedAtMs ?? 0}`;
  state.dailyTotals = input.dailyTotals ?? {};
  state.ledger = Array.isArray(input.ledger) ? input.ledger : [];
  state.loanInterestById = input.loanInterestById ?? {};
  state.accruedExpenses = input.accruedExpenses ?? 0;
  state.lastOfflineSettlementKey = input.lastOfflineSettlementKey;
  state.contractProgress = input.contractProgress ?? [];
  ensureCorporate(state);
  for (const entry of state.ledger) {
    if (!entry.financialClass) entry.financialClass = inferFinancialClass(entry.type, entry.category);
  }
}

export function validateAndRestoreGameState(raw: string | null): GameState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (parsed.saveIntegrity !== undefined && !verifySaveIntegrity(parsed)) return null;
    if (
      !parsed ||
      ![1, 2, 3, SAVE_VERSION].includes(parsed.version as number) ||
      typeof parsed.cash !== 'number' ||
      !Number.isFinite(parsed.cash) ||
      !Array.isArray(parsed.employees) ||
      !Array.isArray(parsed.workstations)
    ) {
      return null;
    }

    const base = createInitialGameState();
    const seenIds = new Set<string>();
    const validEmployees = (parsed.employees as Employee[])
      .filter((e) => {
        if (!e || typeof e.id !== 'string' || seenIds.has(e.id)) return false;
        seenIds.add(e.id);
        return true;
      })
      .map((e) => ({
        ...e,
        lowHappyDays: typeof e.lowHappyDays === 'number' ? e.lowHappyDays : 0,
        lastReviewDay: typeof e.lastReviewDay === 'number' ? e.lastReviewDay : 0,
      }));
    if (validEmployees.length === 0) return null;

    // Merge workstations so newly added expansion desks exist on migrated v1 saves
    const existingWsMap = new Map<string, Workstation>();
    for (const ws of parsed.workstations as Workstation[]) {
      if (ws && typeof ws.id === 'string') {
        existingWsMap.set(ws.id, { ...ws, unlocked: ws.unlocked !== undefined ? ws.unlocked : true });
      }
    }
    const mergedWorkstations = base.workstations.map((defWs) => {
      const saved = existingWsMap.get(defWs.id);
      if (!saved) return defWs;
      return {
        ...defWs,
        ...saved,
        unlocked: parsed.version === 1 ? defWs.unlocked || saved.occupantId !== null : saved.unlocked,
      };
    });

    // Merge departments with budgetPct default
    const mergedDepartments = { ...base.departments };
    if (parsed.departments) {
      for (const id of Object.keys(mergedDepartments) as DepartmentId[]) {
        if (parsed.departments[id]) {
          mergedDepartments[id] = {
            ...mergedDepartments[id],
            ...parsed.departments[id],
            budgetPct: clamp(parsed.departments[id].budgetPct ?? 100, 50, 150),
          };
        }
      }
      for (const id of Object.keys(parsed.departments as any)) {
        if (!(mergedDepartments as any)[id]) (mergedDepartments as any)[id] = { ...(parsed.departments as any)[id], budgetPct: clamp((parsed.departments as any)[id].budgetPct ?? 100, 50, 150) };
      }
    }

    const restored: GameState = {
      ...base,
      ...parsed,
      version: SAVE_VERSION,
      cash: Math.max(0, Math.round(parsed.cash)),
      diamonds: Math.max(0, Math.round(parsed.diamonds ?? base.diamonds)),
      ownershipPct: clamp(Math.round(parsed.ownershipPct ?? 100), 25, 100),
      investorCapital: Math.max(0, Math.round(parsed.investorCapital ?? 0)),
      liabilities: Math.max(0, Math.round(parsed.liabilities ?? 0)),
      dailyOfficeRent: Math.max(0, Math.round(parsed.dailyOfficeRent ?? base.dailyOfficeRent)),
      floorExpanded: Boolean(parsed.floorExpanded ?? false),
      contractsCompletedCount: Math.max(0, parsed.contractsCompletedCount ?? 0),
      eventsResolvedCount: Math.max(0, parsed.eventsResolvedCount ?? 0),
      spinsCount: Math.max(0, parsed.spinsCount ?? 0),
      officeUpgrades: {
        ...base.officeUpgrades,
        ...(parsed.officeUpgrades ?? {}),
      },
      departments: mergedDepartments,
      rooms: Array.isArray((parsed as any).rooms) && (parsed as any).rooms.length > 0 ? (parsed as any).rooms : base.rooms,
      floors: Array.isArray((parsed as any).floors) && (parsed as any).floors.length > 0 ? (parsed as any).floors : base.floors,
      equipment: Array.isArray((parsed as any).equipment) ? (parsed as any).equipment : [],
      candidates: Array.isArray((parsed as any).candidates) ? (parsed as any).candidates : base.candidates,
      managerRequests: Array.isArray((parsed as any).managerRequests) ? (parsed as any).managerRequests : [],
      bank: (parsed as any).bank && typeof (parsed as any).bank.balance === 'number' ? (parsed as any).bank : defaultBank(),
      infrastructure: (parsed as any).infrastructure ?? defaultInfrastructure(),
      financialHistory: Array.isArray((parsed as any).financialHistory) ? (parsed as any).financialHistory : [],
      holidays: Array.isArray((parsed as any).holidays) ? (parsed as any).holidays : [...OFFICE_HOLIDAYS],
      customDepartmentCounter: typeof (parsed as any).customDepartmentCounter === 'number' ? (parsed as any).customDepartmentCounter : 0,
      viewFloorId: typeof (parsed as any).viewFloorId === 'string' ? (parsed as any).viewFloorId : 'floor_1',
      workstations: mergedWorkstations,
      employees: validEmployees,
      cityProperties:
        Array.isArray(parsed.cityProperties) && parsed.cityProperties.length > 0
          ? parsed.cityProperties
          : base.cityProperties,
      contracts: Array.isArray(parsed.contracts) && parsed.contracts.length > 0 ? parsed.contracts : base.contracts,
      activeEvents: Array.isArray(parsed.activeEvents) ? parsed.activeEvents : [],
      eventHistory: Array.isArray(parsed.eventHistory) ? parsed.eventHistory : [],
      achievements:
        Array.isArray(parsed.achievements) && parsed.achievements.length > 0 ? parsed.achievements : base.achievements,
      spinFreeAvailable: parsed.spinFreeAvailable !== undefined ? parsed.spinFreeAvailable : true,
      lastFreeSpinDay: parsed.lastFreeSpinDay ?? 0,
      spinHistory: Array.isArray(parsed.spinHistory) ? parsed.spinHistory : [],
      settings: {
        ...base.settings,
        ...(parsed.settings ?? {}),
      },
      pendingOfflineReport: null,
      pendingLevelUp: null,
    };

    restored.version = SAVE_VERSION;
    restorePhase4Fields(restored, parsed);
    ensurePhase2(restored);
    ensurePhase3(restored);
    // Release orphaned chair locks & prevent double occupancy
    const claimed = new Set<string>();
    for (const ws of restored.workstations) {
      if (ws.occupantId) {
        const exists = restored.employees.some((e) => e.id === ws.occupantId);
        if (!exists || claimed.has(ws.occupantId)) ws.occupantId = null;
        else claimed.add(ws.occupantId);
      }
    }
    return restored;
  } catch {
    return null;
  }
}

export function saveToLocalStorage(state: GameState): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    state.saveStatus = 'saved';
    const serialized = serializeGameState(state);
    const integrity = verifySaveIntegrity(JSON.parse(serialized));
    if (!integrity) throw new Error('Save integrity generation failed');
    const previous = window.localStorage.getItem(SAVE_STORAGE_KEY);
    // Validate the candidate before replacing the only known-good save. Rotate only a
    // valid previous payload into the backup slot, preserving Phase 04 recovery semantics.
    if (previous) {
      const candidate = validateAndRestoreGameState(serialized);
      if (!candidate) return false;
    }
    const previousValid = previous ? validateAndRestoreGameState(previous) !== null : false;
    if (previous && previousValid && previous !== serialized) window.localStorage.setItem(SAVE_BACKUP_KEY, previous);
    window.localStorage.setItem(SAVE_STORAGE_KEY, serialized);
    window.localStorage.removeItem(SAVE_CORRUPTED_KEY);
    return true;
  } catch {
    state.saveStatus = 'error';
    return false;
  }
}

function getStoredBackup(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage.getItem(SAVE_BACKUP_KEY) ?? window.localStorage.getItem(SAVE_LEGACY_BACKUP_KEY);
}

function restoreValidBackup(): GameState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  const backup = getStoredBackup();
  if (!backup) return null;
  const state = validateAndRestoreGameState(backup);
  if (!state) {
    window.localStorage.removeItem(SAVE_BACKUP_KEY);
    return null;
  }
  try {
    window.localStorage.setItem(SAVE_RECOVERY_KEY, backup);
    window.localStorage.setItem(SAVE_STORAGE_KEY, backup);
    return state;
  } catch {
    return null;
  }
}

export function loadFromLocalStorage(nowMs = Date.now()): GameState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(SAVE_STORAGE_KEY); } catch { return null; }
  let state = validateAndRestoreGameState(raw);
  let source: 'primary' | 'backup' = 'primary';
  if (!state) {
    if (raw) quarantineInvalidSave(raw);
    state = restoreValidBackup();
    source = 'backup';
  }
  if (!state) return null;
  state.saveStatus = source === 'backup' ? 'recovered' : 'saved';
  const rawElapsed = (nowMs - (state.lastSavedAtMs || nowMs)) / 1000;
  const elapsedSec = Number.isFinite(rawElapsed) ? Math.min(Math.max(0, rawElapsed), MAX_OFFLINE_SECONDS) : 0;
  state.pendingOfflineReport = computeOfflineReport(state, elapsedSec);
  if (source === 'backup') state.toastText = 'Save recovered from backup.';
  return state;
}

export function restoreSavedBackup(nowMs = Date.now()): GameState | null {
  const state = restoreValidBackup();
  if (!state) return null;
  const elapsedSec = Math.min(MAX_OFFLINE_SECONDS, Math.max(0, (nowMs - (state.lastSavedAtMs || nowMs)) / 1000));
  state.pendingOfflineReport = computeOfflineReport(state, elapsedSec);
  return state;
}

export function hasSavedBackup(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  const raw = getStoredBackup();
  return raw ? validateAndRestoreGameState(raw) !== null : false;
}

export function clearSavedGame(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
      window.localStorage.removeItem(SAVE_BACKUP_KEY);
      window.localStorage.removeItem(SAVE_LEGACY_BACKUP_KEY);
      window.localStorage.removeItem(SAVE_RECOVERY_KEY);
      window.localStorage.removeItem(SAVE_CORRUPTED_KEY);
      window.localStorage.removeItem(OFFLINE_RECEIPTS_KEY);
    }
  } catch {
    // ignore
  }
}
