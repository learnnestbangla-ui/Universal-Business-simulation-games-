import type { Phase3State } from './phase3Types';

export type GameScreen = 'title' | 'playing' | 'paused';

export type ModalId =
  | 'none'
  | 'employees'
  | 'employee_detail'
  | 'office_info'
  | 'upgrades'
  | 'departments'
  | 'contracts'
  | 'messages'
  | 'investors'
  | 'missions'
  | 'achievements'
  | 'daily_reward'
  | 'lucky_spin'
  | 'finance'
  | 'settings'
  | 'about'
  | 'events'
  | 'city_map'
  | 'expansion'
  | 'recruitment'
  | 'banking'
  | 'infrastructure'
  | 'offline_report'
  | 'level_up'
  | 'save_confirm'
  | 'exit_confirm'
  | 'furniture_detail'
  | 'ceo'
  | 'empire';

export type DepartmentId =
  | 'management'
  | 'marketing'
  | 'finance'
  | 'hr'
  | 'development'
  | 'sales'
  | 'operations'
  | 'it'
  | 'rnd'
  | 'support'
  | (string & {});

export type EmployeeState =
  | 'entering_office'
  | 'walking'
  | 'finding_workstation'
  | 'sitting_down'
  | 'working'
  | 'thinking'
  | 'taking_break'
  | 'using_elevator'
  | 'drinking_coffee'
  | 'eating'
  | 'using_restroom'
  | 'talking'
  | 'gossiping'
  | 'checking_phone'
  | 'requesting_assistance'
  | 'complaining'
  | 'meeting_manager'
  | 'drinking_water'
  | 'relaxing'
  | 'on_leave'
  | 'leaving_office'
  | 'going_home'
  | 'off_duty';

export type BubbleKind = 'thought' | 'speech' | 'request' | 'complaint';

export interface CharacterAppearance {
  skinColor: string;
  hairColor: string;
  hairStyle: 'short' | 'parted' | 'spiky' | 'ponytail' | 'bob' | 'bun' | 'tophat';
  shirtColor: string;
  jacketColor: string;
  pantsColor: string;
  tieColor?: string;
  glasses?: boolean;
  beard?: boolean;
  suspenders?: boolean;
  isFemale?: boolean;
}

export interface Vec2 {
  x: number;
  z: number;
}

export type TaskType =
  | 'financial_report'
  | 'code_sprint'
  | 'marketing_campaign'
  | 'sales_pitch'
  | 'hr_review'
  | 'ops_audit'
  | 'it_support_ticket'
  | 'research_sprint'
  | 'customer_ticket'
  | 'strategy_deck';

export interface WorkTask {
  id: string;
  type: TaskType;
  title: string;
  requiredSkill: number;
  durationSec: number;
  progressSec: number;
  completed: boolean;
  baseRevenue: number;
  qualityMultiplier: number;
}

export interface EmployeeNeeds {
  energy: number;
  hunger: number;
  bladder: number;
  social: number;
  stress: number;
  thirst?: number;
  comfort?: number;
  hygiene?: number;
  recreation?: number;
}

export type EmployeeTier = 'Junior' | 'Regular' | 'Senior' | 'Specialist' | 'Team Leader' | 'Department Manager' | 'Executive';
export type ShiftPattern = 'standard' | 'morning' | 'evening' | 'weekend' | 'flex';

export interface CandidateProfile {
  id: string;
  name: string;
  age: number;
  role: string;
  departmentId: DepartmentId;
  tier: EmployeeTier;
  experienceYears: number;
  skill: number;
  skills: Record<string, number>;
  education: string;
  salaryExpectation: number;
  hireCost: number;
  personality: string;
  potential: number; // 0..100
  happiness: number;
  workEthic: number;
  appearance: CharacterAppearance;
  availableUntilDay: number;
  status: 'available' | 'hired' | 'expired';
  strengths: string[];
  weaknesses: string[];
}

export interface EquipmentItem {
  id: string;
  name: string;
  category: string;
  workstationId: string | null;
  roomId: string | null;
  quality: number; // 1..100
  condition: number; // 0..100
  upgradeLevel: number;
  energyWatts: number;
  productivityBonus: number; // ratio e.g. 0.12
  comfortBonus: number;
  purchaseCost: number;
  maintenancePerDay: number;
  broken: boolean;
}

export type RoomKind = 'entrance' | 'reception' | 'meeting' | 'executive' | 'lounge' | 'kitchen' | 'restroom' | 'server' | 'storage' | 'rnd' | 'work' | 'corridor';

export interface OfficeRoom {
  id: string;
  name: string;
  kind: RoomKind;
  floorId: string;
  point: Vec2;
  unlocked: boolean;
  level: number;
  decorationLevel: number;
  zone: string;
  description: string;
  unlockCost: number;
  renovateCost: number;
}

export interface OfficeFloor {
  id: string;
  name: string;
  level: number;
  unlocked: boolean;
  unlockCost: number;
  description: string;
}

export interface BankLoan {
  id: string;
  principal: number;
  remaining: number;
  dailyRate: number;
  startDay: number;
  status: 'active' | 'paid';
}

export interface BankAccount {
  balance: number;
  loans: BankLoan[];
  totalInterestPaid: number;
}

export type OutageKind = 'power_outage' | 'server_failure' | 'network_failure' | 'computer_breakdown' | 'none';

export interface InfrastructureState {
  outageKind: OutageKind;
  active: boolean;
  workstationId: string | null;
  startedDay: number;
  repairProgress: number; // 0..1
  repairing: boolean;
  repairCost: number;
  generatorOwned: boolean;
  lastConsumptionKwh: number;
  lastBill: number;
}

export interface ManagerRequest {
  id: string;
  departmentId: DepartmentId;
  managerId: string | null;
  managerName: string;
  kind: 'hire' | 'equipment' | 'budget' | 'repair' | 'training' | 'salary' | 'expansion' | 'maintenance' | 'contract';
  message: string;
  cost: number;
  status: 'pending' | 'approved' | 'rejected' | 'postponed';
  createdAtDay: number;
  resolvedAtDay?: number;
}

export interface FinancialSnapshot {
  day: number;
  revenue: number;
  expenses: number;
  payroll: number;
  rent: number;
  electricity: number;
  maintenance: number;
  profit: number;
  cash: number;
}


export interface EmployeeBubble {
  text: string;
  kind: BubbleKind;
  icon: 'pc' | 'chair' | 'coffee' | 'food' | 'restroom' | 'chat' | 'money' | 'chart' | 'clock' | 'idea' | 'bug' | 'alert' | 'sleep';
  timer: number;
}

export interface EmployeeRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  kind: 'computer_upgrade' | 'chair_upgrade' | 'desk_upgrade' | 'salary_raise' | 'break_time' | 'hire_more';
  message: string;
  cost: number;
  createdAtDay: number;
  status: 'pending' | 'accepted' | 'rejected' | 'postponed';
}

export interface Employee {
  id: string;
  name: string;
  departmentId: DepartmentId;
  position: string;
  isManager: boolean;
  level: number;
  skill: number;
  xp: number;
  happiness: number;
  salaryPerDay: number;
  appearance: CharacterAppearance;
  scheduleStartHour: number;
  scheduleEndHour: number;
  assignedWorkstationId: string | null;
  state: EmployeeState;
  nextStateAfterWalk: EmployeeState | null;
  stateTimer: number;
  position2D: Vec2;
  target2D: Vec2 | null;
  facingRad: number;
  waypoints: Vec2[];
  seated: boolean;
  needs: EmployeeNeeds;
  activeTask: WorkTask | null;
  completedTasksToday: number;
  totalCompletedTasks: number;
  totalRevenueGenerated: number;
  bubble: EmployeeBubble | null;
  pendingRequestId: string | null;
  conversationPartnerId: string | null;
  walkPhase: number;
  workAnimTime: number;
  productivityCache: number;
  lastPaidDay: number;
  lowHappyDays: number;
  lastReviewDay: number;
  // Phase 02 profile (optional for legacy literals; normalized at runtime)
  age?: number;
  education?: string;
  personality?: string;
  tier?: EmployeeTier;
  skills?: Record<string, number>;
  motivation?: number;
  careerSatisfaction?: number;
  workEthic?: number;
  potential?: number;
  experienceYears?: number;
  managerId?: string | null;
  relationships?: Record<string, number>;
  workHistory?: string[];
  shiftPattern?: ShiftPattern;
  weekendShift?: boolean;
  overtimeApproved?: boolean;
  floorId?: string;
  targetFloorId?: string | null;
  elevatorFromFloorId?: string | null;
  elevatorToFloorId?: string | null;
  rideProgress?: number;
  pendingDestPos?: Vec2 | null;
  pendingAfterState?: EmployeeState | null;
  leaveUntilDay?: number;
  totalSalaryEarned?: number;
}

export interface Workstation {
  id: string;
  label: string;
  departmentId: DepartmentId;
  isExecutive: boolean;
  unlocked: boolean;
  deskPos: Vec2;
  chairPos: Vec2;
  standPos: Vec2;
  facingRad: number;
  computerLevel: number;
  deskLevel: number;
  chairLevel: number;
  condition: number;
  occupantId: string | null;
  floorId?: string;
}

export interface OfficeUpgrades {
  decorLevel: number;
  coffeeBarLevel: number;
  restroomLevel: number;
  loungeLevel: number;
  lightingLevel: number;
  powerLevel: number;
  securityLevel: number;
  meetingRoomLevel: number;
}

export interface Department {
  id: DepartmentId;
  name: string;
  color: string;
  managerId: string | null;
  revenueTotal: number;
  expensesTotal: number;
  completedTasks: number;
  efficiencyBonus: number;
  budgetPct: number; // 50..150% budget allocation
  budgetPerDay?: number;
  kind?: string;
  custom?: boolean;
  description?: string;
}

export type BusinessCategory = 'tech' | 'retail' | 'media' | 'logistics' | 'finance';

export interface CityProperty {
  id: string;
  name: string;
  district: string;
  category: BusinessCategory;
  description: string;
  requiredLevel: number;
  purchaseCost: number;
  owned: boolean;
  branchLevel: number; // 1..5
  baseIncomePerDay: number; // integer USD generated via operating cycle
  dailyExpense: number;
  isHeadquarters?: boolean;
  mapX: number; // 0..100 % on interactive isometric city map
  mapY: number;
  color: string;
  managerAssigned: boolean;
}

export interface BusinessContract {
  id: string;
  clientName: string;
  title: string;
  departmentId: DepartmentId;
  tasksRequired: number;
  tasksCompleted: number;
  rewardCash: number;
  penaltyCash: number;
  deadlineDay: number;
  durationDays: number;
  recurring: boolean;
  status: 'available' | 'active' | 'completed' | 'failed';
  category?: string;
  difficulty?: 'Easy' | 'Normal' | 'Hard' | 'Emergency';
  requiredEmployees?: number;
  requiredDepartments?: DepartmentId[];
}

export type GameEventKind = 'demand_surge' | 'server_outage' | 'team_morale' | 'market_dip' | 'grant_bonus' | 'equipment_sale' | 'vip_client';

export interface ActiveGameEvent {
  id: string;
  kind: GameEventKind;
  title: string;
  description: string;
  category: 'positive' | 'negative' | 'opportunity';
  remainingHours: number;
  revenueMultiplier: number; // e.g. 1.25 or 0.8
  productivityMultiplier: number;
  actionLabel?: string;
  actionCost?: number;
  resolved: boolean;
  createdAtDay: number;
}

export interface EventLogEntry {
  id: string;
  day: number;
  title: string;
  outcome: string;
  category: 'positive' | 'negative' | 'opportunity';
}

export type MessageCategory =
  | 'manager'
  | 'employee'
  | 'partner'
  | 'investor'
  | 'event'
  | 'contract'
  | 'board'
  | 'executive'
  | 'competitor'
  | 'crisis'
  | 'finance';

export interface GameMessage {
  id: string;
  senderName: string;
  senderRole: string;
  category: MessageCategory;
  subject: string;
  body: string;
  day: number;
  timeLabel: string;
  read: boolean;
  linkedRequestId?: string;
  linkedInvestorId?: string;
  linkedContractId?: string;
  resolved?: boolean;
}

export interface InvestorProposal {
  id: string;
  investorName: string;
  firmName: string;
  offerCash: number;
  equityPct: number;
  riskTolerance: 'Low' | 'Medium' | 'High';
  focus: string;
  status: 'active' | 'accepted' | 'rejected' | 'withdrawn';
  counterOfferCount: number;
  minEquityPct: number;
}

export interface LedgerEntry {
  id: string;
  day: number;
  timeLabel: string;
  type: 'income' | 'expense';
  category: string;
  description: string;
  amount: number;
}

export interface Mission {
  id: string;
  title: string;
  description: string;
  kind: 'main' | 'daily' | 'weekly' | 'expansion';
  metric: 'tasks' | 'cash_earned' | 'upgrades' | 'hire' | 'contracts' | 'properties' | 'spins' | 'events';
  target: number;
  progress: number;
  rewardCash: number;
  rewardDiamonds: number;
  claimed: boolean;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  metric: 'tasks' | 'cash_earned' | 'properties' | 'level' | 'upgrades' | 'contracts';
  target: number;
  progress: number;
  rewardDiamonds: number;
  claimed: boolean;
}

export interface SpinSlice {
  id: string;
  label: string;
  color: string;
  kind: 'cash' | 'diamonds' | 'energy' | 'xp';
  amount: number;
}

export interface SpinHistoryEntry {
  id: string;
  day: number;
  label: string;
}

export interface OfflineReport {
  awaySeconds: number;
  simulatedWorkHours: number;
  tasksCompleted: number;
  grossRevenue: number;
  branchIncome: number;
  salaryExpenses: number;
  rentExpenses: number;
  operatingExpenses: number;
  netProfit: number;
  claimed: boolean;
  electricityExpenses?: number;
  maintenanceExpenses?: number;
  loanInterest?: number;
  equipmentConditionLoss?: number;
  /** Phase 03 offline corporate net (already applied to cash inside phase3Offline). */
  phase3Net?: number;
  phase3Summary?: string;
}

export interface GameSettings {
  soundEnabled: boolean;
  musicEnabled: boolean;
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  graphicsQuality: 'low' | 'balanced' | 'high';
  showBubbles: boolean;
}

export interface GameClock {
  day: number;
  hour: number;
  speed: 0 | 1 | 2 | 4;
}

export interface LevelUpBanner {
  newLevel: number;
  bonusCash: number;
  bonusDiamonds: number;
  unlockNote: string;
}

export interface GameState {
  version: number;
  playerName: string;
  companyName: string;
  level: number;
  xp: number;
  xpToNext: number;
  cash: number;
  diamonds: number;
  energy: number;
  maxEnergy: number;
  ownershipPct: number;
  investorCapital: number;
  liabilities: number;
  dailyOfficeRent: number;
  floorExpanded: boolean;
  totalRevenue: number;
  totalExpenses: number;
  cleanliness: number;
  upgradesPurchased: number;
  contractsCompletedCount: number;
  eventsResolvedCount: number;
  spinsCount: number;
  clock: GameClock;
  workstations: Workstation[];
  officeUpgrades: OfficeUpgrades;
  departments: Record<DepartmentId, Department>;
  employees: Employee[];
  cityProperties: CityProperty[];
  contracts: BusinessContract[];
  activeEvents: ActiveGameEvent[];
  eventHistory: EventLogEntry[];
  requests: EmployeeRequest[];
  messages: GameMessage[];
  investors: InvestorProposal[];
  ledger: LedgerEntry[];
  missions: Mission[];
  achievements: Achievement[];
  spinFreeAvailable: boolean;
  lastFreeSpinDay: number;
  spinHistory: SpinHistoryEntry[];
  dailyRewardDay: number;
  dailyRewardClaimedToday: boolean;
  lastRewardDayNumber: number;
  recentIncomeSamples: Array<{ timeSec: number; amount: number }>;
  simTimeSec: number;
  settings: GameSettings;
  lastSavedAtMs: number;
  pendingOfflineReport: OfflineReport | null;
  pendingLevelUp: LevelUpBanner | null;
  toastText: string;
  toastTimer: number;
  nextIdCounter: number;
  processedTxIds: string[];
  lastDailyReportDay: number;
  lastInvestorCheckDay: number;
  lastEventHour: number;
  // Phase 02 systems (defaulted during migration for v1/v2 saves)
  rooms?: OfficeRoom[];
  floors?: OfficeFloor[];
  equipment?: EquipmentItem[];
  candidates?: CandidateProfile[];
  managerRequests?: ManagerRequest[];
  bank?: BankAccount;
  infrastructure?: InfrastructureState;
  financialHistory?: FinancialSnapshot[];
  holidays?: number[];
  customDepartmentCounter?: number;
  viewFloorId?: string;
  /** Phase 03 corporate slice (CEO, investors, board, competitors, market, empire). */
  phase3?: Phase3State;
}
