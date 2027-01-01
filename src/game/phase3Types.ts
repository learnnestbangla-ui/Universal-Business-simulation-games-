/**
 * Phase 03 — Advanced Corporate Life, Investor AI & Business Empire Simulation.
 * Type definitions for the `GameState.phase3` slice.
 *
 * The slice is optional on GameState so legacy saves / object literals keep compiling;
 * `ensurePhase3()` (src/game/phase3.ts) backfills every field on create/restore/tick.
 */
import type { CharacterAppearance, Vec2 } from './types';

// ---------------- CEO ----------------

export type CeoActivity =
  | 'at_desk'
  | 'reviewing_reports'
  | 'using_computer'
  | 'reading_documents'
  | 'walking'
  | 'in_meeting'
  | 'meeting_investor'
  | 'talking_manager'
  | 'away';

export type CeoLeadershipSkill = 'strategy' | 'finance' | 'people' | 'operations' | 'innovation';

export interface CeoDecisionRecord {
  id: string;
  day: number;
  title: string;
  choice: string;
  impact: string;
  category: 'investor' | 'board' | 'executive' | 'operations' | 'crisis' | 'growth';
}

export interface CeoAchievementRecord {
  id: string;
  title: string;
  description: string;
  unlockedDay: number;
}

export interface CeoScheduleSlot {
  startHour: number;
  endHour: number;
  activity: CeoActivity;
  label: string;
  location: string;
}

export interface CeoProfile {
  name: string;
  age: number;
  appearance: CharacterAppearance;
  reputation: number; // 0..100 — public CEO standing
  leadership: Record<CeoLeadershipSkill, number>; // 0..100 each
  level: number;
  xp: number;
  xpToNext: number;
  activity: CeoActivity;
  position: Vec2;
  target: Vec2 | null;
  facingRad: number;
  walkPhase: number;
  seated: boolean;
  schedule: CeoScheduleSlot[];
  scheduleSlotLabel: string;
  decisions: CeoDecisionRecord[];
  achievements: CeoAchievementRecord[];
  /** Rolling measures driven by real play. */
  meetingsAttended: number;
  investorMeetingsHeld: number;
  daysInOffice: number;
  lastScheduleHour: number;
  /** Straight-line walk points toward the current schedule target. */
  waypoints: Vec2[];
}

// ---------------- Investors ----------------

export type InvestorCategory =
  | 'angel'
  | 'private'
  | 'venture_capital'
  | 'institutional'
  | 'strategic'
  | 'corporate_group';

export type InvestorPersonality =
  | 'Analytical'
  | 'Aggressive'
  | 'Cautious'
  | 'Visionary'
  | 'Pragmatic'
  | 'Relationship-driven';

export type InvestorNegotiationStyle = 'Hard' | 'Collaborative' | 'Data-driven' | 'Founder-friendly';

export type InvestorRelationshipStatus = 'prospect' | 'engaged' | 'invested' | 'withdrawn' | 'hostile';

export type FundingStage = 'seed' | 'series_a' | 'series_b' | 'series_c' | 'growth' | 'strategic';

export interface InvestorProfile {
  id: string;
  name: string;
  age: number;
  firmName: string;
  category: InvestorCategory;
  appearance: CharacterAppearance;
  capitalAvailable: number; // dry powder still deployable
  committedCapital: number; // total ever invested
  riskTolerance: number; // 0..100
  personality: InvestorPersonality;
  negotiationStyle: InvestorNegotiationStyle;
  industries: string[]; // industry ids they like
  expectedReturnPct: number; // annual expectation, e.g. 22
  minEquityPct: number; // they will not invest for less
  maxEquityPct: number; // they will not take more than this
  trust: number; // 0..100 trust in the company
  confidence: number; // 0..100 confidence in management
  patience: number; // 0..100 — falls with unanswered requests
  relationship: InvestorRelationshipStatus;
  investedEquityPct: number;
  preferredStage: FundingStage;
  lastContactDay: number;
  history: string[];
  /** Cached valuation-based score from the last evaluation (0..100). */
  lastScore: number;
  lastEvaluationDay: number;
}

export interface ConversationOption {
  id: string;
  label: string;
  /** Short preview of the consequence shown in the UI. */
  hint: string;
}

export interface ConversationTurn {
  id: string;
  speaker: string; // investor name or 'You (CEO)'
  text: string;
  day: number;
}

/** Context passed to deterministic dialogue templates so lines reflect real company state. */
export interface DialogueContext {
  companyName: string;
  ceoName: string;
  investorName: string;
  growthPct: number;
  profitLabel: string;
  valuationLabel: string;
  branchCount: number;
  offeredEquityPct: number;
  burnLabel: string;
  revenueLabel: string;
  debtLabel: string;
  dividendPolicyPct: number;
}

export interface InvestorConversation {
  id: string;
  investorId: string;
  topic: 'performance' | 'expansion' | 'funding' | 'concern' | 'withdrawal' | 'dividend';
  turns: ConversationTurn[];
  options: ConversationOption[];
  status: 'open' | 'closed';
  openedDay: number;
  outcome?: string;
}

// ---------------- Funding / equity ----------------

export interface Shareholder {
  id: string; // 'ceo' | 'esop' | investor id
  name: string;
  kind: 'ceo' | 'investor' | 'esop' | 'public';
  equityPct: number;
  investedCash: number;
}

export interface InvestmentRound {
  id: string;
  stage: FundingStage;
  day: number;
  cashRaised: number;
  equityPct: number;
  preMoneyValuation: number;
  postMoneyValuation: number;
  leadInvestorId: string;
  investorIds: string[];
  terms: string;
}

export interface DividendRecord {
  id: string;
  day: number;
  totalAmount: number;
  perShareholder: Array<{ id: string; name: string; equityPct: number; amount: number }>;
}

// ---------------- Board of directors ----------------

export type BoardSeatKind = 'founder' | 'investor' | 'executive' | 'independent';

export interface BoardMember {
  id: string;
  name: string;
  age: number;
  appearance: CharacterAppearance;
  seat: BoardSeatKind;
  expertise: string;
  personality: string;
  experienceYears: number;
  votingPower: number; // relative weight
  relationshipWithCeo: number; // 0..100
  investorId: string | null;
  appointedDay: number;
  stipendPerDay: number;
  biography: string;
}

export type BoardVoteChoice = 'for' | 'against' | 'abstain';

export type BoardResolutionKind =
  | 'ceo_review'
  | 'capital_raise'
  | 'acquisition'
  | 'executive_appointment'
  | 'expansion'
  | 'dividend_policy'
  | 'partnership';

export type BoardResolutionStatus = 'pending' | 'approved' | 'rejected' | 'postponed' | 'info_required';

export interface BoardResolution {
  id: string;
  kind: BoardResolutionKind;
  title: string;
  description: string;
  /** Payload the approval authorises (stage, deal id, exec role, branch id …). */
  payload: Record<string, string | number>;
  requiredMajorityPct: number; // > 50 typically
  status: BoardResolutionStatus;
  createdDay: number;
  resolvedDay?: number;
  votes: Record<string, BoardVoteChoice>; // boardMemberId -> choice
  outcomeNote?: string;
}

export interface BoardMeeting {
  id: string;
  day: number;
  hour: number;
  kind: 'quarterly' | 'annual' | 'emergency';
  agenda: string[];
  status: 'scheduled' | 'open' | 'resolved';
  resolutionIds: string[];
  attendingBoardIds: string[];
  report: string;
}

// ---------------- Executives ----------------

export type ExecutiveRole = 'COO' | 'CFO' | 'CTO' | 'CMO' | 'CHRO' | 'CSO';

export interface ExecutiveOfficer {
  id: string;
  role: ExecutiveRole;
  title: string;
  name: string;
  employeeId: string | null;
  age: number;
  appearance: CharacterAppearance;
  skills: { leadership: number; domain: number; communication: number };
  personality: string;
  managementStyle: string;
  salaryPerDay: number;
  loyalty: number; // 0..100
  performance: number; // 0..100
  appointedDay: number;
  reports: string[]; // latest report lines
  lastReportDay: number;
}

// ---------------- Competitors ----------------

export interface CompetitorCompany {
  id: string;
  name: string;
  industry: string;
  strategy: 'aggressive' | 'steady' | 'efficiency' | 'innovation' | 'opportunistic';
  marketSharePct: number;
  cash: number;
  revenuePerDay: number;
  expensePerDay: number;
  employees: number;
  officeCapacity: number;
  reputation: number;
  growthRatePct: number;
  condition: 'thriving' | 'stable' | 'struggling' | 'distressed';
  lastActivity: string;
  activityLog: string[];
  lastSimDay: number;
}

// ---------------- Market ----------------

export type MarketPhase = 'recovery' | 'growth' | 'peak' | 'contraction';

export interface MarketIndustry {
  id: string;
  name: string;
  demand: number; // 0..150 (100 = neutral)
  growthPct: number; // per-day expected growth of demand
  saturationPct: number; // 0..100
  priceIndex: number; // 1.0 neutral
  costIndex: number; // 1.0 neutral
  techTrend: number; // 0..100
  disruptionRisk: number; // 0..100
  cycle: number; // accumulated drift phase
}

export interface MarketState {
  phase: MarketPhase;
  index: number; // 0..150 market sentiment
  day: number;
  /** Cached multiplier applied to task/contract revenue (0.75..1.30). */
  revenueMultiplier: number;
  /** Cached multiplier applied to company valuation (0.7..1.4). */
  valuationMultiplier: number;
  lastHeadline: string;
}

// ---------------- Acquisitions / companies / branches ----------------

export type AcquisitionStage =
  | 'listed'
  | 'negotiating'
  | 'due_diligence'
  | 'ready'
  | 'closed'
  | 'rejected'
  | 'expired';

export interface AcquisitionDeal {
  id: string;
  targetName: string;
  industry: string;
  competitorId: string | null;
  employees: number;
  revenuePerDay: number;
  expensePerDay: number;
  debt: number;
  reputation: number;
  valuation: number;
  askingPrice: number;
  sellerFlexibilityPct: number; // how far they will come down
  stage: AcquisitionStage;
  discoveredDay: number;
  lastOffer: number;
  rounds: number;
  dueDiligencePaid: number;
  integrationCost: number;
  boardResolutionId: string | null;
  note: string;
}

export interface BranchUnit {
  id: string;
  companyId: string;
  locationName: string;
  tier: 'local' | 'regional' | 'national' | 'international';
  industry: string;
  managerEmployeeId: string | null;
  managerName: string | null;
  employees: number;
  capacity: number;
  dailyRevenue: number;
  dailyExpense: number;
  localReputation: number;
  performance: number; // 0..100
  openedDay: number;
  setupCost: number;
  active: boolean;
}

export interface BusinessCompany {
  id: string;
  name: string;
  industry: string;
  isHolding: boolean;
  isHq: boolean;
  acquiredDay: number;
  cash: number;
  revenuePerDay: number;
  expensePerDay: number;
  employees: number;
  reputation: number;
  valuation: number;
  integrationProgress: number; // 0..1 for acquired companies
  managerName: string;
  sharedServices: { finance: boolean; hr: boolean; it: boolean; marketing: boolean; executive: boolean };
  performance: number; // 0..100
  status: 'active' | 'integrating' | 'divested';
}

// ---------------- Reputation ----------------

export interface ReputationLogEntry {
  id: string;
  day: number;
  metric: string;
  delta: number;
  reason: string;
}

export interface ReputationState {
  company: number;
  customerTrust: number;
  employeeSatisfaction: number;
  investorConfidence: number;
  marketCredibility: number;
  brandRecognition: number;
  reliability: number;
  brandIdentity: { logoMark: string; primaryColor: string; secondaryColor: string; tagline: string };
  history: ReputationLogEntry[];
}

// ---------------- Corporate events ----------------

export type CorporateEventKind =
  | 'major_client_complaint'
  | 'prime_contract_opportunity'
  | 'equipment_failure'
  | 'investor_concern'
  | 'executive_resignation'
  | 'competitor_expansion'
  | 'market_downturn'
  | 'financial_crisis'
  | 'employee_strike'
  | 'technology_breakthrough'
  | 'partnership_opportunity'
  | 'department_conflict'
  | 'manager_dispute'
  | 'promotion_rivalry'
  | 'insider_gossip'
  | 'acquisition_interest';

export interface CorporateEventOption {
  id: string;
  label: string;
  description: string;
  cost: number;
  /** Effects are applied through the shared ledger + reputation + state mutators. */
  effect: {
    cash?: number;
    reputation?: number;
    customerTrust?: number;
    investorConfidence?: number;
    employeeSatisfaction?: number;
    productivityMul?: number;
    riskOfFailure?: number;
  };
}

export interface CorporateEvent {
  id: string;
  kind: CorporateEventKind;
  title: string;
  description: string;
  stakeholders: string[];
  triggeredDay: number;
  expiresDay: number;
  options: CorporateEventOption[];
  status: 'open' | 'resolved' | 'expired';
  chosenOptionId?: string;
  outcome?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  triggerReason: string;
}

export interface CorporateEventHistoryEntry {
  id: string;
  day: number;
  kind: CorporateEventKind;
  title: string;
  option: string;
  outcome: string;
  financial: number;
}

// ---------------- Partnerships ----------------

export interface Partnership {
  id: string;
  partnerName: string;
  industry: string;
  kind: 'strategic_alliance' | 'revenue_share' | 'joint_contract' | 'service_exchange';
  startDay: number;
  durationDays: number;
  revenueSharePct: number; // partner takes this share of the partnership revenue
  dailyCommitment: number; // HQ pays this per day in service commitments
  revenueBonusPct: number; // lift applied to matching industry revenue
  reputationRequirement: number;
  status: 'active' | 'expired' | 'terminated';
  signedBy: 'ceo' | 'board';
  lastPayoutDay: number;
  totalPaid: number;
  totalEarned: number;
}

// ---------------- Meetings ----------------

export type MeetingKind =
  | 'investor'
  | 'board'
  | 'executive'
  | 'department_strategy'
  | 'acquisition'
  | 'crisis'
  | 'annual_review';

export interface CorporateMeeting {
  id: string;
  kind: MeetingKind;
  title: string;
  day: number;
  hour: number;
  roomId: string;
  attendeeEmployeeIds: string[];
  attendeeNames: string[];
  investorIds: string[];
  boardMemberIds: string[];
  agenda: string[];
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  durationHours: number;
  elapsedHours: number;
  outcome: string;
  effectApplied: boolean;
  linkedConversationId?: string;
  linkedResolutionId?: string;
}

// ---------------- Politics / relationships ----------------

export interface NpcRelationship {
  id: string;
  aId: string;
  aName: string;
  bId: string;
  bName: string;
  trust: number; // 0..100
  respect: number; // 0..100
  rivalry: number; // 0..100
  friendship: number; // 0..100
  conflicts: number;
  lastInteractionDay: number;
  notes: string[];
}

export interface GossipEntry {
  id: string;
  day: number;
  aboutId: string;
  text: string;
  sentiment: 'positive' | 'negative';
  spread: number;
}

export interface PoliticsState {
  relationships: NpcRelationship[];
  gossip: GossipEntry[];
  alliances: Array<{ id: string; memberIds: string[]; memberNames: string[]; formedDay: number; purpose: string }>;
  /** Relationship of each executive/manager toward the CEO. */
  ceoRelations: Record<string, number>;
}

// ---------------- Temporary modifiers (corporate event / meeting effects) ----------------

export interface Phase3Modifier {
  id: string;
  label: string;
  productivityMul: number;
  revenueMul: number;
  expiresDay: number;
}

// ---------------- Root slice ----------------

export interface Phase3State {
  ceo: CeoProfile;
  investorPool: InvestorProfile[];
  conversations: InvestorConversation[];
  shareholders: Shareholder[];
  rounds: InvestmentRound[];
  dividends: DividendRecord[];
  /** Cumulative corporate tax settled into the ledger (Phase 03 §20 economy validation). */
  taxPaidTotal: number;
  board: BoardMember[];
  boardMeetings: BoardMeeting[];
  resolutions: BoardResolution[];
  executives: ExecutiveOfficer[];
  competitors: CompetitorCompany[];
  industries: MarketIndustry[];
  market: MarketState;
  acquisitionDeals: AcquisitionDeal[];
  companies: BusinessCompany[];
  activeCompanyId: string;
  branches: BranchUnit[];
  reputation: ReputationState;
  corporateEvents: CorporateEvent[];
  corporateEventHistory: CorporateEventHistoryEntry[];
  partnerships: Partnership[];
  meetings: CorporateMeeting[];
  politics: PoliticsState;
  modifiers: Phase3Modifier[];
  ticks: {
    investorDay: number;
    competitorDay: number;
    marketDay: number;
    boardDay: number;
    executiveDay: number;
    reputationDay: number;
    eventDay: number;
    dividendDay: number;
    taxDay: number;
  };
  /** CEO-selected dividend policy (share of monthly profit distributed). */
  dividendPolicyPct: number;
  /** Set true once ensurePhase3 has populated the slice. */
  initialized: boolean;
}
