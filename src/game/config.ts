import type {
  Achievement,
  BusinessContract,
  CharacterAppearance,
  CityProperty,
  Department,
  DepartmentId,
  EquipmentItem,
  OfficeFloor,
  OfficeRoom,
  InvestorProposal,
  Mission,
  SpinSlice,
  TaskType,
  Workstation,
} from './types';

export const SAVE_STORAGE_KEY = 'ube_phase1_save_v1';
export const SAVE_BACKUP_KEY = 'ube_phase1_save_v1_backup';
/** Phase 03 used this slot before the shared Phase 04 key was introduced. */
export const SAVE_LEGACY_BACKUP_KEY = `${SAVE_STORAGE_KEY}__backup`;
export const SAVE_RECOVERY_KEY = 'ube_phase1_save_v1_recovery';
export const SAVE_CORRUPTED_KEY = 'ube_phase1_save_v1_corrupted';
export const SAVE_VERSION = 4;

// Office interior dimensions (single source of truth for 3D scene & A* grid)
export const OFFICE_BOUNDS = {
  minX: -10,
  maxX: 10,
  minZ: -7.5,
  maxZ: 7.5,
  cellSize: 0.5,
  cols: 40,
  rows: 30,
};

export const OFFICE_POINTS = {
  entranceOutside: { x: 0.0, z: 9.0 },
  entranceInside: { x: 0.0, z: 6.4 },
  lobbyCenter: { x: 0.0, z: 3.4 },
  coffeeBar: { x: -7.4, z: -2.0 },
  vendingMachine: { x: -7.4, z: -5.4 },
  waterCooler: { x: -7.4, z: -3.8 },
  lunchTableA: { x: -7.1, z: 1.8 },
  lunchTableB: { x: -8.2, z: 3.1 },
  restroomDoorOut: { x: 4.9, z: 3.8 },
  restroomInside: { x: 7.4, z: 4.6 },
  restroomSink: { x: 7.5, z: 2.8 },
  meetingRoomSpot: { x: -7.6, z: 5.5 },
  serverRoomSpot: { x: 2.2, z: -5.8 },
  loungeSpotA: { x: 2.6, z: 4.1 },
  loungeSpotB: { x: 2.6, z: 5.2 },
  managerMeetSpot: { x: 7.0, z: -2.8 },
  chatSpots: [
    { x: -1.4, z: 3.2 },
    { x: 1.8, z: -0.6 },
    { x: -6.9, z: -3.2 },
    { x: 2.2, z: 2.2 },
  ],
};

export interface RectObstacle {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const STATIC_OBSTACLES: RectObstacle[] = [
  // Break room fixtures against west wall
  { id: 'vending', minX: -9.8, maxX: -8.2, minZ: -6.4, maxZ: -4.9 },
  { id: 'cooler', minX: -9.6, maxX: -8.3, minZ: -4.4, maxZ: -3.3 },
  { id: 'coffee_counter', minX: -9.8, maxX: -8.2, minZ: -2.9, maxZ: -0.9 },
  { id: 'lunch_table', minX: -8.9, maxX: -7.6, minZ: 1.1, maxZ: 2.5 },
  // Server / Power room rack along north-center wall
  { id: 'server_rack', minX: 2.6, maxX: 4.0, minZ: -7.35, maxZ: -6.2 },
  // Small conference / meeting table (front-left corner)
  { id: 'meeting_table', minX: -9.2, maxX: -7.3, minZ: 4.4, maxZ: 5.8 },
  // Bookshelf in CEO office
  { id: 'ceo_shelf', minX: 4.9, maxX: 6.1, minZ: -7.4, maxZ: -6.6 },
  { id: 'ceo_trophy_shelf', minX: 8.1, maxX: 9.6, minZ: -7.4, maxZ: -6.6 },
  // Restroom partition walls (doorway gap along x = 5.4..5.7 at z = 3.1..4.5)
  { id: 'restroom_wall_north', minX: 5.3, maxX: 9.9, minZ: 1.4, maxZ: 1.75 },
  { id: 'restroom_wall_west_top', minX: 5.3, maxX: 5.65, minZ: 1.4, maxZ: 3.1 },
  { id: 'restroom_wall_west_bot', minX: 5.3, maxX: 5.65, minZ: 4.5, maxZ: 7.4 },
  { id: 'restroom_toilet', minX: 8.3, maxX: 9.6, minZ: 4.8, maxZ: 6.5 },
  { id: 'restroom_sink', minX: 8.5, maxX: 9.6, minZ: 2.2, maxZ: 3.5 },
  // Lounge sofas & coffee table
  { id: 'sofa_south', minX: 2.9, maxX: 4.7, minZ: 5.5, maxZ: 6.4 },
  { id: 'sofa_north', minX: 2.9, maxX: 4.7, minZ: 2.2, maxZ: 3.0 },
  { id: 'lounge_table', minX: 3.2, maxX: 4.4, minZ: 3.8, maxZ: 4.7 },
  // Elevator shaft footprint (west-south lobby; employees approach its door at (-9.0, 6.7) from the north)
  { id: 'elevator_shaft', minX: -10.0, maxX: -9.55, minZ: 6.05, maxZ: 7.45 },
  // Reception desk near entrance (visitor side stays open at x > -2.2)
  { id: 'reception_desk', minX: -3.6, maxX: -2.2, minZ: 6.0, maxZ: 6.85 },
  // Manager / CEO office low glass divider (doorway open at x = 4.4..6.4, z = -1.2)
  { id: 'ceo_divider_west', minX: 4.2, maxX: 4.5, minZ: -7.4, maxZ: -2.4 },
  { id: 'ceo_divider_south_r', minX: 6.4, maxX: 9.9, minZ: -1.45, maxZ: -1.15 },
];

export const INITIAL_WORKSTATIONS: Workstation[] = [
  { id: 'ws_1', label: 'Dev Desk A1', departmentId: 'development', isExecutive: false, unlocked: true, deskPos: { x: -5.4, z: -3.6 }, chairPos: { x: -5.4, z: -2.55 }, standPos: { x: -5.4, z: -1.65 }, facingRad: Math.PI, computerLevel: 1, deskLevel: 1, chairLevel: 1, condition: 94, occupantId: null },
  { id: 'ws_2', label: 'Marketing Desk M1', departmentId: 'marketing', isExecutive: false, unlocked: true, deskPos: { x: -2.6, z: -3.6 }, chairPos: { x: -2.6, z: -2.55 }, standPos: { x: -2.6, z: -1.65 }, facingRad: Math.PI, computerLevel: 1, deskLevel: 1, chairLevel: 1, condition: 91, occupantId: null },
  { id: 'ws_3', label: 'Finance Desk F1', departmentId: 'finance', isExecutive: false, unlocked: true, deskPos: { x: 0.2, z: -3.6 }, chairPos: { x: 0.2, z: -2.55 }, standPos: { x: 0.2, z: -1.65 }, facingRad: Math.PI, computerLevel: 1, deskLevel: 1, chairLevel: 1, condition: 96, occupantId: null },
  { id: 'ws_4', label: 'Sales Desk S1', departmentId: 'sales', isExecutive: false, unlocked: true, deskPos: { x: -5.4, z: 0.4 }, chairPos: { x: -5.4, z: 1.45 }, standPos: { x: -5.4, z: 2.35 }, facingRad: Math.PI, computerLevel: 1, deskLevel: 1, chairLevel: 1, condition: 88, occupantId: null },
  { id: 'ws_5', label: 'HR Desk H1', departmentId: 'hr', isExecutive: false, unlocked: true, deskPos: { x: -2.6, z: 0.4 }, chairPos: { x: -2.6, z: 1.45 }, standPos: { x: -2.6, z: 2.35 }, facingRad: Math.PI, computerLevel: 1, deskLevel: 1, chairLevel: 1, condition: 93, occupantId: null },
  { id: 'ws_6', label: 'Ops Desk O1', departmentId: 'operations', isExecutive: false, unlocked: true, deskPos: { x: 0.2, z: 0.4 }, chairPos: { x: 0.2, z: 1.45 }, standPos: { x: 0.2, z: 2.35 }, facingRad: Math.PI, computerLevel: 1, deskLevel: 1, chairLevel: 1, condition: 90, occupantId: null },
  { id: 'ws_7', label: 'Dev Desk A2', departmentId: 'development', isExecutive: false, unlocked: true, deskPos: { x: -5.4, z: 4.3 }, chairPos: { x: -5.4, z: 5.35 }, standPos: { x: -5.4, z: 6.2 }, facingRad: Math.PI, computerLevel: 1, deskLevel: 1, chairLevel: 1, condition: 100, occupantId: null },
  { id: 'ws_8', label: 'Sales Desk S2', departmentId: 'sales', isExecutive: false, unlocked: true, deskPos: { x: -2.6, z: 4.3 }, chairPos: { x: -2.6, z: 5.35 }, standPos: { x: -2.6, z: 6.2 }, facingRad: Math.PI, computerLevel: 1, deskLevel: 1, chairLevel: 1, condition: 100, occupantId: null },
  { id: 'ws_11', label: 'Floor2 Desk R1', departmentId: 'rnd', isExecutive: false, unlocked: false, floorId: 'floor_2', deskPos: { x: 2.6, z: 0.4 }, chairPos: { x: 2.6, z: 1.45 }, standPos: { x: 2.6, z: 2.35 }, facingRad: Math.PI, computerLevel: 2, deskLevel: 2, chairLevel: 2, condition: 100, occupantId: null },
  { id: 'ws_12', label: 'Floor2 Desk I1', departmentId: 'it', isExecutive: false, unlocked: false, floorId: 'floor_2', deskPos: { x: 0.2, z: -6.0 }, chairPos: { x: 0.2, z: -4.95 }, standPos: { x: 0.2, z: -4.05 }, facingRad: Math.PI, computerLevel: 3, deskLevel: 2, chairLevel: 2, condition: 100, occupantId: null },
  { id: 'ws_13', label: 'Executive Desk E3', departmentId: 'management', isExecutive: true, unlocked: false, floorId: 'floor_3', deskPos: { x: 5.4, z: -3.6 }, chairPos: { x: 5.4, z: -2.55 }, standPos: { x: 5.4, z: -1.65 }, facingRad: Math.PI, computerLevel: 3, deskLevel: 3, chairLevel: 3, condition: 100, occupantId: null },
  { id: 'ws_14', label: 'Support Desk S3', departmentId: 'support', isExecutive: false, unlocked: false, floorId: 'floor_3', deskPos: { x: -5.4, z: -3.6 }, chairPos: { x: -5.4, z: -2.55 }, standPos: { x: -5.4, z: -1.65 }, facingRad: Math.PI, computerLevel: 2, deskLevel: 2, chairLevel: 2, condition: 100, occupantId: null },
  { id: 'ws_15', label: 'Marketing Desk M3', departmentId: 'marketing', isExecutive: false, unlocked: false, floorId: 'floor_3', deskPos: { x: 0.2, z: 4.3 }, chairPos: { x: 0.2, z: 5.35 }, standPos: { x: 0.2, z: 6.2 }, facingRad: Math.PI, computerLevel: 2, deskLevel: 2, chairLevel: 2, condition: 100, occupantId: null },
  // Expansion desks unlocked when Floor Expansion is purchased!
  { id: 'ws_9', label: 'Growth Desk G1', departmentId: 'marketing', isExecutive: false, unlocked: false, deskPos: { x: 2.6, z: -2.2 }, chairPos: { x: 2.6, z: -1.15 }, standPos: { x: 2.6, z: -0.25 }, facingRad: Math.PI, computerLevel: 2, deskLevel: 2, chairLevel: 2, condition: 100, occupantId: null },
  { id: 'ws_10', label: 'Tech Desk T2', departmentId: 'development', isExecutive: false, unlocked: false, deskPos: { x: 0.2, z: 4.3 }, chairPos: { x: 0.2, z: 5.35 }, standPos: { x: 0.2, z: 6.2 }, facingRad: Math.PI, computerLevel: 2, deskLevel: 2, chairLevel: 2, condition: 100, occupantId: null },
  { id: 'ws_ceo', label: 'Manager Executive Desk', departmentId: 'management', isExecutive: true, unlocked: true, deskPos: { x: 7.2, z: -4.2 }, chairPos: { x: 7.2, z: -5.35 }, standPos: { x: 5.9, z: -4.9 }, facingRad: 0, computerLevel: 2, deskLevel: 2, chairLevel: 2, condition: 98, occupantId: null },
];

export const INITIAL_DEPARTMENTS: Record<DepartmentId, Department> = {
  management: { id: 'management', name: 'Management', color: '#2563eb', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.15, budgetPct: 100 },
  development: { id: 'development', name: 'Development', color: '#7c3aed', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.1, budgetPct: 100 },
  marketing: { id: 'marketing', name: 'Marketing', color: '#ec4899', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.08, budgetPct: 100 },
  finance: { id: 'finance', name: 'Finance', color: '#16a34a', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.12, budgetPct: 100 },
  sales: { id: 'sales', name: 'Sales', color: '#f59e0b', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.1, budgetPct: 100 },
  hr: { id: 'hr', name: 'Human Resources', color: '#06b6d4', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.06, budgetPct: 100 },
  operations: { id: 'operations', name: 'Operations', color: '#f97316', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.08, budgetPct: 100 },
  it: { id: 'it', name: 'IT & Infrastructure', color: '#0ea5e9', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.09, budgetPct: 100, kind: 'it', description: 'Servers, networks and staff devices.' },
  rnd: { id: 'rnd', name: 'Research & Development', color: '#8b5cf6', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.07, budgetPct: 100, kind: 'rnd', description: 'Product research and innovation sprints.' },
  support: { id: 'support', name: 'Customer Support', color: '#14b8a6', managerId: null, revenueTotal: 0, expensesTotal: 0, completedTasks: 0, efficiencyBonus: 0.06, budgetPct: 100, kind: 'support', description: 'Client care, tickets and retention.' },
};

export const INITIAL_CITY_PROPERTIES: CityProperty[] = [
  {
    id: 'prop_hq',
    name: 'Main HQ Office',
    district: 'Central Plaza',
    category: 'tech',
    description: 'Your flagship living office where your core team works.',
    requiredLevel: 1,
    purchaseCost: 0,
    owned: true,
    branchLevel: 1,
    baseIncomePerDay: 0, // HQ revenue strictly comes from employee work tasks!
    dailyExpense: 0,
    isHeadquarters: true,
    mapX: 50,
    mapY: 46,
    color: '#2563eb',
    managerAssigned: true,
  },
  {
    id: 'prop_cafe',
    name: 'Cloud Bistro Retail',
    district: 'Market Square',
    category: 'retail',
    description: 'Neighborhood café & merchandise store near HQ.',
    requiredLevel: 1,
    purchaseCost: 14000,
    owned: false,
    branchLevel: 1,
    baseIncomePerDay: 3600,
    dailyExpense: 950,
    mapX: 22,
    mapY: 58,
    color: '#f59e0b',
    managerAssigned: false,
  },
  {
    id: 'prop_studio',
    name: 'Pixel Media Studio',
    district: 'Creative Quarter',
    category: 'media',
    description: 'Digital video, ad production, and brand design agency.',
    requiredLevel: 2,
    purchaseCost: 28000,
    owned: false,
    branchLevel: 1,
    baseIncomePerDay: 6800,
    dailyExpense: 1750,
    mapX: 26,
    mapY: 26,
    color: '#ec4899',
    managerAssigned: false,
  },
  {
    id: 'prop_depot',
    name: 'Harbor Logistics Hub',
    district: 'Portside Zone',
    category: 'logistics',
    description: 'Regional shipping, warehousing, and e-commerce fulfillment.',
    requiredLevel: 3,
    purchaseCost: 48000,
    owned: false,
    branchLevel: 1,
    baseIncomePerDay: 11200,
    dailyExpense: 2900,
    mapX: 78,
    mapY: 64,
    color: '#16a34a',
    managerAssigned: false,
  },
  {
    id: 'prop_tower',
    name: 'Apex Tech Annex',
    district: 'Skyline District',
    category: 'tech',
    description: 'Enterprise cloud software & AI research subsidiary.',
    requiredLevel: 4,
    purchaseCost: 85000,
    owned: false,
    branchLevel: 1,
    baseIncomePerDay: 20500,
    dailyExpense: 5200,
    mapX: 76,
    mapY: 24,
    color: '#7c3aed',
    managerAssigned: false,
  },
  {
    id: 'prop_bank',
    name: 'Meridian Capital Office',
    district: 'Financial Core',
    category: 'finance',
    description: 'Commercial leasing & corporate advisory branch.',
    requiredLevel: 5,
    purchaseCost: 140000,
    owned: false,
    branchLevel: 1,
    baseIncomePerDay: 34000,
    dailyExpense: 8500,
    mapX: 50,
    mapY: 16,
    color: '#0284c7',
    managerAssigned: false,
  },
];

export const CONTRACT_POOL: Omit<BusinessContract, 'id' | 'tasksCompleted' | 'deadlineDay' | 'status'>[] = [
  { clientName: 'NovaTech Labs', title: 'Mobile Dashboard Launch', departmentId: 'development', tasksRequired: 4, rewardCash: 6500, penaltyCash: 1200, durationDays: 2, recurring: false, category: 'Corporate', difficulty: 'Normal', requiredEmployees: 1, requiredDepartments: ['development'] },
  { clientName: 'BrightCart Co.', title: 'Holiday Ad Campaign', departmentId: 'marketing', tasksRequired: 3, rewardCash: 4800, penaltyCash: 900, durationDays: 2, recurring: true, category: 'Marketing', difficulty: 'Easy', requiredEmployees: 1, requiredDepartments: ['marketing'] },
  { clientName: 'Summit Freight', title: 'Quarterly Audit Pack', departmentId: 'finance', tasksRequired: 4, rewardCash: 7200, penaltyCash: 1500, durationDays: 3, recurring: false, category: 'Corporate', difficulty: 'Normal', requiredEmployees: 1, requiredDepartments: ['finance'] },
  { clientName: 'Metro Retail Group', title: 'Enterprise Sales Rollout', departmentId: 'sales', tasksRequired: 5, rewardCash: 9200, penaltyCash: 1800, durationDays: 3, recurring: true, category: 'Long-term', difficulty: 'Hard', requiredEmployees: 2, requiredDepartments: ['sales'] },
  { clientName: 'Skyline Builders', title: 'Operations Streamline', departmentId: 'operations', tasksRequired: 3, rewardCash: 5100, penaltyCash: 1000, durationDays: 2, recurring: false, category: 'Small Business', difficulty: 'Easy', requiredEmployees: 1, requiredDepartments: ['operations'] },
  { clientName: 'ClearPath Health', title: 'Hiring & Policy Overhaul', departmentId: 'hr', tasksRequired: 3, rewardCash: 4400, penaltyCash: 800, durationDays: 2, recurring: false, category: 'Small Business', difficulty: 'Normal', requiredEmployees: 1, requiredDepartments: ['hr'] },
  { clientName: 'CloudNine Systems', title: 'Network Migration Sprint', departmentId: 'it', tasksRequired: 4, rewardCash: 9800, penaltyCash: 2000, durationDays: 3, recurring: false, category: 'IT', difficulty: 'Hard', requiredEmployees: 1, requiredDepartments: ['it'] },
  { clientName: 'BioLab Ventures', title: 'Applied Research Study', departmentId: 'rnd', tasksRequired: 5, rewardCash: 12500, penaltyCash: 2600, durationDays: 4, recurring: false, category: 'Research', difficulty: 'Hard', requiredEmployees: 1, requiredDepartments: ['rnd'] },
  { clientName: 'HelpDesk Global', title: 'Support Queue Clearance', departmentId: 'support', tasksRequired: 3, rewardCash: 5600, penaltyCash: 1100, durationDays: 2, recurring: true, category: 'Small Business', difficulty: 'Emergency', requiredEmployees: 1, requiredDepartments: ['support'] },
  { clientName: 'RapidFix Retail', title: 'Emergency POS Recovery', departmentId: 'it', tasksRequired: 2, rewardCash: 4200, penaltyCash: 1500, durationDays: 1, recurring: false, category: 'Emergency', difficulty: 'Emergency', requiredEmployees: 1, requiredDepartments: ['it', 'support'] },
];

export const LUCKY_SPIN_SLICES: SpinSlice[] = [
  { id: 'sp_1', label: '$2,500', color: '#22c55e', kind: 'cash', amount: 2500 },
  { id: 'sp_2', label: '15 Gems', color: '#a855f7', kind: 'diamonds', amount: 15 },
  { id: 'sp_3', label: '+40 Energy', color: '#facc15', kind: 'energy', amount: 40 },
  { id: 'sp_4', label: '$5,500', color: '#3b82f6', kind: 'cash', amount: 5500 },
  { id: 'sp_5', label: '+120 XP', color: '#f97316', kind: 'xp', amount: 120 },
  { id: 'sp_6', label: '35 Gems', color: '#ec4899', kind: 'diamonds', amount: 35 },
  { id: 'sp_7', label: '$10,000', color: '#16a34a', kind: 'cash', amount: 10000 },
  { id: 'sp_8', label: '25 Gems', color: '#7c3aed', kind: 'diamonds', amount: 25 },
];

export interface TaskTemplate {
  type: TaskType;
  title: string;
  departmentId: DepartmentId;
  requiredSkill: number;
  durationSec: number;
  baseRevenue: number;
}

export const TASK_TEMPLATES: TaskTemplate[] = [
  { type: 'strategy_deck', title: 'Executive Strategy Brief', departmentId: 'management', requiredSkill: 45, durationSec: 11, baseRevenue: 1150 },
  { type: 'code_sprint', title: 'Core App Sprint', departmentId: 'development', requiredSkill: 40, durationSec: 10, baseRevenue: 980 },
  { type: 'marketing_campaign', title: 'Brand Launch Campaign', departmentId: 'marketing', requiredSkill: 35, durationSec: 9, baseRevenue: 820 },
  { type: 'financial_report', title: 'Quarterly Cash Report', departmentId: 'finance', requiredSkill: 42, durationSec: 10, baseRevenue: 950 },
  { type: 'sales_pitch', title: 'Client Enterprise Pitch', departmentId: 'sales', requiredSkill: 35, durationSec: 8, baseRevenue: 880 },
  { type: 'hr_review', title: 'Talent Onboarding Pack', departmentId: 'hr', requiredSkill: 30, durationSec: 9, baseRevenue: 700 },
  { type: 'ops_audit', title: 'Workflow Quality Audit', departmentId: 'operations', requiredSkill: 32, durationSec: 9, baseRevenue: 760 },
  { type: 'it_support_ticket', title: 'IT Support & Network Fix', departmentId: 'it', requiredSkill: 38, durationSec: 9, baseRevenue: 880 },
  { type: 'research_sprint', title: 'R&D Prototype Sprint', departmentId: 'rnd', requiredSkill: 48, durationSec: 12, baseRevenue: 1240 },
  { type: 'customer_ticket', title: 'Customer Case Resolution', departmentId: 'support', requiredSkill: 30, durationSec: 8, baseRevenue: 720 },
];

export const CHARACTER_APPEARANCES: CharacterAppearance[] = [
  { skinColor: '#f3c6a5', hairColor: '#5c3317', hairStyle: 'parted', shirtColor: '#ffffff', jacketColor: '#b91c1c', pantsColor: '#1e293b', tieColor: '#f59e0b', glasses: true, beard: true },
  { skinColor: '#fbd3b6', hairColor: '#facc15', hairStyle: 'bob', shirtColor: '#f8fafc', jacketColor: '#e2e8f0', pantsColor: '#1e3a8a', glasses: true, isFemale: true },
  { skinColor: '#f2c29b', hairColor: '#3f2718', hairStyle: 'short', shirtColor: '#f8fafc', jacketColor: '#f8fafc', pantsColor: '#1e293b', tieColor: '#2563eb', glasses: true, suspenders: true },
  { skinColor: '#f6d0b4', hairColor: '#16a34a', hairStyle: 'spiky', shirtColor: '#fef9c3', jacketColor: '#15803d', pantsColor: '#14532d', tieColor: '#22c55e' },
  { skinColor: '#e8b691', hairColor: '#452c1e', hairStyle: 'ponytail', shirtColor: '#9333ea', jacketColor: '#7e22ce', pantsColor: '#1e293b', isFemale: true },
  { skinColor: '#f0bfa0', hairColor: '#1f2937', hairStyle: 'short', shirtColor: '#dbeafe', jacketColor: '#1d4ed8', pantsColor: '#0f172a', tieColor: '#facc15' },
  { skinColor: '#ecc09c', hairColor: '#2d1c12', hairStyle: 'tophat', shirtColor: '#f8fafc', jacketColor: '#047857', pantsColor: '#064e3b', glasses: true },
  { skinColor: '#d99b72', hairColor: '#1c1917', hairStyle: 'short', shirtColor: '#facc15', jacketColor: '#eab308', pantsColor: '#1e293b' },
  { skinColor: '#c6865c', hairColor: '#18181b', hairStyle: 'bun', shirtColor: '#ffffff', jacketColor: '#0284c7', pantsColor: '#0f172a', isFemale: true },
];

export const INITIAL_STAFF_SEED = [
  { name: 'Marcus Reid', dept: 'management' as DepartmentId, pos: 'Operations Manager', isManager: true, skill: 72, salary: 1400, ws: 'ws_ceo', appIdx: 0 },
  { name: 'Hannah Cole', dept: 'marketing' as DepartmentId, pos: 'Marketing Specialist', isManager: true, skill: 58, salary: 950, ws: 'ws_2', appIdx: 1 },
  { name: 'David Park', dept: 'development' as DepartmentId, pos: 'Senior Engineer', isManager: true, skill: 68, salary: 1150, ws: 'ws_1', appIdx: 2 },
  { name: 'Liam Brooks', dept: 'finance' as DepartmentId, pos: 'Finance Analyst', isManager: true, skill: 64, salary: 1050, ws: 'ws_3', appIdx: 3 },
  { name: 'Priya Nair', dept: 'hr' as DepartmentId, pos: 'People Coordinator', isManager: true, skill: 54, salary: 850, ws: 'ws_5', appIdx: 4 },
  { name: 'Owen Grant', dept: 'sales' as DepartmentId, pos: 'Account Executive', isManager: true, skill: 60, salary: 980, ws: 'ws_4', appIdx: 5 },
  { name: 'Noah Bennett', dept: 'operations' as DepartmentId, pos: 'Ops Coordinator', isManager: true, skill: 55, salary: 880, ws: 'ws_6', appIdx: 6 },
];

export const HIRE_CANDIDATE_POOL = [
  { name: 'Sofia Morales', dept: 'development' as DepartmentId, pos: 'Frontend Developer', skill: 52, salary: 860, appIdx: 8 },
  { name: 'Tariq Hassan', dept: 'sales' as DepartmentId, pos: 'Sales Associate', skill: 48, salary: 780, appIdx: 7 },
  { name: 'Chloe Kim', dept: 'marketing' as DepartmentId, pos: 'Growth Designer', skill: 55, salary: 900, appIdx: 1 },
  { name: 'Mateo Silva', dept: 'finance' as DepartmentId, pos: 'Budget Specialist', skill: 57, salary: 940, appIdx: 2 },
  { name: 'Maya Patel', dept: 'operations' as DepartmentId, pos: 'Logistics Lead', skill: 51, salary: 820, appIdx: 4 },
  { name: 'Daniel Cho', dept: 'development' as DepartmentId, pos: 'QA Engineer', skill: 49, salary: 800, appIdx: 5 },
];

export const INITIAL_INVESTORS: InvestorProposal[] = [
  { id: 'inv_1', investorName: 'Victor Sterling', firmName: 'Summit Angel Capital', offerCash: 100000, equityPct: 20, riskTolerance: 'Medium', focus: 'Fast scaling & workstation upgrades', status: 'active', counterOfferCount: 0, minEquityPct: 12 },
  { id: 'inv_2', investorName: 'Elena Vance', firmName: 'Northstar Ventures', offerCash: 60000, equityPct: 10, riskTolerance: 'Low', focus: 'Consistent operating profitability', status: 'active', counterOfferCount: 0, minEquityPct: 7 },
];

export const INITIAL_MISSIONS: Mission[] = [
  { id: 'mis_1', title: 'Complete 10 Work Tasks', description: 'Let seated employees finish real assignments.', kind: 'daily', metric: 'tasks', target: 10, progress: 0, rewardCash: 4500, rewardDiamonds: 25, claimed: false },
  { id: 'mis_2', title: 'Upgrade 2 Office Items', description: 'Boost productivity with better desks, chairs, or PCs.', kind: 'main', metric: 'upgrades', target: 2, progress: 0, rewardCash: 6000, rewardDiamonds: 35, claimed: false },
  { id: 'mis_3', title: 'Earn $15,000 Revenue', description: 'Grow real revenue from completed department work.', kind: 'main', metric: 'cash_earned', target: 15000, progress: 0, rewardCash: 8000, rewardDiamonds: 50, claimed: false },
  { id: 'mis_4', title: 'Expand Your Team', description: 'Hire a new employee to fill an open desk.', kind: 'daily', metric: 'hire', target: 8, progress: 7, rewardCash: 5500, rewardDiamonds: 30, claimed: false },
  { id: 'mis_5', title: 'Finish 1 Business Contract', description: 'Accept and complete a client contract.', kind: 'weekly', metric: 'contracts', target: 1, progress: 0, rewardCash: 7500, rewardDiamonds: 45, claimed: false },
  { id: 'mis_6', title: 'Acquire a City Property', description: 'Buy a new branch on the interactive City Map.', kind: 'expansion', metric: 'properties', target: 2, progress: 1, rewardCash: 10000, rewardDiamonds: 60, claimed: false },
  { id: 'mis_7', title: 'Try Lucky Spin', description: 'Spin the daily prize wheel once.', kind: 'daily', metric: 'spins', target: 1, progress: 0, rewardCash: 2500, rewardDiamonds: 20, claimed: false },
  { id: 'mis_8', title: 'Handle 1 Business Event', description: 'Respond to or resolve a live event.', kind: 'weekly', metric: 'events', target: 1, progress: 0, rewardCash: 5000, rewardDiamonds: 30, claimed: false },
];

export const INITIAL_ACHIEVEMENTS: Achievement[] = [
  { id: 'ach_1', title: 'First Milestones', description: 'Complete 25 total employee work tasks.', metric: 'tasks', target: 25, progress: 0, rewardDiamonds: 40, claimed: false },
  { id: 'ach_2', title: 'Revenue Engine', description: 'Generate $50,000 cumulative revenue.', metric: 'cash_earned', target: 50000, progress: 0, rewardDiamonds: 75, claimed: false },
  { id: 'ach_3', title: 'Office Architect', description: 'Purchase 6 facility or desk upgrades.', metric: 'upgrades', target: 6, progress: 0, rewardDiamonds: 60, claimed: false },
  { id: 'ach_4', title: 'City Tycoon', description: 'Own 3 properties across the City Map.', metric: 'properties', target: 3, progress: 1, rewardDiamonds: 100, claimed: false },
  { id: 'ach_5', title: 'Executive Leader', description: 'Reach CEO Level 4.', metric: 'level', target: 4, progress: 1, rewardDiamonds: 80, claimed: false },
  { id: 'ach_6', title: 'Trusted Partner', description: 'Complete 3 client contracts.', metric: 'contracts', target: 3, progress: 0, rewardDiamonds: 90, claimed: false },
];

export const DAILY_REWARDS = [
  { day: 1, cash: 2500, diamonds: 10 },
  { day: 2, cash: 4000, diamonds: 15 },
  { day: 3, cash: 6000, diamonds: 25 },
  { day: 4, cash: 8500, diamonds: 30 },
  { day: 5, cash: 11000, diamonds: 40 },
  { day: 6, cash: 15000, diamonds: 55 },
  { day: 7, cash: 25000, diamonds: 120 },
];

export function getComputerUpgradeCost(level: number): number {
  return Math.round(1800 * Math.pow(1.65, level - 1));
}
export function getDeskUpgradeCost(level: number): number {
  return Math.round(1400 * Math.pow(1.6, level - 1));
}
export function getChairUpgradeCost(level: number): number {
  return Math.round(1100 * Math.pow(1.55, level - 1));
}
export function getOfficeUpgradeCost(
  kind: 'decorLevel' | 'coffeeBarLevel' | 'restroomLevel' | 'loungeLevel' | 'lightingLevel' | 'powerLevel' | 'securityLevel' | 'meetingRoomLevel',
  level: number
): number {
  const bases = {
    decorLevel: 2400,
    coffeeBarLevel: 3200,
    restroomLevel: 2800,
    loungeLevel: 3000,
    lightingLevel: 2200,
    powerLevel: 3800,
    securityLevel: 3400,
    meetingRoomLevel: 3600,
  };
  return Math.round(bases[kind] * Math.pow(1.75, level - 1));
}

export function getBranchUpgradeCost(prop: CityProperty): number {
  return Math.round(Math.max(5000, prop.purchaseCost * 0.45) * Math.pow(1.55, prop.branchLevel - 1));
}

export const SIM_SECONDS_PER_HOUR = 24;
export const MAX_OFFLINE_SECONDS = 12 * 3600;
export const HIRE_COST = 3200;
export const TRAIN_COST = 1500;
export const PROMOTE_COST = 3500;
export const FLOOR_EXPANSION_COST = 24000;
export const SPIN_DIAMOND_COST = 20;
export const MAX_UPGRADE_LEVEL = 5;
export const MAINTENANCE_PER_HOUR = 95;
export const BASE_DAILY_OFFICE_RENT = 2200;

// ---------- Phase 02: Rooms, Floors, Equipment, Recruitment ----------
export const INITIAL_FLOORS: OfficeFloor[] = [
  { id: 'floor_1', name: 'Ground Floor — Main Office', level: 1, unlocked: true, unlockCost: 0, description: 'HQ floor with reception, workstations and amenities.' },
  { id: 'floor_2', name: 'Floor 2 — Expansion Wing', level: 2, unlocked: false, unlockCost: FLOOR_EXPANSION_COST, description: 'Expansion wing: 2 extra desks (R&D / IT) linked by the office corridor.' },
  { id: 'floor_3', name: 'Floor 3 — Executive Deck', level: 3, unlocked: false, unlockCost: 90000, description: 'Executive deck: unlocks boardroom, larger rent and valuation prestige.' },
];

export const INITIAL_ROOMS: OfficeRoom[] = [
  { id: 'room_entrance', name: 'Entrance & Reception', kind: 'entrance', floorId: 'floor_1', point: { x: 0, z: 6.4 }, unlocked: true, level: 1, decorationLevel: 1, zone: 'public', description: 'Staff arrivals, visitors and daily start point. Reception upgrades greet clients.', unlockCost: 0, renovateCost: 4000 },
  { id: 'room_meeting', name: 'Meeting Room', kind: 'meeting', floorId: 'floor_1', point: { x: -7.6, z: 5.5 }, unlocked: true, level: 1, decorationLevel: 1, zone: 'work', description: 'Team syncs and manager meetings happen here; restores social need.', unlockCost: 0, renovateCost: 5200 },
  { id: 'room_executive', name: 'Executive Office', kind: 'executive', floorId: 'floor_1', point: { x: 7.0, z: -2.8 }, unlocked: true, level: 1, decorationLevel: 1, zone: 'executive', description: 'CEO / manager office. Management hires and promotions work from here.', unlockCost: 0, renovateCost: 7000 },
  { id: 'room_lounge', name: 'Employee Lounge', kind: 'lounge', floorId: 'floor_1', point: { x: 2.6, z: 4.1 }, unlocked: true, level: 1, decorationLevel: 1, zone: 'social', description: 'Sofas for breaks and chats; reduces stress and restores recreation.', unlockCost: 0, renovateCost: 4200 },
  { id: 'room_kitchen', name: 'Kitchen & Coffee Bar', kind: 'kitchen', floorId: 'floor_1', point: { x: -7.4, z: -2.0 }, unlocked: true, level: 1, decorationLevel: 1, zone: 'amenity', description: 'Coffee, water and lunch. Restores energy, thirst and hunger.', unlockCost: 0, renovateCost: 3800 },
  { id: 'room_restroom', name: 'Restrooms', kind: 'restroom', floorId: 'floor_1', point: { x: 7.4, z: 4.6 }, unlocked: true, level: 1, decorationLevel: 1, zone: 'amenity', description: 'Restroom breaks restore bladder and hygiene needs.', unlockCost: 0, renovateCost: 3600 },
  { id: 'room_server', name: 'Server Room', kind: 'server', floorId: 'floor_1', point: { x: 2.2, z: -5.8 }, unlocked: true, level: 1, decorationLevel: 0, zone: 'operations', description: 'Powers the office network. Higher level cuts outage cost and downtime.', unlockCost: 0, renovateCost: 6500 },
  { id: 'room_corridor', name: 'Main Corridor', kind: 'corridor', floorId: 'floor_1', point: { x: 0, z: 3.4 }, unlocked: true, level: 1, decorationLevel: 1, zone: 'circulation', description: 'Links entrance, lobby and every room/floor so staff can navigate.', unlockCost: 0, renovateCost: 5000 },
  { id: 'room_storage', name: 'Storage Room', kind: 'storage', floorId: 'floor_1', point: { x: -8.2, z: 3.1 }, unlocked: false, level: 0, decorationLevel: 0, zone: 'operations', description: 'Stores spare equipment; cuts daily maintenance cost by 20%.', unlockCost: 8000, renovateCost: 3000 },
  { id: 'room_rnd', name: 'R&D Lab', kind: 'rnd', floorId: 'floor_2', point: { x: 2.6, z: 0.4 }, unlocked: false, level: 0, decorationLevel: 0, zone: 'work', description: 'Research lab for the R&D department; boosts R&D contract progress.', unlockCost: 18000, renovateCost: 8000 },
  { id: 'room_reception_wing', name: 'Client Reception Wing', kind: 'reception', floorId: 'floor_3', point: { x: 0.2, z: 6.2 }, unlocked: false, level: 0, decorationLevel: 0, zone: 'public', description: 'Premium client waiting area on Floor 3; +happiness and valuation.', unlockCost: 12000, renovateCost: 5500 },
  { id: 'room_boardroom', name: 'Executive Boardroom', kind: 'meeting', floorId: 'floor_3', point: { x: 5.4, z: -3.6 }, unlocked: false, level: 0, decorationLevel: 0, zone: 'executive', description: 'Floor 3 boardroom with executive desks; management syncs ride the elevator up.', unlockCost: 20000, renovateCost: 9000 },
  { id: 'room_support_hub', name: 'Customer Support Hub', kind: 'work', floorId: 'floor_3', point: { x: -5.4, z: -3.6 }, unlocked: false, level: 0, decorationLevel: 0, zone: 'work', description: 'Floor 3 support desk wing for the Customer Support department.', unlockCost: 10000, renovateCost: 5000 },
  { id: 'room_server2', name: 'Floor 2 IT Workshop', kind: 'server', floorId: 'floor_2', point: { x: 0.2, z: -4.05 }, unlocked: false, level: 0, decorationLevel: 0, zone: 'operations', description: 'IT workshop beside the Floor 2 IT desk; boosts IT work output.', unlockCost: 9000, renovateCost: 6000 },
];

export interface EquipmentTemplate { category: string; name: string; quality: number; energyWatts: number; productivityBonus: number; comfortBonus: number; purchaseCost: number; maintenancePerDay: number; }
export const EQUIPMENT_CATALOG: EquipmentTemplate[] = [
  { category: 'computer', name: 'Standard PC', quality: 40, energyWatts: 180, productivityBonus: 0.03, comfortBonus: 0, purchaseCost: 1600, maintenancePerDay: 12 },
  { category: 'computer', name: 'Pro Workstation PC', quality: 65, energyWatts: 260, productivityBonus: 0.09, comfortBonus: 0.02, purchaseCost: 3200, maintenancePerDay: 22 },
  { category: 'computer', name: 'Ultra Dual-Monitor Rig', quality: 90, energyWatts: 340, productivityBonus: 0.16, comfortBonus: 0.04, purchaseCost: 5600, maintenancePerDay: 36 },
  { category: 'desk', name: 'Employee Desk', quality: 45, energyWatts: 0, productivityBonus: 0.02, comfortBonus: 0.03, purchaseCost: 1100, maintenancePerDay: 6 },
  { category: 'desk', name: 'Executive Desk', quality: 85, energyWatts: 0, productivityBonus: 0.07, comfortBonus: 0.08, purchaseCost: 3800, maintenancePerDay: 18 },
  { category: 'chair', name: 'Premium Chair', quality: 55, energyWatts: 0, productivityBonus: 0.02, comfortBonus: 0.06, purchaseCost: 950, maintenancePerDay: 5 },
  { category: 'chair', name: 'Ergonomic Pro Chair', quality: 88, energyWatts: 0, productivityBonus: 0.05, comfortBonus: 0.14, purchaseCost: 2400, maintenancePerDay: 10 },
  { category: 'printer', name: 'Office Printer', quality: 60, energyWatts: 90, productivityBonus: 0.04, comfortBonus: 0, purchaseCost: 2200, maintenancePerDay: 16 },
  { category: 'network', name: 'Network Rack & Switch', quality: 75, energyWatts: 220, productivityBonus: 0.08, comfortBonus: 0, purchaseCost: 4200, maintenancePerDay: 28 },
  { category: 'meeting', name: 'Meeting Table & Screen', quality: 70, energyWatts: 120, productivityBonus: 0.05, comfortBonus: 0.03, purchaseCost: 3400, maintenancePerDay: 14 },
  { category: 'sofa', name: 'Lounge Sofa Set', quality: 65, energyWatts: 0, productivityBonus: 0, comfortBonus: 0.12, purchaseCost: 2600, maintenancePerDay: 8 },
  { category: 'coffee', name: 'Espresso Coffee Machine', quality: 70, energyWatts: 150, productivityBonus: 0.02, comfortBonus: 0.08, purchaseCost: 2900, maintenancePerDay: 20 },
  { category: 'fridge', name: 'Office Refrigerator', quality: 60, energyWatts: 140, productivityBonus: 0, comfortBonus: 0.07, purchaseCost: 1800, maintenancePerDay: 12 },
  { category: 'water', name: 'Water Dispenser', quality: 55, energyWatts: 60, productivityBonus: 0, comfortBonus: 0.05, purchaseCost: 900, maintenancePerDay: 7 },
  { category: 'decor', name: 'Designer Plant & Art Set', quality: 80, energyWatts: 10, productivityBonus: 0.03, comfortBonus: 0.10, purchaseCost: 1500, maintenancePerDay: 6 },
  { category: 'lighting', name: 'Smart LED Lighting', quality: 72, energyWatts: 80, productivityBonus: 0.04, comfortBonus: 0.04, purchaseCost: 1700, maintenancePerDay: 9 },
  { category: 'ac', name: 'Air Conditioning Unit', quality: 68, energyWatts: 600, productivityBonus: 0.03, comfortBonus: 0.11, purchaseCost: 4800, maintenancePerDay: 30 },
];

export const FLOOR_HEIGHT = 3.4;
export const ELEVATOR_POINT = { x: -9.0, z: 6.7 };
export function floorHeightFor(floorId?: string | null): number {
  if (floorId === 'floor_2') return FLOOR_HEIGHT;
  if (floorId === 'floor_3') return FLOOR_HEIGHT * 2;
  return 0;
}
export function floorIndexFor(floorId?: string | null): number {
  if (floorId === 'floor_2') return 1;
  if (floorId === 'floor_3') return 2;
  return 0;
}
export const ELECTRICITY_RATE_PER_KWH = 0.22;
export const GENERATOR_COST = 15000;
export const LOAN_DAILY_RATE = 0.002;
export const OFFICE_HOLIDAYS: number[] = [14, 28];
export const BONUS_AMOUNT = 600;
