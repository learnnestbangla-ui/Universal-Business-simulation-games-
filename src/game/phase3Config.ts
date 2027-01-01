/**
 * Phase 03 seed data and static catalogs.
 * Pure data + tiny pure helpers — no GameState access (that lives in phase3.ts).
 */
import type { CharacterAppearance } from './types';
import type {
  BoardMember,
  BrandLogoGlyph,
  BrandLogoShape,
  TaxSchedule,
  VotingRightsLevel,
  CompetitorCompany,
  CorporateEventKind,
  CorporateEventOption,
  DialogueContext,
  ExecutiveRole,
  FundingStage,
  InvestorCategory,
  InvestorPersonality,
  InvestorProfile,
  MarketIndustry,
  MeetingKind,
} from './phase3Types';

// ---------------- Investor categories ----------------

export const INVESTOR_CATEGORY_INFO: Record<
  InvestorCategory,
  { label: string; description: string; typicalTicket: [number, number]; typicalEquity: [number, number]; riskBias: number }
> = {
  angel: {
    label: 'Angel Investor',
    description: 'Wealthy individuals writing early cheques. Fast, personal, founder-friendly — and easily frightened.',
    typicalTicket: [40000, 180000],
    typicalEquity: [8, 20],
    riskBias: 10,
  },
  private: {
    label: 'Private Investor',
    description: 'High-net-worth operators investing their own capital with a commercial eye on cash flow.',
    typicalTicket: [90000, 350000],
    typicalEquity: [8, 22],
    riskBias: 0,
  },
  venture_capital: {
    label: 'Venture Capital Firm',
    description: 'Professional funds chasing growth. Demanding governance, board seats and clean metrics.',
    typicalTicket: [250000, 1500000],
    typicalEquity: [12, 30],
    riskBias: -5,
  },
  institutional: {
    label: 'Institutional Investor',
    description: 'Pension and asset managers. Huge cheques, low risk tolerance, heavy reporting requirements.',
    typicalTicket: [750000, 4000000],
    typicalEquity: [8, 20],
    riskBias: -20,
  },
  strategic: {
    label: 'Strategic Investor',
    description: 'Industry players investing for synergy. Generous terms but they want influence and information.',
    typicalTicket: [200000, 1200000],
    typicalEquity: [10, 25],
    riskBias: -5,
  },
  corporate_group: {
    label: 'Corporate Investment Group',
    description: 'Diversified holding groups. Slow, bureaucratic, but deep pockets and long horizons.',
    typicalTicket: [500000, 3000000],
    typicalEquity: [10, 28],
    riskBias: -10,
  },
};

const SKIN = ['#f3c6a5', '#e0ac7e', '#c68642', '#8d5524', '#ffdbac', '#d9a06b'];
const HAIR = ['#2f2f2f', '#5b3a1e', '#a0522d', '#c0c0c0', '#1e1b18', '#7b3f00'];

function look(seed: number, female: boolean, jacket: string, shirt: string, tie?: string): CharacterAppearance {
  return {
    skinColor: SKIN[seed % SKIN.length],
    hairColor: HAIR[(seed * 3 + 1) % HAIR.length],
    hairStyle: female ? ((seed % 3 === 0 ? 'bob' : seed % 3 === 1 ? 'ponytail' : 'bun') as CharacterAppearance['hairStyle']) : ((seed % 2 === 0 ? 'short' : 'parted') as CharacterAppearance['hairStyle']),
    shirtColor: shirt,
    jacketColor: jacket,
    pantsColor: '#1f2937',
    tieColor: tie,
    glasses: seed % 4 === 0,
    beard: !female && seed % 5 === 0,
    isFemale: female,
  };
}

export interface InvestorSeed {
  id: string;
  name: string;
  age: number;
  firm: string;
  category: InvestorCategory;
  personality: InvestorPersonality;
  style: InvestorProfile['negotiationStyle'];
  capital: number;
  risk: number;
  industries: string[];
  expectedReturn: number;
  minEquity: number;
  maxEquity: number;
  stage: FundingStage;
  trust: number;
  confidence: number;
  female: boolean;
  jacket: string;
  shirt: string;
  tie?: string;
}

export const INVESTOR_SEEDS: InvestorSeed[] = [
  { id: 'invp_1', name: 'Victor Sterling', age: 54, firm: 'Summit Angel Capital', category: 'angel', personality: 'Relationship-driven', style: 'Founder-friendly', capital: 220000, risk: 62, industries: ['technology', 'software'], expectedReturn: 24, minEquity: 6, maxEquity: 20, stage: 'seed', trust: 58, confidence: 55, female: false, jacket: '#1e3a8a', shirt: '#f8fafc', tie: '#ef4444' },
  { id: 'invp_2', name: 'Elena Marsh', age: 45, firm: 'Harborline Ventures', category: 'venture_capital', personality: 'Analytical', style: 'Data-driven', capital: 1450000, risk: 48, industries: ['software', 'technology', 'research'], expectedReturn: 30, minEquity: 12, maxEquity: 30, stage: 'series_a', trust: 50, confidence: 52, female: true, jacket: '#7c3aed', shirt: '#ede9fe' },
  { id: 'invp_3', name: 'Daniel Okoye', age: 39, firm: 'Northbridge Partners', category: 'private', personality: 'Pragmatic', style: 'Collaborative', capital: 380000, risk: 55, industries: ['consulting', 'logistics', 'finance'], expectedReturn: 20, minEquity: 7, maxEquity: 22, stage: 'seed', trust: 54, confidence: 50, female: false, jacket: '#0f766e', shirt: '#ecfeff', tie: '#0f172a' },
  { id: 'invp_4', name: 'Margaret Whitlock', age: 61, firm: 'Whitlock Institutional Trust', category: 'institutional', personality: 'Cautious', style: 'Hard', capital: 4200000, risk: 24, industries: ['finance', 'healthcare', 'manufacturing'], expectedReturn: 14, minEquity: 10, maxEquity: 20, stage: 'series_c', trust: 42, confidence: 45, female: true, jacket: '#334155', shirt: '#f1f5f9' },
  { id: 'invp_5', name: 'Rafael Duarte', age: 47, firm: 'Duarte Growth Equity', category: 'venture_capital', personality: 'Aggressive', style: 'Hard', capital: 980000, risk: 78, industries: ['technology', 'software', 'marketing'], expectedReturn: 34, minEquity: 15, maxEquity: 32, stage: 'series_b', trust: 46, confidence: 48, female: false, jacket: '#b91c1c', shirt: '#fee2e2', tie: '#111827' },
  { id: 'invp_6', name: 'Ingrid Solberg', age: 36, firm: 'Nordic Seed Collective', category: 'angel', personality: 'Visionary', style: 'Founder-friendly', capital: 140000, risk: 70, industries: ['software', 'research', 'technology'], expectedReturn: 28, minEquity: 5, maxEquity: 18, stage: 'seed', trust: 60, confidence: 57, female: true, jacket: '#0891b2', shirt: '#cffafe' },
  { id: 'invp_7', name: 'Thomas Adeyemi', age: 52, firm: 'Adeyemi Family Office', category: 'private', personality: 'Relationship-driven', style: 'Collaborative', capital: 640000, risk: 44, industries: ['logistics', 'manufacturing', 'consulting'], expectedReturn: 18, minEquity: 8, maxEquity: 24, stage: 'series_a', trust: 52, confidence: 49, female: false, jacket: '#4d7c0f', shirt: '#f7fee7', tie: '#365314' },
  { id: 'invp_8', name: 'Bethany Cole', age: 44, firm: 'Cobalt Strategic Holdings', category: 'strategic', personality: 'Pragmatic', style: 'Data-driven', capital: 1250000, risk: 50, industries: ['technology', 'healthcare'], expectedReturn: 22, minEquity: 10, maxEquity: 25, stage: 'growth', trust: 48, confidence: 51, female: true, jacket: '#1d4ed8', shirt: '#dbeafe' },
  { id: 'invp_9', name: 'Hiroshi Tanaka', age: 58, firm: 'Tanaka Corporate Group', category: 'corporate_group', personality: 'Analytical', style: 'Hard', capital: 3100000, risk: 38, industries: ['manufacturing', 'logistics', 'technology'], expectedReturn: 16, minEquity: 12, maxEquity: 28, stage: 'strategic', trust: 44, confidence: 47, female: false, jacket: '#374151', shirt: '#f9fafb', tie: '#1f2937' },
  { id: 'invp_10', name: 'Priya Raghavan', age: 41, firm: 'Lotus Bridge Capital', category: 'venture_capital', personality: 'Analytical', style: 'Data-driven', capital: 890000, risk: 52, industries: ['finance', 'software', 'consulting'], expectedReturn: 26, minEquity: 12, maxEquity: 28, stage: 'series_a', trust: 51, confidence: 50, female: true, jacket: '#9333ea', shirt: '#f3e8ff' },
  { id: 'invp_11', name: 'Owen Fletcher', age: 33, firm: 'Fletcher Angel Network', category: 'angel', personality: 'Aggressive', style: 'Hard', capital: 95000, risk: 82, industries: ['marketing', 'media', 'software'], expectedReturn: 32, minEquity: 6, maxEquity: 20, stage: 'seed', trust: 47, confidence: 44, female: false, jacket: '#ea580c', shirt: '#ffedd5' },
  { id: 'invp_12', name: 'Sofia Marchetti', age: 49, firm: 'Adriatic Private Capital', category: 'private', personality: 'Cautious', style: 'Collaborative', capital: 520000, risk: 32, industries: ['finance', 'healthcare', 'consulting'], expectedReturn: 17, minEquity: 8, maxEquity: 22, stage: 'series_a', trust: 55, confidence: 53, female: true, jacket: '#be123c', shirt: '#ffe4e6' },
  { id: 'invp_13', name: 'Curtis Vaughn', age: 63, firm: 'Vaughn Pension Board', category: 'institutional', personality: 'Cautious', style: 'Hard', capital: 5600000, risk: 20, industries: ['finance', 'manufacturing', 'logistics'], expectedReturn: 13, minEquity: 10, maxEquity: 18, stage: 'series_c', trust: 40, confidence: 43, female: false, jacket: '#0f172a', shirt: '#e2e8f0', tie: '#64748b' },
  { id: 'invp_14', name: 'Amara Nwosu', age: 38, firm: 'Sunrise Strategic Partners', category: 'strategic', personality: 'Visionary', style: 'Founder-friendly', capital: 760000, risk: 64, industries: ['healthcare', 'software', 'marketing'], expectedReturn: 25, minEquity: 9, maxEquity: 24, stage: 'growth', trust: 57, confidence: 56, female: true, jacket: '#059669', shirt: '#d1fae5' },
  { id: 'invp_15', name: 'Felix Braun', age: 46, firm: 'Braun Industrial Group', category: 'corporate_group', personality: 'Pragmatic', style: 'Data-driven', capital: 2400000, risk: 42, industries: ['manufacturing', 'logistics', 'research'], expectedReturn: 19, minEquity: 11, maxEquity: 26, stage: 'strategic', trust: 45, confidence: 46, female: false, jacket: '#475569', shirt: '#f8fafc', tie: '#0ea5e9' },
  { id: 'invp_16', name: 'Naomi Reyes', age: 30, firm: 'Corner Coffee Angels', category: 'angel', personality: 'Relationship-driven', style: 'Founder-friendly', capital: 70000, risk: 74, industries: ['retail', 'marketing', 'media'], expectedReturn: 27, minEquity: 5, maxEquity: 16, stage: 'seed', trust: 62, confidence: 58, female: true, jacket: '#c026d3', shirt: '#fae8ff' },
  { id: 'invp_17', name: 'Gregor Halvorsen', age: 55, firm: 'Fjord Growth Fund', category: 'venture_capital', personality: 'Aggressive', style: 'Hard', capital: 1750000, risk: 72, industries: ['technology', 'logistics', 'software'], expectedReturn: 33, minEquity: 14, maxEquity: 30, stage: 'series_b', trust: 43, confidence: 41, female: false, jacket: '#0c4a6e', shirt: '#e0f2fe', tie: '#0284c7' },
  { id: 'invp_18', name: 'Yara Haddad', age: 43, firm: 'Cedar Institutional Advisors', category: 'institutional', personality: 'Analytical', style: 'Data-driven', capital: 3300000, risk: 30, industries: ['finance', 'healthcare', 'technology'], expectedReturn: 15, minEquity: 9, maxEquity: 20, stage: 'series_c', trust: 47, confidence: 48, female: true, jacket: '#6d28d9', shirt: '#ede9fe' },
];

export function buildInvestorProfiles(): InvestorProfile[] {
  return INVESTOR_SEEDS.map((seed, idx) => ({
    id: seed.id,
    name: seed.name,
    age: seed.age,
    firmName: seed.firm,
    category: seed.category,
    appearance: look(idx + 2, seed.female, seed.jacket, seed.shirt, seed.tie),
    capitalAvailable: seed.capital,
    committedCapital: 0,
    riskTolerance: seed.risk,
    personality: seed.personality,
    negotiationStyle: seed.style,
    industries: [...seed.industries],
    expectedReturnPct: seed.expectedReturn,
    minEquityPct: seed.minEquity,
    maxEquityPct: seed.maxEquity,
    trust: seed.trust,
    confidence: seed.confidence,
    patience: 70,
    relationship: 'prospect' as const,
    investedEquityPct: 0,
    preferredStage: seed.stage,
    lastContactDay: 0,
    history: [],
    lastScore: 50,
    lastEvaluationDay: 0,
  }));
}

// ---------------- Industries ----------------

export interface IndustrySeed {
  id: string;
  name: string;
  demand: number;
  growth: number;
  saturation: number;
  priceIndex: number;
  costIndex: number;
  techTrend: number;
  disruptionRisk: number;
  /** Multiplier applied to a branch's base revenue in this industry. */
  revenueWeight: number;
}

export const INDUSTRY_SEEDS: IndustrySeed[] = [
  { id: 'technology', name: 'Technology', demand: 112, growth: 0.32, saturation: 48, priceIndex: 1.06, costIndex: 1.02, techTrend: 78, disruptionRisk: 42, revenueWeight: 1.22 },
  { id: 'marketing', name: 'Marketing', demand: 104, growth: 0.18, saturation: 62, priceIndex: 0.98, costIndex: 0.96, techTrend: 55, disruptionRisk: 28, revenueWeight: 0.94 },
  { id: 'finance', name: 'Finance', demand: 108, growth: 0.2, saturation: 58, priceIndex: 1.08, costIndex: 1.04, techTrend: 61, disruptionRisk: 22, revenueWeight: 1.18 },
  { id: 'consulting', name: 'Consulting', demand: 96, growth: 0.14, saturation: 66, priceIndex: 1.02, costIndex: 1.0, techTrend: 44, disruptionRisk: 18, revenueWeight: 0.9 },
  { id: 'software', name: 'Software', demand: 118, growth: 0.36, saturation: 44, priceIndex: 1.1, costIndex: 1.05, techTrend: 86, disruptionRisk: 48, revenueWeight: 1.3 },
  { id: 'research', name: 'Research', demand: 88, growth: 0.24, saturation: 34, priceIndex: 1.04, costIndex: 1.08, techTrend: 72, disruptionRisk: 35, revenueWeight: 0.86 },
  { id: 'manufacturing', name: 'Manufacturing', demand: 92, growth: 0.08, saturation: 72, priceIndex: 0.94, costIndex: 1.06, techTrend: 38, disruptionRisk: 20, revenueWeight: 0.88 },
  { id: 'logistics', name: 'Logistics', demand: 100, growth: 0.12, saturation: 64, priceIndex: 0.96, costIndex: 1.02, techTrend: 47, disruptionRisk: 24, revenueWeight: 0.92 },
  { id: 'healthcare', name: 'Healthcare Services', demand: 106, growth: 0.22, saturation: 52, priceIndex: 1.12, costIndex: 1.1, techTrend: 58, disruptionRisk: 16, revenueWeight: 1.14 },
];

export function buildIndustries(): MarketIndustry[] {
  return INDUSTRY_SEEDS.map((s) => ({
    id: s.id,
    name: s.name,
    demand: s.demand,
    growthPct: s.growth,
    saturationPct: s.saturation,
    priceIndex: s.priceIndex,
    costIndex: s.costIndex,
    techTrend: s.techTrend,
    disruptionRisk: s.disruptionRisk,
    cycle: 0,
  }));
}

export const INDUSTRY_REVENUE_WEIGHT: Record<string, number> = Object.fromEntries(
  INDUSTRY_SEEDS.map((s) => [s.id, s.revenueWeight])
);

// ---------------- Competitors ----------------

export interface CompetitorSeed {
  id: string;
  name: string;
  industry: string;
  strategy: CompetitorCompany['strategy'];
  employees: number;
  officeCapacity: number;
  cash: number;
  revenuePerDay: number;
  expensePerDay: number;
  reputation: number;
  marketSharePct: number;
  growthRatePct: number;
}

export const COMPETITOR_SEEDS: CompetitorSeed[] = [
  { id: 'comp_1', name: 'NovaTech Labs', industry: 'software', strategy: 'innovation', employees: 46, officeCapacity: 60, cash: 640000, revenuePerDay: 21000, expensePerDay: 15800, reputation: 74, marketSharePct: 14, growthRatePct: 3.2 },
  { id: 'comp_2', name: 'Ironclad Consulting', industry: 'consulting', strategy: 'steady', employees: 32, officeCapacity: 40, cash: 320000, revenuePerDay: 14500, expensePerDay: 11200, reputation: 66, marketSharePct: 11, growthRatePct: 1.1 },
  { id: 'comp_3', name: 'Halcyon Media Group', industry: 'marketing', strategy: 'aggressive', employees: 28, officeCapacity: 34, cash: 190000, revenuePerDay: 12800, expensePerDay: 12400, reputation: 58, marketSharePct: 9, growthRatePct: 2.4 },
  { id: 'comp_4', name: 'Meridian Freight Co.', industry: 'logistics', strategy: 'efficiency', employees: 88, officeCapacity: 96, cash: 410000, revenuePerDay: 26500, expensePerDay: 20100, reputation: 62, marketSharePct: 16, growthRatePct: 0.8 },
  { id: 'comp_5', name: 'Aurora Health Systems', industry: 'healthcare', strategy: 'opportunistic', employees: 54, officeCapacity: 70, cash: 880000, revenuePerDay: 31000, expensePerDay: 24600, reputation: 78, marketSharePct: 18, growthRatePct: 2.0 },
  { id: 'comp_6', name: 'Bluepeak Manufacturing', industry: 'manufacturing', strategy: 'efficiency', employees: 120, officeCapacity: 140, cash: 260000, revenuePerDay: 34000, expensePerDay: 33500, reputation: 49, marketSharePct: 13, growthRatePct: -0.6 },
];

export function buildCompetitors(): CompetitorCompany[] {
  return COMPETITOR_SEEDS.map((s) => ({
    id: s.id,
    name: s.name,
    industry: s.industry,
    strategy: s.strategy,
    marketSharePct: s.marketSharePct,
    cash: s.cash,
    revenuePerDay: s.revenuePerDay,
    expensePerDay: s.expensePerDay,
    employees: s.employees,
    officeCapacity: s.officeCapacity,
    reputation: s.reputation,
    growthRatePct: s.growthRatePct,
    condition: 'stable' as const,
    lastActivity: 'Operating normally',
    activityLog: [],
    lastSimDay: 0,
  }));
}

// ---------------- Board ----------------

export interface BoardSeed {
  name: string;
  age: number;
  seat: BoardMember['seat'];
  expertise: string;
  personality: string;
  experienceYears: number;
  votingPower: number;
  relationship: number;
  biography: string;
  female: boolean;
  jacket: string;
  shirt: string;
}

export const BOARD_SEEDS: BoardSeed[] = [
  { name: 'Alex Morgan (Founder)', age: 38, seat: 'founder', expertise: 'Strategy & Growth', personality: 'Visionary', experienceYears: 12, votingPower: 30, relationship: 100, biography: 'Founder and CEO. Controls the largest voting block while the company stays founder-led.', female: false, jacket: '#1e3a8a', shirt: '#f8fafc' },
  { name: 'Margaret Whitlock', age: 61, seat: 'independent', expertise: 'Corporate Governance', personality: 'Cautious', experienceYears: 32, votingPower: 14, relationship: 55, biography: 'Thirty years in institutional governance. Joins as independent chair once the board forms.', female: true, jacket: '#334155', shirt: '#f1f5f9' },
  { name: 'Daniel Okoye', age: 39, seat: 'independent', expertise: 'Finance & Audit', personality: 'Pragmatic', experienceYears: 15, votingPower: 11, relationship: 58, biography: 'Chartered accountant and operator. Chairs the audit committee.', female: false, jacket: '#0f766e', shirt: '#ecfeff' },
];

export function buildBoard(): BoardMember[] {
  return BOARD_SEEDS.map((s, idx) => ({
    id: `board_${idx + 1}`,
    name: s.name,
    age: s.age,
    appearance: look(idx + 5, s.female, s.jacket, s.shirt),
    seat: s.seat,
    expertise: s.expertise,
    personality: s.personality,
    experienceYears: s.experienceYears,
    votingPower: s.votingPower,
    relationshipWithCeo: s.relationship,
    investorId: null,
    appointedDay: 1,
    stipendPerDay: s.seat === 'founder' ? 0 : 320,
    biography: s.biography,
  }));
}

export const BOARD_CANDIDATE_SEEDS: BoardSeed[] = [
  { name: 'Lorna Whitfield', age: 57, seat: 'independent', expertise: 'Capital Markets', personality: 'Analytical', experienceYears: 28, votingPower: 10, relationship: 50, biography: 'Former head of equity research; strong on valuation discipline.', female: true, jacket: '#7c3aed', shirt: '#ede9fe' },
  { name: 'Samuel Oduya', age: 49, seat: 'independent', expertise: 'Operations & Scale', personality: 'Pragmatic', experienceYears: 22, votingPower: 10, relationship: 52, biography: 'Scaled a logistics network across three continents.', female: false, jacket: '#b45309', shirt: '#fef3c7' },
  { name: 'Hana Kimura', age: 44, seat: 'independent', expertise: 'Brand & Marketing', personality: 'Visionary', experienceYears: 18, votingPower: 9, relationship: 51, biography: 'Built two consumer brands from zero to national recognition.', female: true, jacket: '#be185d', shirt: '#fce7f3' },
  { name: 'Peter Lindqvist', age: 66, seat: 'independent', expertise: 'Risk & Compliance', personality: 'Cautious', experienceYears: 35, votingPower: 12, relationship: 47, biography: 'Risk officer turned non-executive director. Conservative but reliable.', female: false, jacket: '#0f172a', shirt: '#e2e8f0' },
];

export const BOARD_APPOINTMENT_COST = 6500;

// ---------------- Executives ----------------

export interface ExecutiveRoleDef {
  role: ExecutiveRole;
  title: string;
  departmentId: string;
  baseSalaryPerDay: number;
  minSkill: number;
  domain: string;
  domainKey: string;
  bonusText: string;
}

export const EXECUTIVE_ROLES: ExecutiveRoleDef[] = [
  { role: 'COO', title: 'Chief Operating Officer', departmentId: 'operations', baseSalaryPerDay: 620, minSkill: 62, domain: 'Operations', domainKey: 'operations', bonusText: '+2% office productivity per 10 performance points; reduces branch operating costs.' },
  { role: 'CFO', title: 'Chief Financial Officer', departmentId: 'finance', baseSalaryPerDay: 700, minSkill: 66, domain: 'Finance', domainKey: 'finance', bonusText: '+1.5% investor confidence per 10 performance; cheaper loan interest and cleaner dividends.' },
  { role: 'CTO', title: 'Chief Technology Officer', departmentId: 'it', baseSalaryPerDay: 660, minSkill: 64, domain: 'Technology', domainKey: 'it', bonusText: '+2% productivity and lower outage repair costs; raises innovation score.' },
  { role: 'CMO', title: 'Chief Marketing Officer', departmentId: 'marketing', baseSalaryPerDay: 590, minSkill: 58, domain: 'Marketing', domainKey: 'marketing', bonusText: 'Improves brand recognition and contract rewards.' },
  { role: 'CHRO', title: 'Chief Human Resources Officer', departmentId: 'hr', baseSalaryPerDay: 540, minSkill: 56, domain: 'People', domainKey: 'hr', bonusText: 'Raises employee satisfaction and slows morale decay.' },
  { role: 'CSO', title: 'Chief Strategy Officer', departmentId: 'management', baseSalaryPerDay: 680, minSkill: 68, domain: 'Strategy', domainKey: 'management', bonusText: 'Improves acquisition negotiation and market positioning.' },
];

export const EXECUTIVE_MANAGEMENT_STYLES = ['Directive', 'Coaching', 'Analytical', 'Collaborative', 'Transactional'];

// ---------------- Corporate events ----------------

export interface CorporateEventTemplate {
  kind: CorporateEventKind;
  title: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  stakeholders: string[];
  expiresDays: number;
  description: (ctx: CorporateEventContext) => string;
  options: (ctx: CorporateEventContext) => CorporateEventOption[];
}

export interface CorporateEventContext {
  companyName: string;
  cash: number;
  reputation: number;
  employees: number;
  competitors: number;
  marketPhase: string;
  ceoName: string;
  branchCount: number;
  execMissing: number;
  dissatisfied: number;
}

export const CORPORATE_EVENT_TEMPLATES: CorporateEventTemplate[] = [
  {
    kind: 'major_client_complaint',
    title: 'Major Client Complaint',
    severity: 'high',
    stakeholders: ['Client Services', 'Operations'],
    expiresDays: 3,
    description: (c) => `A top client escalated a service failure to your office. They are threatening to walk, and word travels fast about ${c.companyName}'s reliability.`,
    options: () => [
      { id: 'compensate', label: 'Compensate the client and apologise', description: 'Pay a service credit and assign senior staff to the account.', cost: 9000, effect: { cash: -9000, customerTrust: 6, reputation: 3, reliability: 4 } },
      { id: 'fix', label: 'Fix root cause internally', description: 'Keep the money, absorb a short productivity hit while the team repairs the process.', cost: 0, effect: { customerTrust: -2, reputation: 1, productivityMul: 0.95, reliability: 3 } },
      { id: 'ignore', label: 'Let the account team handle it', description: 'Low effort, but trust and reputation take the hit.', cost: 0, effect: { customerTrust: -8, reputation: -5, investorConfidence: -2 } },
    ],
  },
  {
    kind: 'prime_contract_opportunity',
    title: 'Prime Contract Opportunity',
    severity: 'medium',
    stakeholders: ['Sales', 'Board'],
    expiresDays: 2,
    description: (c) => `A national account wants a partner with a clean delivery record. ${c.companyName} can bid if you commit real resources in the next two days.`,
    options: () => [
      { id: 'bid_hard', label: 'Bid aggressively', description: 'Fund a premium proposal and delivery guarantee for a larger reward.', cost: 12000, effect: { cash: -12000, reputation: 5, marketCredibility: 4 } },
      { id: 'bid_lean', label: 'Bid lean', description: 'Standard proposal, no extra spend.', cost: 0, effect: { reputation: 2 } },
      { id: 'pass', label: 'Pass', description: 'Protect cash and focus on current contracts.', cost: 0, effect: {} },
    ],
  },
  {
    kind: 'equipment_failure',
    title: 'Critical Equipment Failure',
    severity: 'high',
    stakeholders: ['IT', 'Facilities'],
    expiresDays: 2,
    description: () => 'A primary workstation cluster failed overnight. Without an emergency purchase, output drops until replacements arrive.',
    options: () => [
      { id: 'replace_now', label: 'Emergency replacement', description: 'Pay a premium for same-day hardware.', cost: 7000, effect: { cash: -7000, productivityMul: 1.0 } },
      { id: 'repair', label: 'Run repairs on standby kit', description: 'Cheaper, but output suffers for a while.', cost: 2200, effect: { cash: -2200, productivityMul: 0.9 } },
      { id: 'defer', label: 'Defer', description: 'Free, but team productivity and morale suffer.', cost: 0, effect: { productivityMul: 0.8, employeeSatisfaction: -4 } },
    ],
  },
  {
    kind: 'investor_concern',
    title: 'Investor Concern Raised',
    severity: 'medium',
    stakeholders: ['Investors', 'Finance'],
    expiresDays: 4,
    description: (c) => `An investor challenged the burn rate and asked for a formal answer from ${c.ceoName}. Ignoring it will hurt confidence.`,
    options: () => [
      { id: 'transparent', label: 'Full transparency report', description: 'Open the books and explain the plan.', cost: 0, effect: { investorConfidence: 6, reputation: 1 } },
      { id: 'promise', label: 'Promise stronger numbers next quarter', description: 'Buy time, but credibility depends on delivery.', cost: 0, effect: { investorConfidence: 1 } },
      { id: 'dismiss', label: 'Dismiss the concern', description: 'Fast, but trust erodes.', cost: 0, effect: { investorConfidence: -8, reputation: -2 } },
    ],
  },
  {
    kind: 'executive_resignation',
    title: 'Executive Resignation Risk',
    severity: 'critical',
    stakeholders: ['Executive Team', 'HR'],
    expiresDays: 3,
    description: (c) => `One of your executives is circulating a CV after months of low loyalty. ${c.companyName} can still keep them.`,
    options: () => [
      { id: 'retain', label: 'Retention package', description: 'Raise pay and give a leadership mandate.', cost: 15000, effect: { cash: -15000, employeeSatisfaction: 5 } },
      { id: 'share_vision', label: 'Share the vision', description: 'No cash, rely on purpose and trust.', cost: 0, effect: { employeeSatisfaction: 2 } },
      { id: 'accept', label: 'Accept the resignation', description: 'Save money, lose institutional knowledge.', cost: 0, effect: { employeeSatisfaction: -5, investorConfidence: -3 } },
    ],
  },
  {
    kind: 'competitor_expansion',
    title: 'Competitor Expansion',
    severity: 'medium',
    stakeholders: ['Strategy', 'Sales'],
    expiresDays: 5,
    description: (c) => `A rival is opening in your market (${c.competitors} competitors tracked). Contract terms in the market are about to tighten.`,
    options: () => [
      { id: 'counter', label: 'Counter with a positioning push', description: 'Spend on sales and marketing to defend share.', cost: 9000, effect: { cash: -9000, marketCredibility: 5, reputation: 2 } },
      { id: 'differentiate', label: 'Double down on quality', description: 'Lead with delivery quality instead of price.', cost: 0, effect: { reliability: 4, customerTrust: 3 } },
      { id: 'hold', label: 'Hold position', description: 'Do nothing and accept share pressure.', cost: 0, effect: { marketCredibility: -3 } },
    ],
  },
  {
    kind: 'market_downturn',
    title: 'Market Downturn',
    severity: 'high',
    stakeholders: ['Finance', 'Board'],
    expiresDays: 6,
    description: () => 'Industry demand is contracting. Cash discipline now decides who survives the cycle.',
    options: () => [
      { id: 'cut_costs', label: 'Cut operating costs', description: 'Trim discretionary spend; morale feels it.', cost: 0, effect: { employeeSatisfaction: -5, cash: 8000 } },
      { id: 'invest', label: 'Invest through the downturn', description: 'Spend to gain share while rivals retreat.', cost: 14000, effect: { cash: -14000, marketCredibility: 6, reputation: 3 } },
      { id: 'hold', label: 'Hold steady', description: 'No changes.', cost: 0, effect: {} },
    ],
  },
  {
    kind: 'financial_crisis',
    title: 'Financial Crisis',
    severity: 'critical',
    stakeholders: ['Finance', 'Investors', 'Board'],
    expiresDays: 2,
    description: (c) => `Cash reserves are dangerously low (${Math.round(c.cash).toLocaleString()} on hand). Creditors are calling.`,
    options: () => [
      { id: 'emergency_round', label: 'Emergency bridge financing', description: 'Take expensive short-term capital from existing investors.', cost: 0, effect: { investorConfidence: -4, reputation: -2 } },
      { id: 'austerity', label: 'Emergency austerity', description: 'Freeze spending immediately. Morale suffers.', cost: 0, effect: { employeeSatisfaction: -8, investorConfidence: 2 } },
      { id: 'ignore', label: 'Ride it out', description: 'Risk insolvency.', cost: 0, effect: { investorConfidence: -10, reputation: -5 } },
    ],
  },
  {
    kind: 'employee_strike',
    title: 'Employee Unrest',
    severity: 'critical',
    stakeholders: ['HR', 'Employees'],
    expiresDays: 3,
    description: (c) => `${c.dissatisfied} team members are openly unhappy. They are talking about refusing extra work.`,
    options: () => [
      { id: 'raise', label: 'Approve a pay adjustment', description: 'Costly but restores morale quickly.', cost: 11000, effect: { cash: -11000, employeeSatisfaction: 10 } },
      { id: 'list', label: 'Open a formal listening session', description: 'Free, slower, but genuine.', cost: 0, effect: { employeeSatisfaction: 4, productivityMul: 0.97 } },
      { id: 'enforce', label: 'Enforce performance standards', description: 'Short-term productivity, long-term resentment.', cost: 0, effect: { employeeSatisfaction: -8, productivityMul: 1.02 } },
    ],
  },
  {
    kind: 'technology_breakthrough',
    title: 'Technology Breakthrough',
    severity: 'medium',
    stakeholders: ['R&D', 'IT'],
    expiresDays: 4,
    description: () => 'Your engineers produced a technical breakthrough that could raise output across the company — if you fund productisation.',
    options: () => [
      { id: 'productise', label: 'Productise it', description: 'Fund a launch, gain reputation and productivity.', cost: 10000, effect: { cash: -10000, reputation: 6, productivityMul: 1.07, marketCredibility: 4 } },
      { id: 'patent', label: 'File patents only', description: 'Cheap defensible asset, no immediate output.', cost: 3500, effect: { cash: -3500, reputation: 3 } },
      { id: 'shelve', label: 'Shelve it', description: 'No cost, no benefit.', cost: 0, effect: {} },
    ],
  },
  {
    kind: 'partnership_opportunity',
    title: 'Partnership Opportunity',
    severity: 'medium',
    stakeholders: ['Strategy', 'Sales'],
    expiresDays: 5,
    description: () => 'A complementary company wants a formal alliance with revenue sharing and a service commitment.',
    options: () => [
      { id: 'pursue', label: 'Pursue the alliance', description: 'Opens a negotiation in Partnerships.', cost: 0, effect: { reputation: 2 } },
      { id: 'decline', label: 'Decline politely', description: 'Stay independent.', cost: 0, effect: {} },
    ],
  },
  {
    kind: 'department_conflict',
    title: 'Department Conflict',
    severity: 'medium',
    stakeholders: ['Managers', 'HR'],
    expiresDays: 3,
    description: (c) => `Two department managers are in open conflict over budgets and credit for work. The team is split and ${c.ceoName} is expected to intervene.`,
    options: () => [
      { id: 'mediate', label: 'Mediate personally', description: 'Spend your time; both sides feel heard.', cost: 0, effect: { employeeSatisfaction: 5 } },
      { id: 'rules', label: 'Impose clear ownership rules', description: 'Structural fix, some resentment.', cost: 0, effect: { employeeSatisfaction: 2, productivityMul: 1.02 } },
      { id: 'ignore', label: 'Stay out of it', description: 'Conflict festers.', cost: 0, effect: { employeeSatisfaction: -6, productivityMul: 0.96 } },
    ],
  },
  {
    kind: 'manager_dispute',
    title: 'Manager Dispute Escalation',
    severity: 'low',
    stakeholders: ['Managers'],
    expiresDays: 3,
    description: () => 'A manager escalated a dispute to the CEO office instead of resolving it inside the department.',
    options: () => [
      { id: 'coach', label: 'Coach both managers', description: 'Free, improves leadership quality.', cost: 0, effect: { employeeSatisfaction: 3 } },
      { id: 'decide', label: 'Make the call yourself', description: 'Fast, one side wins.', cost: 0, effect: { employeeSatisfaction: 1, productivityMul: 1.01 } },
    ],
  },
  {
    kind: 'promotion_rivalry',
    title: 'Promotion Rivalry',
    severity: 'low',
    stakeholders: ['HR', 'Employees'],
    expiresDays: 4,
    description: () => 'Two strong performers are competing for the same senior role. Both are threatening to resign if overlooked.',
    options: () => [
      { id: 'promote_one', label: 'Promote the stronger performer', description: 'Merit-based, but the other may leave.', cost: 0, effect: { employeeSatisfaction: 2 } },
      { id: 'create_role', label: 'Create an additional senior role', description: 'Keeps both, costs payroll.', cost: 6000, effect: { cash: -6000, employeeSatisfaction: 6 } },
      { id: 'delay', label: 'Delay the decision', description: 'Avoids commitment, breeds resentment.', cost: 0, effect: { employeeSatisfaction: -4 } },
    ],
  },
  {
    kind: 'insider_gossip',
    title: 'Office Gossip',
    severity: 'low',
    stakeholders: ['Employees'],
    expiresDays: 2,
    description: () => 'Gossip is spreading through the office and starting to affect focus.',
    options: () => [
      { id: 'address', label: 'Address it in the team meeting', description: 'Clears the air.', cost: 0, effect: { employeeSatisfaction: 3 } },
      { id: 'ignore', label: 'Ignore it', description: 'It will pass — or it will not.', cost: 0, effect: { employeeSatisfaction: -2 } },
    ],
  },
  {
    kind: 'acquisition_interest',
    title: 'Acquisition Interest Received',
    severity: 'medium',
    stakeholders: ['Board', 'Finance'],
    expiresDays: 5,
    description: () => 'A company in an adjacent market has signalled it may be open to being acquired.',
    options: () => [
      { id: 'explore', label: 'Open a file in Acquisitions', description: 'Adds a target for due diligence.', cost: 0, effect: {} },
      { id: 'decline', label: 'Not now', description: 'Stay focused.', cost: 0, effect: {} },
    ],
  },
];

// ---------------- Branches ----------------

export interface BranchTierDef {
  tier: 'local' | 'regional' | 'national' | 'international';
  label: string;
  setupCost: number;
  capacity: number;
  dailyBaseRevenue: number;
  dailyFixedCost: number;
  minReputation: number;
  requiresBoard: boolean;
}

export const BRANCH_TIERS: BranchTierDef[] = [
  { tier: 'local', label: 'Local Branch', setupCost: 18000, capacity: 8, dailyBaseRevenue: 2600, dailyFixedCost: 900, minReputation: 0, requiresBoard: false },
  { tier: 'regional', label: 'Regional Office', setupCost: 52000, capacity: 16, dailyBaseRevenue: 6200, dailyFixedCost: 2100, minReputation: 35, requiresBoard: false },
  { tier: 'national', label: 'National Office', setupCost: 145000, capacity: 30, dailyBaseRevenue: 14800, dailyFixedCost: 5200, minReputation: 48, requiresBoard: true },
  { tier: 'international', label: 'International Office', setupCost: 340000, capacity: 48, dailyBaseRevenue: 29500, dailyFixedCost: 11200, minReputation: 58, requiresBoard: true },
];

export const BRANCH_LOCATIONS: Record<BranchTierDef['tier'], string[]> = {
  local: ['Riverside Annex', 'Old Town Studio', 'Northgate Suite', 'Docklands Unit'],
  regional: ['Westport Regional Hub', 'Highland Business Park', 'Lakeview Plaza', 'Southfield Campus'],
  national: ['Capital City Tower', 'Metro Central Office', 'Harbor National Center'],
  international: ['Singapore Hub', 'London City Office', 'Dubai Business Bay', 'Toronto North Hub'],
};

// ---------------- Partnerships ----------------

export interface PartnershipTemplate {
  kind: 'strategic_alliance' | 'revenue_share' | 'joint_contract' | 'service_exchange';
  label: string;
  durationDays: number;
  revenueSharePct: number;
  dailyCommitment: number;
  revenueBonusPct: number;
  reputationRequirement: number;
  description: string;
}

export const PARTNERSHIP_TEMPLATES: PartnershipTemplate[] = [
  { kind: 'strategic_alliance', label: 'Strategic Alliance', durationDays: 45, revenueSharePct: 12, dailyCommitment: 420, revenueBonusPct: 6, reputationRequirement: 40, description: 'Joint go-to-market with a complementary firm. Steady revenue lift, small daily commitment.' },
  { kind: 'revenue_share', label: 'Revenue Share Agreement', durationDays: 30, revenueSharePct: 22, dailyCommitment: 0, revenueBonusPct: 11, reputationRequirement: 34, description: 'Partner brings clients, takes a cut of the uplift. No fixed cost.' },
  { kind: 'joint_contract', label: 'Joint Contract Consortium', durationDays: 60, revenueSharePct: 18, dailyCommitment: 780, revenueBonusPct: 14, reputationRequirement: 50, description: 'Bid large contracts together. Higher commitment, higher upside.' },
  { kind: 'service_exchange', label: 'Service Exchange', durationDays: 24, revenueSharePct: 0, dailyCommitment: 260, revenueBonusPct: 4, reputationRequirement: 26, description: 'Swap services (e.g. marketing for IT support) with a friendly partner.' },
];

// ---------------- Meetings ----------------

export const MEETING_KIND_INFO: Record<MeetingKind, { label: string; roomKind: string; durationHours: number; description: string }> = {
  investor: { label: 'Investor Meeting', roomKind: 'executive', durationHours: 1.5, description: 'Present results and negotiate terms. Raises investor trust and confidence.' },
  board: { label: 'Board Meeting', roomKind: 'meeting', durationHours: 2, description: 'Vote resolutions and review CEO performance with real consequences.' },
  executive: { label: 'Executive Meeting', roomKind: 'meeting', durationHours: 1, description: 'Align the C-suite; improves executive performance and loyalty.' },
  department_strategy: { label: 'Department Strategy', roomKind: 'meeting', durationHours: 1, description: 'Plan department focus; small productivity boost.' },
  acquisition: { label: 'Acquisition Negotiation', roomKind: 'executive', durationHours: 1.5, description: 'Negotiate with a target company; improves deal terms.' },
  crisis: { label: 'Crisis Meeting', roomKind: 'meeting', durationHours: 1, description: 'Coordinate the response to an active crisis; reduces damage.' },
  annual_review: { label: 'Annual Company Review', roomKind: 'meeting', durationHours: 2, description: 'Full-year performance review; adjusts reputation and board sentiment.' },
};

// ---------------- Investor dialogue (deterministic, state-driven) ----------------

export interface DialogueOptionDef {
  id: string;
  label: string;
  hint: string;
  trust: number;
  confidence: number;
  /** Optional follow-up returned by the investor. */
  reply: string;
  /** Optional concrete consequence for the funding engine. */
  effect?: 'request_funding' | 'accept_terms' | 'decline' | 'widen_terms' | 'referral';
}

export interface DialogueTemplateDef {
  topic: 'performance' | 'expansion' | 'funding' | 'concern' | 'withdrawal' | 'dividend';
  opening: (ctx: DialogueContext) => string;
  options: (ctx: DialogueContext) => DialogueOptionDef[];
}

export const DIALOGUE_TEMPLATES: DialogueTemplateDef[] = [
  {
    topic: 'performance',
    opening: (ctx) =>
      `I have reviewed ${ctx.companyName}'s latest financial performance. Revenue is up ${ctx.growthPct.toFixed(1)}% and profit trend reads ${ctx.profitLabel}. Growth is promising, but I want to understand your expansion strategy before I commit.`,
    options: () => [
      { id: 'aggressive', label: 'Present aggressive expansion plans', hint: 'Raises confidence with growth-focused investors; risk tolerance matters.', trust: 4, confidence: 7, reply: 'Aggressive is fine by me if the numbers hold. I will want expansion milestones in writing.', effect: 'widen_terms' },
      { id: 'conservative', label: 'Present a conservative strategy', hint: 'Trust up with cautious investors, confidence down with aggressive ones.', trust: 6, confidence: -3, reply: 'Prudent. Protecting the downside is underrated — I appreciate the honesty.' },
      { id: 'ask_more', label: 'Ask for additional investment', hint: 'May trigger a funding conversation, or annoy impatient investors.', trust: -1, confidence: 2, reply: 'Straight to the point. Send me the numbers and I will consider a follow-on.', effect: 'request_funding' },
      { id: 'decline', label: 'Decline the conversation', hint: 'Ends the relationship path.', trust: -8, confidence: -5, reply: 'Understood. I will keep my distance for now.', effect: 'decline' },
    ],
  },
  {
    topic: 'expansion',
    opening: (ctx) =>
      `${ctx.investorName} here. Your branch footprint came up in my investment committee: ${ctx.branchCount} location(s) and a valuation of ${ctx.valuationLabel}. What is the plan to make new locations pay back?`,
    options: () => [
      { id: 'payback', label: 'Show payback modelling per branch', hint: 'Data-driven investors reward rigour.', trust: 5, confidence: 6, reply: 'That level of discipline is exactly what I want to see at this stage.' },
      { id: 'people', label: 'Emphasise management quality', hint: 'Strong with relationship-driven investors.', trust: 6, confidence: 3, reply: 'I invest in people first, so I take that seriously.' },
      { id: 'fund', label: 'Ask them to fund the next branch', hint: 'Sets up a funding round discussion.', trust: 1, confidence: 2, reply: 'Send me a term sheet and the branch P&L assumptions.', effect: 'request_funding' },
    ],
  },
  {
    topic: 'funding',
    opening: (ctx) =>
      `I am prepared to put capital into ${ctx.companyName} at a valuation of about ${ctx.valuationLabel}. I would be looking at roughly ${ctx.offeredEquityPct.toFixed(1)}% for the ticket. Are we close?`,
    options: () => [
      { id: 'accept', label: 'Accept the terms', hint: 'Closes a funding round and dilutes your ownership.', trust: 4, confidence: 4, reply: 'Excellent. My counsel will send the paperwork today.', effect: 'accept_terms' },
      { id: 'negotiate', label: 'Push for a better valuation', hint: 'Better price, more risk the investor walks.', trust: -2, confidence: 3, reply: 'I can sharpen the price if you sharpen the reporting. Let us try.', effect: 'widen_terms' },
      { id: 'smaller', label: 'Take a smaller cheque', hint: 'Less dilution now, smaller round recorded.', trust: 2, confidence: 2, reply: 'A smaller ticket keeps us both flexible. Agreed.', effect: 'accept_terms' },
      { id: 'decline', label: 'Decline for now', hint: 'Preserves equity; relationship cools.', trust: -5, confidence: -3, reply: 'Noted. This offer will not stay open forever.', effect: 'decline' },
    ],
  },
  {
    topic: 'concern',
    opening: (ctx) =>
      `I need a straight answer, ${ctx.ceoName}. Burn is ${ctx.burnLabel} versus ${ctx.revenueLabel} revenue and debt sits at ${ctx.debtLabel}. How are you going to fix the cash position?`,
    options: () => [
      { id: 'transparent', label: 'Open the books, show the plan', hint: 'Trust rises with analytical investors.', trust: 8, confidence: 5, reply: 'That is the answer I wanted. Keep me informed and I will stay supportive.' },
      { id: 'reassure', label: 'Reassure with growth metrics', hint: 'Works if growth is genuinely strong.', trust: 2, confidence: 2, reply: 'Growth helps, but cash pays the bills. Show me the plan next month.' },
      { id: 'deflect', label: 'Deflect and change the topic', hint: 'Damages confidence.', trust: -7, confidence: -6, reply: 'That is not an answer. I will note it in my report.' },
    ],
  },
  {
    topic: 'withdrawal',
    opening: (ctx) =>
      `I am considering exiting part of my position in ${ctx.companyName}. Performance has not matched what we agreed at entry. Give me one reason to stay.`,
    options: () => [
      { id: 'plan', label: 'Present a 90-day turnaround plan', hint: 'Best chance to keep the investor.', trust: 7, confidence: 6, reply: 'Ninety days. I will hold my position and judge the results.' },
      { id: 'buyback', label: 'Offer to buy back equity', hint: 'Keeps you independent but costs cash.', trust: 3, confidence: 1, reply: 'A clean exit at a fair price suits me. Make the offer in writing.' },
      { id: 'accept_exit', label: 'Accept the withdrawal', hint: 'Equity returns to you at a cost.', trust: 0, confidence: -2, reply: 'I will start the paperwork immediately.' },
    ],
  },
  {
    topic: 'dividend',
    opening: (ctx) =>
      `Your dividend policy currently distributes ${ctx.dividendPolicyPct}% of monthly profit. Shareholders are asking whether that is sustainable at ${ctx.valuationLabel} valuation.`,
    options: () => [
      { id: 'keep', label: 'Keep the current policy', hint: 'Stable payouts keep income investors happy.', trust: 3, confidence: 2, reply: 'Consistency has value. I will support the current policy.' },
      { id: 'increase', label: 'Increase the payout', hint: 'Rewards investors but drains cash.', trust: 6, confidence: -1, reply: 'Shareholders will appreciate that, though I hope it does not starve growth.', effect: 'widen_terms' },
      { id: 'reduce', label: 'Reinvest instead', hint: 'Growth investors prefer this.', trust: 1, confidence: 4, reply: 'Reinvestment is the right call if you can deploy it. Show me where.' },
    ],
  },
];

// ---------------- Funding stages ----------------

export const FUNDING_STAGE_ORDER: FundingStage[] = ['seed', 'series_a', 'series_b', 'series_c', 'growth', 'strategic'];

export const FUNDING_STAGE_INFO: Record<FundingStage, { label: string; minValuation: number; typicalRaise: number; typicalEquityPct: number }> = {
  seed: { label: 'Seed Funding', minValuation: 0, typicalRaise: 150000, typicalEquityPct: 15 },
  series_a: { label: 'Series A', minValuation: 400000, typicalRaise: 450000, typicalEquityPct: 18 },
  series_b: { label: 'Series B', minValuation: 1200000, typicalRaise: 1200000, typicalEquityPct: 17 },
  series_c: { label: 'Series C', minValuation: 3200000, typicalRaise: 3000000, typicalEquityPct: 15 },
  growth: { label: 'Growth Investment', minValuation: 7000000, typicalRaise: 6000000, typicalEquityPct: 12 },
  strategic: { label: 'Strategic Investment', minValuation: 12000000, typicalRaise: 9000000, typicalEquityPct: 14 },
};

// ---------------- Shared services ----------------

export const SHARED_SERVICE_INFO = {
  finance: { label: 'Finance', dailyCost: 280, expenseReductionPct: 6, description: 'Consolidated accounting, treasury and audit across subsidiaries.' },
  hr: { label: 'HR', dailyCost: 220, expenseReductionPct: 4, description: 'Shared recruitment, payroll and policy management.' },
  it: { label: 'IT', dailyCost: 260, expenseReductionPct: 5, description: 'Shared infrastructure, security and support desk.' },
  marketing: { label: 'Marketing', dailyCost: 300, expenseReductionPct: 3, description: 'Group brand, demand generation and PR.' },
  executive: { label: 'Executive Management', dailyCost: 420, expenseReductionPct: 5, description: 'Group strategy, M&A and investor relations.' },
};


// ---------------------------------------------------------------------------
// Brand identity (§14 completion)
// ---------------------------------------------------------------------------

export const BRAND_SHAPES: Array<{ id: BrandLogoShape; label: string }> = [
  { id: 'hex', label: 'Hexagon' },
  { id: 'circle', label: 'Circle' },
  { id: 'shield', label: 'Shield' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'bolt', label: 'Bolt' },
  { id: 'star', label: 'Star' },
  { id: 'orbit', label: 'Orbit' },
];

export const BRAND_GLYPHS: Array<{ id: BrandLogoGlyph; label: string }> = [
  { id: 'none', label: 'No glyph' },
  { id: 'bolt', label: 'Bolt' },
  { id: 'star', label: 'Star' },
  { id: 'leaf', label: 'Leaf' },
  { id: 'orbit', label: 'Orbit' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'crown', label: 'Crown' },
  { id: 'spark', label: 'Spark' },
];

export const BRAND_COLOR_SWATCHES = [
  '#2563eb', '#7c3aed', '#0ea5e9', '#059669', '#f59e0b',
  '#ef4444', '#db2777', '#0f172a', '#475569', '#14b8a6',
  '#facc15', '#22c55e', '#8b5cf6', '#e11d48', '#1e3a8a',
];

export const BRAND_PRESETS: Array<{
  id: string;
  label: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  shape: BrandLogoShape;
  glyph: BrandLogoGlyph;
  logoMark: string;
}> = [
  { id: 'classic_blue', label: 'Classic Blue', tagline: 'Build. Manage. Grow.', primaryColor: '#2563eb', secondaryColor: '#1e3a8a', accentColor: '#facc15', shape: 'hex', glyph: 'bolt', logoMark: 'UB' },
  { id: 'violet_vision', label: 'Violet Vision', tagline: 'Ideas into empires.', primaryColor: '#7c3aed', secondaryColor: '#4c1d95', accentColor: '#f472b6', shape: 'orbit', glyph: 'spark', logoMark: 'VV' },
  { id: 'emerald_trust', label: 'Emerald Trust', tagline: 'Reliable by design.', primaryColor: '#059669', secondaryColor: '#064e3b', accentColor: '#a7f3d0', shape: 'shield', glyph: 'leaf', logoMark: 'ET' },
  { id: 'amber_energy', label: 'Amber Energy', tagline: 'Momentum, delivered.', primaryColor: '#f59e0b', secondaryColor: '#b45309', accentColor: '#fde68a', shape: 'bolt', glyph: 'bolt', logoMark: 'AE' },
  { id: 'midnight_minimal', label: 'Midnight Minimal', tagline: 'Quietly excellent.', primaryColor: '#0f172a', secondaryColor: '#334155', accentColor: '#38bdf8', shape: 'diamond', glyph: 'arrow', logoMark: 'MM' },
  { id: 'crimson_bold', label: 'Crimson Bold', tagline: 'We move first.', primaryColor: '#e11d48', secondaryColor: '#881337', accentColor: '#fecdd3', shape: 'star', glyph: 'crown', logoMark: 'CB' },
];

export const BRAND_LIMITS = {
  maxTaglineLength: 48,
  maxCompanyNameLength: 32,
  maxLogoMarkLength: 3,
  /** Uploaded logo cap (base64 payload length, ~18 kB binary). */
  maxImageDataUrlLength: 24_000,
  allowedImageTypes: ['image/png', 'image/jpeg', 'image/webp'] as string[],
  maxUploadBytes: 24_000,
};

// ---------------------------------------------------------------------------
// Investor negotiation (§5 completion)
// ---------------------------------------------------------------------------

export const NEGOTIATION_LIMITS = {
  maxEquityPct: 45,
  minEquityPct: 0.5,
  minCash: 1_000,
  maxRounds: 9,
  defaultDeadlineDays: 4,
  minDeadlineDays: 2,
  maxDeadlineDays: 10,
  minBoardSeats: 0,
  maxBoardSeats: 2,
  maxDividendPreferencePct: 40,
  minLiquidationPreferencePct: 100,
  maxLiquidationPreferencePct: 250,
};

export const VOTING_RIGHTS_INFO: Record<
  VotingRightsLevel,
  { label: string; description: string; boardWeightBonus: number; investorPatienceCost: number }
> = {
  none: { label: 'No rights', description: 'Common shares only — no information or consent rights.', boardWeightBonus: 0, investorPatienceCost: 12 },
  observer: { label: 'Observer', description: 'Board observer seat, no vote. Standard for early angels.', boardWeightBonus: 0.25, investorPatienceCost: 4 },
  protective: { label: 'Protective', description: 'Veto over new debt, dilution and executive pay.', boardWeightBonus: 0.6, investorPatienceCost: 0 },
  blocking: { label: 'Blocking', description: 'Can block capital raises, M&A and strategy changes.', boardWeightBonus: 1, investorPatienceCost: -4 },
};

export const TAX_SCHEDULE_INFO: Record<TaxSchedule, { label: string; periodDays: number; description: string }> = {
  monthly: { label: 'Monthly', periodDays: 30, description: 'Filing every 30 in-game days — steady cash bumps.' },
  quarterly: { label: 'Quarterly', periodDays: 90, description: 'Filing every 90 days — bigger single payment, easier to plan.' },
};

export const DEFAULT_TAX_CONFIG = {
  ratePct: 22,
  schedule: 'monthly' as TaxSchedule,
  dueDays: 10,
  penaltyRatePct: 0.5,
  reserveWarnPct: 25,
  autoPay: true,
};

export const CEO_SCHEDULE = [
  { startHour: 8, endHour: 9, activity: 'reviewing_reports' as const, label: 'Morning financial review', location: 'Executive Office' },
  { startHour: 9, endHour: 10.5, activity: 'using_computer' as const, label: 'Executive inbox & dashboards', location: 'Executive Desk' },
  { startHour: 10.5, endHour: 12, activity: 'talking_manager' as const, label: 'Manager one-to-ones', location: 'Office Floor' },
  { startHour: 12, endHour: 13, activity: 'away' as const, label: 'Lunch', location: 'Lounge' },
  { startHour: 13, endHour: 15, activity: 'in_meeting' as const, label: 'Meetings & negotiations', location: 'Meeting Room' },
  { startHour: 15, endHour: 17, activity: 'reading_documents' as const, label: 'Strategy & due diligence', location: 'Executive Office' },
  { startHour: 17, endHour: 18.5, activity: 'at_desk' as const, label: 'Wrap-up & approvals', location: 'Executive Desk' },
];

export const CEO_LEADERSHIP_LABELS: Record<'strategy' | 'finance' | 'people' | 'operations' | 'innovation', string> = {
  strategy: 'Strategy',
  finance: 'Finance',
  people: 'People',
  operations: 'Operations',
  innovation: 'Innovation',
};
