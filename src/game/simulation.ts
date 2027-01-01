import {
  BASE_DAILY_OFFICE_RENT,
  CHARACTER_APPEARANCES,
  CONTRACT_POOL,
  DAILY_REWARDS,
  FLOOR_EXPANSION_COST,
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
  SAVE_VERSION,
  SIM_SECONDS_PER_HOUR,
  SPIN_DIAMOND_COST,
  TASK_TEMPLATES,
  TRAIN_COST,
  getBranchUpgradeCost,
  getChairUpgradeCost,
  getComputerUpgradeCost,
  getDeskUpgradeCost,
  getOfficeUpgradeCost,
} from './config';
import { findPath } from './pathfinding';
import type {
  ActiveGameEvent,
  BusinessContract,
  CityProperty,
  DepartmentId,
  Employee,
  EmployeeBubble,
  EmployeeRequest,
  GameEventKind,
  GameMessage,
  GameState,
  OfficeUpgrades,
  OfflineReport,
  SpinSlice,
  Vec2,
  WorkTask,
  Workstation,
} from './types';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function nextId(state: GameState, prefix: string): string {
  state.nextIdCounter += 1;
  return `${prefix}_${state.nextIdCounter}`;
}

export function formatClockTime(hourFloat: number): string {
  const hNorm = ((hourFloat % 24) + 24) % 24;
  const h = Math.floor(hNorm);
  const m = Math.floor((hNorm - h) * 60);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function formatMoney(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}$${abs.toLocaleString('en-US')}`;
}

export function formatCompactMoney(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  return `${sign}$${abs.toLocaleString('en-US')}`;
}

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

export function getBranchDailyIncome(prop: CityProperty): number {
  if (!prop.owned || prop.isHeadquarters) return 0;
  const levelMul = 1 + (prop.branchLevel - 1) * 0.35;
  const mgrMul = prop.managerAssigned ? 1.15 : 1;
  return Math.round(prop.baseIncomePerDay * levelMul * mgrMul);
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
  };
}

export function calculateEmployeeProductivity(state: GameState, emp: Employee): number {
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
  return Math.round(clamp(skillMul * equipMul * energyMul * happyMul * deptMul * officeMul * productivityMul * 100, 20, 320));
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
  return Math.round(Math.max(0, state.cash) + equipValue + upgradeSum * 3400 + propertyValue + floorBonus);
}

export function calculateOfficeValuation(state: GameState): number {
  const assets = calculateTotalAssets(state);
  const staffValue = state.employees.reduce((acc, e) => acc + e.skill * 140 + e.level * 1200, 0);
  const branchBonus = state.cityProperties
    .filter((p) => p.owned && !p.isHeadquarters)
    .reduce((acc, p) => acc + getBranchDailyIncome(p) * 3, 0);
  return Math.max(
    10000,
    Math.round(assets + staffValue + branchBonus + state.totalRevenue * 0.55 + state.investorCapital * 0.25 - state.liabilities)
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
} {
  const payroll = state.employees.reduce((acc, e) => acc + e.salaryPerDay, 0);
  const rent = state.dailyOfficeRent;
  const deptOverhead = calculateDailyDepartmentBudgetCost(state);
  let branchIncome = 0;
  let branchExpense = 0;
  for (const p of state.cityProperties) {
    branchIncome += getBranchDailyIncome(p);
    branchExpense += getBranchDailyExpense(p);
  }
  return { payroll, rent, deptOverhead, branchIncome, branchExpense };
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

function addLedger(
  state: GameState,
  txId: string,
  type: 'income' | 'expense',
  category: string,
  description: string,
  amount: number
) {
  const intAmount = Math.round(Math.max(0, amount));
  if (intAmount <= 0) return;
  if (state.processedTxIds.includes(txId)) return;
  state.processedTxIds.push(txId);
  if (state.processedTxIds.length > 250) {
    state.processedTxIds.splice(0, state.processedTxIds.length - 250);
  }
  state.ledger.unshift({
    id: txId,
    day: state.clock.day,
    timeLabel: formatClockTime(state.clock.hour),
    type,
    category,
    description,
    amount: intAmount,
  });
  if (state.ledger.length > 150) {
    state.ledger.length = 150;
  }
}

export function pushMessage(state: GameState, msg: Omit<GameMessage, 'id' | 'day' | 'timeLabel' | 'read'>) {
  state.messages.unshift({
    ...msg,
    id: nextId(state, 'msg'),
    day: state.clock.day,
    timeLabel: formatClockTime(state.clock.hour),
    read: false,
  });
  if (state.messages.length > 75) {
    state.messages.length = 75;
  }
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

function startWalkingTo(state: GameState, emp: Employee, target: Vec2, nextState: Employee['state']) {
  if (emp.seated) {
    releaseChair(state, emp);
    const ws = state.workstations.find((w) => w.id === emp.assignedWorkstationId);
    if (ws) {
      emp.position2D = { x: ws.standPos.x, z: ws.standPos.z };
    }
  }
  emp.target2D = { ...target };
  emp.waypoints = findPath(emp.position2D, target, state.workstations);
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
      graphicsQuality: 'high',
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
  };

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
      emp.waypoints = findPath(emp.position2D, OFFICE_POINTS.coffeeBar, state.workstations);
      emp.target2D = { ...OFFICE_POINTS.coffeeBar };
      setBubble(emp, 'Coffee time!', 'thought', 'coffee', 7);
    } else {
      emp.waypoints = findPath(emp.position2D, ws.standPos, state.workstations);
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

  return state;
}

export interface SimulationEvents {
  taskCompleted?: Array<{ employeeId: string; revenue: number; x: number; z: number; title: string }>;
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

function stepEmployeeAI(state: GameState, emp: Employee, dt: number, events: SimulationEvents) {
  const hour = state.clock.hour;
  const isWorkHours = hour >= emp.scheduleStartHour && hour < emp.scheduleEndHour;
  const isLunchHour = hour >= 12.0 && hour < 13.0;
  const ws = state.workstations.find((w) => w.id === emp.assignedWorkstationId);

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
        (emp.needs.stress > 70 ? 15 : 0),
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

  if (!isWorkHours && emp.state !== 'leaving_office' && emp.state !== 'going_home' && emp.state !== 'off_duty') {
    setBubble(emp, 'See you tomorrow!', 'speech', 'clock', 5);
    emp.conversationPartnerId = null;
    startWalkingTo(state, emp, OFFICE_POINTS.entranceOutside, 'going_home');
    emp.state = 'leaving_office';
    return;
  }

  if (isWorkHours && emp.state === 'off_duty') {
    emp.position2D = { ...OFFICE_POINTS.entranceOutside };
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
          startWalkingTo(state, emp, ws.standPos, 'sitting_down');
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
        startWalkingTo(state, emp, openWs.standPos, 'sitting_down');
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
          } else {
            emp.stateTimer = 3.5;
          }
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

      if (emp.needs.bladder >= 82) {
        setBubble(emp, 'Need restroom!', 'thought', 'restroom', 4);
        startWalkingTo(state, emp, OFFICE_POINTS.restroomInside, 'using_restroom');
        return;
      }
      if (emp.needs.energy <= 24) {
        setBubble(emp, 'Need coffee!', 'thought', 'coffee', 4);
        startWalkingTo(state, emp, OFFICE_POINTS.coffeeBar, 'drinking_coffee');
        return;
      }
      if (emp.needs.hunger >= 78 || (isLunchHour && emp.needs.hunger >= 48)) {
        const spot = emp.id.charCodeAt(emp.id.length - 1) % 2 === 0 ? OFFICE_POINTS.lunchTableA : OFFICE_POINTS.lunchTableB;
        setBubble(emp, 'Lunch time!', 'thought', 'food', 4);
        startWalkingTo(state, emp, spot, 'eating');
        return;
      }
      if (emp.needs.social <= 26 && state.employees.length > 1) {
        const idx = Math.floor((state.simTimeSec + emp.name.length) % (OFFICE_POINTS.chatSpots.length + 1));
        if (idx === OFFICE_POINTS.chatSpots.length) {
          setBubble(emp, 'Heading to meeting!', 'speech', 'chart', 4);
          startWalkingTo(state, emp, OFFICE_POINTS.meetingRoomSpot, 'meeting_manager');
        } else {
          const spot = OFFICE_POINTS.chatSpots[idx];
          setBubble(emp, 'Quick chat!', 'speech', 'chat', 4);
          startWalkingTo(state, emp, spot, 'gossiping');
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
        const revenue = Math.round(task.baseRevenue * task.qualityMultiplier * revenueMul);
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
        if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down');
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
        if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down');
        else emp.state = 'finding_workstation';
      }
      return;
    }

    case 'using_restroom': {
      emp.stateTimer -= dt;
      const rrBonus = 1 + (state.officeUpgrades.restroomLevel - 1) * 0.25;
      emp.needs.bladder = clamp(emp.needs.bladder - dt * 28 * rrBonus, 0, 100);
      if (emp.stateTimer <= 0) {
        if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down');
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
        emp.conversationPartnerId = null;
        if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down');
        else emp.state = 'finding_workstation';
      }
      return;
    }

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
        else if (ws) startWalkingTo(state, emp, ws.standPos, 'sitting_down');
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
      addLedger(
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
    }
  }
  const rent = state.dailyOfficeRent;
  const deptOverhead = calculateDailyDepartmentBudgetCost(state);
  let branchIncome = 0;
  let branchExpense = 0;
  for (const p of state.cityProperties) {
    branchIncome += getBranchDailyIncome(p);
    branchExpense += getBranchDailyExpense(p);
  }

  if (branchIncome > 0) {
    state.cash += branchIncome;
    state.totalRevenue += branchIncome;
    addLedger(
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
      addLedger(
        state,
        nextId(state, 'tx_pay'),
        'expense',
        'Payroll',
        `Day ${state.clock.day - 1} staff salaries (${state.employees.length} employees)`,
        payroll
      );
    }
    if (rent > 0) {
      addLedger(state, nextId(state, 'tx_rnt'), 'expense', 'Office Rent', `Day ${state.clock.day - 1} HQ lease`, rent);
    }
    if (deptOverhead > 0) {
      addLedger(
        state,
        nextId(state, 'tx_dept'),
        'expense',
        'Dept Budgets',
        `Boosted department budgets overhead`,
        deptOverhead
      );
    }
    if (branchExpense > 0) {
      addLedger(
        state,
        nextId(state, 'tx_brexp'),
        'expense',
        'Branch Costs',
        `Owned City Properties daily upkeep`,
        branchExpense
      );
    }
  }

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
    if (state.cash >= MAINTENANCE_PER_HOUR) {
      state.cash -= MAINTENANCE_PER_HOUR;
      state.totalExpenses += MAINTENANCE_PER_HOUR;
    }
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

  for (const emp of state.employees) {
    stepEmployeeAI(state, emp, simDt, events);
  }
  applyWalkingCollisionSeparation(state.employees, simDt);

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
  state.dailyOfficeRent += 600;
  for (const ws of state.workstations) {
    ws.unlocked = true;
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

export function reassignEmployeeDepartment(state: GameState, employeeId: string, departmentId: DepartmentId): { ok: boolean } {
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false };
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
    startWalkingTo(state, emp, targetWs.standPos, 'sitting_down');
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
  state.totalRevenue += inv.offerCash;
  addLedger(
    state,
    nextId(state, 'tx_inv'),
    'income',
    'Investment',
    `${inv.firmName} (${inv.equityPct}% equity)`,
    inv.offerCash
  );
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
  state.toastText = `Acquired ${prop.name}! Generates ${formatMoney(getBranchDailyIncome(prop))}/day.`;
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
  ctr.status = 'active';
  ctr.deadlineDay = state.clock.day + ctr.durationDays;
  ctr.tasksCompleted = 0;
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
    state.totalRevenue += slice.amount;
    addLedger(state, nextId(state, 'tx_spn'), 'income', 'Lucky Spin', `Won ${slice.label}`, slice.amount);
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
  state.totalRevenue += m.rewardCash;
  addLedger(state, nextId(state, 'tx_mis'), 'income', 'Mission Reward', m.title, m.rewardCash);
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

// ---------- Deterministic Offline Simulation ----------

export function computeOfflineReport(state: GameState, elapsedSeconds: number): OfflineReport | null {
  const capped = Math.min(Math.max(0, Math.floor(elapsedSeconds)), MAX_OFFLINE_SECONDS);
  if (capped < 60) return null;

  const awayHoursReal = capped / 3600;
  const simulatedWorkHours = Math.max(0.25, Number((awayHoursReal * 1.2).toFixed(1)));
  let tasksCompleted = 0;
  let grossRevenue = 0;

  for (const emp of state.employees) {
    const prod = calculateEmployeeProductivity(state, emp) / 100;
    const tasksPerWorkHour = 1.6 * prod;
    const count = Math.max(1, Math.floor(tasksPerWorkHour * simulatedWorkHours));
    const deptTpl = TASK_TEMPLATES.find((t) => t.departmentId === emp.departmentId) ?? TASK_TEMPLATES[0];
    tasksCompleted += count;
    grossRevenue += Math.round(count * deptTpl.baseRevenue * 0.85);
  }

  const daysFraction = simulatedWorkHours / 10;
  const proj = calculateDailyNetProjection(state);
  const branchIncome = Math.round(proj.branchIncome * daysFraction);
  const salaryExpenses = Math.round(proj.payroll * daysFraction);
  const rentExpenses = Math.round(proj.rent * daysFraction);
  const operatingExpenses = Math.round(
    MAINTENANCE_PER_HOUR * simulatedWorkHours + (proj.deptOverhead + proj.branchExpense) * daysFraction
  );
  const netProfit = Math.max(0, grossRevenue + branchIncome - salaryExpenses - rentExpenses - operatingExpenses);

  return {
    awaySeconds: capped,
    simulatedWorkHours,
    tasksCompleted,
    grossRevenue,
    branchIncome,
    salaryExpenses,
    rentExpenses,
    operatingExpenses,
    netProfit,
    claimed: false,
  };
}

export function applyOfflineReport(state: GameState, report: OfflineReport): boolean {
  if (!report || report.claimed) return false;
  report.claimed = true;
  state.cash += report.netProfit;
  state.totalRevenue += report.grossRevenue + report.branchIncome;
  state.totalExpenses += report.salaryExpenses + report.rentExpenses + report.operatingExpenses;

  // Advance active contracts realistically with simulated offline tasks
  let remainingTasks = report.tasksCompleted;
  for (const ctr of state.contracts) {
    if (ctr.status !== 'active' || remainingTasks <= 0) continue;
    const credit = Math.min(remainingTasks, Math.max(1, Math.floor(remainingTasks / 3)));
    ctr.tasksCompleted = Math.min(ctr.tasksRequired, ctr.tasksCompleted + credit);
    remainingTasks -= credit;
    if (ctr.tasksCompleted >= ctr.tasksRequired) {
      ctr.status = 'completed';
      state.contractsCompletedCount += 1;
      state.cash += ctr.rewardCash;
      state.totalRevenue += ctr.rewardCash;
      addLedger(
        state,
        nextId(state, 'tx_offctr'),
        'income',
        'Contract Payout',
        `Completed while away: ${ctr.title}`,
        ctr.rewardCash
      );
      updateMissionProgress(state, 'contracts', 1);
      updateAchievementProgress(state, 'contracts', state.contractsCompletedCount, true);
    }
  }

  updateMissionProgress(state, 'tasks', report.tasksCompleted);
  updateAchievementProgress(state, 'tasks', report.tasksCompleted);
  updateMissionProgress(state, 'cash_earned', report.grossRevenue + report.branchIncome);
  updateAchievementProgress(state, 'cash_earned', state.totalRevenue, true);
  addLedger(
    state,
    nextId(state, 'tx_off'),
    'income',
    'Offline Earnings',
    `${report.tasksCompleted} tasks + branches while away (${report.simulatedWorkHours}h)`,
    report.netProfit
  );
  state.pendingOfflineReport = null;
  state.toastText = `Offline earnings collected: +${formatMoney(report.netProfit)}!`;
  state.toastTimer = 4.5;
  return true;
}

// ---------- Save & Restore (Local-First, v1 -> v2 migration!) ----------

export function serializeGameState(state: GameState): string {
  state.lastSavedAtMs = Date.now();
  return JSON.stringify(state);
}

export function validateAndRestoreGameState(raw: string | null): GameState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (
      !parsed ||
      (parsed.version !== 1 && parsed.version !== SAVE_VERSION) ||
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
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(SAVE_STORAGE_KEY, serializeGameState(state));
    return true;
  } catch {
    return false;
  }
}

export function loadFromLocalStorage(nowMs = Date.now()): GameState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    const state = validateAndRestoreGameState(raw);
    if (!state) return null;
    const elapsedSec = Math.max(0, (nowMs - (state.lastSavedAtMs || nowMs)) / 1000);
    const report = computeOfflineReport(state, elapsedSec);
    if (report) {
      state.pendingOfflineReport = report;
    }
    return state;
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}
