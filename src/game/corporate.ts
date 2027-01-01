import { creditCash, debitCash, nextEconomyId } from './economy';
import type {
  AcquisitionOffer,
  BoardMember,
  BoardMotion,
  BoardVoteChoice,
  CorporateState,
  DepartmentId,
  ExecutiveRole,
  GameState,
  Partnership,
} from './types';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const money = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;

function corporateMessage(state: GameState, subject: string, body: string, senderName = 'Corporate Office') {
  state.messages.unshift({
    id: nextEconomyId(state, 'msg'),
    senderName,
    senderRole: 'Corporate Strategy',
    category: 'partner',
    subject,
    body,
    day: state.clock.day,
    timeLabel: 'Corporate',
    read: false,
  });
  if (state.messages.length > 75) state.messages.length = 75;
}

function corporateToast(state: GameState, text: string) {
  state.toastText = text;
  state.toastTimer = 4.5;
}

export function createInitialCorporate(state: GameState): CorporateState {
  const firstManager = state.employees.find((employee) => employee.isManager) ?? state.employees[0];
  return {
    executives: [
      { id: 'exec_ceo', employeeId: null, name: state.playerName, role: 'CEO', departmentId: 'management', appointedDay: 1, active: true },
      ...(firstManager
        ? [{ id: `exec_${firstManager.id}`, employeeId: firstManager.id, name: firstManager.name, role: 'COO' as ExecutiveRole, departmentId: firstManager.departmentId, appointedDay: 1, active: true }]
        : []),
    ],
    boardMembers: [
      { id: 'board_ceo', name: state.playerName, seat: 'executive', influence: 1, relationship: 100, appointedDay: 1 },
      { id: 'board_independent', name: 'Dana Whitfield', seat: 'independent', influence: 1, relationship: 62, appointedDay: 1 },
      { id: 'board_finance', name: 'Liam Brooks', seat: 'independent', influence: 1, relationship: 58, appointedDay: 1 },
    ],
    motions: [],
    boardVotes: [],
    competitors: [
      { id: 'comp_nova', name: 'NovaTech Labs', sector: 'Software', marketShare: 31, valuation: 420000, reputation: 78, aggression: 72, lastMoveDay: 1, description: 'Aggressive enterprise software competitor.' },
      { id: 'comp_bright', name: 'BrightCart Co.', sector: 'Retail', marketShare: 24, valuation: 260000, reputation: 66, aggression: 45, lastMoveDay: 1, description: 'Retail marketplace with a growing delivery network.' },
      { id: 'comp_summit', name: 'Summit Freight', sector: 'Logistics', marketShare: 19, valuation: 310000, reputation: 71, aggression: 38, lastMoveDay: 1, description: 'Regional logistics and fulfillment operator.' },
      { id: 'comp_meridian', name: 'Meridian Capital', sector: 'Finance', marketShare: 14, valuation: 510000, reputation: 84, aggression: 55, lastMoveDay: 1, description: 'Established financial services brand.' },
    ],
    acquisitionOffers: [
      { id: 'offer_pixel', companyId: 'comp_nova', name: 'Pixel Works Studio', sector: 'Creative software', askingPrice: 32000, valuation: 38000, dailyRevenue: 2400, dailyExpense: 850, requiredLevel: 2, status: 'available', description: 'A small product studio with an existing client pipeline.' },
      { id: 'offer_harbor', companyId: 'comp_summit', name: 'Harbor Fulfillment', sector: 'Logistics', askingPrice: 68000, valuation: 76000, dailyRevenue: 5200, dailyExpense: 2100, requiredLevel: 3, status: 'available', description: 'A regional fulfillment business with recurring contracts.' },
      { id: 'offer_apex', companyId: 'comp_meridian', name: 'Apex Advisory', sector: 'Finance', askingPrice: 125000, valuation: 145000, dailyRevenue: 9800, dailyExpense: 4300, requiredLevel: 5, status: 'available', description: 'An established advisory firm for a late-game portfolio.' },
    ],
    acquiredBusinesses: [],
    partnerships: [
      { id: 'partner_cloud', name: 'CloudNine Infrastructure', partnerType: 'supplier', status: 'available', setupCost: 6000, dailyRevenue: 0, dailyExpense: 350, durationDays: 21, description: 'Reduces infrastructure risk and provides a daily reliability retainer.' },
      { id: 'partner_retail', name: 'BrightCart Distribution', partnerType: 'distributor', status: 'available', setupCost: 9000, dailyRevenue: 1800, dailyExpense: 400, durationDays: 28, description: 'Distributes your products through a regional retail network.' },
      { id: 'partner_research', name: 'Northstar Research', partnerType: 'research', status: 'available', setupCost: 12000, dailyRevenue: 900, dailyExpense: 500, durationDays: 35, description: 'Shared research contracts with a university laboratory.' },
    ],
    taxRate: 0.15,
    totalTaxPaid: 0,
    lastTaxDay: 0,
    lastSettlementDay: 0,
    reputation: 50,
    marketIndex: 100,
    lastMarketUpdateDay: state.clock.day,
  };
}

export function ensureCorporate(state: GameState): CorporateState {
  if (!state.corporate) state.corporate = createInitialCorporate(state);
  const corporate = state.corporate;
  const defaults = createInitialCorporate(state);
  corporate.executives = Array.isArray(corporate.executives) ? corporate.executives : defaults.executives;
  corporate.boardMembers = Array.isArray(corporate.boardMembers) ? corporate.boardMembers : defaults.boardMembers;
  corporate.motions = Array.isArray(corporate.motions) ? corporate.motions : [];
  corporate.boardVotes = Array.isArray(corporate.boardVotes) ? corporate.boardVotes : [];
  corporate.competitors = Array.isArray(corporate.competitors) && corporate.competitors.length ? corporate.competitors : defaults.competitors;
  corporate.acquisitionOffers = Array.isArray(corporate.acquisitionOffers) && corporate.acquisitionOffers.length ? corporate.acquisitionOffers : defaults.acquisitionOffers;
  corporate.acquiredBusinesses = Array.isArray(corporate.acquiredBusinesses) ? corporate.acquiredBusinesses : [];
  corporate.partnerships = Array.isArray(corporate.partnerships) && corporate.partnerships.length ? corporate.partnerships : defaults.partnerships;
  corporate.taxRate = Number.isFinite(corporate.taxRate) ? clamp(corporate.taxRate, 0, 0.5) : 0.15;
  corporate.totalTaxPaid = Number.isFinite(corporate.totalTaxPaid) ? Math.max(0, corporate.totalTaxPaid) : 0;
  corporate.lastTaxDay = Number.isFinite(corporate.lastTaxDay) ? corporate.lastTaxDay : 0;
  corporate.lastSettlementDay = Number.isFinite(corporate.lastSettlementDay) ? corporate.lastSettlementDay : 0;
  corporate.reputation = Number.isFinite(corporate.reputation) ? clamp(corporate.reputation, 0, 100) : 50;
  corporate.marketIndex = Number.isFinite(corporate.marketIndex) ? clamp(corporate.marketIndex, 70, 140) : 100;
  corporate.lastMarketUpdateDay = Number.isFinite(corporate.lastMarketUpdateDay) ? corporate.lastMarketUpdateDay : state.clock.day;
  return corporate;
}

export function getCorporateMarketMultiplier(state: GameState): number {
  return clamp((state.corporate?.marketIndex ?? 100) / 100, 0.85, 1.15);
}

export function getCorporateDailyProjection(state: GameState) {
  const corporate = ensureCorporate(state);
  const market = getCorporateMarketMultiplier(state);
  let income = 0;
  let expenses = 0;
  for (const business of corporate.acquiredBusinesses) {
    income += Math.round(business.dailyRevenue * market);
    expenses += business.dailyExpense;
  }
  for (const partnership of corporate.partnerships) {
    if (partnership.status !== 'active') continue;
    income += Math.round(partnership.dailyRevenue * market);
    expenses += partnership.dailyExpense;
  }
  return { income, expenses, net: income - expenses };
}

export function getCorporatePortfolioValue(state: GameState): number {
  const corporate = ensureCorporate(state);
  return corporate.acquiredBusinesses.reduce((total, business) => total + Math.round(business.purchasePrice * (1 + business.integrationLevel * 0.08)), 0);
}

export function appointExecutive(
  state: GameState,
  employeeId: string,
  role: ExecutiveRole,
): { ok: boolean; error?: string } {
  const corporate = ensureCorporate(state);
  const employee = state.employees.find((item) => item.id === employeeId);
  if (!employee) return { ok: false, error: 'Employee not found.' };
  if (corporate.executives.some((item) => item.active && item.role === role)) return { ok: false, error: `${role} position is already filled.` };
  if (corporate.executives.some((item) => item.active && item.employeeId === employeeId)) return { ok: false, error: 'This employee already holds an executive role.' };
  if (!employee.isManager && !['Department Manager', 'Executive', 'Team Leader'].includes(employee.tier ?? '')) {
    return { ok: false, error: 'Promote this employee to a leadership tier first.' };
  }
  corporate.executives.push({
    id: nextEconomyId(state, 'exec'),
    employeeId,
    name: employee.name,
    role,
    departmentId: employee.departmentId,
    appointedDay: state.clock.day,
    active: true,
  });
  employee.executiveRole = role;
  employee.isManager = true;
  employee.position = role === 'CEO' ? 'Chief Executive Officer' : `${role} · ${employee.position}`;
  employee.workHistory = [...(employee.workHistory ?? []), `Appointed ${role} on Day ${state.clock.day}`];
  const department = state.departments[employee.departmentId] as any;
  if (department) {
    department.efficiencyBonus = Math.min(0.3, (department.efficiencyBonus ?? 0) + 0.02);
    department.managerId = department.managerId ?? employee.id;
  }
  corporate.reputation = clamp(corporate.reputation + 2, 0, 100);
  corporateMessage(state, `${role} appointed`, `${employee.name} now leads ${role}. Department efficiency and leadership responsibilities are updated.`, state.playerName);
  corporateToast(state, `${employee.name} appointed ${role}!`);
  return { ok: true };
}

export function removeExecutive(state: GameState, executiveId: string): { ok: boolean; error?: string } {
  const corporate = ensureCorporate(state);
  const executive = corporate.executives.find((item) => item.id === executiveId && item.active);
  if (!executive || executive.role === 'CEO') return { ok: false, error: 'The CEO appointment cannot be removed here.' };
  executive.active = false;
  const employee = state.employees.find((item) => item.id === executive.employeeId);
  if (employee?.executiveRole === executive.role) employee.executiveRole = undefined;
  corporate.reputation = clamp(corporate.reputation - 1, 0, 100);
  corporateMessage(state, `${executive.role} role ended`, `${executive.name} stepped down from the ${executive.role} role.`, state.playerName);
  return { ok: true };
}

export function proposeBoardMotion(
  state: GameState,
  input: { title: string; description: string; kind: BoardMotion['kind']; cost: number; relatedId?: string },
): { ok: boolean; error?: string; motion?: BoardMotion } {
  const corporate = ensureCorporate(state);
  const title = input.title.trim().slice(0, 70);
  const description = input.description.trim().slice(0, 240);
  if (!title || !description) return { ok: false, error: 'A motion needs a title and explanation.' };
  if (!Number.isFinite(input.cost) || input.cost < 0) return { ok: false, error: 'Invalid motion cost.' };
  if (corporate.motions.some((motion) => motion.status === 'open' && motion.kind === input.kind && motion.relatedId === input.relatedId)) {
    return { ok: false, error: 'A motion for this item is already open.' };
  }
  if (input.kind === 'acquisition' && !corporate.acquisitionOffers.some((offer) => offer.id === input.relatedId && offer.status === 'available')) {
    return { ok: false, error: 'Select an available acquisition.' };
  }
  if (input.kind === 'partnership' && !corporate.partnerships.some((partner) => partner.id === input.relatedId && partner.status === 'available')) {
    return { ok: false, error: 'Select an available partnership.' };
  }
  if (input.kind === 'budget' && input.relatedId && !state.departments[input.relatedId as DepartmentId]) return { ok: false, error: 'Department not found.' };
  const motion: BoardMotion = {
    id: nextEconomyId(state, 'motion'),
    title,
    description,
    kind: input.kind,
    proposedBy: state.playerName,
    createdDay: state.clock.day,
    cost: Math.round(input.cost),
    relatedId: input.relatedId,
    status: 'open',
  };
  corporate.motions.unshift(motion);
  corporateMessage(state, 'Board motion proposed', `${title}: ${description}`, state.playerName);
  return { ok: true, motion };
}

export function castBoardVote(
  state: GameState,
  motionId: string,
  memberId: string,
  choice: BoardVoteChoice,
): { ok: boolean; error?: string } {
  const corporate = ensureCorporate(state);
  const motion = corporate.motions.find((item) => item.id === motionId && item.status === 'open');
  const member = corporate.boardMembers.find((item) => item.id === memberId);
  if (!motion || !member) return { ok: false, error: 'Motion or board member not found.' };
  if (corporate.boardVotes.some((vote) => vote.motionId === motionId && vote.memberId === memberId)) return { ok: false, error: 'This member has already voted.' };
  corporate.boardVotes.push({ id: nextEconomyId(state, 'vote'), motionId, memberId, choice, day: state.clock.day });
  member.relationship = clamp(member.relationship + (choice === 'for' ? 2 : choice === 'against' ? -2 : 0), 0, 100);
  return { ok: true };
}

export function getBoardVoteTotals(state: GameState, motionId: string) {
  const corporate = ensureCorporate(state);
  const votes = corporate.boardVotes.filter((vote) => vote.motionId === motionId);
  const weight = (choice: BoardVoteChoice) => votes.reduce((total, vote) => {
    const member = corporate.boardMembers.find((item) => item.id === vote.memberId);
    return total + (vote.choice === choice ? member?.influence ?? 1 : 0);
  }, 0);
  return { for: weight('for'), against: weight('against'), abstain: weight('abstain'), votes: votes.length };
}

function chargeMotion(
  state: GameState,
  motion: BoardMotion,
  entryDay?: number,
  category = 'Board Motion',
  description = motion.title,
) {
  if (motion.cost <= 0) return { ok: true as const };
  if (state.cash < motion.cost) return { ok: false as const, error: `Need ${money(motion.cost)} cash to implement this motion.` };
  // The approved motion amount is the single charge, including for acquisitions and
  // partnerships. debitCash keeps cash, expenses, liabilities and the ledger aligned.
  debitCash(state, nextEconomyId(state, 'tx_board'), category, description, motion.cost, 'other', entryDay);
  return { ok: true as const };
}

function executeApprovedMotion(state: GameState, motion: BoardMotion): { ok: boolean; error?: string; outcome: string } {
  const corporate = ensureCorporate(state);
  const entryDay = state.clock.day - 1;
  if (motion.kind === 'acquisition') {
    const offer = corporate.acquisitionOffers.find((item) => item.id === motion.relatedId && item.status === 'available');
    if (!offer) return { ok: false, error: 'Acquisition offer is no longer available.', outcome: '' };
    if (state.level < offer.requiredLevel) return { ok: false, error: `Requires CEO Level ${offer.requiredLevel}.`, outcome: '' };
    const charged = chargeMotion(state, motion, entryDay, 'Acquisition', `Acquired ${offer.name}`);
    if (!charged.ok) return { ok: false, error: charged.error, outcome: '' };
    const result = acquireBusiness(state, motion.relatedId ?? '', false);
    if (!result.ok) return { ok: false, error: result.error, outcome: '' };
    return { ok: true, outcome: `${offer.name} acquired through board approval.` };
  }
  if (motion.kind === 'partnership') {
    const partnership = corporate.partnerships.find((item) => item.id === motion.relatedId && item.status === 'available');
    if (!partnership) return { ok: false, error: 'Partnership offer is no longer available.', outcome: '' };
    const charged = chargeMotion(state, motion, entryDay, 'Partnership', `Activated ${partnership.name}`);
    if (!charged.ok) return { ok: false, error: charged.error, outcome: '' };
    const result = respondToPartnership(state, motion.relatedId ?? '', 'accept', false);
    if (!result.ok) return { ok: false, error: result.error, outcome: '' };
    return { ok: true, outcome: 'Partnership activated through board approval.' };
  }
  const charged = chargeMotion(state, motion, entryDay);
  if (!charged.ok) return { ok: false, error: charged.error, outcome: '' };
  if (motion.kind === 'budget') {
    const departments = motion.relatedId ? [state.departments[motion.relatedId as DepartmentId]] : Object.values(state.departments);
    for (const department of departments) if (department) department.budgetPct = clamp(department.budgetPct + 10, 50, 150);
    return { ok: true, outcome: motion.relatedId ? `${state.departments[motion.relatedId as DepartmentId]?.name} budget increased by 10%.` : 'All department budgets increased by 10%.' };
  }
  corporate.reputation = clamp(corporate.reputation + 6, 0, 100);
  for (const employee of state.employees) employee.happiness = clamp(employee.happiness + 4, 0, 100);
  return { ok: true, outcome: 'Governance program improved reputation and team morale.' };
}

export function resolveBoardMotion(state: GameState, motionId: string): { ok: boolean; error?: string; outcome?: string } {
  const corporate = ensureCorporate(state);
  const motion = corporate.motions.find((item) => item.id === motionId && item.status === 'open');
  if (!motion) return { ok: false, error: 'Open motion not found.' };
  const totals = getBoardVoteTotals(state, motionId);
  if (totals.votes < 2) return { ok: false, error: 'At least two board members must vote before resolution.' };
  const approved = totals.for > totals.against && totals.for >= 2;
  motion.status = approved ? 'approved' : 'rejected';
  motion.decidedDay = state.clock.day;
  if (!approved) {
    motion.outcome = `Rejected ${totals.for}–${totals.against}.`;
    corporateMessage(state, 'Board motion rejected', `${motion.title}: ${motion.outcome}`, 'Board of Directors');
    return { ok: true, outcome: motion.outcome };
  }
  const result = executeApprovedMotion(state, motion);
  if (!result.ok) {
    motion.status = 'open';
    motion.decidedDay = undefined;
    return { ok: false, error: result.error };
  }
  motion.outcome = result.outcome;
  corporate.reputation = clamp(corporate.reputation + 2, 0, 100);
  corporateMessage(state, 'Board motion approved', `${motion.title}: ${result.outcome}`, 'Board of Directors');
  corporateToast(state, result.outcome);
  return { ok: true, outcome: result.outcome };
}

export function acquireBusiness(state: GameState, offerId: string, charge = true): { ok: boolean; error?: string; businessId?: string } {
  const corporate = ensureCorporate(state);
  const offer = corporate.acquisitionOffers.find((item) => item.id === offerId && item.status === 'available');
  if (!offer) return { ok: false, error: 'Acquisition offer is no longer available.' };
  if (state.level < offer.requiredLevel) return { ok: false, error: `Requires CEO Level ${offer.requiredLevel}.` };
  if (charge && state.cash < offer.askingPrice) return { ok: false, error: `Need ${money(offer.askingPrice)} cash for this acquisition.` };
  if (charge) {
    debitCash(state, nextEconomyId(state, 'tx_acq'), 'Acquisition', `Acquired ${offer.name}`, offer.askingPrice, 'other');
  }
  const business = {
    id: nextEconomyId(state, 'bus'),
    offerId: offer.id,
    name: offer.name,
    sector: offer.sector,
    purchasePrice: offer.askingPrice,
    acquiredDay: state.clock.day,
    dailyRevenue: offer.dailyRevenue,
    dailyExpense: offer.dailyExpense,
    integrationLevel: 1,
  };
  corporate.acquiredBusinesses.push(business);
  offer.status = 'acquired';
  corporate.reputation = clamp(corporate.reputation + 4, 0, 100);
  corporateMessage(state, 'Business acquired', `${offer.name} joined the portfolio. Daily operating results will settle with company finances.`, state.playerName);
  corporateToast(state, `${offer.name} acquired!`);
  return { ok: true, businessId: business.id };
}

export function declineAcquisition(state: GameState, offerId: string): { ok: boolean; error?: string } {
  const corporate = ensureCorporate(state);
  const offer = corporate.acquisitionOffers.find((item) => item.id === offerId && item.status === 'available');
  if (!offer) return { ok: false, error: 'Offer not available.' };
  offer.status = 'declined';
  return { ok: true };
}

export function respondToPartnership(
  state: GameState,
  partnershipId: string,
  action: 'accept' | 'decline',
  charge = true,
): { ok: boolean; error?: string } {
  const corporate = ensureCorporate(state);
  const partnership = corporate.partnerships.find((item) => item.id === partnershipId && item.status === 'available');
  if (!partnership) return { ok: false, error: 'Partnership offer is no longer available.' };
  if (action === 'decline') {
    partnership.status = 'declined';
    return { ok: true };
  }
  if (charge && state.cash < partnership.setupCost) return { ok: false, error: `Need ${money(partnership.setupCost)} cash to activate.` };
  if (charge) {
    debitCash(state, nextEconomyId(state, 'tx_part'), 'Partnership', `Activated ${partnership.name}`, partnership.setupCost, 'other');
  }
  partnership.status = 'active';
  partnership.startsDay = state.clock.day;
  partnership.endsDay = state.clock.day + partnership.durationDays;
  corporate.reputation = clamp(corporate.reputation + 2, 0, 100);
  corporateMessage(state, 'Partnership activated', `${partnership.name} is now active through Day ${partnership.endsDay}.`, state.playerName);
  corporateToast(state, `${partnership.name} partnership active!`);
  return { ok: true };
}

/** Deterministic daily competitor/market simulation; no random money source. */
export function advanceCorporateMarket(state: GameState): { ok: boolean; changed: boolean } {
  const corporate = ensureCorporate(state);
  const day = state.clock.day;
  if (corporate.lastMarketUpdateDay >= day) return { ok: true, changed: false };
  const delta = (((day * 17) % 9) - 4) / 100;
  corporate.marketIndex = Number(clamp(corporate.marketIndex * (1 + delta), 70, 140).toFixed(2));
  for (const competitor of corporate.competitors) {
    const movement = delta + ((competitor.aggression - 50) / 1000);
    competitor.valuation = Math.max(1000, Math.round(competitor.valuation * (1 + movement)));
    competitor.reputation = clamp(competitor.reputation + (competitor.aggression > 65 ? -1 : 1), 0, 100);
    competitor.lastMoveDay = day;
  }
  const totalShare = corporate.competitors.reduce((sum, competitor) => sum + competitor.marketShare, 0) || 1;
  for (const competitor of corporate.competitors) competitor.marketShare = Number((competitor.marketShare / totalShare * 100).toFixed(1));
  if (day % 4 === 0) {
    const rival = [...corporate.competitors].sort((a, b) => b.aggression - a.aggression)[0];
    if (rival) {
      corporate.reputation = clamp(corporate.reputation - 1, 0, 100);
      corporateMessage(state, 'Competitor market move', `${rival.name} increased its ${rival.sector} marketing pressure. Market index is now ${corporate.marketIndex.toFixed(1)}.`, 'Market Watch');
    }
  }
  corporate.lastMarketUpdateDay = day;
  return { ok: true, changed: true };
}

/** Settle acquired businesses and active partnerships for the day just ended. */
export function settleCorporateDay(state: GameState): { income: number; expenses: number } {
  const corporate = ensureCorporate(state);
  const day = state.clock.day - 1;
  if (day <= 0 || (corporate.lastSettlementDay ?? 0) >= day) return { income: 0, expenses: 0 };
  const market = getCorporateMarketMultiplier(state);
  let income = 0;
  let expenses = 0;
  for (const business of corporate.acquiredBusinesses) {
    if (business.acquiredDay > day) continue;
    const businessIncome = Math.round(business.dailyRevenue * market);
    if (businessIncome > 0) {
      creditCash(state, nextEconomyId(state, 'tx_businc'), 'Acquired Business Income', `${business.name} daily operations`, businessIncome, { revenue: true, recentIncome: true, day });
      income += businessIncome;
    }
    if (business.dailyExpense > 0) {
      debitCash(state, nextEconomyId(state, 'tx_busexp'), 'Acquired Business Costs', `${business.name} daily upkeep`, business.dailyExpense, 'operating', day);
      expenses += business.dailyExpense;
    }
  }
  for (const partnership of corporate.partnerships) {
    if (partnership.status === 'active' && partnership.endsDay !== undefined && partnership.endsDay < state.clock.day) {
      partnership.status = 'expired';
      corporateMessage(state, 'Partnership expired', `${partnership.name} completed its term.`, 'Partnerships');
      continue;
    }
    if (partnership.status !== 'active' || partnership.startsDay === undefined || partnership.endsDay === undefined) continue;
    if (partnership.startsDay > day || partnership.endsDay < day) continue;
    const partnershipIncome = Math.round(partnership.dailyRevenue * market);
    if (partnershipIncome > 0) {
      creditCash(state, nextEconomyId(state, 'tx_partinc'), 'Partnership Income', `${partnership.name} daily delivery`, partnershipIncome, { revenue: true, recentIncome: true, day });
      income += partnershipIncome;
    }
    if (partnership.dailyExpense > 0) {
      debitCash(state, nextEconomyId(state, 'tx_partexp'), 'Partnership Costs', `${partnership.name} daily service`, partnership.dailyExpense, 'operating', day);
      expenses += partnership.dailyExpense;
    }
  }
  corporate.lastSettlementDay = day;
  return { income, expenses };
}

export function settleCorporateTax(state: GameState, revenue: number, expenses: number): number {
  const corporate = ensureCorporate(state);
  const day = state.clock.day - 1;
  if (day <= 0 || corporate.lastTaxDay >= day) return 0;
  const taxableIncome = Math.max(0, Math.round(revenue) - Math.round(expenses));
  const tax = Math.round(taxableIncome * corporate.taxRate);
  if (tax > 0) {
    const result = debitCash(state, nextEconomyId(state, 'tx_tax'), 'Corporate Tax', `Day ${day} corporate tax (${Math.round(corporate.taxRate * 100)}%)`, tax, 'operating', day);
    corporate.totalTaxPaid += result.paid;
  }
  corporate.lastTaxDay = day;
  return tax;
}

export function getCorporateSummary(state: GameState) {
  const corporate = ensureCorporate(state);
  return {
    ...corporate,
    portfolioValue: getCorporatePortfolioValue(state),
    dailyProjection: getCorporateDailyProjection(state),
    marketMultiplier: getCorporateMarketMultiplier(state),
  };
}
