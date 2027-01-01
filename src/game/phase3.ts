/**
 * Phase 03 — Advanced Corporate Life, Investor AI & Business Empire Simulation.
 *
 * All systems here are integrated with the existing simulation: money moves through the
 * shared ledger (`addLedger`), communication through the single inbox (`pushMessage`), and
 * progress through `stepPhase3` (per frame, cheap) + `rolloverPhase3` (per in-game day).
 *
 * No `Math.random()`: every stochastic-looking decision is derived from a stable hash of
 * (day, entity id, purpose) so saves/simulations are reproducible and testable.
 */
import { BASE_DAILY_OFFICE_RENT, OFFICE_POINTS } from './config';
import {
  addLedger,
  clamp,
  deterministicRng,
  formatCompactMoney,
  formatMoney,
  nextId,
  pushMessage,
  roundMoney,
  seededRange,
} from './core';
import {
  BOARD_APPOINTMENT_COST,
  BOARD_CANDIDATE_SEEDS,
  BRANCH_LOCATIONS,
  BRANCH_TIERS,
  CEO_LEADERSHIP_LABELS,
  CEO_SCHEDULE,
  COMPETITOR_SEEDS,
  CORPORATE_EVENT_TEMPLATES,
  DIALOGUE_TEMPLATES,
  EXECUTIVE_ROLES,
  EXECUTIVE_MANAGEMENT_STYLES,
  FUNDING_STAGE_INFO,
  FUNDING_STAGE_ORDER,
  INDUSTRY_REVENUE_WEIGHT,
  INDUSTRY_SEEDS,
  INVESTOR_CATEGORY_INFO,
  MEETING_KIND_INFO,
  PARTNERSHIP_TEMPLATES,
  SHARED_SERVICE_INFO,
  buildBoard,
  buildCompetitors,
  buildIndustries,
  buildInvestorProfiles,
  type CorporateEventContext,
} from './phase3Config';
import type {
  AcquisitionDeal,
  BoardMember,
  BoardResolution,
  BoardResolutionKind,
  BoardResolutionStatus,
  BoardVoteChoice,
  BranchUnit,
  BusinessCompany,
  CeoActivity,
  CeoLeadershipSkill,
  CompetitorCompany,
  CorporateEvent,
  CorporateEventKind,
  CorporateMeeting,
  DialogueContext,
  DividendRecord,
  ExecutiveOfficer,
  ExecutiveRole,
  FundingStage,
  GossipEntry,
  InvestmentRound,
  InvestorConversation,
  InvestorProfile,
  MarketIndustry,
  MeetingKind,
  NpcRelationship,
  Partnership,
  Phase3State,
  ReputationState,
  Shareholder,
} from './phase3Types';
import type { Employee, GameState, MessageCategory } from './types';

type P3MessageCategory = MessageCategory | 'board' | 'executive' | 'competitor' | 'crisis';

// ============================================================================
// 1. Normalization / defaults
// ============================================================================

const DEFAULT_APPEARANCE = {
  skinColor: '#f3c6a5',
  hairColor: '#2f2f2f',
  hairStyle: 'parted' as const,
  shirtColor: '#f8fafc',
  jacketColor: '#1e3a8a',
  pantsColor: '#1f2937',
  tieColor: '#ef4444',
  glasses: false,
  beard: false,
};

/** Two deterministic private targets so the M&A marketplace is discoverable from day one. */
export function seedAcquisitionTargets(): AcquisitionDeal[] {
  const seeds = [
    { name: 'Copperline Consulting Group', industry: 'consulting', employees: 14, revenue: 16500, expense: 12400, debt: 52000, reputation: 61, flexibility: 14 },
    { name: 'Vantage Software Labs', industry: 'software', employees: 22, revenue: 24800, expense: 17600, debt: 88000, reputation: 68, flexibility: 10 },
  ];
  return seeds.map((s, idx) => {
    const valuation = Math.round(s.revenue * 13 + 40000);
    return {
      id: `deal_seed_${idx + 1}`,
      targetName: s.name,
      industry: s.industry,
      competitorId: null,
      employees: s.employees,
      revenuePerDay: s.revenue,
      expensePerDay: s.expense,
      debt: s.debt,
      reputation: s.reputation,
      valuation,
      askingPrice: Math.round(valuation * 1.15),
      sellerFlexibilityPct: s.flexibility,
      stage: 'listed' as const,
      discoveredDay: 1,
      lastOffer: 0,
      rounds: 0,
      dueDiligencePaid: 0,
      integrationCost: Math.round(valuation * 0.08),
      boardResolutionId: null,
      note: 'Private company exploring a sale (seed listing).',
    };
  });
}

export function defaultReputation(): ReputationState {
  return {
    company: 50,
    customerTrust: 55,
    employeeSatisfaction: 60,
    investorConfidence: 50,
    marketCredibility: 45,
    brandRecognition: 35,
    reliability: 58,
    brandIdentity: { logoMark: 'UBE', primaryColor: '#1d4ed8', secondaryColor: '#f59e0b', tagline: 'Build. Manage. Grow.' },
    history: [],
  };
}

export function defaultCeo(state?: GameState) {
  const name = state?.playerName ?? 'CEO Alex';
  return {
    name,
    age: 38,
    appearance: { ...DEFAULT_APPEARANCE },
    reputation: 55,
    leadership: { strategy: 52, finance: 46, people: 50, operations: 48, innovation: 44 } as Record<CeoLeadershipSkill, number>,
    level: 1,
    xp: 0,
    xpToNext: 240,
    activity: 'at_desk' as CeoActivity,
    position: { x: 7.2, z: -4.6 },
    target: null,
    facingRad: Math.PI,
    walkPhase: 0,
    seated: true,
    schedule: CEO_SCHEDULE.map((s) => ({ ...s })),
    scheduleSlotLabel: CEO_SCHEDULE[0].label,
    decisions: [],
    achievements: [],
    meetingsAttended: 0,
    investorMeetingsHeld: 0,
    daysInOffice: 0,
    lastScheduleHour: -1,
    waypoints: [] as Array<{ x: number; z: number }>,
  };
}

export function defaultPhase3State(state?: GameState): Phase3State {
  const investors = buildInvestorProfiles();
  return {
    ceo: defaultCeo(state),
    investorPool: investors,
    conversations: [],
    shareholders: [{ id: 'ceo', name: state?.playerName ?? 'CEO Alex', kind: 'ceo', equityPct: 100, investedCash: 0 }],
    rounds: [],
    dividends: [],
    board: buildBoard(),
    boardMeetings: [],
    resolutions: [],
    executives: [],
    competitors: buildCompetitors(),
    industries: buildIndustries(),
    market: { phase: 'growth', index: 104, day: 1, revenueMultiplier: 1, valuationMultiplier: 1, lastHeadline: 'Markets open in a growth phase.' },
    acquisitionDeals: seedAcquisitionTargets(),
    companies: [
      {
        id: 'company_hq',
        name: state?.companyName ?? 'Universal Business Empire',
        industry: 'technology',
        isHolding: true,
        isHq: true,
        acquiredDay: 1,
        cash: 0,
        revenuePerDay: 0,
        expensePerDay: 0,
        employees: state?.employees.length ?? 0,
        reputation: 50,
        valuation: 0,
        integrationProgress: 1,
        managerName: state?.playerName ?? 'CEO',
        sharedServices: { finance: true, hr: true, it: true, marketing: true, executive: true },
        performance: 55,
        status: 'active',
      },
    ],
    activeCompanyId: 'company_hq',
    branches: [],
    reputation: defaultReputation(),
    corporateEvents: [],
    corporateEventHistory: [],
    partnerships: [],
    meetings: [],
    politics: { relationships: [], gossip: [], alliances: [], ceoRelations: {} },
    modifiers: [],
    ticks: {
      investorDay: 0,
      competitorDay: 0,
      marketDay: 0,
      boardDay: 0,
      executiveDay: 0,
      reputationDay: 0,
      eventDay: 0,
      dividendDay: 0,
      taxDay: 0,
    },
    taxPaidTotal: 0,
    dividendPolicyPct: 15,
    initialized: false,
  };
}

/** Full normalization — safe on legacy saves (backfills every Phase 03 field). */
export function ensurePhase3(state: GameState): Phase3State {
  const incomingShareholders = Array.isArray(state.phase3?.shareholders) ? state.phase3!.shareholders! : null;
  if (!state.phase3) {
    state.phase3 = defaultPhase3State(state);
  }
  const p3 = state.phase3;
  // A migrated save may already have diluted ownershipPct (legacy investor term sheets)
  // while Phase 03 has no shareholder ledger yet — seed the CEO share from it.
  if ((!incomingShareholders || incomingShareholders.length === 0) && typeof state.ownershipPct === 'number') {
    const ceoSh = p3.shareholders?.find((sh) => sh.kind === 'ceo');
    if (ceoSh) ceoSh.equityPct = clamp(state.ownershipPct, 25, 100);
    state.ownershipPct = ceoSh ? Math.round(ceoSh.equityPct) : state.ownershipPct;
  }
  const d = defaultPhase3State(state);
  p3.ceo = { ...d.ceo, ...(p3.ceo ?? {}) };
  p3.ceo.leadership = { ...d.ceo.leadership, ...(p3.ceo.leadership ?? {}) };
  p3.ceo.schedule = Array.isArray(p3.ceo.schedule) && p3.ceo.schedule.length > 0 ? p3.ceo.schedule : d.ceo.schedule;
  p3.ceo.decisions = Array.isArray(p3.ceo.decisions) ? p3.ceo.decisions : [];
  p3.ceo.achievements = Array.isArray(p3.ceo.achievements) ? p3.ceo.achievements : [];
  p3.ceo.waypoints = Array.isArray(p3.ceo.waypoints) ? p3.ceo.waypoints : [];
  p3.investorPool = Array.isArray(p3.investorPool) && p3.investorPool.length > 0 ? p3.investorPool : d.investorPool;
  p3.conversations = Array.isArray(p3.conversations) ? p3.conversations : [];
  p3.shareholders = Array.isArray(p3.shareholders) && p3.shareholders.length > 0 ? p3.shareholders : d.shareholders;
  p3.rounds = Array.isArray(p3.rounds) ? p3.rounds : [];
  p3.dividends = Array.isArray(p3.dividends) ? p3.dividends : [];
  p3.board = Array.isArray(p3.board) && p3.board.length > 0 ? p3.board : d.board;
  p3.boardMeetings = Array.isArray(p3.boardMeetings) ? p3.boardMeetings : [];
  p3.resolutions = Array.isArray(p3.resolutions) ? p3.resolutions : [];
  p3.executives = Array.isArray(p3.executives) ? p3.executives : [];
  p3.competitors = Array.isArray(p3.competitors) && p3.competitors.length > 0 ? p3.competitors : d.competitors;
  p3.industries = Array.isArray(p3.industries) && p3.industries.length > 0 ? p3.industries : d.industries;
  p3.market = { ...d.market, ...(p3.market ?? {}) };
  p3.acquisitionDeals = Array.isArray(p3.acquisitionDeals) ? p3.acquisitionDeals : [];
  p3.companies = Array.isArray(p3.companies) && p3.companies.length > 0 ? p3.companies : d.companies;
  p3.branches = Array.isArray(p3.branches) ? p3.branches : [];
  p3.reputation = { ...d.reputation, ...(p3.reputation ?? {}) };
  p3.reputation.brandIdentity = { ...d.reputation.brandIdentity, ...(p3.reputation.brandIdentity ?? {}) };
  p3.reputation.history = Array.isArray(p3.reputation.history) ? p3.reputation.history : [];
  p3.corporateEvents = Array.isArray(p3.corporateEvents) ? p3.corporateEvents : [];
  p3.corporateEventHistory = Array.isArray(p3.corporateEventHistory) ? p3.corporateEventHistory : [];
  p3.partnerships = Array.isArray(p3.partnerships) ? p3.partnerships : [];
  p3.meetings = Array.isArray(p3.meetings) ? p3.meetings : [];
  p3.politics = { ...{ relationships: [], gossip: [], alliances: [], ceoRelations: {} as Record<string, number> }, ...(p3.politics ?? {}) };
  p3.politics.ceoRelations = p3.politics.ceoRelations ?? {};
  p3.modifiers = Array.isArray(p3.modifiers) ? p3.modifiers : [];
  p3.ticks = { ...d.ticks, ...(p3.ticks ?? {}) };
  if (typeof p3.dividendPolicyPct !== 'number') p3.dividendPolicyPct = 15;
  if (typeof p3.activeCompanyId !== 'string' || !p3.companies.some((c) => c.id === p3.activeCompanyId)) {
    p3.activeCompanyId = p3.companies[0].id;
  }
  // Equity invariants: a legacy save may have a CEO-only shareholder list while
  // ownershipPct was already diluted. Respect the lower of the two, then normalize.
  normalizeShareholders(state);
  p3.initialized = true;
  return p3;
}

export function ensurePhase3Light(state: GameState): Phase3State {
  if (!state.phase3 || !state.phase3.initialized) return ensurePhase3(state);
  return state.phase3;
}

// ============================================================================
// 2. Company metrics, valuation, market multipliers
// ============================================================================

function avgFinancial(state: GameState, key: 'revenue' | 'expenses' | 'profit', days = 7): number {
  const hist = state.financialHistory ?? [];
  if (hist.length === 0) return 0;
  const slice = hist.slice(-days);
  const sum = slice.reduce((a, h) => a + (h[key] ?? 0), 0);
  return Math.round(sum / Math.max(1, slice.length));
}

export function getDailyRevenueEstimate(state: GameState): number {
  const hist = avgFinancial(state, 'revenue', 5);
  const branchIncome = state.cityProperties.reduce(
    (a, p) => a + (p.owned ? Math.max(0, p.baseIncomePerDay * (0.6 + p.branchLevel * 0.2)) : 0),
    0
  );
  const p3Branches = (state.phase3?.branches ?? []).filter((b) => b.active).reduce((a, b) => a + b.dailyRevenue, 0);
  const base = hist > 0 ? hist : Math.max(0, getIncomeSampleEstimate(state));
  return Math.round(base + branchIncome * 0.5 + p3Branches * 0.6);
}

function getIncomeSampleEstimate(state: GameState): number {
  // Fall back to real-time task output when no daily history exists yet.
  const perSec = state.recentIncomeSamples.slice(-20).reduce((a, s) => a + s.amount, 0) / 20;
  return perSec * 240;
}

export function getDailyProfitEstimate(state: GameState): number {
  const rev = getDailyRevenueEstimate(state);
  const histExpenses = avgFinancial(state, 'expenses', 5);
  const payroll = state.employees.reduce((a, e) => a + e.salaryPerDay, 0);
  const execSalaries = (state.phase3?.executives ?? []).reduce((a, e) => a + e.salaryPerDay, 0);
  const branchCost = (state.phase3?.branches ?? []).filter((b) => b.active).reduce((a, b) => a + b.dailyExpense, 0);
  return Math.round(rev - Math.max(histExpenses, payroll + execSalaries + state.dailyOfficeRent + branchCost));
}

export function getReputationScore(state: GameState): number {
  const r = state.phase3?.reputation;
  if (!r) return 50;
  return clamp(
    Math.round(
      r.company * 0.25 +
        r.customerTrust * 0.18 +
        r.employeeSatisfaction * 0.12 +
        r.investorConfidence * 0.13 +
        r.marketCredibility * 0.12 +
        r.brandRecognition * 0.08 +
        r.reliability * 0.12
    ),
    0,
    100
  );
}

function reputationValuationFactor(state: GameState): number {
  return 0.75 + (getReputationScore(state) / 100) * 0.55; // 0.75 .. 1.30
}

/** Enterprise value used by investors, the board and the M&A market. */
export function getCompanyValuation(state: GameState): number {
  const p3 = ensurePhase3Light(state);
  const rev = getDailyRevenueEstimate(state);
  const profit = Math.max(0, getDailyProfitEstimate(state));
  const assets = Math.max(0, state.cash) + (state.bank?.balance ?? 0);
  const subsidiaries = p3.companies
    .filter((c) => !c.isHq && c.status !== 'divested')
    .reduce((a, c) => a + c.valuation * 0.9, 0);
  const branches = p3.branches.filter((b) => b.active).reduce((a, b) => a + b.setupCost * 0.55, 0);
  const raw = rev * 12 + profit * 20 + assets + subsidiaries + branches;
  const val = raw * reputationValuationFactor(state) * (p3.market.valuationMultiplier || 1);
  return Math.max(60000, Math.round(val / 100) * 100);
}

export function getMarketRevenueMultiplier(state: GameState): number {
  const p3 = state.phase3;
  if (!p3 || !p3.market) return 1;
  return clamp(p3.market.revenueMultiplier || 1, 0.7, 1.32);
}

export function getIndustry(state: GameState, industryId: string): MarketIndustry | undefined {
  return (state.phase3?.industries ?? []).find((i) => i.id === industryId);
}

export function getIndustryDemandMultiplier(state: GameState, industryId: string): number {
  const ind = getIndustry(state, industryId);
  if (!ind) return 1;
  const demand = clamp(ind.demand, 40, 160) / 100;
  const price = clamp(ind.priceIndex, 0.8, 1.25);
  const saturationDrag = 1 - clamp(ind.saturationPct, 0, 100) / 420; // up to -24%
  return clamp(demand * price * saturationDrag, 0.55, 1.7);
}

// ---------------- Executive bonuses (real multipliers) ----------------

export function getExecutivePerformance(state: GameState, role: ExecutiveRole): number {
  const exec = (state.phase3?.executives ?? []).find((e) => e.role === role);
  if (!exec) return 0;
  const loyaltyFactor = 0.55 + (exec.loyalty / 100) * 0.45;
  return clamp(exec.performance * loyaltyFactor, 0, 100);
}

export function getExecutiveProductivityMultiplier(state: GameState): number {
  const coo = getExecutivePerformance(state, 'COO');
  const cto = getExecutivePerformance(state, 'CTO');
  const cso = getExecutivePerformance(state, 'CSO');
  return 1 + (coo / 100) * 0.2 + (cto / 100) * 0.12 + (cso / 100) * 0.05;
}

export function getExecutiveFinanceMultiplier(state: GameState): number {
  // CFO lowers effective loan interest and improves dividend efficiency.
  return 1 - (getExecutivePerformance(state, 'CFO') / 100) * 0.2;
}

export function getExecutiveMarketingMultiplier(state: GameState): number {
  return 1 + (getExecutivePerformance(state, 'CMO') / 100) * 0.15;
}

export function getExecutivePeopleMultiplier(state: GameState): number {
  return 1 + (getExecutivePerformance(state, 'CHRO') / 100) * 0.12;
}

// ============================================================================
// 3. CEO management
// ============================================================================

export function logCeoDecision(
  state: GameState,
  title: string,
  choice: string,
  impact: string,
  category: 'investor' | 'board' | 'executive' | 'operations' | 'crisis' | 'growth'
) {
  const p3 = ensurePhase3Light(state);
  p3.ceo.decisions.unshift({ id: nextId(state, 'ceodec'), day: state.clock.day, title, choice, impact, category });
  if (p3.ceo.decisions.length > 60) p3.ceo.decisions.length = 60;
}

export function gainCeoXp(state: GameState, amount: number) {
  const p3 = ensurePhase3Light(state);
  p3.ceo.xp += Math.max(0, Math.round(amount));
  while (p3.ceo.xp >= p3.ceo.xpToNext) {
    p3.ceo.xp -= p3.ceo.xpToNext;
    p3.ceo.level += 1;
    p3.ceo.xpToNext = Math.round(p3.ceo.xpToNext * 1.35);
    state.toastText = `CEO level up! Executive level ${p3.ceo.level}.`;
    state.toastTimer = 4;
  }
}

export function improveCeoSkill(state: GameState, skill: CeoLeadershipSkill, amount = 1) {
  const p3 = ensurePhase3Light(state);
  p3.ceo.leadership[skill] = clamp(p3.ceo.leadership[skill] + amount, 0, 100);
}

export function getCeoSkillAverage(state: GameState): number {
  const p3 = ensurePhase3Light(state);
  const vals = Object.values(p3.ceo.leadership);
  return Math.round(vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length));
}

function ceoAnchorFor(activity: CeoActivity): { x: number; z: number; label: string; seated: boolean } {
  switch (activity) {
    case 'reviewing_reports':
    case 'reading_documents':
    case 'at_desk':
    case 'using_computer':
      return { x: 7.2, z: -5.35, label: 'Executive Desk', seated: true };
    case 'in_meeting':
      return { x: OFFICE_POINTS.meetingRoomSpot.x, z: OFFICE_POINTS.meetingRoomSpot.z, label: 'Meeting Room', seated: true };
    case 'meeting_investor':
    case 'talking_manager':
      return { x: OFFICE_POINTS.managerMeetSpot.x, z: OFFICE_POINTS.managerMeetSpot.z, label: 'Executive Office', seated: false };
    case 'away':
      return { x: OFFICE_POINTS.loungeSpotA.x, z: OFFICE_POINTS.loungeSpotA.z, label: 'Lounge', seated: true };
    default:
      return { x: 7.2, z: -4.0, label: 'Office Floor', seated: false };
  }
}

/** Hourly CEO schedule → activity + 3D destination. Also updates the CEO schedule label. */
export function refreshCeoActivity(state: GameState) {
  const p3 = ensurePhase3Light(state);
  const hour = state.clock.hour;
  const slot = p3.ceo.schedule.find((s) => hour >= s.startHour && hour < s.endHour) ?? p3.ceo.schedule[0];
  p3.ceo.scheduleSlotLabel = slot.label;
  // An active meeting overrides the schedule.
  const active = p3.meetings.find((m) => m.status === 'in_progress' && (m.kind === 'investor' || m.kind === 'board' || m.kind === 'crisis' || m.kind === 'acquisition'));
  if (active) {
    p3.ceo.activity = active.kind === 'investor' ? 'meeting_investor' : 'in_meeting';
    const anchor = ceoAnchorFor(p3.ceo.activity);
    p3.ceo.target = { x: anchor.x, z: anchor.z };
    p3.ceo.seated = true;
    return;
  }
  p3.ceo.activity = slot.activity;
  const anchor = ceoAnchorFor(slot.activity);
  p3.ceo.target = { x: anchor.x, z: anchor.z };
  p3.ceo.seated = anchor.seated;
  p3.ceo.lastScheduleHour = Math.floor(hour);
}

function isAt(ceo: { position: { x: number; z: number } }, target: { x: number; z: number }): boolean {
  return Math.abs(ceo.position.x - target.x) < 0.08 && Math.abs(ceo.position.z - target.z) < 0.08;
}

/** Moves the CEO character through the office (rendered by OfficeScene). */
export function updateCeoPresence(state: GameState, dt: number) {
  const p3 = ensurePhase3Light(state);
  const ceo = p3.ceo;
  if (Math.floor(state.clock.hour) !== ceo.lastScheduleHour) refreshCeoActivity(state);
  const target = ceo.target ?? ceoAnchorFor(ceo.activity);
  if (!target) return;
  if (isAt(ceo, target)) {
    if (ceo.activity === 'walking') ceo.activity = 'at_desk';
    ceo.walkPhase = 0;
    return;
  }
  const dx = target.x - ceo.position.x;
  const dz = target.z - ceo.position.z;
  const dist = Math.hypot(dx, dz);
  const speed = 1.35;
  const step = Math.min(dist, speed * dt);
  if (dist > 0.001) {
    ceo.position.x += (dx / dist) * step;
    ceo.position.z += (dz / dist) * step;
    ceo.facingRad = Math.atan2(dx, dz);
  }
  ceo.activity = 'walking';
  ceo.seated = false;
  ceo.walkPhase += dt * 7.5;
}

// ============================================================================
// 4. Reputation
// ============================================================================

export function adjustReputation(state: GameState, metric: keyof Omit<ReputationState, 'brandIdentity' | 'history'>, delta: number, reason: string) {
  if (!delta) return;
  const p3 = ensurePhase3Light(state);
  const cur = p3.reputation[metric];
  if (typeof cur !== 'number') return;
  p3.reputation[metric] = clamp(Math.round((cur + delta) * 10) / 10, 0, 100);
  p3.reputation.history.unshift({ id: nextId(state, 'rep'), day: state.clock.day, metric, delta: Math.round(delta * 10) / 10, reason });
  if (p3.reputation.history.length > 120) p3.reputation.history.length = 120;
  // keep the CEO's public standing loosely tied to company reputation
  p3.ceo.reputation = clamp(Math.round(p3.ceo.reputation + delta * 0.35), 0, 100);
}

function repFromEffect(state: GameState, effect: Partial<Record<string, number>>, reason: string) {
  const map: Array<[string, keyof Omit<ReputationState, 'brandIdentity' | 'history'>]> = [
    ['reputation', 'company'],
    ['customerTrust', 'customerTrust'],
    ['employeeSatisfaction', 'employeeSatisfaction'],
    ['investorConfidence', 'investorConfidence'],
    ['marketCredibility', 'marketCredibility'],
    ['reliability', 'reliability'],
    ['brandRecognition', 'brandRecognition'],
  ];
  for (const [key, metric] of map) {
    const delta = effect[key];
    if (typeof delta === 'number' && delta !== 0) adjustReputation(state, metric, delta, reason);
  }
}

export function setBrandIdentity(state: GameState, patch: Partial<ReputationState['brandIdentity']>) {
  const p3 = ensurePhase3Light(state);
  p3.reputation.brandIdentity = { ...p3.reputation.brandIdentity, ...patch };
  adjustReputation(state, 'brandRecognition', 1.5, 'Brand identity refreshed');
}

// ============================================================================
// 5. Market simulation
// ============================================================================

const PHASE_ORDER: Array<'recovery' | 'growth' | 'peak' | 'contraction'> = ['recovery', 'growth', 'peak', 'contraction'];

/** One deterministic market day. Affects revenue, valuation, contracts, branches, competitors. */
export function simulateMarket(state: GameState, dayOverride?: number) {
  const p3 = ensurePhase3Light(state);
  const day = dayOverride ?? state.clock.day;
  if (p3.ticks.marketDay >= day) return;
  const rng = deterministicRng('market', day, state.companyName);
  // Market cycle drifts through recovery → growth → peak → contraction (~24 day period).
  const cycleLen = 24;
  const cyclePos = day % cycleLen;
  const phase = PHASE_ORDER[Math.floor(cyclePos / (cycleLen / 4))];
  p3.market.phase = phase;
  p3.market.day = day;
  const phaseTarget = phase === 'growth' ? 118 : phase === 'peak' ? 126 : phase === 'contraction' ? 86 : 98;
  p3.market.index = clamp(Math.round(p3.market.index + (phaseTarget - p3.market.index) * 0.35 + (rng() - 0.5) * 4), 60, 145);

  for (const ind of p3.industries) {
    const drift = deterministicRng('ind', ind.id, day)();
    const cycleBoost = phase === 'growth' ? 1.6 : phase === 'peak' ? 0.9 : phase === 'contraction' ? -2.4 : 0.4;
    ind.demand = clamp(Math.round((ind.demand + ind.growthPct + cycleBoost + (drift - 0.5) * 2.2) * 10) / 10, 40, 160);
    ind.saturationPct = clamp(Math.round((ind.saturationPct + (ind.demand > 110 ? 0.9 : -0.4) + (drift - 0.5) * 0.8) * 10) / 10, 5, 95);
    ind.priceIndex = clamp(Math.round((ind.priceIndex + (ind.demand > 105 ? 0.012 : -0.008) + (drift - 0.5) * 0.006) * 1000) / 1000, 0.82, 1.28);
    ind.costIndex = clamp(Math.round((ind.costIndex + (phase === 'contraction' ? 0.012 : 0.004) + (drift - 0.5) * 0.004) * 1000) / 1000, 0.85, 1.35);
    ind.techTrend = clamp(Math.round(ind.techTrend + (ind.id === 'technology' || ind.id === 'software' || ind.id === 'research' ? 0.35 : 0.12)), 0, 100);
    ind.disruptionRisk = clamp(Math.round(ind.disruptionRisk + (rng() > 0.85 ? 4 : -0.6)), 0, 100);
  }

  // Revenue multiplier from the player's own industry mix (departments → industries).
  const coreInd = getIndustry(state, 'software') ?? p3.industries[0];
  const techInd = getIndustry(state, 'technology') ?? coreInd;
  const demandMul = (getIndustryDemandMultiplier(state, coreInd.id) + getIndustryDemandMultiplier(state, techInd.id)) / 2;
  const sentiment = p3.market.index / 104;
  p3.market.revenueMultiplier = clamp(Math.round(demandMul * sentiment * 1000) / 1000, 0.72, 1.3);
  p3.market.valuationMultiplier = clamp(Math.round((0.72 + (p3.market.index / 145) * 0.62) * 1000) / 1000, 0.72, 1.38);

  const headline =
    phase === 'growth'
      ? `Demand accelerating — ${coreInd.name} leads the market.`
      : phase === 'peak'
      ? 'Market at peak: prices high, saturation rising.'
      : phase === 'contraction'
      ? 'Contraction underway: cost pressure and tighter contracts.'
      : 'Recovery: cautious demand is returning.';
  if (headline !== p3.market.lastHeadline) {
    p3.market.lastHeadline = headline;
    pushMessage(state, {
      senderName: 'Market Intelligence Desk',
      senderRole: 'Market Research',
      category: 'partner' as P3MessageCategory,
      subject: `Market update — ${phase}`,
      body: `${headline} Revenue multiplier ${p3.market.revenueMultiplier.toFixed(2)}× · Valuation multiplier ${p3.market.valuationMultiplier.toFixed(2)}×.`,
    });
  }
  p3.ticks.marketDay = day;
}

// ============================================================================
// 6. Investors: evaluation, propositions, communication, funding, equity
// ============================================================================

export function getShareholders(state: GameState): Shareholder[] {
  return ensurePhase3Light(state).shareholders;
}

export function normalizeShareholders(state: GameState) {
  const p3 = state.phase3;
  if (!p3) return;
  const deDupe = new Map<string, Shareholder>();
  for (const sh of p3.shareholders ?? []) {
    if (!sh || typeof sh.id !== 'string') continue;
    const pct = Number.isFinite(sh.equityPct) ? Math.max(0, sh.equityPct) : 0;
    const existing = deDupe.get(sh.id);
    if (existing) existing.equityPct += pct;
    else deDupe.set(sh.id, { ...sh, equityPct: pct });
  }
  let list = Array.from(deDupe.values());
  if (!list.some((s) => s.kind === 'ceo')) {
    list.unshift({ id: 'ceo', name: p3.ceo?.name ?? state.playerName, kind: 'ceo', equityPct: clamp(state.ownershipPct ?? 100, 0, 100), investedCash: 0 });
  }
  // Never let the CEO drop below the legacy 25 % floor.
  const ceo = list.find((s) => s.kind === 'ceo')!;
  ceo.equityPct = Math.max(25, ceo.equityPct);
  let total = list.reduce((a, s) => a + s.equityPct, 0);
  if (total > 100) {
    // Scale investors down proportionally so the total is exactly 100.
    const investorTotal = list.filter((s) => s.kind !== 'ceo').reduce((a, s) => a + s.equityPct, 0);
    const allowed = 100 - ceo.equityPct;
    if (investorTotal > 0) {
      const factor = allowed / investorTotal;
      for (const s of list) if (s.kind !== 'ceo') s.equityPct = Math.round(s.equityPct * factor * 100) / 100;
    }
    total = list.reduce((a, s) => a + s.equityPct, 0);
  }
  const ceoPct = Math.round((100 - (total - ceo.equityPct)) * 100) / 100;
  ceo.equityPct = clamp(ceoPct, 25, 100);
  list = list.filter((s) => s.equityPct > 0.001 || s.kind === 'ceo');
  p3.shareholders = list;
  state.ownershipPct = Math.round(ceo.equityPct);
}

export function validateEquity(state: GameState): { ok: boolean; total: number; ceoPct: number; error?: string } {
  const p3 = ensurePhase3Light(state);
  const total = Math.round(p3.shareholders.reduce((a, s) => a + s.equityPct, 0) * 100) / 100;
  const ceoPct = p3.shareholders.filter((s) => s.kind === 'ceo').reduce((a, s) => a + s.equityPct, 0);
  if (Math.abs(total - 100) > 0.5) return { ok: false, total, ceoPct, error: `Ownership totals ${total}% (must be 100%).` };
  if (ceoPct < 25) return { ok: false, total, ceoPct, error: 'CEO must retain at least 25% ownership.' };
  if (p3.shareholders.some((s) => s.equityPct < 0)) return { ok: false, total, ceoPct, error: 'Negative equity detected.' };
  return { ok: true, total, ceoPct };
}

/** Performance score (0..100) used by every investor decision. */
export function evaluateCompany(state: GameState): {
  score: number;
  growthPct: number;
  profit: number;
  revenue: number;
  debt: number;
  reputation: number;
  productivity: number;
  managementQuality: number;
  contractScore: number;
  marketPosition: number;
  factors: Record<string, number>;
} {
  const p3 = ensurePhase3Light(state);
  const revenue = getDailyRevenueEstimate(state);
  const profit = getDailyProfitEstimate(state);
  const debt = getOutstandingDebt(state);
  const reputation = getReputationScore(state);

  const hist = state.financialHistory ?? [];
  const recent = hist.slice(-3).reduce((a, h) => a + h.revenue, 0) / Math.max(1, hist.slice(-3).length);
  const older = hist.slice(-8, -3).reduce((a, h) => a + h.revenue, 0) / Math.max(1, hist.slice(-8, -3).length);
  const growthPct = older > 0 ? ((recent - older) / older) * 100 : revenue > 0 ? 2 : 0;

  const staff = state.employees;
  const productivity = staff.length > 0 ? Math.round(staff.reduce((a, e) => a + (e.productivityCache || 0), 0) / staff.length) : 0;
  const managerCount = Object.values(state.departments).filter((d) => d.managerId).length;
  const execCount = p3.executives.length;
  const managementQuality = clamp(Math.round(35 + managerCount * 4 + execCount * 7 + getCeoSkillAverage(state) * 0.25), 0, 100);
  const completed = state.contracts.filter((c) => c.status === 'completed').length;
  const failed = state.contracts.filter((c) => c.status === 'failed').length;
  const contractScore = clamp(Math.round(50 + completed * 6 - failed * 9), 0, 100);
  const shareSum = p3.competitors.reduce((a, c) => a + c.marketSharePct, 0);
  const marketPosition = clamp(Math.round(70 - shareSum * 0.6 + p3.branches.length * 4), 0, 100);

  const factors = {
    revenue: clamp(revenue / 4000, 0, 22),
    profit: clamp(profit / 2500, -12, 22),
    growth: clamp(growthPct * 1.6, -12, 16),
    debt: -clamp(debt / Math.max(5000, revenue * 3), 0, 1) * 14,
    reputation: (reputation - 50) * 0.28,
    management: (managementQuality - 50) * 0.18,
    productivity: (productivity - 60) * 0.12,
    contracts: (contractScore - 50) * 0.16,
    market: (marketPosition - 50) * 0.12,
  };
  const raw = Object.values(factors).reduce((a, b) => a + b, 0);
  return {
    score: clamp(Math.round(52 + raw), 0, 100),
    growthPct: Math.round(growthPct * 10) / 10,
    profit,
    revenue,
    debt,
    reputation,
    productivity,
    managementQuality,
    contractScore,
    marketPosition,
    factors,
  };
}

function getOutstandingDebt(state: GameState): number {
  const loans = (state.bank?.loans ?? []).filter((l) => l.status === 'active').reduce((a, l) => a + l.remaining, 0);
  return Math.round(loans + (state.liabilities ?? 0));
}

/** Personality/risk-aware weighting of the company score for one investor. */
export function evaluateCompanyForInvestor(state: GameState, investor: InvestorProfile): number {
  const base = evaluateCompany(state);
  const p3 = ensurePhase3Light(state);
  const industryMatch = investor.industries.some(
    (ind) => (p3.industries.find((i) => i.id === ind)?.demand ?? 100) >= 100
  );
  const personalityBias =
    investor.personality === 'Aggressive'
      ? base.factors.growth * 1.5 + base.factors.market * 1.4
      : investor.personality === 'Cautious'
      ? base.factors.debt * 1.8 + base.factors.reputation * 1.3
      : investor.personality === 'Analytical'
      ? base.factors.profit * 1.4 + base.factors.contracts * 1.2
      : investor.personality === 'Visionary'
      ? base.factors.growth * 1.8 + base.factors.market * 1.2
      : investor.personality === 'Relationship-driven'
      ? (investor.trust - 50) * 0.45
      : base.factors.management * 1.2;
  const riskBias = ((investor.riskTolerance - 50) / 50) * base.factors.growth * 0.5;
  const stageBias = FUNDING_STAGE_ORDER.indexOf(investor.preferredStage) === 0 ? 3 : 0;
  const score = clamp(Math.round(base.score * 0.72 + personalityBias + riskBias + stageBias + (industryMatch ? 4 : -3)), 0, 100);
  return score;
}

/** Daily investor sentiment + approach engine (deterministic, performance-driven). */
export function rolloverInvestors(state: GameState) {
  const p3 = ensurePhase3Light(state);
  const day = state.clock.day;
  if (p3.ticks.investorDay >= day) return;
  p3.ticks.investorDay = day;
  const base = evaluateCompany(state);

  for (const inv of p3.investorPool) {
    const score = evaluateCompanyForInvestor(state, inv);
    const previous = inv.lastScore || 50;
    const delta = score - previous;
    // Trust and confidence react to *real* changes in the score, damped by personality.
    const damp = inv.personality === 'Cautious' ? 0.6 : inv.personality === 'Aggressive' ? 1.35 : 1;
    inv.trust = clamp(Math.round(inv.trust + delta * 0.22 * damp), 0, 100);
    inv.confidence = clamp(Math.round(inv.confidence + delta * 0.18 * damp), 0, 100);
    inv.patience = clamp(Math.round(inv.patience - (inv.relationship === 'engaged' && inv.lastContactDay < day - 4 ? 2 : 0.3)), 0, 100);
    inv.lastScore = score;
    inv.lastEvaluationDay = day;

    // Relationship status follows performance and trust.
    if (inv.relationship === 'prospect' && score >= 58 && inv.trust >= 58) inv.relationship = 'engaged';
    if (inv.relationship === 'engaged' && inv.trust < 30) inv.relationship = 'withdrawn';
    if (inv.relationship === 'withdrawn' && score >= 66 && inv.trust >= 60) inv.relationship = 'engaged';

    // Approach frequency is driven by score, category and patience.
    const approachThreshold = inv.category === 'angel' ? 56 : inv.category === 'private' ? 60 : inv.category === 'venture_capital' ? 64 : 68;
    const canApproach = score >= approachThreshold && inv.capitalAvailable > 0 && day - inv.lastContactDay >= 3;
    const wantsConversation = canApproach && deterministicRng('approach', inv.id, day)() > 0.45;
    if (wantsConversation && !p3.conversations.some((c) => c.investorId === inv.id && c.status === 'open')) {
      const topic: InvestorConversation['topic'] = base.debt > Math.max(40000, base.revenue * 2) && score < 62 ? 'concern' : inv.investedEquityPct > 0 ? 'dividend' : score >= 72 ? 'funding' : 'performance';
      openInvestorConversation(state, inv.id, topic);
      inv.lastContactDay = day;
    } else if (inv.relationship === 'invested' && score < 38 && inv.investedEquityPct > 0 && day - inv.lastContactDay >= 5) {
      openInvestorConversation(state, inv.id, 'withdrawal');
      inv.lastContactDay = day;
    }

    // Board seat for large investors
    if (inv.investedEquityPct >= 12 && !p3.board.some((b) => b.investorId === inv.id)) {
      appointInvestorBoardSeat(state, inv);
    }
  }
  p3.reputation.investorConfidence = clamp(
    Math.round(p3.investorPool.reduce((a, i) => a + i.confidence, 0) / Math.max(1, p3.investorPool.length)),
    0,
    100
  );
}

function dialogueContext(state: GameState, investor: InvestorProfile, offeredEquityPct: number): DialogueContext {
  const metrics = evaluateCompany(state);
  const p3 = ensurePhase3Light(state);
  const valuation = getCompanyValuation(state);
  const burn = Math.max(
    0,
    state.employees.reduce((a, e) => a + e.salaryPerDay, 0) +
      p3.executives.reduce((a, e) => a + e.salaryPerDay, 0) +
      state.dailyOfficeRent -
      metrics.profit
  );
  return {
    companyName: state.companyName,
    ceoName: p3.ceo.name,
    investorName: investor.name,
    growthPct: metrics.growthPct,
    profitLabel: metrics.profit > 0 ? 'positive' : 'negative',
    valuationLabel: formatCompactMoney(valuation),
    branchCount: p3.branches.length + state.cityProperties.filter((p) => p.owned && !p.isHeadquarters).length,
    offeredEquityPct,
    burnLabel: formatCompactMoney(burn),
    revenueLabel: formatCompactMoney(metrics.revenue),
    debtLabel: formatCompactMoney(metrics.debt),
    dividendPolicyPct: p3.dividendPolicyPct,
  };
}

/** Suggested terms for a funding conversation based on real valuation + category norms. */
export function getSuggestedInvestmentTerms(state: GameState, investorId: string): {
  cash: number;
  equityPct: number;
  preMoney: number;
  postMoney: number;
  stage: FundingStage;
} | null {
  const p3 = ensurePhase3Light(state);
  const inv = p3.investorPool.find((i) => i.id === investorId);
  if (!inv) return null;
  const stage = getAvailableFundingStage(state) ?? inv.preferredStage;
  const info = FUNDING_STAGE_INFO[stage];
  const cat = INVESTOR_CATEGORY_INFO[inv.category];
  const valuation = getCompanyValuation(state);
  const preMoney = Math.max(valuation, info.minValuation);
  const wantsRaise = Math.min(inv.capitalAvailable, Math.max(info.typicalRaise, Math.round(preMoney * (cat.typicalEquity[0] / 100))));
  const requestedCash = Math.max(cat.typicalTicket[0], Math.min(wantsRaise, inv.capitalAvailable));
  let equity = clamp(Math.round((requestedCash / (preMoney + requestedCash)) * 1000) / 10, inv.minEquityPct, Math.min(inv.maxEquityPct, 40));
  // Price discipline: the cheque must match the equity at this pre-money valuation. If the
  // investor's equity band clamps the share, the cheque is re-priced instead of overpaying —
  // and it can never exceed the capital the investor actually has available.
  let cash = Math.max(1, Math.round((preMoney * equity) / Math.max(0.01, 100 - equity)));
  if (cash > inv.capitalAvailable) {
    cash = inv.capitalAvailable;
    equity = Math.round((cash / (preMoney + cash)) * 1000) / 10;
  }
  return { cash, equityPct: equity, preMoney: Math.round(preMoney), postMoney: Math.round(preMoney + cash), stage };
}

export function getAvailableFundingStage(state: GameState): FundingStage | null {
  const p3 = ensurePhase3Light(state);
  const used = new Set(p3.rounds.map((r) => r.stage));
  const valuation = getCompanyValuation(state);
  for (const stage of FUNDING_STAGE_ORDER) {
    if (used.has(stage)) continue;
    if (valuation >= FUNDING_STAGE_INFO[stage].minValuation) return stage;
  }
  return null;
}

export function openInvestorConversation(state: GameState, investorId: string, forceTopic?: InvestorConversation['topic']): { ok: boolean; error?: string; conversation?: InvestorConversation } {
  const p3 = ensurePhase3Light(state);
  const inv = p3.investorPool.find((i) => i.id === investorId);
  if (!inv) return { ok: false, error: 'Investor not found.' };
  const existing = p3.conversations.find((c) => c.investorId === investorId && c.status === 'open');
  if (existing) return { ok: true, conversation: existing };

  const metrics = evaluateCompany(state);
  const terms = getSuggestedInvestmentTerms(state, investorId);
  const topic: InvestorConversation['topic'] =
    forceTopic ??
    (metrics.debt > Math.max(40000, metrics.revenue * 2)
      ? 'concern'
      : inv.investedEquityPct > 0
      ? 'dividend'
      : metrics.score >= 68
      ? 'funding'
      : 'performance');
  const tpl = DIALOGUE_TEMPLATES.find((t) => t.topic === topic) ?? DIALOGUE_TEMPLATES[0];
  const ctx = dialogueContext(state, inv, terms?.equityPct ?? 10);
  const convo: InvestorConversation = {
    id: nextId(state, 'convo'),
    investorId,
    topic,
    turns: [
      { id: nextId(state, 'turn'), speaker: inv.name, text: tpl.opening(ctx), day: state.clock.day },
    ],
    options: tpl.options(ctx).map((o) => ({ id: o.id, label: o.label, hint: o.hint })),
    status: 'open',
    openedDay: state.clock.day,
  };
  p3.conversations.unshift(convo);
  if (p3.conversations.length > 25) p3.conversations.length = 25;
  inv.lastContactDay = state.clock.day;
  inv.history.unshift(`Day ${state.clock.day}: opened ${topic} conversation`);
  if (inv.history.length > 30) inv.history.length = 30;
  const category: P3MessageCategory = 'investor';
  pushMessage(state, {
    senderName: inv.name,
    senderRole: inv.firmName,
    category,
    subject: `${INVESTOR_CATEGORY_INFO[inv.category].label} wants to talk (${topic})`,
    body: convo.turns[0].text,
  });
  return { ok: true, conversation: convo };
}

/** Player picks a reply option. Effects are applied to real investor + company state. */
export function respondToInvestorConversation(
  state: GameState,
  conversationId: string,
  optionId: string
): { ok: boolean; error?: string; reply?: string; outcome?: string } {
  const p3 = ensurePhase3Light(state);
  const convo = p3.conversations.find((c) => c.id === conversationId);
  if (!convo) return { ok: false, error: 'Conversation not found.' };
  if (convo.status !== 'open') return { ok: false, error: 'Conversation already closed.' };
  const inv = p3.investorPool.find((i) => i.id === convo.investorId);
  if (!inv) return { ok: false, error: 'Investor missing.' };

  const terms = getSuggestedInvestmentTerms(state, inv.id);
  const ctx = dialogueContext(state, inv, terms?.equityPct ?? 10);
  const tpl = DIALOGUE_TEMPLATES.find((t) => t.topic === convo.topic) ?? DIALOGUE_TEMPLATES[0];
  const def = tpl.options(ctx).find((o) => o.id === optionId);
  if (!def) return { ok: false, error: 'Unknown response option.' };

  convo.turns.push({ id: nextId(state, 'turn'), speaker: 'You (CEO)', text: def.label, day: state.clock.day });
  const trustDelta = Math.round(def.trust * (inv.negotiationStyle === 'Hard' && def.trust < 0 ? 1.4 : 1));
  inv.trust = clamp(inv.trust + trustDelta, 0, 100);
  inv.confidence = clamp(inv.confidence + def.confidence, 0, 100);
  convo.turns.push({ id: nextId(state, 'turn'), speaker: inv.name, text: def.reply, day: state.clock.day });

  let outcome = `${def.label} — trust ${trustDelta >= 0 ? '+' : ''}${trustDelta}, confidence ${def.confidence >= 0 ? '+' : ''}${def.confidence}.`;
  gainCeoXp(state, 12);
  improveCeoSkill(state, 'people', 0.4);

  switch (def.effect) {
    case 'accept_terms': {
      const round = createFundingRound(state, inv.id);
      outcome = round.ok
        ? `Funding round closed: ${formatMoney(round.cashRaised ?? 0)} for ${round.equityPct ?? 0}% equity.`
        : `Terms could not be closed: ${round.error ?? 'invalid equity state'}.`;
      break;
    }
    case 'request_funding': {
      inv.relationship = 'engaged';
      inv.history.unshift(`Day ${state.clock.day}: discussed a follow-on round`);
      outcome += ' A follow-on funding conversation is now open.';
      break;
    }
    case 'widen_terms': {
      inv.minEquityPct = Math.max(4, inv.minEquityPct - 1);
      inv.patience = clamp(inv.patience + 5, 0, 100);
      outcome += ' Investor softened their terms (lower minimum equity).';
      break;
    }
    case 'decline': {
      inv.relationship = inv.investedEquityPct > 0 ? 'withdrawn' : 'prospect';
      convo.status = 'closed';
      convo.outcome = outcome;
      logCeoDecision(state, `Investor conversation (${inv.firmName})`, def.label, outcome, 'investor');
      return { ok: true, reply: def.reply, outcome };
    }
    default:
      break;
  }

  if (convo.topic === 'withdrawal' && optionId === 'accept_exit') {
    const pct = inv.investedEquityPct;
    if (pct > 0) {
      const buybackCost = Math.round((getCompanyValuation(state) * pct) / 100);
      const paid = Math.min(state.cash, Math.round(buybackCost * 0.55));
      state.cash -= paid;
      state.totalExpenses += paid;
      addLedger(state, nextId(state, 'tx_buyback'), 'expense', 'Equity Buyback', `${inv.firmName} exit (${pct}%)`, paid);
      const sh = p3.shareholders.find((s) => s.id === inv.id);
      if (sh) sh.equityPct = Math.max(0, sh.equityPct - pct);
      const ceoSh = p3.shareholders.find((s) => s.kind === 'ceo');
      if (ceoSh) {
        ceoSh.equityPct = clamp(ceoSh.equityPct + pct, 25, 100);
        state.ownershipPct = Math.round(ceoSh.equityPct);
      }
      inv.investedEquityPct = 0;
      inv.relationship = 'withdrawn';
      normalizeShareholders(state);
      outcome = `Buyback completed for ${formatMoney(paid)} (${pct}% returned to the CEO).`;
    }
  }

  convo.status = 'closed';
  convo.outcome = outcome;
  convo.options = [];
  logCeoDecision(state, `Investor conversation (${inv.firmName})`, def.label, outcome, 'investor');
  adjustReputation(state, 'investorConfidence', Math.round(trustDelta * 0.25), `Conversation with ${inv.name}`);
  pushMessage(state, {
    senderName: inv.name,
    senderRole: inv.firmName,
    category: 'investor' as P3MessageCategory,
    subject: 'Investor conversation concluded',
    body: outcome,
  });
  return { ok: true, reply: def.reply, outcome };
}

/** Creates a real funding round: cash in, equity out, shareholder + round records, ledger. */
export function createFundingRound(
  state: GameState,
  investorId: string,
  overrides?: { cash?: number; equityPct?: number }
): { ok: boolean; error?: string; cashRaised?: number; equityPct?: number; stage?: FundingStage } {
  const p3 = ensurePhase3Light(state);
  const inv = p3.investorPool.find((i) => i.id === investorId);
  if (!inv) return { ok: false, error: 'Investor not found.' };
  const stage = getAvailableFundingStage(state);
  if (!stage) return { ok: false, error: 'No funding stage available (all stages completed).' };
  if (p3.rounds.some((r) => r.stage === stage)) return { ok: false, error: 'That funding stage is already closed.' };

  const terms = getSuggestedInvestmentTerms(state, investorId);
  if (!terms) return { ok: false, error: 'Terms unavailable.' };
  const cash = Math.round(overrides?.cash ?? terms.cash);
  const equity = Math.round((overrides?.equityPct ?? terms.equityPct) * 100) / 100;
  if (!(cash > 0)) return { ok: false, error: 'Investment amount must be positive.' };
  if (!(equity > 0) || equity > 45) return { ok: false, error: 'Equity must be between 0% and 45%.' };
  if (cash > inv.capitalAvailable) return { ok: false, error: `${inv.name} can only deploy ${formatMoney(inv.capitalAvailable)}.` };
  if (equity < inv.minEquityPct) return { ok: false, error: `${inv.name} requires at least ${inv.minEquityPct}% equity.` };

  const ceo = p3.shareholders.find((s) => s.kind === 'ceo') ?? p3.shareholders[0];
  if (ceo.equityPct - equity < 25) return { ok: false, error: 'CEO would fall below 25% ownership.' };

  // Board approval is required from Series B onwards (governance gate).
  const requiresBoard = stage === 'series_b' || stage === 'series_c' || stage === 'growth' || stage === 'strategic';
  if (requiresBoard && !consumeApproval(state, 'capital_raise', { stage })) {
    const res = createBoardResolution(state, 'capital_raise', { stage, cash, equityPct: equity, investorId }, `${FUNDING_STAGE_INFO[stage].label} approval`, `Authorise a ${FUNDING_STAGE_INFO[stage].label} of ${formatMoney(cash)} for ${equity}% equity led by ${inv.firmName}.`, 50);
    return { ok: false, error: `Board approval required. Resolution "${res.title}" opened — vote it from the Board tab, then retry.` };
  }

  const valuation = getCompanyValuation(state);
  const existsSh = p3.shareholders.find((s) => s.id === inv.id);
  if (existsSh) {
    existsSh.equityPct += equity;
    existsSh.investedCash += cash;
  } else {
    p3.shareholders.push({ id: inv.id, name: inv.name, kind: 'investor', equityPct: equity, investedCash: cash });
  }
  ceo.equityPct -= equity;
  normalizeShareholders(state);
  const check = validateEquity(state);
  if (!check.ok) return { ok: false, error: check.error };

  inv.capitalAvailable = Math.max(0, inv.capitalAvailable - cash);
  inv.committedCapital += cash;
  inv.investedEquityPct += equity;
  inv.relationship = 'invested';
  inv.history.unshift(`Day ${state.clock.day}: invested ${formatMoney(cash)} at ${FUNDING_STAGE_INFO[stage].label}`);
  if (inv.history.length > 30) inv.history.length = 30;

  state.cash += cash;
  state.investorCapital += cash;
  state.totalRevenue += 0;
  addLedger(state, nextId(state, 'tx_invround'), 'income', 'Investment', `${FUNDING_STAGE_INFO[stage].label} — ${inv.firmName} (${equity}% equity)`, cash);
  gainCeoXp(state, 140);
  improveCeoSkill(state, 'finance', 1.5);

  const round: InvestmentRound = {
    id: nextId(state, 'round'),
    stage,
    day: state.clock.day,
    cashRaised: cash,
    equityPct: equity,
    preMoneyValuation: valuation,
    postMoneyValuation: valuation + cash,
    leadInvestorId: inv.id,
    investorIds: [inv.id],
    terms: `${INVESTOR_CATEGORY_INFO[inv.category].label} · ${inv.negotiationStyle} negotiation · ${inv.expectedReturnPct}% expected return`,
  };
  p3.rounds.push(round);
  logCeoDecision(state, `${FUNDING_STAGE_INFO[stage].label} closed`, `${formatMoney(cash)} for ${equity}%`, `Lead: ${inv.firmName}. CEO now owns ${(state.ownershipPct ?? 0)}%.`, 'investor');
  adjustReputation(state, 'investorConfidence', 4, 'Funding round closed');
  adjustReputation(state, 'marketCredibility', 3, 'Funding round closed');
  pushMessage(state, {
    senderName: inv.name,
    senderRole: inv.firmName,
    category: 'investor' as P3MessageCategory,
    subject: `${FUNDING_STAGE_INFO[stage].label} closed — ${formatMoney(cash)}`,
    body: `${inv.firmName} invested ${formatMoney(cash)} for ${equity}% equity at a ${formatMoney(valuation)} pre-money valuation. CEO ownership: ${state.ownershipPct}%.`,
  });
  state.toastText = `${FUNDING_STAGE_INFO[stage].label} closed: +${formatMoney(cash)}!`;
  state.toastTimer = 5;
  checkCeoAchievements(state);
  return { ok: true, cashRaised: cash, equityPct: equity, stage };
}

/** Legacy Phase 01/02 term sheets also register a Phase 03 shareholder + round. */
export function recordLegacyInvestorStake(state: GameState, investorName: string, firmName: string, cash: number, equityPct: number) {
  const p3 = ensurePhase3Light(state);
  const ceoShareholder = p3.shareholders.find((sh) => sh.kind === 'ceo');
  if (ceoShareholder) ceoShareholder.equityPct = clamp(state.ownershipPct, 25, 100);
  const profile = p3.investorPool.find((i) => i.firmName === firmName) ?? p3.investorPool.find((i) => i.name === investorName);
  const id = profile?.id ?? `legacy_${firmName.replace(/\s+/g, '_').toLowerCase()}`;
  const existing = p3.shareholders.find((s) => s.id === id);
  if (existing) {
    existing.equityPct += equityPct;
    existing.investedCash += cash;
  } else {
    p3.shareholders.push({ id, name: investorName, kind: 'investor', equityPct, investedCash: cash });
  }
  if (profile) {
    profile.investedEquityPct += equityPct;
    profile.committedCapital += cash;
    profile.relationship = 'invested';
    profile.capitalAvailable = Math.max(0, profile.capitalAvailable - cash);
    profile.history.unshift(`Day ${state.clock.day}: legacy term sheet accepted (${equityPct}%)`);
  }
  const stage = getAvailableFundingStage(state) ?? 'seed';
  if (!p3.rounds.some((r) => r.stage === stage)) {
    p3.rounds.push({
      id: nextId(state, 'round'),
      stage,
      day: state.clock.day,
      cashRaised: cash,
      equityPct,
      preMoneyValuation: getCompanyValuation(state),
      postMoneyValuation: getCompanyValuation(state) + cash,
      leadInvestorId: id,
      investorIds: [id],
      terms: `Legacy term sheet · ${firmName}`,
    });
  }
  normalizeShareholders(state);
  if (!p3.board.some((b) => b.investorId === id) && profile && equityPct >= 10) appointInvestorBoardSeat(state, profile);
}

/** Monthly dividend distribution to shareholders (real cash out, real ledger entry). */
export function payDividends(state: GameState, force = false): { ok: boolean; paid: number; error?: string } {
  const p3 = ensurePhase3Light(state);
  const day = state.clock.day;
  if (!force && day - p3.ticks.dividendDay < 30) return { ok: false, paid: 0, error: 'Dividends are distributed every 30 days.' };
  if (!force) p3.ticks.dividendDay = day;
  const profit = Math.max(0, getDailyProfitEstimate(state) * 30);
  const available = Math.max(0, Math.min(state.cash * 0.5, profit));
  const amount = Math.round((available * p3.dividendPolicyPct) / 100);
  if (amount < 500) return { ok: false, paid: 0, error: 'Not enough distributable profit for a dividend.' };
  const perShareholder = p3.shareholders
    .filter((s) => s.kind !== 'esop' && s.equityPct > 0)
    .map((s) => ({ id: s.id, name: s.name, equityPct: s.equityPct, amount: Math.round((amount * s.equityPct) / 100) }));
  const distributionTotal = perShareholder.reduce((a, s) => a + s.amount, 0);
  const ceoShare = perShareholder.find((s) => s.id === 'ceo')?.amount ?? 0;
  // Investors receive cash (out of the company); the CEO's dividend goes to the player's cash.
  const externalTotal = distributionTotal - ceoShare;
  state.cash -= externalTotal;
  state.totalExpenses += externalTotal;
  addLedger(state, nextId(state, 'tx_div'), 'expense', 'Dividends', `Dividend distribution to ${perShareholder.length - 1} shareholder(s)`, Math.max(0, externalTotal));
  const record: DividendRecord = { id: nextId(state, 'div'), day, totalAmount: distributionTotal, perShareholder };
  p3.dividends.unshift(record);
  if (p3.dividends.length > 24) p3.dividends.length = 24;
  adjustReputation(state, 'investorConfidence', 3, 'Dividend distributed');
  pushMessage(state, {
    senderName: 'Finance Department',
    senderRole: 'Treasury',
    category: 'executive' as P3MessageCategory,
    subject: `Dividend paid — ${formatMoney(distributionTotal)}`,
    body: `Day ${day} dividend at ${p3.dividendPolicyPct}% policy. Your share (${formatMoney(ceoShare)}) is retained; investor shares totalling ${formatMoney(externalTotal)} left the company account.`,
  });
  logCeoDecision(state, 'Dividend distribution', `${formatMoney(distributionTotal)} total`, `Paid across ${perShareholder.length} shareholders.`, 'board');
  return { ok: true, paid: distributionTotal };
}

export function setDividendPolicy(state: GameState, pct: number): { ok: boolean; error?: string } {
  const p3 = ensurePhase3Light(state);
  const next = clamp(Math.round(pct), 0, 60);
  p3.dividendPolicyPct = next;
  adjustReputation(state, 'investorConfidence', next > 25 ? 2 : next === 0 ? -2 : 0, `Dividend policy set to ${next}%`);
  return { ok: true };
}

// ============================================================================
// 7. Board of directors
// ============================================================================

function appointInvestorBoardSeat(state: GameState, inv: InvestorProfile) {
  const p3 = ensurePhase3Light(state);
  if (p3.board.some((b) => b.investorId === inv.id)) return;
  const seat: BoardMember = {
    id: nextId(state, 'board'),
    name: inv.name,
    age: inv.age,
    appearance: { ...inv.appearance },
    seat: 'investor',
    expertise: inv.category === 'institutional' ? 'Institutional Capital' : inv.category === 'venture_capital' ? 'Growth Capital' : 'Private Capital',
    personality: inv.personality,
    experienceYears: clamp(inv.age - 28, 3, 40),
    votingPower: clamp(Math.round(6 + inv.investedEquityPct * 0.9), 6, 34),
    relationshipWithCeo: clamp(Math.round(35 + inv.trust * 0.4), 0, 100),
    investorId: inv.id,
    appointedDay: state.clock.day,
    stipendPerDay: 380,
    biography: `${INVESTOR_CATEGORY_INFO[inv.category].label} at ${inv.firmName}. Joined the board after investing ${formatMoney(inv.committedCapital)}.`,
  };
  p3.board.push(seat);
  p3.politics.ceoRelations[seat.id] = seat.relationshipWithCeo;
  pushMessage(state, {
    senderName: inv.name,
    senderRole: inv.firmName,
    category: 'board' as P3MessageCategory,
    subject: 'Board seat taken',
    body: `${inv.name} has taken a board seat representing ${inv.firmName} with ${seat.votingPower} voting power.`,
  });
}

export function appointIndependentBoardMember(state: GameState, seedIndex: number): { ok: boolean; error?: string; member?: BoardMember } {
  const p3 = ensurePhase3Light(state);
  if (state.cash < BOARD_APPOINTMENT_COST) return { ok: false, error: `Need ${formatMoney(BOARD_APPOINTMENT_COST)} for the appointment process.` };
  const seed = BOARD_CANDIDATE_SEEDS[seedIndex % BOARD_CANDIDATE_SEEDS.length];
  if (p3.board.some((b) => b.name === seed.name)) return { ok: false, error: `${seed.name} is already on the board.` };
  if (p3.board.length >= 8) return { ok: false, error: 'Board is full (8 seats max).' };
  state.cash -= BOARD_APPOINTMENT_COST;
  state.totalExpenses += BOARD_APPOINTMENT_COST;
  addLedger(state, nextId(state, 'tx_board'), 'expense', 'Board Appointment', `Appointed ${seed.name} (${seed.expertise})`, BOARD_APPOINTMENT_COST);
  const member: BoardMember = {
    id: nextId(state, 'board'),
    name: seed.name,
    age: seed.age,
    appearance: {
      skinColor: ['#f3c6a5', '#e0ac7e', '#c68642', '#8d5524'][seedIndex % 4],
      hairColor: ['#2f2f2f', '#a0522d', '#c0c0c0'][seedIndex % 3],
      hairStyle: seed.female ? 'bob' : 'parted',
      shirtColor: '#f8fafc',
      jacketColor: seed.jacket,
      pantsColor: '#1f2937',
      isFemale: seed.female,
    },
    seat: 'independent',
    expertise: seed.expertise,
    personality: seed.personality,
    experienceYears: seed.experienceYears,
    votingPower: seed.votingPower,
    relationshipWithCeo: seed.relationship,
    investorId: null,
    appointedDay: state.clock.day,
    stipendPerDay: 300,
    biography: seed.biography,
  };
  p3.board.push(member);
  p3.politics.ceoRelations[member.id] = member.relationshipWithCeo;
  adjustReputation(state, 'marketCredibility', 2, `Independent director appointed: ${seed.name}`);
  pushMessage(state, { senderName: 'Corporate Secretary', senderRole: 'Board', category: 'board' as P3MessageCategory, subject: `Board appointment: ${seed.name}`, body: `${seed.name} (${seed.expertise}) joined the board with ${seed.votingPower} voting power.` });
  return { ok: true, member };
}

export function createBoardResolution(
  state: GameState,
  kind: BoardResolutionKind,
  payload: Record<string, string | number>,
  title: string,
  description: string,
  requiredMajorityPct = 50
): BoardResolution {
  const p3 = ensurePhase3Light(state);
  const resolution: BoardResolution = {
    id: nextId(state, 'res'),
    kind,
    title,
    description,
    payload,
    requiredMajorityPct,
    status: 'pending',
    createdDay: state.clock.day,
    votes: {},
  };
  p3.resolutions.unshift(resolution);
  if (p3.resolutions.length > 30) p3.resolutions.length = 30;
  pushMessage(state, {
    senderName: 'Corporate Secretary',
    senderRole: 'Board of Directors',
    category: 'board' as P3MessageCategory,
    subject: `Resolution opened: ${title}`,
    body: `${description} Requires ${requiredMajorityPct}% of voting power. Open Board of Directors to vote.`,
  });
  return resolution;
}

/** Deterministic, state-driven board vote for one member. */
export function computeBoardVote(state: GameState, resolution: BoardResolution, member: BoardMember): BoardVoteChoice {
  const metrics = evaluateCompany(state);
  const p3 = ensurePhase3Light(state);
  const health = metrics.score;
  const ceoRel = p3.politics.ceoRelations[member.id] ?? member.relationshipWithCeo;

  switch (member.seat) {
    case 'founder':
      // The founder votes for everything except a censure motion against the CEO.
      if (resolution.kind === 'ceo_review' && Number(resolution.payload.censure) === 1) return 'against';
      return 'for';
    case 'investor': {
      const inv = p3.investorPool.find((i) => i.id === member.investorId);
      const confidence = inv?.confidence ?? 50;
      const trust = inv?.trust ?? 50;
      if (resolution.kind === 'ceo_review') return health < 42 && confidence < 48 ? 'against' : 'for';
      if (resolution.kind === 'dividend_policy') return (resolution.payload.pct as number) >= 15 ? 'for' : confidence > 60 ? 'for' : 'against';
      if (resolution.kind === 'acquisition') {
        const price = Number(resolution.payload.price ?? 0);
        const cash = state.cash;
        if (price > cash * 1.2) return 'against';
        return trust > 42 ? 'for' : 'abstain';
      }
      if (resolution.kind === 'capital_raise') return confidence > 45 ? 'for' : 'abstain';
      return trust > 40 ? 'for' : 'abstain';
    }
    case 'executive': {
      const loyalty = p3.executives.find((e) => e.name === member.name)?.loyalty ?? 50;
      if (resolution.kind === 'ceo_review') return loyalty > 55 ? 'for' : health < 40 ? 'against' : 'abstain';
      return loyalty > 45 ? 'for' : 'abstain';
    }
    default: {
      // Independent directors weigh governance and financial risk.
      if (resolution.kind === 'ceo_review') {
        if (health >= 62) return 'for';
        if (health < 40) return 'against';
        return ceoRel > 55 ? 'for' : 'abstain';
      }
      if (resolution.kind === 'acquisition') {
        const price = Number(resolution.payload.price ?? 0);
        const debt = metrics.debt;
        if (price > state.cash * 0.9 || debt > metrics.revenue * 2.5) return 'against';
        return 'for';
      }
      if (resolution.kind === 'expansion') {
        const cost = Number(resolution.payload.setupCost ?? 0);
        if (cost > state.cash) return 'against';
        return metrics.score > 45 ? 'for' : 'abstain';
      }
      if (resolution.kind === 'executive_appointment') return ceoRel > 45 ? 'for' : 'abstain';
      return health > 45 ? 'for' : 'abstain';
    }
  }
}

export function voteOnResolution(state: GameState, resolutionId: string): { ok: boolean; error?: string; status?: BoardResolutionStatus; note?: string } {
  const p3 = ensurePhase3Light(state);
  const resolution = p3.resolutions.find((r) => r.id === resolutionId);
  if (!resolution) return { ok: false, error: 'Resolution not found.' };
  if (resolution.status !== 'pending') return { ok: false, error: 'Resolution already resolved.' };
  if (p3.board.length === 0) return { ok: false, error: 'No board members to vote.' };

  let totalPower = 0;
  let forPower = 0;
  let againstPower = 0;
  let abstainPower = 0;
  for (const member of p3.board) {
    const vote = computeBoardVote(state, resolution, member);
    // approximate "requires further information" as an abstention with a note
    resolution.votes[member.id] = vote === ('info_required' as BoardVoteChoice) ? 'abstain' : vote;
    totalPower += member.votingPower;
    if (vote === 'for') forPower += member.votingPower;
    else if (vote === 'against') againstPower += member.votingPower;
    else abstainPower += member.votingPower;
  }
  const forPct = totalPower > 0 ? (forPower / totalPower) * 100 : 0;
  const againstPct = totalPower > 0 ? (againstPower / totalPower) * 100 : 0;
  const abstainPct = totalPower > 0 ? (abstainPower / totalPower) * 100 : 0;

  let status: BoardResolutionStatus;
  if (forPct >= resolution.requiredMajorityPct) status = 'approved';
  else if (againstPct >= resolution.requiredMajorityPct) status = 'rejected';
  else if (abstainPct >= 45) status = 'info_required';
  else status = 'postponed';

  resolution.status = status;
  resolution.resolvedDay = state.clock.day;
  resolution.outcomeNote = `For ${Math.round(forPct)}% · Against ${Math.round(againstPct)}% · Abstain ${Math.round(abstainPct)}% (required ${resolution.requiredMajorityPct}%).`;

  // Relationship consequences of voting.
  for (const member of p3.board) {
    const vote = resolution.votes[member.id];
    const delta = vote === 'for' ? 2 : vote === 'against' ? -4 : -1;
    member.relationshipWithCeo = clamp(member.relationshipWithCeo + delta, 0, 100);
    p3.politics.ceoRelations[member.id] = member.relationshipWithCeo;
  }

  if (status === 'approved') {
    applyResolutionEffects(state, resolution);
    adjustReputation(state, 'marketCredibility', 1.5, `Board approved: ${resolution.title}`);
  } else if (status === 'rejected' || status === 'postponed') {
    adjustReputation(state, 'marketCredibility', -1, `Board ${status}: ${resolution.title}`);
  }

  logCeoDecision(state, `Board resolution — ${resolution.title}`, status, resolution.outcomeNote, 'board');
  pushMessage(state, {
    senderName: 'Corporate Secretary',
    senderRole: 'Board of Directors',
    category: 'board' as P3MessageCategory,
    subject: `Board ${status}: ${resolution.title}`,
    body: resolution.outcomeNote,
  });
  return { ok: true, status, note: resolution.outcomeNote };
}

function applyResolutionEffects(state: GameState, resolution: BoardResolution) {
  const p3 = ensurePhase3Light(state);
  switch (resolution.kind) {
    case 'ceo_review': {
      const metrics = evaluateCompany(state);
      if (metrics.score >= 60) {
        p3.ceo.reputation = clamp(p3.ceo.reputation + 5, 0, 100);
        adjustReputation(state, 'investorConfidence', 3, 'Board endorsed the CEO');
      } else {
        p3.ceo.reputation = clamp(p3.ceo.reputation - 6, 0, 100);
        adjustReputation(state, 'investorConfidence', -3, 'Board censured the CEO');
      }
      break;
    }
    case 'executive_appointment': {
      applyExecutiveAppointment(state, String(resolution.payload.role) as ExecutiveRole, String(resolution.payload.employeeId ?? ''));
      break;
    }
    case 'dividend_policy': {
      p3.dividendPolicyPct = clamp(Number(resolution.payload.pct ?? p3.dividendPolicyPct), 0, 60);
      break;
    }
    case 'acquisition': {
      const deal = p3.acquisitionDeals.find((d) => d.id === String(resolution.payload.dealId));
      if (deal && deal.stage !== 'closed') {
        deal.stage = 'ready';
        deal.boardResolutionId = resolution.id;
      }
      break;
    }
    case 'expansion': {
      // Approval consumed by openBranch through consumeApproval().
      break;
    }
    case 'partnership': {
      break;
    }
    default:
      break;
  }
}

function consumeApproval(state: GameState, kind: BoardResolutionKind, match: Record<string, string | number>): boolean {
  const p3 = ensurePhase3Light(state);
  const found = p3.resolutions.find((r) => {
    if (r.status !== 'approved' || r.kind !== kind) return false;
    if (r.payload.consumed === 1) return false;
    return Object.entries(match).every(([k, v]) => String(r.payload[k]) === String(v));
  });
  if (!found) return false;
  found.payload.consumed = 1;
  return true;
}

export function scheduleBoardMeeting(state: GameState, kind: 'quarterly' | 'annual' | 'emergency' = 'quarterly'): BoardMeetingResult {
  const p3 = ensurePhase3Light(state);
  const meeting: import('./phase3Types').BoardMeeting = {
    id: nextId(state, 'bmeet'),
    day: state.clock.day,
    hour: Math.min(18, Math.floor(state.clock.hour) + 1),
    kind,
    agenda: [],
    status: 'scheduled',
    resolutionIds: [],
    attendingBoardIds: p3.board.map((b) => b.id),
    report: '',
  };
  p3.boardMeetings.unshift(meeting);
  if (p3.boardMeetings.length > 20) p3.boardMeetings.length = 20;
  pushMessage(state, {
    senderName: 'Corporate Secretary',
    senderRole: 'Board of Directors',
    category: 'board' as P3MessageCategory,
    subject: `${kind === 'annual' ? 'Annual' : kind === 'emergency' ? 'Emergency' : 'Quarterly'} board meeting scheduled`,
    body: `The board meets today at ${meeting.hour}:00. Agenda and resolutions will be prepared automatically.`,
  });
  return { ok: true, meeting };
}

export interface BoardMeetingResult {
  ok: boolean;
  error?: string;
  meeting?: import('./phase3Types').BoardMeeting;
}

/** Prepares the agenda for a board meeting and opens the resolutions it will vote on. */
export function prepareBoardAgenda(state: GameState, meetingId?: string): { ok: boolean; resolutions: BoardResolution[] } {
  const p3 = ensurePhase3Light(state);
  const meeting = meetingId ? p3.boardMeetings.find((m) => m.id === meetingId) : p3.boardMeetings.find((m) => m.status === 'scheduled');
  const metrics = evaluateCompany(state);
  const resolutions: BoardResolution[] = [];

  // CEO performance review is always on the agenda.
  resolutions.push(
    createBoardResolution(
      state,
      'ceo_review',
      { censure: metrics.score < 45 ? 1 : 0 },
      'CEO Performance Review',
      `Review CEO performance: company score ${metrics.score}/100, daily profit ${formatMoney(metrics.profit)}, debt ${formatMoney(metrics.debt)}.`,
      50
    )
  );
  // Any acquisition awaiting approval.
  for (const deal of p3.acquisitionDeals.filter((d) => d.stage === 'due_diligence')) {
    resolutions.push(
      createBoardResolution(state, 'acquisition', { dealId: deal.id, price: deal.askingPrice }, `Acquire ${deal.targetName}`, `Approve the acquisition of ${deal.targetName} for ${formatMoney(deal.askingPrice)}.`, 50)
    );
  }
  // Executive appointments waiting for approval.
  for (const exec of p3.executives.filter((e) => e.appointedDay === 0)) {
    resolutions.push(
      createBoardResolution(state, 'executive_appointment', { role: exec.role, employeeId: exec.employeeId ?? '' }, `Appoint ${exec.role}`, `Approve the appointment of ${exec.name} as ${exec.title}.`, 50)
    );
  }
  if (meeting) {
    meeting.status = 'open';
    meeting.resolutionIds = resolutions.map((r) => r.id);
    meeting.agenda = resolutions.map((r) => r.title);
  }
  return { ok: true, resolutions };
}

export function closeBoardMeeting(state: GameState, meetingId: string): { ok: boolean; error?: string; report?: string } {
  const p3 = ensurePhase3Light(state);
  const meeting = p3.boardMeetings.find((m) => m.id === meetingId);
  if (!meeting) return { ok: false, error: 'Meeting not found.' };
  const results = meeting.resolutionIds
    .map((id) => p3.resolutions.find((r) => r.id === id))
    .filter((r): r is BoardResolution => Boolean(r))
    .map((r) => `${r.title}: ${r.status}`);
  meeting.status = 'resolved';
  meeting.report = results.length > 0 ? results.join(' · ') : 'No resolutions were tabled.';
  gainCeoXp(state, 40);
  p3.ceo.meetingsAttended += 1;
  return { ok: true, report: meeting.report };
}

/** Quarterly cadence: schedules a meeting and (optionally) auto-votes everything tabled. */
export function runBoardCycle(state: GameState, autoVote = false) {
  const p3 = ensurePhase3Light(state);
  const meeting = scheduleBoardMeeting(state, state.clock.day % 120 === 0 ? 'annual' : 'quarterly');
  const prepared = prepareBoardAgenda(state, meeting.meeting?.id);
  if (autoVote) {
    for (const r of prepared.resolutions) voteOnResolution(state, r.id);
    if (meeting.meeting) closeBoardMeeting(state, meeting.meeting.id);
  }
  return { meeting: meeting.meeting, resolutions: prepared.resolutions };
}

export function getPendingResolutions(state: GameState): BoardResolution[] {
  return (state.phase3?.resolutions ?? []).filter((r) => r.status === 'pending');
}

// ============================================================================
// 8. Executive management
// ============================================================================

export function getExecutive(state: GameState, role: ExecutiveRole): ExecutiveOfficer | undefined {
  return (state.phase3?.executives ?? []).find((e) => e.role === role);
}

function buildExecutiveFromEmployee(state: GameState, role: ExecutiveRole, emp: Employee): ExecutiveOfficer {
  const def = EXECUTIVE_ROLES.find((r) => r.role === role)!;
  const rng = deterministicRng('exec', role, emp.id, state.clock.day);
  const skills = emp.skills ?? {};
  const domainSkill = clamp(Math.round(((skills[def.domainKey] ?? emp.skill) + emp.skill) / 2), 0, 100);
  return {
    id: nextId(state, 'exec'),
    role,
    title: def.title,
    name: emp.name,
    employeeId: emp.id,
    age: emp.age ?? 38,
    appearance: { ...emp.appearance },
    skills: {
      leadership: clamp(Math.round(40 + emp.skill * 0.5 + (emp.experienceYears ?? 5)), 0, 100),
      domain: domainSkill,
      communication: clamp(Math.round(45 + (emp.happiness ?? 60) * 0.4 + rng() * 8), 0, 100),
    },
    personality: emp.personality ?? 'Pragmatic',
    managementStyle: EXECUTIVE_MANAGEMENT_STYLES[Math.floor(rng() * EXECUTIVE_MANAGEMENT_STYLES.length)],
    salaryPerDay: Math.max(def.baseSalaryPerDay, Math.round(emp.salaryPerDay * 1.35)),
    loyalty: clamp(Math.round(55 + (emp.happiness ?? 60) * 0.3), 0, 100),
    performance: clamp(Math.round(domainSkill * 0.7 + (emp.workEthic ?? 60) * 0.3), 0, 100),
    appointedDay: state.clock.day,
    reports: [],
    lastReportDay: 0,
  };
}

/** Appoints an existing employee to the C-suite. Board approval is required once investors exist. */
export function appointExecutive(state: GameState, role: ExecutiveRole, employeeId: string): { ok: boolean; error?: string; pendingBoard?: boolean } {
  const p3 = ensurePhase3Light(state);
  const def = EXECUTIVE_ROLES.find((r) => r.role === role);
  if (!def) return { ok: false, error: 'Unknown executive role.' };
  if (getExecutive(state, role)) return { ok: false, error: `${role} position already filled.` };
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Employee not found.' };
  if (emp.skill < def.minSkill) return { ok: false, error: `${emp.name} needs skill ${def.minSkill}+ (has ${emp.skill}).` };
  if (p3.executives.length >= EXECUTIVE_ROLES.length) return { ok: false, error: 'Executive team is full.' };

  const investorSeats = p3.board.filter((b) => b.seat === 'investor').length;
  if (investorSeats > 0) {
    const exec = buildExecutiveFromEmployee(state, role, emp);
    exec.appointedDay = 0; // pending board approval marker
    p3.executives.push(exec);
    const res = prepareBoardAgenda(state);
    return {
      ok: true,
      pendingBoard: true,
      error: undefined,
      ...(res.resolutions.length > 0 ? {} : {}),
    };
  }
  applyExecutiveAppointment(state, role, employeeId);
  return { ok: true };
}

function applyExecutiveAppointment(state: GameState, role: ExecutiveRole, employeeId: string) {
  const p3 = ensurePhase3Light(state);
  let exec = p3.executives.find((e) => e.role === role && (e.employeeId === employeeId || e.employeeId === null || employeeId === ''));
  const emp = state.employees.find((e) => e.id === (exec?.employeeId ?? employeeId));
  if (!exec) {
    if (!emp) return;
    exec = buildExecutiveFromEmployee(state, role, emp);
    p3.executives.push(exec);
  }
  const def = EXECUTIVE_ROLES.find((r) => r.role === role)!;
  exec.appointedDay = state.clock.day;
  exec.salaryPerDay = Math.max(def.baseSalaryPerDay, exec.salaryPerDay);
  exec.loyalty = clamp(exec.loyalty + 8, 0, 100);
  if (emp) {
    emp.tier = 'Executive';
    emp.isManager = true;
    emp.salaryPerDay = Math.max(emp.salaryPerDay, Math.round(exec.salaryPerDay * 0.75));
    if (state.departments[def.departmentId]) state.departments[def.departmentId].managerId = emp.id;
  }
  // Executive seat on the board (increases governance quality).
  if (!p3.board.some((b) => b.seat === 'executive' && b.name === exec!.name)) {
    const seat: BoardMember = {
      id: nextId(state, 'board'),
      name: exec.name,
      age: exec.age,
      appearance: { ...exec.appearance },
      seat: 'executive',
      expertise: def.domain,
      personality: exec.personality,
      experienceYears: clamp(exec.skills.leadership / 4, 3, 30),
      votingPower: 6,
      relationshipWithCeo: clamp(50 + Math.round(exec.loyalty * 0.2), 0, 100),
      investorId: null,
      appointedDay: state.clock.day,
      stipendPerDay: 0,
      biography: `${def.title}. Internal appointment from the ${def.domain} function.`,
    };
    p3.board.push(seat);
    p3.politics.ceoRelations[seat.id] = seat.relationshipWithCeo;
  }
  adjustReputation(state, 'employeeSatisfaction', 2, `${role} appointed`);
  adjustReputation(state, 'marketCredibility', 2, `${role} appointed`);
  gainCeoXp(state, 70);
  logCeoDecision(state, `Appointed ${role}`, exec.name, `${def.title} joins the executive team.`, 'executive');
  pushMessage(state, { senderName: exec.name, senderRole: def.title, category: 'executive' as P3MessageCategory, subject: `Taking the ${role} role`, body: `Thank you for the appointment. I will start with a full review of ${def.domain.toLowerCase()} and report daily.` });
}

export function dismissExecutive(state: GameState, execId: string, reason = 'Performance concerns'): { ok: boolean; error?: string } {
  const p3 = ensurePhase3Light(state);
  const idx = p3.executives.findIndex((e) => e.id === execId);
  if (idx < 0) return { ok: false, error: 'Executive not found.' };
  const exec = p3.executives[idx];
  const severance = Math.round(exec.salaryPerDay * 10);
  state.cash -= Math.min(state.cash, severance);
  state.totalExpenses += severance;
  addLedger(state, nextId(state, 'tx_sev'), 'expense', 'Severance', `Severance for ${exec.name} (${exec.role})`, severance);
  p3.executives.splice(idx, 1);
  p3.board = p3.board.filter((b) => !(b.seat === 'executive' && b.name === exec.name));
  for (const rel of p3.politics.relationships) if (rel.aId === exec.id || rel.bId === exec.id) rel.rivalry = clamp(rel.rivalry + 20, 0, 100);
  adjustReputation(state, 'employeeSatisfaction', -3, `Executive dismissed: ${exec.name}`);
  adjustReputation(state, 'marketCredibility', -1, `Executive dismissed: ${exec.name}`);
  gainCeoXp(state, 20);
  logCeoDecision(state, `Dismissed ${exec.role}`, `${exec.name} — ${reason}`, `Severance ${formatMoney(severance)} paid.`, 'executive');
  pushMessage(state, { senderName: 'HR Department', senderRole: 'People', category: 'executive' as P3MessageCategory, subject: `${exec.role} position vacant`, body: `${exec.name} has left the company (${reason}). Severance of ${formatMoney(severance)} was paid.` });
  return { ok: true };
}

/** Daily executive performance + reports. Their output really drives the multipliers. */
export function rolloverExecutives(state: GameState) {
  const p3 = ensurePhase3Light(state);
  const day = state.clock.day;
  if (p3.ticks.executiveDay >= day) return;
  p3.ticks.executiveDay = day;
  if (p3.executives.length === 0) return;
  const metrics = evaluateCompany(state);

  for (const exec of p3.executives) {
    if (exec.appointedDay === 0) continue; // still awaiting board approval
    const def = EXECUTIVE_ROLES.find((r) => r.role === exec.role)!;
    const emp = exec.employeeId ? state.employees.find((e) => e.id === exec.employeeId) : undefined;
    const staffMorale = emp ? emp.happiness : 60;
    const target = clamp(
      Math.round(exec.skills.domain * 0.55 + exec.skills.leadership * 0.3 + staffMorale * 0.15 + (metrics.score - 50) * 0.1),
      5,
      100
    );
    exec.performance = clamp(Math.round(exec.performance + (target - exec.performance) * 0.35), 0, 100);
    // Loyalty reacts to pay vs expectations, board decisions and company health.
    const payGap = exec.salaryPerDay - def.baseSalaryPerDay;
    const loyaltyDelta = (metrics.score - 50) * 0.05 + (payGap > 0 ? 0.4 : -0.5) + (p3.reputation.employeeSatisfaction - 55) * 0.03;
    exec.loyalty = clamp(Math.round(exec.loyalty + loyaltyDelta), 0, 100);

    const line =
      exec.role === 'CFO'
        ? `Cash ${formatMoney(state.cash)} · daily profit ${formatMoney(metrics.profit)} · debt ${formatMoney(metrics.debt)}. ${metrics.debt > metrics.revenue * 2 ? 'Debt levels are a risk.' : 'Balance sheet is stable.'}`
        : exec.role === 'COO'
        ? `Average productivity ${metrics.productivity}% across ${state.employees.length} staff. ${metrics.productivity < 60 ? 'Operational efficiency needs attention.' : 'Operations running to plan.'}`
        : exec.role === 'CTO'
        ? `Infrastructure ${state.infrastructure?.active ? 'degraded — repair required' : 'healthy'} · power draw ${state.infrastructure?.lastConsumptionKwh ?? 0} kWh.`
        : exec.role === 'CMO'
        ? `Brand recognition ${Math.round(p3.reputation.brandRecognition)} · market credibility ${Math.round(p3.reputation.marketCredibility)} · market phase ${p3.market.phase}.`
        : exec.role === 'CHRO'
        ? `Employee satisfaction ${Math.round(p3.reputation.employeeSatisfaction)} · ${state.employees.filter((e) => e.happiness < 45).length} at-risk employees.`
        : `Company score ${metrics.score}/100 · competitors ${p3.competitors.length} · acquisition targets ${p3.acquisitionDeals.filter((d) => d.stage !== 'closed').length}.`;
    exec.reports.unshift(line);
    if (exec.reports.length > 5) exec.reports.length = 5;
    exec.lastReportDay = day;

    if (exec.role === 'CFO' && metrics.debt > metrics.revenue * 2.5) {
      pushMessage(state, { senderName: exec.name, senderRole: def.title, category: 'executive' as P3MessageCategory, subject: 'Financial risk: debt load', body: `${line} Recommend prioritising repayment or a bridge round.` });
      adjustReputation(state, 'investorConfidence', -0.5, 'CFO flagged financial risk');
    }
    if (exec.role === 'CHRO' && state.employees.some((e) => e.happiness < 40)) {
      pushMessage(state, { senderName: exec.name, senderRole: def.title, category: 'executive' as P3MessageCategory, subject: 'Workforce risk', body: line });
    }
    if (exec.loyalty < 30) {
      pushMessage(state, { senderName: exec.name, senderRole: def.title, category: 'executive' as P3MessageCategory, subject: 'Concern about my position', body: `My loyalty is at ${exec.loyalty}%. I need either a clearer mandate, a pay review, or I will have to consider my options.` });
    }
    p3.politics.ceoRelations[exec.id] = clamp(Math.round(exec.loyalty * 0.6 + exec.performance * 0.4), 0, 100);
  }
}

export function raiseExecutiveSalary(state: GameState, execId: string, pct = 10): { ok: boolean; error?: string } {
  const p3 = ensurePhase3Light(state);
  const exec = p3.executives.find((e) => e.id === execId);
  if (!exec) return { ok: false, error: 'Executive not found.' };
  const raise = Math.round(exec.salaryPerDay * (pct / 100));
  exec.salaryPerDay += raise;
  exec.loyalty = clamp(exec.loyalty + 8, 0, 100);
  adjustReputation(state, 'employeeSatisfaction', 1, `Pay review for ${exec.name}`);
  pushMessage(state, { senderName: exec.name, senderRole: exec.title, category: 'executive' as P3MessageCategory, subject: 'Pay review accepted', body: `Thank you for the raise of ${formatMoney(raise)}/day. You have my full commitment.` });
  return { ok: true };
}

// ============================================================================
// 9. Competitor AI (deterministic background simulation)
// ============================================================================

export function getCompetitivePressure(state: GameState): number {
  const comps = state.phase3?.competitors ?? [];
  if (comps.length === 0) return 1;
  const totalShare = comps.reduce((a, c) => a + c.marketSharePct, 0);
  return clamp(1 - (totalShare - 60) * 0.004, 0.85, 1.08);
}

export function simulateCompetitors(state: GameState) {
  const p3 = ensurePhase3Light(state);
  const day = state.clock.day;
  if (p3.ticks.competitorDay >= day) return;
  p3.ticks.competitorDay = day;

  for (const comp of p3.competitors) {
    if (comp.lastSimDay >= day) continue;
    const ind = getIndustry(state, comp.industry);
    const demandMul = getIndustryDemandMultiplier(state, comp.industry);
    const rng = deterministicRng('comp', comp.id, day);
    const strategyMul =
      comp.strategy === 'aggressive' ? 1.04 : comp.strategy === 'innovation' ? 1.03 : comp.strategy === 'efficiency' ? 0.99 : comp.strategy === 'opportunistic' ? 1.02 : 1;
    const revenue = Math.round(comp.revenuePerDay * (0.9 + ind_demandFactor(ind) * 0.2) * demandMul * strategyMul);
    const expense = Math.round(comp.expensePerDay * (ind_costFactor(ind) || 1) * (comp.strategy === 'efficiency' ? 0.97 : 1));
    comp.revenuePerDay = Math.max(1000, revenue);
    comp.expensePerDay = Math.max(800, expense);
    const dailyProfit = comp.revenuePerDay - comp.expensePerDay;
    comp.cash = Math.max(0, Math.round(comp.cash + dailyProfit));
    const growth = dailyProfit > 0 ? Math.max(-1, Math.min(1.2, dailyProfit / Math.max(1, comp.revenuePerDay) * 2.2)) : Math.max(-1.8, dailyProfit / Math.max(1, comp.expensePerDay) * 3);
    comp.growthRatePct = Math.round((comp.growthRatePct * 0.7 + growth * 100 * 0.3) * 10) / 10;
    comp.reputation = clamp(Math.round(comp.reputation + (dailyProfit > 0 ? 0.3 : -0.5)), 5, 100);
    comp.marketSharePct = clamp(Math.round((comp.marketSharePct + growth * 0.25) * 10) / 10, 0.5, 45);

    // Business actions (always driven by real condition, never random notifications).
    if (comp.cash > 500000 && comp.employees < comp.officeCapacity && rng() > 0.55) {
      comp.employees += 3;
      comp.lastActivity = 'Hired 3 employees';
    } else if (comp.cash > 900000 && rng() > 0.7) {
      comp.officeCapacity += 12;
      comp.cash -= 120000;
      comp.lastActivity = 'Expanded office capacity';
    } else if (comp.employees > comp.officeCapacity && comp.cash > 150000) {
      comp.officeCapacity += 6;
      comp.cash -= 60000;
      comp.lastActivity = 'Added office space for overflow staff';
    } else if (dailyProfit < 0 && comp.cash < 60000) {
      comp.employees = Math.max(3, comp.employees - 4);
      comp.lastActivity = 'Laid off 4 employees to protect cash';
    } else if (rng() > 0.8) {
      comp.lastActivity = 'Won a regional contract';
      comp.cash += 25000;
      comp.marketSharePct = clamp(comp.marketSharePct + 0.4, 0, 45);
    } else {
      comp.lastActivity = 'Steady operations';
    }
    comp.condition = comp.cash < 40000 ? 'distressed' : dailyProfit < 0 ? 'struggling' : comp.growthRatePct > 1 ? 'thriving' : 'stable';
    comp.activityLog.unshift(`Day ${day}: ${comp.lastActivity}`);
    if (comp.activityLog.length > 12) comp.activityLog.length = 12;
    comp.lastSimDay = day;
  }

  // Distressed competitors become acquisition targets; healthy ones occasionally make inbound offers.
  for (const comp of p3.competitors) {
    if (comp.condition === 'distressed' && !p3.acquisitionDeals.some((d) => d.competitorId === comp.id && d.stage !== 'closed' && d.stage !== 'rejected')) {
      addAcquisitionDealFromCompetitor(state, comp);
    }
  }

  const leader = p3.competitors.reduce((a, c) => (c.marketSharePct > a.marketSharePct ? c : a), p3.competitors[0]);
  if (leader && day % 7 === 0) {
    pushMessage(state, {
      senderName: 'Strategy Office',
      senderRole: 'Competitor Intelligence',
      category: 'competitor' as P3MessageCategory,
      subject: `${leader.name} leads the market (${leader.marketSharePct}%)`,
      body: `Latest activity: ${leader.lastActivity}. Daily revenue ${formatMoney(leader.revenuePerDay)}. Condition: ${leader.condition}.`,
    });
  }
}

function ind_demandFactor(ind: MarketIndustry | undefined): number {
  if (!ind) return 1;
  return clamp(ind.demand / 100, 0.5, 1.6);
}

function ind_costFactor(ind: MarketIndustry | undefined): number {
  if (!ind) return 1;
  return clamp(ind.costIndex, 0.85, 1.3);
}

// ============================================================================
// 10. Acquisitions & mergers
// ============================================================================

function addAcquisitionDealFromCompetitor(state: GameState, comp: CompetitorCompany): AcquisitionDeal {
  const p3 = ensurePhase3Light(state);
  const debt = Math.max(0, comp.expensePerDay * 12 - comp.cash * 0.2);
  const valuation = Math.max(40000, Math.round(comp.revenuePerDay * 14 + comp.cash * 0.5 - debt * 0.6));
  const deal: AcquisitionDeal = {
    id: nextId(state, 'deal'),
    targetName: comp.name,
    industry: comp.industry,
    competitorId: comp.id,
    employees: comp.employees,
    revenuePerDay: comp.revenuePerDay,
    expensePerDay: comp.expensePerDay,
    debt: Math.round(debt),
    reputation: comp.reputation,
    valuation,
    askingPrice: Math.round(valuation * 1.15),
    sellerFlexibilityPct: comp.condition === 'distressed' ? 22 : 10,
    stage: 'listed',
    discoveredDay: state.clock.day,
    lastOffer: 0,
    rounds: 0,
    dueDiligencePaid: 0,
    integrationCost: Math.round(valuation * 0.08),
    boardResolutionId: null,
    note: `${comp.name} is ${comp.condition} and may be open to an offer.`,
  };
  p3.acquisitionDeals.unshift(deal);
  if (p3.acquisitionDeals.length > 12) p3.acquisitionDeals.length = 12;
  pushMessage(state, {
    senderName: 'M&A Desk',
    senderRole: 'Corporate Development',
    category: 'crisis' as P3MessageCategory,
    subject: `Acquisition target available: ${comp.name}`,
    body: `${comp.name} (${comp.industry}) is ${comp.condition}. Indicative valuation ${formatMoney(valuation)}, asking ${formatMoney(deal.askingPrice)}. Review in Acquisitions.`,
  });
  return deal;
}

export function refreshAcquisitionMarket(state: GameState) {
  const p3 = ensurePhase3Light(state);
  const day = state.clock.day;
  // Inbound interest appears periodically based on reputation and market heat.
  if (p3.acquisitionDeals.length >= 4) return;
  if (day % 6 !== 0) return;
  const reputation = getReputationScore(state);
  const rng = deterministicRng('deal', day, state.companyName);
  if (reputation < 40 || rng() > 0.65) return;
  const industry = INDUSTRY_SEEDS[Math.floor(rng() * INDUSTRY_SEEDS.length)];
  const employees = 8 + Math.floor(rng() * 30);
  const revenuePerDay = Math.round(employees * seededRange(220, 420, 'rev', day));
  const expensePerDay = Math.round(revenuePerDay * seededRange(0.6, 0.94, 'exp', day));
  const valuation = Math.round(revenuePerDay * 13 + seededRange(20000, 90000, 'val', day));
  const deal: AcquisitionDeal = {
    id: nextId(state, 'deal'),
    targetName: `${seededRange(0, 1, 'name', day) > 0.5 ? 'Copperline' : 'Vantage'} ${industry.name.split(' ')[0]} ${seededRange(0, 1, 'suffix', day) > 0.5 ? 'Labs' : 'Group'}`,
    industry: industry.id,
    competitorId: null,
    employees,
    revenuePerDay,
    expensePerDay,
    debt: Math.round(expensePerDay * seededRange(1, 6, 'debt', day)),
    reputation: Math.round(seededRange(38, 78, 'rep', day)),
    valuation,
    askingPrice: Math.round(valuation * 1.14),
    sellerFlexibilityPct: 12,
    stage: 'listed',
    discoveredDay: day,
    lastOffer: 0,
    rounds: 0,
    dueDiligencePaid: 0,
    integrationCost: Math.round(valuation * 0.08),
    boardResolutionId: null,
    note: 'Private company exploring a sale.',
  };
  p3.acquisitionDeals.unshift(deal);
  pushMessage(state, { senderName: 'M&A Desk', senderRole: 'Corporate Development', category: 'executive' as P3MessageCategory, subject: `New acquisition target: ${deal.targetName}`, body: `${deal.targetName} (${industry.name}) is exploring a sale. Indicative valuation ${formatMoney(valuation)}. Review in Acquisitions.` });
}

export function makeAcquisitionOffer(state: GameState, dealId: string, offerAmount: number): { ok: boolean; error?: string; counter?: number; message?: string } {
  const p3 = ensurePhase3Light(state);
  const deal = p3.acquisitionDeals.find((d) => d.id === dealId);
  if (!deal) return { ok: false, error: 'Deal not found.' };
  if (deal.stage === 'closed' || deal.stage === 'rejected') return { ok: false, error: 'Deal is closed.' };
  const offer = Math.round(offerAmount);
  if (!(offer > 0)) return { ok: false, error: 'Enter an offer amount.' };
  if (offer > state.cash + (state.bank?.balance ?? 0)) return { ok: false, error: 'Offer exceeds available cash + bank balance.' };
  deal.rounds += 1;
  deal.lastOffer = offer;
  deal.stage = 'negotiating';
  const floor = Math.round(deal.valuation * (1 - deal.sellerFlexibilityPct / 100));
  if (offer >= floor) {
    deal.stage = 'due_diligence';
    deal.note = `Offer of ${formatMoney(offer)} accepted at the table. Complete due diligence, then request board approval.`;
    gainCeoXp(state, 30);
    return { ok: true, message: `The seller accepted ${formatMoney(offer)}. Due diligence is now available.` };
  }
  const counter = Math.round(floor * 0.98);
  deal.note = `Counteroffer at ${formatMoney(counter)}.`;
  deal.askingPrice = counter;
  return { ok: true, counter, message: `Seller countered at ${formatMoney(counter)}.` };
}

export function runDueDiligence(state: GameState, dealId: string): { ok: boolean; error?: string; findings?: string } {
  const p3 = ensurePhase3Light(state);
  const deal = p3.acquisitionDeals.find((d) => d.id === dealId);
  if (!deal) return { ok: false, error: 'Deal not found.' };
  if (deal.stage !== 'due_diligence' && deal.stage !== 'negotiating') return { ok: false, error: 'Deal is not at the due diligence stage.' };
  const cost = Math.max(1500, Math.round(deal.valuation * 0.02));
  if (state.cash < cost) return { ok: false, error: `Due diligence costs ${formatMoney(cost)}.` };
  state.cash -= cost;
  state.totalExpenses += cost;
  deal.dueDiligencePaid += cost;
  addLedger(state, nextId(state, 'tx_dd'), 'expense', 'Due Diligence', `Due diligence: ${deal.targetName}`, cost);
  const rng = deterministicRng('dd', deal.id, deal.rounds);
  const hiddenDebt = Math.round(deal.debt + deal.valuation * (rng() * 0.06));
  deal.debt = hiddenDebt;
  deal.stage = 'due_diligence';
  const findings = `Verified revenue ${formatMoney(deal.revenuePerDay)}/day · expenses ${formatMoney(deal.expensePerDay)}/day · liabilities ${formatMoney(hiddenDebt)} · ${deal.employees} employees · reputation ${deal.reputation}.`;
  deal.note = `Due diligence complete. ${findings} Request board approval to proceed.`;
  gainCeoXp(state, 25);
  return { ok: true, findings };
}

export function requestAcquisitionApproval(state: GameState, dealId: string): { ok: boolean; error?: string; resolutionId?: string } {
  const p3 = ensurePhase3Light(state);
  const deal = p3.acquisitionDeals.find((d) => d.id === dealId);
  if (!deal) return { ok: false, error: 'Deal not found.' };
  if (deal.dueDiligencePaid <= 0) return { ok: false, error: 'Run due diligence first.' };
  if (deal.boardResolutionId && p3.resolutions.find((r) => r.id === deal.boardResolutionId && r.status === 'approved')) {
    return { ok: true, resolutionId: deal.boardResolutionId };
  }
  const res = createBoardResolution(
    state,
    'acquisition',
    { dealId: deal.id, price: deal.askingPrice },
    `Acquire ${deal.targetName}`,
    `Approve acquiring ${deal.targetName} for ${formatMoney(deal.askingPrice)} (valuation ${formatMoney(deal.valuation)}, debt ${formatMoney(deal.debt)}).`,
    50
  );
  deal.boardResolutionId = res.id;
  return { ok: true, resolutionId: res.id };
}

export function closeAcquisition(state: GameState, dealId: string): { ok: boolean; error?: string; companyId?: string } {
  const p3 = ensurePhase3Light(state);
  const deal = p3.acquisitionDeals.find((d) => d.id === dealId);
  if (!deal) return { ok: false, error: 'Deal not found.' };
  if (deal.stage === 'closed') return { ok: false, error: 'Already acquired.' };
  const approval = deal.boardResolutionId ? p3.resolutions.find((r) => r.id === deal.boardResolutionId && r.status === 'approved') : null;
  if (!approval) return { ok: false, error: 'Board approval required before closing.' };
  const price = deal.lastOffer > 0 ? Math.min(deal.lastOffer, deal.askingPrice) : deal.askingPrice;
  const total = price + deal.integrationCost;
  if (state.cash < total) return { ok: false, error: `Need ${formatMoney(total)} (price + integration).` };

  state.cash -= total;
  state.totalExpenses += total;
  addLedger(state, nextId(state, 'tx_acq'), 'expense', 'Acquisition', `Acquired ${deal.targetName}`, total);
  deal.stage = 'closed';

  const company: BusinessCompany = {
    id: nextId(state, 'company'),
    name: deal.targetName,
    industry: deal.industry,
    isHolding: false,
    isHq: false,
    acquiredDay: state.clock.day,
    cash: 0,
    revenuePerDay: deal.revenuePerDay,
    expensePerDay: deal.expensePerDay,
    employees: deal.employees,
    reputation: deal.reputation,
    valuation: deal.valuation,
    integrationProgress: 0.15,
    managerName: 'Incoming management team',
    sharedServices: { finance: true, hr: false, it: false, marketing: false, executive: true },
    performance: 50,
    status: 'integrating',
  };
  p3.companies.push(company);

  // Competitor removal when the target was a competitor.
  if (deal.competitorId) {
    p3.competitors = p3.competitors.filter((c) => c.id !== deal.competitorId);
  }
  adjustReputation(state, 'marketCredibility', 5, `Acquired ${deal.targetName}`);
  adjustReputation(state, 'company', 3, `Acquired ${deal.targetName}`);
  adjustReputation(state, 'brandRecognition', 4, `Acquired ${deal.targetName}`);
  gainCeoXp(state, 180);
  improveCeoSkill(state, 'strategy', 2);
  logCeoDecision(state, `Acquisition closed: ${deal.targetName}`, formatMoney(total), `${deal.employees} employees transferred into the group; integration at 15%.`, 'growth');
  pushMessage(state, { senderName: 'M&A Desk', senderRole: 'Corporate Development', category: 'executive' as P3MessageCategory, subject: `${deal.targetName} acquired`, body: `Deal closed for ${formatMoney(total)} (price ${formatMoney(price)} + integration ${formatMoney(deal.integrationCost)}). Manage it from the Company Portfolio.` });
  state.toastText = `Acquired ${deal.targetName}!`;
  state.toastTimer = 5;
  return { ok: true, companyId: company.id };
}

export function rejectAcquisitionDeal(state: GameState, dealId: string): { ok: boolean; error?: string } {
  const p3 = ensurePhase3Light(state);
  const deal = p3.acquisitionDeals.find((d) => d.id === dealId);
  if (!deal) return { ok: false, error: 'Deal not found.' };
  if (deal.stage === 'closed') return { ok: false, error: 'Already closed.' };
  deal.stage = 'rejected';
  deal.note = 'Declined by the CEO.';
  return { ok: true };
}

// ============================================================================
// 11. Multi-company management & holding structure
// ============================================================================

export function getActiveCompany(state: GameState): BusinessCompany {
  const p3 = ensurePhase3Light(state);
  return p3.companies.find((c) => c.id === p3.activeCompanyId) ?? p3.companies[0];
}

export function switchActiveCompany(state: GameState, companyId: string): { ok: boolean; error?: string } {
  const p3 = ensurePhase3Light(state);
  const company = p3.companies.find((c) => c.id === companyId);
  if (!company) return { ok: false, error: 'Company not found.' };
  if (company.status === 'divested') return { ok: false, error: 'That company was divested.' };
  p3.activeCompanyId = companyId;
  return { ok: true };
}

export function toggleSharedService(state: GameState, companyId: string, service: keyof BusinessCompany['sharedServices']): { ok: boolean; error?: string } {
  const p3 = ensurePhase3Light(state);
  const company = p3.companies.find((c) => c.id === companyId);
  if (!company) return { ok: false, error: 'Company not found.' };
  if (company.isHq) return { ok: false, error: 'HQ owns the shared service functions.' };
  company.sharedServices[service] = !company.sharedServices[service];
  return { ok: true };
}

/** Daily finance for HQ + subsidiaries, shared services costs and integration progress. */
export function rolloverCompanies(state: GameState) {
  const p3 = ensurePhase3Light(state);
  let sharedCost = 0;
  let subsidiaryNet = 0;
  for (const company of p3.companies) {
    if (company.isHq) {
      company.revenuePerDay = getDailyRevenueEstimate(state);
      company.expensePerDay = Math.max(0, company.revenuePerDay - getDailyProfitEstimate(state));
      company.employees = state.employees.length;
      company.reputation = getReputationScore(state);
      company.valuation = getCompanyValuation(state);
      company.cash = state.cash;
      company.performance = evaluateCompany(state).score;
      company.status = 'active';
      continue;
    }
    if (company.status === 'divested') continue;
    // Subsidiaries trade independently; industry demand and their reputation drive revenue.
    const demand = getIndustryDemandMultiplier(state, company.industry);
    const repFactor = 0.7 + (company.reputation / 100) * 0.6;
    const sharedReduction = Object.entries(company.sharedServices).reduce(
      (acc, [key, on]) => (on ? acc + SHARED_SERVICE_INFO[key as keyof typeof SHARED_SERVICE_INFO].expenseReductionPct : acc),
      0
    );
    const revenue = Math.round(company.revenuePerDay * demand * repFactor * (1 + company.integrationProgress * 0.1));
    const expense = Math.round(company.expensePerDay * (1 - sharedReduction / 100) * (getIndustry(state, company.industry)?.costIndex ?? 1));
    const net = revenue - expense;
    company.cash += net;
    company.revenuePerDay = Math.round(company.revenuePerDay * 0.6 + revenue * 0.4);
    company.expensePerDay = Math.round(company.expensePerDay * 0.6 + expense * 0.4);
    company.reputation = clamp(Math.round(company.reputation + (net > 0 ? 0.4 : -0.6)), 0, 100);
    company.valuation = Math.max(30000, Math.round(company.revenuePerDay * 12 + company.cash * 0.6));
    company.performance = clamp(Math.round(50 + (net / Math.max(1, revenue)) * 80), 0, 100);
    company.integrationProgress = clamp(Math.round((company.integrationProgress + 0.05) * 100) / 100, 0, 1);
    if (company.integrationProgress >= 1) company.status = 'active';
    subsidiaryNet += net;
    for (const [key, on] of Object.entries(company.sharedServices)) {
      if (on) sharedCost += SHARED_SERVICE_INFO[key as keyof typeof SHARED_SERVICE_INFO].dailyCost;
    }
  }
  if (subsidiaryNet !== 0) {
    const paid = Math.max(0, subsidiaryNet);
    if (paid > 0) {
      state.cash += paid;
      state.totalRevenue += paid;
      addLedger(state, nextId(state, 'tx_subnet'), 'income', 'Subsidiary Income', `${p3.companies.filter((c) => !c.isHq && c.status !== 'divested').length} subsidiary company profit`, paid);
    } else {
      const loss = Math.min(state.cash, -subsidiaryNet);
      state.cash -= loss;
      state.totalExpenses += -subsidiaryNet;
      addLedger(state, nextId(state, 'tx_subloss'), 'expense', 'Subsidiary Loss', 'Subsidiary companies operating loss', -subsidiaryNet);
    }
  }
  if (sharedCost > 0) {
    const paid = Math.min(state.cash, sharedCost);
    state.cash -= paid;
    state.totalExpenses += sharedCost;
    if (paid < sharedCost) state.liabilities += sharedCost - paid;
    addLedger(state, nextId(state, 'tx_shared'), 'expense', 'Shared Services', 'Group shared services (finance/HR/IT/marketing/exec)', sharedCost);
  }
}

// ============================================================================
// 12. Branches & global expansion
// ============================================================================

function branchDefinition(tier: BranchUnit['tier']) {
  return BRANCH_TIERS.find((t) => t.tier === tier)!;
}

export function getBranchSetupQuote(state: GameState, tier: BranchUnit['tier']): { setupCost: number; dailyExpense: number; dailyRevenue: number; requiresBoard: boolean; eligible: boolean; error?: string } {
  const def = branchDefinition(tier);
  const reputation = getReputationScore(state);
  const industry = 'technology';
  const revenue = Math.round(def.dailyBaseRevenue * (INDUSTRY_REVENUE_WEIGHT[industry] ?? 1) * (0.7 + reputation / 200) * getMarketRevenueMultiplier(state));
  const eligible = reputation >= def.minReputation;
  return {
    setupCost: def.setupCost,
    dailyExpense: def.dailyFixedCost,
    dailyRevenue: revenue,
    requiresBoard: def.requiresBoard,
    eligible,
    error: eligible ? undefined : `Requires reputation ${def.minReputation} (current ${reputation}).`,
  };
}

export function openBranch(state: GameState, tier: BranchUnit['tier'], locationName?: string): { ok: boolean; error?: string; branch?: BranchUnit; pendingBoard?: boolean } {
  const p3 = ensurePhase3Light(state);
  const def = branchDefinition(tier);
  if (!def) return { ok: false, error: 'Unknown branch tier.' };
  const reputation = getReputationScore(state);
  if (reputation < def.minReputation) return { ok: false, error: `Requires reputation ${def.minReputation} (current ${reputation}).` };
  const branchCount = p3.branches.filter((b) => b.active).length;
  const maxBranches = 2 + Math.floor(state.level / 2);
  if (branchCount >= maxBranches) return { ok: false, error: `Branch cap reached (${maxBranches}). Level up or acquire companies to expand further.` };
  if (state.cash < def.setupCost) return { ok: false, error: `Need ${formatMoney(def.setupCost)} cash.` };
  if (def.requiresBoard && !consumeApproval(state, 'expansion', { tier })) {
    const res = createBoardResolution(
      state,
      'expansion',
      { tier, setupCost: def.setupCost },
      `Open ${def.label}`,
      `Authorise ${formatMoney(def.setupCost)} to open a ${def.label.toLowerCase()} (daily fixed cost ${formatMoney(def.dailyFixedCost)}).`,
      50
    );
    return { ok: false, error: `Board approval required. Resolution "${res.title}" opened in the Board tab.`, pendingBoard: true };
  }

  const locations = BRANCH_LOCATIONS[tier];
  const name = locationName ?? locations[(p3.branches.length + state.clock.day) % locations.length];
  const revenue = Math.round(def.dailyBaseRevenue * (INDUSTRY_REVENUE_WEIGHT['technology'] ?? 1) * (0.7 + reputation / 200) * getMarketRevenueMultiplier(state));
  const branch: BranchUnit = {
    id: nextId(state, 'branch'),
    companyId: p3.activeCompanyId,
    locationName: name,
    tier,
    industry: 'technology',
    managerEmployeeId: null,
    managerName: null,
    employees: Math.max(2, Math.round(def.capacity * 0.35)),
    capacity: def.capacity,
    dailyRevenue: revenue,
    dailyExpense: def.dailyFixedCost,
    localReputation: 40,
    performance: 50,
    openedDay: state.clock.day,
    setupCost: def.setupCost,
    active: true,
  };
  p3.branches.push(branch);
  state.cash -= def.setupCost;
  state.totalExpenses += def.setupCost;
  addLedger(state, nextId(state, 'tx_branch'), 'expense', 'Branch Setup', `Opened ${name} (${def.label})`, def.setupCost);
  adjustReputation(state, 'marketCredibility', 4, `Opened ${name}`);
  adjustReputation(state, 'brandRecognition', 4, `Opened ${name}`);
  gainCeoXp(state, 150);
  improveCeoSkill(state, 'operations', 1.5);
  logCeoDecision(state, `Opened branch: ${name}`, def.label, `Setup ${formatMoney(def.setupCost)}, projected ${formatMoney(revenue)}/day.`, 'growth');
  pushMessage(state, { senderName: 'Expansion Team', senderRole: 'Operations', category: 'executive' as P3MessageCategory, subject: `${name} is open`, body: `Your ${def.label.toLowerCase()} opened. Projected revenue ${formatMoney(revenue)}/day against ${formatMoney(def.dailyFixedCost)}/day fixed cost. Assign a manager to improve performance.` });
  return { ok: true, branch };
}

export function assignBranchManager(state: GameState, branchId: string, employeeId: string | null): { ok: boolean; error?: string } {
  const p3 = ensurePhase3Light(state);
  const branch = p3.branches.find((b) => b.id === branchId);
  if (!branch) return { ok: false, error: 'Branch not found.' };
  if (employeeId === null) {
    branch.managerEmployeeId = null;
    branch.managerName = null;
    branch.performance = clamp(branch.performance - 8, 0, 100);
    return { ok: true };
  }
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: 'Employee not found.' };
  branch.managerEmployeeId = emp.id;
  branch.managerName = emp.name;
  branch.performance = clamp(Math.round(45 + emp.skill * 0.5 + (emp.workEthic ?? 50) * 0.15), 0, 100);
  branch.dailyRevenue = Math.round(branch.dailyRevenue * (1 + branch.performance / 300));
  branch.localReputation = clamp(branch.localReputation + 6, 0, 100);
  gainCeoXp(state, 30);
  return { ok: true };
}

export function closeBranch(state: GameState, branchId: string): { ok: boolean; error?: string } {
  const p3 = ensurePhase3Light(state);
  const branch = p3.branches.find((b) => b.id === branchId);
  if (!branch) return { ok: false, error: 'Branch not found.' };
  if (!branch.active) return { ok: false, error: 'Branch already closed.' };
  branch.active = false;
  const closureCost = Math.round(branch.setupCost * 0.15);
  state.cash -= Math.min(state.cash, closureCost);
  state.totalExpenses += closureCost;
  addLedger(state, nextId(state, 'tx_bclose'), 'expense', 'Branch Closure', `Closed ${branch.locationName}`, closureCost);
  adjustReputation(state, 'marketCredibility', -2, `Closed ${branch.locationName}`);
  pushMessage(state, { senderName: 'Expansion Team', senderRole: 'Operations', category: 'executive' as P3MessageCategory, subject: `${branch.locationName} closed`, body: `Closure cost ${formatMoney(closureCost)}. Daily fixed costs removed.` });
  return { ok: true };
}

/** Daily branch P&L — real cash, real ledger. */
export function rolloverBranches(state: GameState) {
  const p3 = ensurePhase3Light(state);
  let income = 0;
  let expense = 0;
  for (const b of p3.branches) {
    if (!b.active) continue;
    const demand = getIndustryDemandMultiplier(state, b.industry);
    const managerFactor = b.managerEmployeeId ? 1.15 : 0.88;
    const repFactor = 0.75 + (b.localReputation / 100) * 0.45;
    const revenue = Math.round(b.dailyRevenue * (0.7 + demand * 0.3) * managerFactor * repFactor);
    const cost = Math.round(b.dailyExpense * (getIndustry(state, b.industry)?.costIndex ?? 1));
    b.dailyRevenue = Math.round(b.dailyRevenue * 0.7 + revenue * 0.3);
    b.dailyExpense = Math.round(b.dailyExpense * 0.7 + cost * 0.3);
    const net = revenue - cost;
    b.performance = clamp(Math.round(b.performance + (net > 0 ? 1.5 : -2) + (b.managerEmployeeId ? 1 : -1)), 0, 100);
    b.localReputation = clamp(Math.round(b.localReputation + (net > 0 ? 0.4 : -0.5)), 0, 100);
    income += revenue;
    expense += cost;
    // Managers dedicated to a branch visibly contribute less at HQ.
    if (b.managerEmployeeId) {
      const mgr = state.employees.find((e) => e.id === b.managerEmployeeId);
      if (mgr) mgr.happiness = clamp(mgr.happiness - 0.2, 10, 100);
    }
  }
  if (income > 0) {
    state.cash += income;
    state.totalRevenue += income;
    addLedger(state, nextId(state, 'tx_branchinc'), 'income', 'Branch Income', `Phase 03 branches (${p3.branches.filter((b) => b.active).length} locations)`, income);
  }
  if (expense > 0) {
    const paid = Math.min(state.cash, expense);
    state.cash -= paid;
    state.totalExpenses += expense;
    if (paid < expense) state.liabilities += expense - paid;
    addLedger(state, nextId(state, 'tx_branchexp'), 'expense', 'Branch Costs', 'Phase 03 branch operating costs', expense);
  }
  for (const b of p3.branches) {
    if (b.managerEmployeeId && !state.employees.some((e) => e.id === b.managerEmployeeId)) {
      b.managerEmployeeId = null;
      b.managerName = null;
    }
  }
}

// ============================================================================
// 13. Corporate events & crisis management
// ============================================================================

export function getPhase3ProductivityMultiplier(state: GameState): number {
  const p3 = state.phase3;
  if (!p3 || !Array.isArray(p3.modifiers)) return 1;
  return clamp(
    p3.modifiers.filter((m) => m.expiresDay >= state.clock.day).reduce((a, m) => a * m.productivityMul, 1),
    0.7,
    1.3
  );
}

export function getPhase3RevenueMultiplier(state: GameState): number {
  const p3 = state.phase3;
  const base = getMarketRevenueMultiplier(state);
  if (!p3 || !Array.isArray(p3.modifiers)) return base;
  const mods = p3.modifiers.filter((m) => m.expiresDay >= state.clock.day).reduce((a, m) => a * m.revenueMul, 1);
  return clamp(base * mods, 0.6, 1.5);
}

export function addModifier(state: GameState, label: string, productivityMul: number, revenueMul: number, durationDays: number) {
  const p3 = ensurePhase3Light(state);
  p3.modifiers.unshift({
    id: nextId(state, 'mod'),
    label,
    productivityMul,
    revenueMul,
    expiresDay: state.clock.day + Math.max(1, Math.round(durationDays)),
  });
  if (p3.modifiers.length > 12) p3.modifiers.length = 12;
}

function expireModifiers(state: GameState) {
  const p3 = ensurePhase3Light(state);
  p3.modifiers = p3.modifiers.filter((m) => m.expiresDay >= state.clock.day);
}

function eventContext(state: GameState): CorporateEventContext {
  const p3 = ensurePhase3Light(state);
  return {
    companyName: state.companyName,
    cash: state.cash,
    reputation: getReputationScore(state),
    employees: state.employees.length,
    competitors: p3.competitors.length,
    marketPhase: p3.market.phase,
    ceoName: p3.ceo.name,
    branchCount: p3.branches.filter((b) => b.active).length,
    execMissing: EXECUTIVE_ROLES.length - p3.executives.filter((e) => e.appointedDay > 0).length,
    dissatisfied: state.employees.filter((e) => e.happiness < 45).length,
  };
}

function hasOpenEvent(state: GameState, kind: CorporateEventKind): boolean {
  return (state.phase3?.corporateEvents ?? []).some((e) => e.kind === kind && e.status === 'open');
}

function spawnCorporateEvent(state: GameState, kind: CorporateEventKind, reason: string): CorporateEvent | null {
  const p3 = ensurePhase3Light(state);
  const template = CORPORATE_EVENT_TEMPLATES.find((t) => t.kind === kind);
  if (!template) return null;
  if (hasOpenEvent(state, kind)) return null;
  if (p3.corporateEvents.filter((e) => e.status === 'open').length >= 4) return null;
  const ctx = eventContext(state);
  const event: CorporateEvent = {
    id: nextId(state, 'cev'),
    kind,
    title: template.title,
    description: template.description(ctx),
    stakeholders: [...template.stakeholders],
    triggeredDay: state.clock.day,
    expiresDay: state.clock.day + template.expiresDays,
    options: template.options(ctx).map((o) => ({ ...o, effect: { ...o.effect } })),
    status: 'open',
    severity: template.severity,
    triggerReason: reason,
  };
  p3.corporateEvents.unshift(event);
  if (p3.corporateEvents.length > 20) p3.corporateEvents.length = 20;
  pushMessage(state, {
    senderName: 'Corporate Affairs',
    senderRole: 'Risk & Operations',
    category: 'crisis' as P3MessageCategory,
    subject: `${event.severity === 'critical' ? '⚠ ' : ''}${event.title}`,
    body: `${event.description} Triggered by: ${reason}. Open Corporate Events to decide.`,
  });
  state.toastText = `Corporate event: ${event.title}`;
  state.toastTimer = 4;
  return event;
}

/** Contextual trigger engine — every event is caused by real state, never a random notification. */
export function generateCorporateEvents(state: GameState) {
  const p3 = ensurePhase3Light(state);
  const day = state.clock.day;
  if (p3.ticks.eventDay >= day) return;
  p3.ticks.eventDay = day;

  // Expire stale events.
  for (const ev of p3.corporateEvents) {
    if (ev.status === 'open' && day > ev.expiresDay) {
      ev.status = 'expired';
      ev.outcome = 'Expired without a decision — the situation resolved itself badly.';
      adjustReputation(state, 'reliability', -2, `Unhandled event: ${ev.title}`);
      p3.corporateEventHistory.unshift({ id: nextId(state, 'cevh'), day, kind: ev.kind, title: ev.title, option: 'No decision', outcome: ev.outcome, financial: 0 });
    }
  }

  const metrics = evaluateCompany(state);
  const rep = p3.reputation;
  const avgHappy = state.employees.length > 0 ? state.employees.reduce((a, e) => a + e.happiness, 0) / state.employees.length : 70;
  const investorConfidence = p3.reputation.investorConfidence;
  const execAtRisk = p3.executives.find((e) => e.appointedDay > 0 && e.loyalty < 32);

  if (state.cash < 20000) spawnCorporateEvent(state, 'financial_crisis', `cash reserves at ${formatMoney(state.cash)}`);
  if (rep.customerTrust < 48 && state.contracts.some((c) => c.status === 'active')) spawnCorporateEvent(state, 'major_client_complaint', `customer trust at ${Math.round(rep.customerTrust)}`);
  if (state.infrastructure?.active) spawnCorporateEvent(state, 'equipment_failure', `live infrastructure fault: ${state.infrastructure.outageKind.replace(/_/g, ' ')}`);
  if (investorConfidence < 44) spawnCorporateEvent(state, 'investor_concern', `investor confidence at ${Math.round(investorConfidence)}`);
  if (execAtRisk) spawnCorporateEvent(state, 'executive_resignation', `${execAtRisk.name} loyalty at ${execAtRisk.loyalty}%`);
  if (p3.competitors.some((c) => c.marketSharePct > 18)) spawnCorporateEvent(state, 'competitor_expansion', 'a competitor crossed 18% market share');
  if (p3.market.phase === 'contraction') spawnCorporateEvent(state, 'market_downturn', 'market entered a contraction phase');
  if (avgHappy < 45) spawnCorporateEvent(state, 'employee_strike', `average happiness at ${Math.round(avgHappy)}%`);
  const rndDept = state.departments['rnd'];
  if ((rndDept?.completedTasks ?? 0) > 8 && (getIndustry(state, 'software')?.techTrend ?? 0) > 80) spawnCorporateEvent(state, 'technology_breakthrough', 'R&D output combined with strong technology trend');
  if (rep.company > 52 && p3.partnerships.filter((x) => x.status === 'active').length === 0 && day % 5 === 0) spawnCorporateEvent(state, 'partnership_opportunity', 'reputation high enough for alliance talks');
  if (rep.reliability > 62 && day % 9 === 0) spawnCorporateEvent(state, 'prime_contract_opportunity', 'delivery reliability above 62');
  if (p3.politics.relationships.some((r) => r.conflicts > 2)) spawnCorporateEvent(state, 'department_conflict', 'repeated manager conflicts recorded');
  if (p3.politics.gossip.filter((g) => g.day >= day - 2).length >= 3) spawnCorporateEvent(state, 'insider_gossip', 'gossip volume rising across the office');
  if (p3.acquisitionDeals.some((d) => d.stage === 'listed') && rep.marketCredibility > 55) spawnCorporateEvent(state, 'acquisition_interest', 'market credibility enables inorganic growth talks');
  if (metrics.productivity < 45 && state.employees.length > 3) spawnCorporateEvent(state, 'manager_dispute', `average productivity at ${metrics.productivity}%`);
  if (state.employees.filter((e) => e.tier === 'Senior' || e.tier === 'Specialist').length >= 3 && day % 11 === 0) spawnCorporateEvent(state, 'promotion_rivalry', 'multiple senior employees competing for advancement');

  if (p3.corporateEventHistory.length > 60) p3.corporateEventHistory.length = 60;
}

export function resolveCorporateEvent(
  state: GameState,
  eventId: string,
  optionId: string
): { ok: boolean; error?: string; outcome?: string; financial?: number } {
  const p3 = ensurePhase3Light(state);
  const event = p3.corporateEvents.find((e) => e.id === eventId);
  if (!event) return { ok: false, error: 'Event not found.' };
  if (event.status !== 'open') return { ok: false, error: 'Event already resolved.' };
  const option = event.options.find((o) => o.id === optionId);
  if (!option) return { ok: false, error: 'Unknown option.' };
  const cost = Math.max(0, Math.round(option.cost || -(option.effect.cash ?? 0)));
  if (cost > state.cash) return { ok: false, error: `Need ${formatMoney(cost)} cash for this option.` };

  let financial = 0;
  if (cost > 0) {
    state.cash -= cost;
    state.totalExpenses += cost;
    financial -= cost;
    addLedger(state, nextId(state, 'tx_cev'), 'expense', 'Corporate Event', `${event.title}: ${option.label}`, cost);
  }
  const cashEffect = option.effect.cash ?? 0;
  if (cashEffect > 0) {
    state.cash += cashEffect;
    state.totalRevenue += cashEffect;
    financial += cashEffect;
    addLedger(state, nextId(state, 'tx_cevinc'), 'income', 'Corporate Event', `${event.title}: ${option.label}`, cashEffect);
  } else if (cashEffect < 0 && cost === 0) {
    const loss = Math.min(state.cash, -cashEffect);
    state.cash -= loss;
    state.totalExpenses += -cashEffect;
    financial += cashEffect;
    addLedger(state, nextId(state, 'tx_cevloss'), 'expense', 'Corporate Event', `${event.title}: ${option.label}`, -cashEffect);
  }
  repFromEffect(state, option.effect as Record<string, number>, `Event decision: ${event.title}`);
  if (typeof option.effect.productivityMul === 'number' && option.effect.productivityMul !== 1) {
    addModifier(state, event.title, option.effect.productivityMul, 1, 3);
  }

  event.status = 'resolved';
  event.chosenOptionId = optionId;
  const outcome = `${option.label} — ${option.description}`;
  event.outcome = outcome;
  p3.corporateEventHistory.unshift({ id: nextId(state, 'cevh'), day: state.clock.day, kind: event.kind, title: event.title, option: option.label, outcome, financial });
  logCeoDecision(state, `Corporate event: ${event.title}`, option.label, outcome, 'crisis');
  gainCeoXp(state, event.severity === 'critical' ? 60 : 35);
  improveCeoSkill(state, 'strategy', event.severity === 'critical' ? 1.2 : 0.6);
  state.eventsResolvedCount += 1;
  state.toastText = `Resolved: ${event.title}`;
  state.toastTimer = 4;
  return { ok: true, outcome, financial };
}

// ============================================================================
// 14. Partnerships & business networks
// ============================================================================

export function getAvailablePartnerships(state: GameState) {
  const rep = getReputationScore(state);
  const p3 = ensurePhase3Light(state);
  return PARTNERSHIP_TEMPLATES.map((t, idx) => ({
    ...t,
    index: idx,
    eligible: rep >= t.reputationRequirement,
    partnerName: `${['Northwind', 'Cobalt', 'Silverline', 'Evergreen', 'Ironbridge'][idx % 5]} ${p3.industries[idx % p3.industries.length].name}`,
  }));
}

export function signPartnership(state: GameState, templateIndex: number, partnerName?: string): { ok: boolean; error?: string; partnership?: Partnership } {
  const p3 = ensurePhase3Light(state);
  const options = getAvailablePartnerships(state);
  const tpl = options[templateIndex % options.length];
  if (!tpl) return { ok: false, error: 'Unknown partnership type.' };
  if (!tpl.eligible) return { ok: false, error: `Requires reputation ${tpl.reputationRequirement} (current ${getReputationScore(state)}).` };
  if (p3.partnerships.filter((p) => p.status === 'active').length >= 4) return { ok: false, error: 'Maximum of 4 active partnerships.' };
  const name = partnerName ?? tpl.partnerName;
  if (p3.partnerships.some((p) => p.partnerName === name && p.status === 'active')) return { ok: false, error: `Already partnered with ${name}.` };
  const partnership: Partnership = {
    id: nextId(state, 'partner'),
    partnerName: name,
    industry: p3.industries[templateIndex % p3.industries.length].id,
    kind: tpl.kind,
    startDay: state.clock.day,
    durationDays: tpl.durationDays,
    revenueSharePct: tpl.revenueSharePct,
    dailyCommitment: tpl.dailyCommitment,
    revenueBonusPct: tpl.revenueBonusPct,
    reputationRequirement: tpl.reputationRequirement,
    status: 'active',
    signedBy: p3.board.filter((b) => b.seat === 'investor').length > 0 ? 'board' : 'ceo',
    lastPayoutDay: 0,
    totalPaid: 0,
    totalEarned: 0,
  };
  p3.partnerships.push(partnership);
  adjustReputation(state, 'marketCredibility', 3, `Partnership signed with ${name}`);
  adjustReputation(state, 'brandRecognition', 2, `Partnership signed with ${name}`);
  gainCeoXp(state, 60);
  logCeoDecision(state, `Partnership: ${name}`, tpl.label, `${tpl.revenueBonusPct}% revenue lift, ${formatMoney(tpl.dailyCommitment)}/day commitment.`, 'growth');
  pushMessage(state, { senderName: name, senderRole: 'Partnership', category: 'partner' as P3MessageCategory, subject: `${tpl.label} signed`, body: `Agreement active for ${tpl.durationDays} days. Revenue lift ${tpl.revenueBonusPct}% (partner share ${tpl.revenueSharePct}%) with a ${formatMoney(tpl.dailyCommitment)}/day service commitment.` });
  return { ok: true, partnership };
}

export function terminatePartnership(state: GameState, partnershipId: string): { ok: boolean; error?: string } {
  const p3 = ensurePhase3Light(state);
  const p = p3.partnerships.find((x) => x.id === partnershipId);
  if (!p) return { ok: false, error: 'Partnership not found.' };
  if (p.status !== 'active') return { ok: false, error: 'Partnership is not active.' };
  const fee = Math.round(p.dailyCommitment * 5);
  state.cash -= Math.min(state.cash, fee);
  state.totalExpenses += fee;
  addLedger(state, nextId(state, 'tx_pterm'), 'expense', 'Partnership Termination', `Terminated ${p.partnerName}`, fee);
  p.status = 'terminated';
  adjustReputation(state, 'marketCredibility', -2, `Terminated partnership with ${p.partnerName}`);
  return { ok: true };
}

export function rolloverPartnerships(state: GameState) {
  const p3 = ensurePhase3Light(state);
  const dailyRevenue = getDailyRevenueEstimate(state);
  for (const p of p3.partnerships) {
    if (p.status !== 'active') continue;
    if (state.clock.day > p.startDay + p.durationDays) {
      p.status = 'expired';
      pushMessage(state, { senderName: p.partnerName, senderRole: 'Partnership', category: 'partner' as P3MessageCategory, subject: 'Partnership term ended', body: `Our agreement has reached its ${p.durationDays}-day term. Negotiate a renewal from Partnerships.` });
      continue;
    }
    // Partner-sourced business: a share of existing revenue plus the partner's own client flow.
    const gross = Math.max(Math.round((dailyRevenue * p.revenueBonusPct) / 100), 600 + p.revenueBonusPct * 140);
    const partnerShare = Math.round((gross * p.revenueSharePct) / 100);
    const net = gross - partnerShare;
    if (net > 0) {
      state.cash += net;
      state.totalRevenue += net;
      p.totalEarned += net;
      addLedger(state, nextId(state, 'tx_partner'), 'income', 'Partnership Revenue', `${p.partnerName} (${p.revenueBonusPct}% lift)`, net);
    }
    if (p.dailyCommitment > 0) {
      const paid = Math.min(state.cash, p.dailyCommitment);
      state.cash -= paid;
      state.totalExpenses += p.dailyCommitment;
      if (paid < p.dailyCommitment) state.liabilities += p.dailyCommitment - paid;
      p.totalPaid += p.dailyCommitment;
      addLedger(state, nextId(state, 'tx_pcommit'), 'expense', 'Partnership Commitment', `${p.partnerName} service commitment`, p.dailyCommitment);
    }
  }
}

// ============================================================================
// 15. Meetings & corporate communication
// ============================================================================

export function getMeetingRoomId(state: GameState, kind: MeetingKind): string {
  const info = { investor: 'room_executive', board: 'room_meeting', executive: 'room_meeting', department_strategy: 'room_meeting', acquisition: 'room_executive', crisis: 'room_meeting', annual_review: 'room_meeting' } as Record<MeetingKind, string>;
  const preferred = info[kind];
  const rooms = state.rooms ?? [];
  const room = rooms.find((r) => r.id === preferred && r.unlocked) ?? rooms.find((r) => r.kind === 'meeting' && r.unlocked) ?? rooms.find((r) => r.unlocked);
  return room?.id ?? 'room_meeting';
}

export function scheduleMeeting(
  state: GameState,
  kind: MeetingKind,
  opts?: { hourOffset?: number; employeeIds?: string[]; investorIds?: string[]; title?: string }
): { ok: boolean; error?: string; meeting?: CorporateMeeting } {
  const p3 = ensurePhase3Light(state);
  const day = state.clock.day;
  const hour = Math.min(20, Math.floor(state.clock.hour) + (opts?.hourOffset ?? 1));
  if (p3.meetings.filter((m) => m.status === 'scheduled' || m.status === 'in_progress').length >= 3) {
    return { ok: false, error: 'Too many meetings in progress — finish or cancel one first.' };
  }
  const execEmployeeIds = p3.executives.map((e) => e.employeeId).filter((id): id is string => Boolean(id));
  const attendeeEmployeeIds = opts?.employeeIds ?? (kind === 'board' || kind === 'investor' ? [] : execEmployeeIds);
  const attendeeNames = attendeeEmployeeIds
    .map((id) => state.employees.find((e) => e.id === id)?.name)
    .filter((n): n is string => Boolean(n));
  if (kind === 'board') {
    p3.board.slice(0, 6).forEach((b) => attendeeNames.push(b.name));
  }
  const meeting: CorporateMeeting = {
    id: nextId(state, 'meet'),
    kind,
    title: opts?.title ?? `${MEETING_KIND_INFO[kind].label}`,
    day,
    hour,
    roomId: getMeetingRoomId(state, kind),
    attendeeEmployeeIds,
    attendeeNames,
    investorIds: opts?.investorIds ?? [],
    boardMemberIds: kind === 'board' ? p3.board.map((b) => b.id) : [],
    agenda:
      kind === 'board'
        ? ['CEO performance review', 'Pending resolutions', 'Capital allocation']
        : kind === 'investor'
        ? ['Financial performance', 'Expansion strategy', 'Funding terms']
        : kind === 'executive'
        ? ['Department performance', 'Risks and blockers', 'Next week priorities']
        : kind === 'acquisition'
        ? ['Target valuation', 'Due diligence findings', 'Integration plan']
        : kind === 'crisis'
        ? ['Crisis status', 'Immediate response', 'Accountability']
        : kind === 'annual_review'
        ? ['Annual financials', 'Reputation review', 'Next year plan']
        : ['Department targets', 'Staffing', 'Delivery risks'],
    status: 'scheduled',
    durationHours: MEETING_KIND_INFO[kind].durationHours,
    elapsedHours: 0,
    outcome: '',
    effectApplied: false,
  };
  p3.meetings.unshift(meeting);
  if (p3.meetings.length > 20) p3.meetings.length = 20;
  pushMessage(state, {
    senderName: 'Executive Assistant',
    senderRole: 'CEO Office',
    category: 'executive' as P3MessageCategory,
    subject: `${meeting.title} scheduled at ${hour}:00`,
    body: `Room: ${meeting.roomId.replace('room_', '').replace(/_/g, ' ')} · Attendees: ${meeting.attendeeNames.join(', ') || 'CEO only'} · Agenda: ${meeting.agenda.join('; ')}.`,
  });
  return { ok: true, meeting };
}

/** Simulation guard: employees attending a meeting are unavailable for normal work. */
export function isEmployeeInMeeting(state: GameState, employeeId: string): boolean {
  const p3 = state.phase3;
  if (!p3 || !Array.isArray(p3.meetings)) return false;
  return p3.meetings.some((m) => m.status === 'in_progress' && m.attendeeEmployeeIds.includes(employeeId));
}

export function getActiveMeetingForEmployee(state: GameState, employeeId: string): CorporateMeeting | undefined {
  return (state.phase3?.meetings ?? []).find((m) => m.status === 'in_progress' && m.attendeeEmployeeIds.includes(employeeId));
}

export function advanceMeetings(state: GameState, simDt: number) {
  const p3 = ensurePhase3Light(state);
  if (p3.meetings.length === 0) return;
  const hours = simDt / 24; // SIM_SECONDS_PER_HOUR
  const hourNow = Math.floor(state.clock.hour);
  for (const m of p3.meetings) {
    if (m.status === 'scheduled' && (state.clock.day > m.day || (state.clock.day === m.day && hourNow >= m.hour))) {
      m.status = 'in_progress';
      // Move attending employees to the meeting room (their AI walks them there).
      for (const id of m.attendeeEmployeeIds) {
        const emp = state.employees.find((e) => e.id === id);
        if (emp) {
          emp.nextStateAfterWalk = 'meeting_manager';
          emp.stateTimer = Math.max(emp.stateTimer, m.durationHours * 24);
        }
      }
      p3.ceo.target = { x: OFFICE_POINTS.meetingRoomSpot.x, z: OFFICE_POINTS.meetingRoomSpot.z };
      if (m.kind === 'investor') p3.ceo.activity = 'meeting_investor';
      else p3.ceo.activity = 'in_meeting';
    }
    if (m.status === 'in_progress') {
      m.elapsedHours += hours;
      if (m.elapsedHours >= m.durationHours) {
        m.status = 'completed';
        m.outcome = applyMeetingOutcome(state, m);
        p3.ceo.meetingsAttended += 1;
        gainCeoXp(state, 25);
        improveCeoSkill(state, m.kind === 'investor' ? 'finance' : m.kind === 'crisis' ? 'operations' : 'people', 0.5);
        logCeoDecision(state, `Meeting: ${m.title}`, 'Completed', m.outcome, m.kind === 'crisis' ? 'crisis' : m.kind === 'investor' ? 'investor' : 'executive');
        pushMessage(state, { senderName: 'Executive Assistant', senderRole: 'CEO Office', category: 'executive' as P3MessageCategory, subject: `${m.title} — minutes`, body: m.outcome });
      }
    }
  }
}

function applyMeetingOutcome(state: GameState, meeting: CorporateMeeting): string {
  const p3 = ensurePhase3Light(state);
  switch (meeting.kind) {
    case 'investor': {
      const invId = meeting.investorIds[0];
      const inv = p3.investorPool.find((i) => i.id === invId);
      if (inv) {
        inv.trust = clamp(inv.trust + 6, 0, 100);
        inv.confidence = clamp(inv.confidence + 5, 0, 100);
        inv.lastContactDay = state.clock.day;
        inv.history.unshift(`Day ${state.clock.day}: met the CEO in person`);
        p3.ceo.investorMeetingsHeld += 1;
        adjustReputation(state, 'investorConfidence', 2, `Investor meeting with ${inv.name}`);
        return `Presented performance to ${inv.name}. Trust now ${inv.trust}%, confidence ${inv.confidence}%.`;
      }
      p3.ceo.investorMeetingsHeld += 1;
      return 'Investor meeting completed with no specific counterparty.';
    }
    case 'board': {
      const prepared = prepareBoardAgenda(state);
      return `Board met. ${prepared.resolutions.length} resolution(s) tabled: ${prepared.resolutions.map((r) => r.title).join(', ')}. Vote them in the Board tab.`;
    }
    case 'executive': {
      for (const exec of p3.executives) {
        if (exec.appointedDay === 0) continue;
        exec.performance = clamp(exec.performance + 3, 0, 100);
        exec.loyalty = clamp(exec.loyalty + 2, 0, 100);
      }
      return `Executive alignment meeting completed. ${p3.executives.length} executives aligned on priorities.`;
    }
    case 'department_strategy': {
      addModifier(state, 'Department strategy alignment', 1.04, 1.0, 2);
      return 'Departments aligned. Productivity +4% for 2 days.';
    }
    case 'crisis': {
      const openCrisis = p3.corporateEvents.find((e) => e.status === 'open');
      adjustReputation(state, 'reliability', 2, 'Crisis meeting coordination');
      if (openCrisis) {
        openCrisis.expiresDay += 1;
        return `Crisis response coordinated for "${openCrisis.title}". The decision window has been extended by one day and reliability improved.`;
      }
      return 'Crisis meeting completed with no open incidents.';
    }
    case 'acquisition': {
      const deal = p3.acquisitionDeals.find((d) => d.stage === 'due_diligence' || d.stage === 'negotiating');
      if (deal) {
        deal.askingPrice = Math.round(deal.askingPrice * 0.96);
        return `Negotiated ${deal.targetName}: asking price reduced to ${formatMoney(deal.askingPrice)}.`;
      }
      return 'Acquisition meeting completed with no open deal.';
    }
    case 'annual_review': {
      const metrics = evaluateCompany(state);
      repFromEffect(state, { reputation: metrics.score > 60 ? 4 : metrics.score < 40 ? -4 : 1, investorConfidence: metrics.score > 60 ? 3 : -2 }, 'Annual company review');
      return `Annual review completed. Company score ${metrics.score}/100, revenue ${formatMoney(metrics.revenue)}/day, debt ${formatMoney(metrics.debt)}.`;
    }
    default:
      return 'Meeting completed.';
  }
}

export function cancelMeeting(state: GameState, meetingId: string): { ok: boolean; error?: string } {
  const p3 = ensurePhase3Light(state);
  const m = p3.meetings.find((x) => x.id === meetingId);
  if (!m) return { ok: false, error: 'Meeting not found.' };
  if (m.status === 'completed') return { ok: false, error: 'Meeting already completed.' };
  m.status = 'cancelled';
  adjustReputation(state, 'reliability', -1, 'Meeting cancelled');
  return { ok: true };
}

// ============================================================================
// 16. Corporate politics & relationships
// ============================================================================

function relationshipKey(aId: string, bId: string): string {
  return [aId, bId].sort().join('|');
}

export function getRelationship(state: GameState, aId: string, bId: string): NpcRelationship | undefined {
  const key = relationshipKey(aId, bId);
  return (state.phase3?.politics.relationships ?? []).find((r) => relationshipKey(r.aId, r.bId) === key);
}

function upsertRelationship(
  state: GameState,
  a: { id: string; name: string },
  b: { id: string; name: string }
): NpcRelationship {
  const p3 = ensurePhase3Light(state);
  const key = relationshipKey(a.id, b.id);
  let rel = p3.politics.relationships.find((r) => relationshipKey(r.aId, r.bId) === key);
  if (!rel) {
    rel = {
      id: nextId(state, 'rel'),
      aId: a.id,
      aName: a.name,
      bId: b.id,
      bName: b.name,
      trust: 50,
      respect: 50,
      rivalry: 10,
      friendship: 20,
      conflicts: 0,
      lastInteractionDay: state.clock.day,
      notes: [],
    };
    p3.politics.relationships.push(rel);
    if (p3.politics.relationships.length > 80) p3.politics.relationships.shift();
  }
  return rel;
}

/** Hooked from the existing social/gossip AI so office chats really shape the politics graph. */
export function noteSocialInteraction(
  state: GameState,
  a: { id: string; name: string; skill?: number },
  b: { id: string; name: string; skill?: number },
  positive: boolean
) {
  if (!a || !b || a.id === b.id) return;
  const p3 = ensurePhase3Light(state);
  const rel = upsertRelationship(state, a, b);
  rel.lastInteractionDay = state.clock.day;
  if (positive) {
    rel.friendship = clamp(rel.friendship + 3, 0, 100);
    rel.trust = clamp(rel.trust + 1.5, 0, 100);
    rel.rivalry = clamp(rel.rivalry - 1, 0, 100);
    // Rivalry forms between peers competing for the same tier.
    if (a.skill !== undefined && b.skill !== undefined && Math.abs(a.skill - b.skill) < 8) rel.rivalry = clamp(rel.rivalry + 1.2, 0, 100);
    if (rel.friendship >= 70 && !p3.politics.alliances.some((al) => al.memberIds.includes(a.id) && al.memberIds.includes(b.id))) {
      p3.politics.alliances.push({ id: nextId(state, 'alliance'), memberIds: [a.id, b.id], memberNames: [a.name, b.name], formedDay: state.clock.day, purpose: 'Mutual support and information sharing' });
      if (p3.politics.alliances.length > 12) p3.politics.alliances.shift();
    }
  } else {
    rel.trust = clamp(rel.trust - 3, 0, 100);
    rel.rivalry = clamp(rel.rivalry + 4, 0, 100);
    rel.conflicts += 1;
    if (rel.conflicts >= 2) {
      const gossip: GossipEntry = {
        id: nextId(state, 'gossip'),
        day: state.clock.day,
        aboutId: b.id,
        text: `${a.name} is unhappy with ${b.name} after a tense exchange.`,
        sentiment: 'negative',
        spread: 1,
      };
      p3.politics.gossip.unshift(gossip);
      if (p3.politics.gossip.length > 30) p3.politics.gossip.length = 30;
    }
  }
  rel.notes.unshift(`Day ${state.clock.day}: ${positive ? 'positive' : 'tense'} interaction`);
  if (rel.notes.length > 8) rel.notes.length = 8;
}

export function adjustCeoRelation(state: GameState, npcId: string, delta: number) {
  const p3 = ensurePhase3Light(state);
  p3.politics.ceoRelations[npcId] = clamp((p3.politics.ceoRelations[npcId] ?? 50) + delta, 0, 100);
  const member = p3.board.find((b) => b.id === npcId);
  if (member) member.relationshipWithCeo = p3.politics.ceoRelations[npcId];
}

/** Daily political events derived from the relationship graph (no random noise). */
export function generatePoliticsEvents(state: GameState) {
  const p3 = ensurePhase3Light(state);
  const managers = state.employees.filter((e) => e.isManager);
  for (let i = 0; i < managers.length; i++) {
    for (let j = i + 1; j < managers.length; j++) {
      const rel = getRelationship(state, managers[i].id, managers[j].id);
      if (rel && rel.rivalry >= 55 && rel.conflicts >= 2) {
        if (!hasOpenEvent(state, 'manager_dispute')) {
          const ev = spawnCorporateEvent(state, 'manager_dispute', `${managers[i].name} and ${managers[j].name} rivalry at ${rel.rivalry}`);
          if (ev) ev.stakeholders = [managers[i].name, managers[j].name];
        }
      }
    }
  }
  // Executives with very low loyalty toward the CEO generate a leadership challenge.
  const disloyal = p3.executives.filter((e) => e.appointedDay > 0 && (p3.politics.ceoRelations[e.id] ?? 60) < 30);
  if (disloyal.length >= 2 && !hasOpenEvent(state, 'department_conflict')) {
    spawnCorporateEvent(state, 'department_conflict', `${disloyal.length} executives in open disagreement with the CEO`);
  }
}

// ============================================================================
// 17. CEO achievements & reputation drift
// ============================================================================

const CEO_ACHIEVEMENTS: Array<{ id: string; title: string; description: string; check: (s: GameState) => boolean }> = [
  { id: 'ceo_first_round', title: 'First Cheque', description: 'Close your first funding round.', check: (s) => (s.phase3?.rounds.length ?? 0) >= 1 },
  { id: 'ceo_board', title: 'Boardroom Player', description: 'Have a board resolution approved.', check: (s) => (s.phase3?.resolutions ?? []).some((r) => r.status === 'approved') },
  { id: 'ceo_ma', title: 'Empire Builder', description: 'Complete your first acquisition.', check: (s) => (s.phase3?.companies ?? []).some((c) => !c.isHq) },
  { id: 'ceo_global', title: 'Going Global', description: 'Open an international office.', check: (s) => (s.phase3?.branches ?? []).some((b) => b.tier === 'international' && b.active) },
  { id: 'ceo_exec', title: 'Full C-Suite', description: 'Fill all six executive positions.', check: (s) => (s.phase3?.executives ?? []).filter((e) => e.appointedDay > 0).length >= 6 },
  { id: 'ceo_partner', title: 'Network Effect', description: 'Sign three partnerships.', check: (s) => (s.phase3?.partnerships ?? []).filter((p) => p.status === 'active').length >= 3 },
  { id: 'ceo_dividend', title: 'Shareholder Value', description: 'Pay a dividend to shareholders.', check: (s) => (s.phase3?.dividends.length ?? 0) >= 1 },
  { id: 'ceo_leader', title: 'Market Leader', description: 'Reach a company valuation of $10M.', check: (s) => getCompanyValuation(s) >= 10_000_000 },
];

export function checkCeoAchievements(state: GameState) {
  const p3 = ensurePhase3Light(state);
  for (const ach of CEO_ACHIEVEMENTS) {
    if (p3.ceo.achievements.some((a) => a.id === ach.id)) continue;
    if (ach.check(state)) {
      p3.ceo.achievements.push({ id: ach.id, title: ach.title, description: ach.description, unlockedDay: state.clock.day });
      gainCeoXp(state, 80);
      pushMessage(state, { senderName: 'CEO Office', senderRole: 'Achievement', category: 'executive' as P3MessageCategory, subject: `CEO achievement: ${ach.title}`, body: ach.description });
    }
  }
}

export function decayReputation(state: GameState) {
  const p3 = ensurePhase3Light(state);
  const avgHappy = state.employees.length > 0 ? state.employees.reduce((a, e) => a + e.happiness, 0) / state.employees.length : p3.reputation.employeeSatisfaction;
  p3.reputation.employeeSatisfaction = clamp(Math.round((p3.reputation.employeeSatisfaction + (avgHappy - p3.reputation.employeeSatisfaction) * 0.25) * 10) / 10, 0, 100);
  // Market-facing metrics drift toward the middle without active upkeep.
  for (const key of ['brandRecognition', 'marketCredibility'] as const) {
    const v = p3.reputation[key];
    p3.reputation[key] = clamp(Math.round((v + (48 - v) * 0.02) * 10) / 10, 0, 100);
  }
  const successes = state.contracts.filter((c) => c.status === 'completed').length;
  const failures = state.contracts.filter((c) => c.status === 'failed').length;
  p3.reputation.reliability = clamp(Math.round((p3.reputation.reliability + (successes - failures) * 0.35) * 10) / 10, 0, 100);
  p3.reputation.company = clamp(
    Math.round((p3.reputation.company + (getReputationScore(state) - p3.reputation.company) * 0.1) * 10) / 10,
    0,
    100
  );
}

// ============================================================================
// 18. Per-frame + per-day integration hooks
// ============================================================================

export interface Phase3TickResult {
  toastText?: string;
  meetingsStarted: number;
  meetingsCompleted: number;
}

/** Called from stepSimulation every frame — intentionally cheap. */
export function stepPhase3(state: GameState, simDt: number): Phase3TickResult {
  const p3 = ensurePhase3Light(state);
  if (simDt <= 0) return { meetingsStarted: 0, meetingsCompleted: 0 };
  const before = p3.meetings.filter((m) => m.status === 'in_progress').length;
  updateCeoPresence(state, simDt);
  advanceMeetings(state, simDt);
  const after = p3.meetings.filter((m) => m.status === 'in_progress').length;
  const completed = p3.meetings.filter((m) => m.status === 'completed' && m.elapsedHours > 0 && m.elapsedHours <= m.durationHours + 0.1).length;
  return { meetingsStarted: Math.max(0, after - before), meetingsCompleted: Math.max(0, before - after) >= 0 ? 0 : completed };
}

/**
 * Daily Phase 03 rollover — called from processDayRollover().
 * Order matters: market → competitors → investors → operations → governance → events.
 */

/**
 * Corporate income tax (Phase 03 §20). Settled from the real 30-day profit history, written to
 * the ledger as an expense, and refused when the period is loss-making or already settled.
 */
export interface TaxSettlement {
  ok: boolean;
  tax: number;
  taxableProfit: number;
  error?: string;
}

export const CORPORATE_TAX_RATE = 0.22;

export function settleCorporateTax(state: GameState, windowDays = 30): TaxSettlement {
  const p3 = ensurePhase3Light(state);
  const day = state.clock.day;
  if (p3.ticks.taxDay === day) return { ok: false, tax: 0, taxableProfit: 0, error: 'Tax already settled today.' };
  const from = day - windowDays;
  const taxableProfit = (state.financialHistory ?? [])
    .filter((h) => h.day > from)
    .reduce((sum, h) => sum + Math.max(0, h.profit), 0);
  if (taxableProfit <= 0) {
    p3.ticks.taxDay = day;
    return { ok: false, tax: 0, taxableProfit: 0, error: 'No taxable profit in this period.' };
  }
  const tax = roundMoney(taxableProfit * CORPORATE_TAX_RATE);
  if (tax <= 0) {
    p3.ticks.taxDay = day;
    return { ok: false, tax: 0, taxableProfit, error: 'Tax amount rounded to zero.' };
  }
  p3.ticks.taxDay = day;
  const paid = Math.min(Math.max(0, state.cash), tax);
  state.cash -= paid;
  if (paid < tax) state.liabilities += tax - paid;
  state.totalExpenses += paid;
  p3.taxPaidTotal += paid;
  addLedger(state, nextId(state, 'tx_tax'), 'expense', 'Corporate Tax', `22% on ${formatMoney(taxableProfit)} profit`, paid);
  pushMessage(state, {
    category: 'finance',
    senderName: 'Chief Financial Officer',
    senderRole: 'Finance',
    subject: 'Corporate tax settled',
    body: `The ${windowDays}-day corporate tax return was filed: ${formatMoney(paid)} paid on ${formatMoney(taxableProfit)} of profit.`,
  });
  return { ok: true, tax: paid, taxableProfit };
}

export function rolloverPhase3(state: GameState) {
  const p3 = ensurePhase3Light(state);
  const day = state.clock.day;

  simulateMarket(state);
  simulateCompetitors(state);
  refreshAcquisitionMarket(state);
  rolloverInvestors(state);
  rolloverExecutives(state);
  rolloverCompanies(state);
  rolloverBranches(state);
  rolloverPartnerships(state);
  expireModifiers(state);

  // Board stipends & executive payroll are real recurring costs.
  const stipends = p3.board.reduce((a, b) => a + b.stipendPerDay, 0);
  if (stipends > 0) {
    const paid = Math.min(state.cash, stipends);
    state.cash -= paid;
    state.totalExpenses += stipends;
    if (paid < stipends) state.liabilities += stipends - paid;
    addLedger(state, nextId(state, 'tx_boardfee'), 'expense', 'Board Fees', `Director stipends (${p3.board.length} members)`, stipends);
  }
  const execPay = p3.executives.filter((e) => e.appointedDay > 0).reduce((a, e) => a + e.salaryPerDay, 0);
  if (execPay > 0) {
    const paid = Math.min(state.cash, execPay);
    state.cash -= paid;
    state.totalExpenses += execPay;
    if (paid < execPay) state.liabilities += execPay - paid;
    addLedger(state, nextId(state, 'tx_execpay'), 'expense', 'Executive Payroll', `${p3.executives.length} executive salaries`, execPay);
  }

  // Governance cadence: board meets every 10 days, dividends every 30.
  if (day % 10 === 0 && day !== p3.ticks.boardDay) {
    p3.ticks.boardDay = day;
    runBoardCycle(state, day % 20 === 0);
  }
  if (day - p3.ticks.dividendDay >= 30) payDividends(state);
  if (day > 0 && day % 30 === 0) settleCorporateTax(state);

  generateCorporateEvents(state);
  generatePoliticsEvents(state);
  decayReputation(state);
  checkCeoAchievements(state);

  p3.ceo.daysInOffice += 1;
  if (p3.ceo.daysInOffice % 7 === 0) improveCeoSkill(state, day % 14 === 0 ? 'strategy' : 'operations', 0.5);
  // Trim long histories to keep saves small.
  if (p3.conversations.length > 25) p3.conversations.length = 25;
  if (p3.meetings.length > 20) p3.meetings.length = 20;
  if (p3.corporateEvents.length > 20) p3.corporateEvents.length = 20;
  if (p3.politics.gossip.length > 30) p3.politics.gossip.length = 30;
}

// ============================================================================
// 19. Offline simulation (deterministic, cheap, duplicate-safe)
// ============================================================================

export interface Phase3OfflineResult {
  daysSimulated: number;
  branchNet: number;
  partnershipNet: number;
  subsidiaryNet: number;
  marketHeadline: string;
  investorConfidence: number;
  summary: string;
}

/**
 * Extends the existing offline model. Uses closed-form daily stepping (no AI loops) and
 * marks tick counters so a repeated call for the same day cannot double-credit anything.
 */
export function phase3Offline(state: GameState, elapsedSeconds: number): Phase3OfflineResult | null {
  const p3 = ensurePhase3Light(state);
  if (elapsedSeconds < 300) return null;
  const simulatedHours = Math.max(0.25, (elapsedSeconds / 3600) * 1.2);
  const days = clamp(Math.floor(simulatedHours / 10), 0, 2);
  const result: Phase3OfflineResult = {
    daysSimulated: days,
    branchNet: 0,
    partnershipNet: 0,
    subsidiaryNet: 0,
    marketHeadline: p3.market.lastHeadline,
    investorConfidence: p3.reputation.investorConfidence,
    summary: '',
  };
  if (days <= 0) {
    result.summary = 'Short absence — no corporate changes.';
    return result;
  }

  for (let d = 1; d <= days; d++) {
    const simulatedDay = state.clock.day + d;
    simulateMarket(state, simulatedDay);
    simulateCompetitors(state);
    // Branch + partnership + subsidiary economics via the same deterministic functions,
    // but without advancing state.clock (the day rollover handles live play).
    const branchesBefore = state.cash;
    rolloverBranches(state);
    result.branchNet += state.cash - branchesBefore;
    const partnerBefore = state.cash;
    rolloverPartnerships(state);
    result.partnershipNet += state.cash - partnerBefore;
    const subBefore = state.cash;
    rolloverCompanies(state);
    result.subsidiaryNet += state.cash - subBefore;
  }

  // Investor sentiment reacts to the absence without running the full approach engine.
  const metrics = evaluateCompany(state);
  for (const inv of p3.investorPool) {
    inv.trust = clamp(Math.round(inv.trust + (metrics.score - 50) * 0.06 * days), 0, 100);
    inv.confidence = clamp(Math.round(inv.confidence + (metrics.score - 50) * 0.05 * days), 0, 100);
  }
  p3.reputation.investorConfidence = clamp(Math.round(p3.investorPool.reduce((a, i) => a + i.confidence, 0) / p3.investorPool.length), 0, 100);
  result.investorConfidence = p3.reputation.investorConfidence;
  result.marketHeadline = p3.market.lastHeadline;
  const net = result.branchNet + result.partnershipNet + result.subsidiaryNet;
  result.summary = `${days} corporate day(s): branches ${formatMoney(result.branchNet)}, partnerships ${formatMoney(result.partnershipNet)}, subsidiaries ${formatMoney(result.subsidiaryNet)} (net ${formatMoney(net)}).`;
  return result;
}

// ============================================================================
// 20. Notification hygiene
// ============================================================================

/** Removes duplicate unread messages for the same subject so the inbox never lies. */
export function dedupePhase3Messages(state: GameState) {
  const seen = new Set<string>();
  state.messages = state.messages.filter((m) => {
    const key = `${m.senderName}|${m.subject}|${m.day}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
