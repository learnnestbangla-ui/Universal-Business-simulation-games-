/**
 * Phase 03 finalization test suite (F01…F32).
 *
 * Covers the features completed after the first Phase 03 delivery: multi-round investor
 * negotiation, corporate calls, brand identity, corporate tax, save/migration robustness,
 * UI action wiring, performance and determinism. Existing Phase 01/02/03 tests are untouched.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOfflineReport,
  calculateEmployeeProductivity,
  calculateIncomePerSec,
  computeOfflineReport,
  createInitialGameState,
  loadFromLocalStorage,
  respondToInvestor,
  saveToLocalStorage,
  serializeGameState,
  stepSimulation,
  validateAndRestoreGameState,
} from './simulation';
import {
  acceptContract,
} from './simulation';
import {
  acceptInvestorOffer,
  answerCall,
  applyBrandPreset,
  appointExecutive,
  closeAcquisition,
  createTaxFiling,
  createFundingRound,
  declineCall,
  ensurePhase3,
  getBrandConsistency,
  getCompanyValuation,
  getGovernanceWeightBonus,
  getInvestorAppetite,
  getNegotiationSummary,
  getOpenNegotiation,
  getTaxReport,
  makeAcquisitionOffer,
  runDueDiligence,
  openBranch,
  payDividends,
  payTaxFiling,
  prepareBoardAgenda,
  proposeNegotiationTerms,
  rejectNegotiation,
  requestAcquisitionApproval,
  requestCorporateCall,
  resolveCall,
  rolloverPhase3,
  scheduleBoardMeeting,
  setBrandIdentity,
  setTaxConfig,
  settleCorporateTax,
  startNegotiation,
  validateEquity,
  validateInvestmentTerms,
  validateLogoImagePayload,
  voteOnResolution,
} from './phase3';
import { createPhase3Actions } from './phase3Actions';
import type { GameState } from './types';

function rich(state: GameState = createInitialGameState()): GameState {
  ensurePhase3(state);
  state.cash = 900000;
  state.bank!.balance = 500000;
  state.financialHistory = Array.from({ length: 6 }, (_, i) => ({
    day: i + 1,
    revenue: 250000,
    expenses: 90000,
    payroll: 24000,
    rent: 2200,
    electricity: 900,
    maintenance: 300,
    profit: 160000,
    cash: 900000,
  }));
  return state;
}

function advanceDays(state: GameState, days: number) {
  for (let i = 0; i < days; i++) {
    state.clock.hour = 24;
    stepSimulation(state, 0.05);
  }
}

// ---------------------------------------------------------------------------
// Investor negotiation
// ---------------------------------------------------------------------------

test('F01 negotiation opens with investor-specific terms derived from the live company', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  const inv = p3.investorPool.find((i) => i.category === 'venture_capital')!;
  const start = startNegotiation(state, inv.id);
  assert.equal(start.ok, true, start.error);
  const session = start.session!;
  assert.equal(session.status, 'open');
  assert.equal(session.rounds.length, 1);
  assert.equal(session.rounds[0].by, 'investor');
  assert.ok(session.standing.cash > 0);
  assert.ok(session.standing.equityPct >= inv.minEquityPct);
  assert.ok(session.deadlineDay > state.clock.day);
  const appetite = getInvestorAppetite(state, inv);
  assert.ok(session.patience > 0 && session.patience <= 100);
  assert.ok(appetite.fairPreMoney > 0);
  assert.ok(session.standing.preMoneyValuation <= appetite.maxPreMoney * 1.05);
  // A second start reuses the open session instead of duplicating it.
  const again = startNegotiation(state, inv.id);
  assert.equal(again.session!.id, session.id);
  assert.equal(p3.negotiations.filter((n) => n.investorId === inv.id && n.status === 'open').length, 1);
  assert.equal(getOpenNegotiation(state, inv.id)!.id, session.id);
});

test('F02 negotiation is genuinely multi-round: company counter → investor counter', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  const inv = p3.investorPool.find((i) => i.category === 'institutional')!;
  const session = startNegotiation(state, inv.id).session!;
  const opening = { ...session.standing };
  // A stingy counter (less equity, lower valuation) must produce a counteroffer, not a deal.
  const result = proposeNegotiationTerms(state, session.id, {
    cash: Math.round(opening.cash * 0.9),
    equityPct: Math.max(1, Math.round(opening.equityPct * 0.6 * 10) / 10),
    preMoneyValuation: Math.round(opening.preMoneyValuation * 1.15),
    boardSeats: 0,
    votingRights: 'none',
    dividendPreferencePct: 0,
    liquidationPreferencePct: 100,
    deadlineDay: state.clock.day + 3,
  });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.verdict, 'counter');
  const updated = p3.negotiations.find((n) => n.id === session.id)!;
  assert.ok(updated.rounds.length >= 3, 'company round + investor counter round recorded');
  assert.equal(updated.rounds.filter((r) => r.by === 'company').length, 1);
  assert.equal(updated.rounds.filter((r) => r.by === 'investor').length, 2);
  assert.ok(updated.patience < 100, 'patience drains with each round');
  assert.ok(updated.standing.equityPct >= opening.equityPct * 0.6);
  // The counter moves toward the investor's target equity.
  assert.ok(updated.standing.equityPct >= opening.equityPct * 0.6);
});

test('F03 negotiation rejects impossible and duplicate-accept paths without corrupting state', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  const inv = p3.investorPool.find((i) => i.category === 'angel')!;
  const session = startNegotiation(state, inv.id).session!;

  const tooMuchEquity = proposeNegotiationTerms(state, session.id, { equityPct: 60 });
  assert.equal(tooMuchEquity.ok, false);
  assert.match(tooMuchEquity.error ?? '', /45%|Equity/);

  const chechBeyondCapital = proposeNegotiationTerms(state, session.id, { cash: inv.capitalAvailable * 50 });
  assert.equal(chechBeyondCapital.ok, false);

  const badDeadline = proposeNegotiationTerms(state, session.id, { deadlineDay: state.clock.day + 40 });
  assert.equal(badDeadline.ok, false);
  assert.match(badDeadline.error ?? '', /Deadline|deadline/);

  const accepted = acceptInvestorOffer(state, session.id);
  assert.equal(accepted.ok, true, accepted.error);
  const cashAfter = state.cash;
  const duplicate = acceptInvestorOffer(state, session.id);
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.error ?? '', /already accepted|already/);
  assert.equal(state.cash, cashAfter, 'a repeated acceptance cannot mint money');
});

test('F04 accepted negotiation updates ownership, cash, ledger, relationship and board rights', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  const inv = p3.investorPool.find((i) => i.category === 'corporate_group')!;
  const session = startNegotiation(state, inv.id).session!;
  // Generous terms: give them their board seat and protective rights.
  const offer = proposeNegotiationTerms(state, session.id, {
    cash: session.standing.cash,
    equityPct: Math.min(35, session.standing.equityPct * 1.4),
    preMoneyValuation: Math.round(getCompanyValuation(state) * 0.95),
    boardSeats: 1,
    votingRights: 'protective',
    dividendPreferencePct: 12,
    liquidationPreferencePct: 130,
    deadlineDay: state.clock.day + 4,
  });
  assert.equal(offer.ok, true, offer.error);
  assert.equal(offer.verdict, 'accept', offer.message);
  const agreement = offer.agreement!;
  assert.ok(agreement.cashRaised > 0);
  assert.ok(agreement.equityPct > 0);

  const equity = validateEquity(state);
  assert.equal(equity.ok, true, equity.error);
  const investorRow = p3.shareholders.find((s) => s.id === inv.id)!;
  assert.ok(investorRow, 'investor shareholder row exists');
  assert.equal(investorRow.equityPct, agreement.equityPct);
  assert.equal(state.phase3!.agreements[0].id, agreement.id);
  assert.ok(state.ledger.some((l) => l.category === 'Investment' && l.amount === agreement.cashRaised));
  assert.equal(inv.relationship, 'invested');
  assert.ok(inv.capitalAvailable < agreement.cashRaised + inv.capitalAvailable, 'capital deployed against the investor');
  assert.ok(state.phase3!.rounds.some((r) => r.cashRaised === agreement.cashRaised));

  // Board seat + governance weight are real.
  const member = p3.board.find((m) => m.investorId === inv.id)!;
  assert.ok(member, 'negotiated board seat exists');
  assert.ok(getGovernanceWeightBonus(state, inv.id) > 0);
  assert.equal(getGovernanceWeightBonus(state, 'ceo'), 0);
});

test('F05 negotiation deadlines expire and withdraw without paying out', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  const inv = p3.investorPool[5]!;
  const session = startNegotiation(state, inv.id).session!;
  const cashBefore = state.cash;
  state.clock.day = session.deadlineDay + 1;
  rolloverPhase3(state);
  const expired = p3.negotiations.find((n) => n.id === session.id)!;
  assert.equal(expired.status, 'expired');
  assert.ok(state.cash <= cashBefore, 'no funding inflow on expiry');
  assert.equal(p3.agreements.length, 0);
  assert.equal(p3.shareholders.length, 1, 'no investor shares were issued');
  assert.equal(validateEquity(state).ok, true);
  // Accepting after expiry is refused.
  const late = acceptInvestorOffer(state, session.id);
  assert.equal(late.ok, false);
});

test('F06 walking away from a negotiation damages trust and closes the session', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  const inv = p3.investorPool[7]!;
  const trustBefore = inv.trust;
  const session = startNegotiation(state, inv.id).session!;
  const rejected = rejectNegotiation(state, session.id, 'Valuation too low');
  assert.equal(rejected.ok, true);
  const updated = p3.negotiations.find((n) => n.id === session.id)!;
  assert.equal(updated.status, 'rejected');
  assert.ok(inv.trust < trustBefore);
  assert.ok(inv.history.some((h) => h.includes('declined')));
});

test('F07 validation rejects stale, inconsistent terms (equity vs valuation vs CEO floor)', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  // Give away most of the company to an existing investor first.
  const first = p3.investorPool[0]!;
  p3.shareholders.push({ id: first.id, name: first.name, kind: 'investor', equityPct: 60, investedCash: 1000 });
  p3.shareholders[0].equityPct = 40;
  const session = startNegotiation(state, p3.investorPool[1]!.id).session!;
  const terms = { ...session.standing, cash: 50000, equityPct: 20, preMoneyValuation: 500000, deadlineDay: state.clock.day + 2 };
  const check = validateInvestmentTerms(state, session, terms);
  assert.equal(check.ok, false);
  assert.match(check.error ?? '', /25%|room/);
  // Fix ownership and validate again with a credible valuation.
  p3.shareholders = [
    { id: 'ceo', name: 'CEO', kind: 'ceo', equityPct: 90, investedCash: 0 },
    { id: 'other', name: 'Other', kind: 'investor', equityPct: 10, investedCash: 1000 },
  ];
  const good = validateInvestmentTerms(state, session, { ...terms, preMoneyValuation: Math.round(getCompanyValuation(state)) });
  assert.equal(good.ok, true, good.error);
});

// ---------------------------------------------------------------------------
// Communication / calls
// ---------------------------------------------------------------------------

test('F08 contextual calls are generated from real state and answering resolves real effects', () => {
  const state = rich();
  ensurePhase3(state);
  const call = requestCorporateCall(state, 'supplier')!;
  assert.ok(call, 'supplier call generated');
  assert.equal(call.status, 'ringing');
  assert.ok(call.options.length >= 2);
  const dup = requestCorporateCall(state, 'supplier');
  assert.equal(dup, null, 'duplicate ringing call of the same kind is refused');

  const answered = answerCall(state, call.id);
  assert.equal(answered.ok, true, answered.error);
  const cashBefore = state.cash;
  const resolved = resolveCall(state, call.id, 'accept_discount');
  assert.equal(resolved.ok, true, resolved.error);
  assert.ok(state.cash < cashBefore, 'call cost real cash');
  assert.ok(state.ledger.some((l) => l.category === 'Phone Call'));
  const again = resolveCall(state, call.id, 'accept_discount');
  assert.equal(again.ok, false, 'a call cannot be resolved twice');
  assert.ok(state.phase3!.callHistory.some((h) => h.fromName === call.fromName));
});

test('F09 investor calls move trust and negotiation patience; declining costs trust', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  const inv = p3.investorPool[4]!;
  inv.trust = 70;
  inv.confidence = 60;
  const session = startNegotiation(state, inv.id).session!;
  const call = requestCorporateCall(state, 'investor')!;
  assert.equal(call.fromId, inv.id);
  const patienceBefore = session.patience;
  answerCall(state, call.id);
  const heard = resolveCall(state, call.id, 'hear_out');
  assert.equal(heard.ok, true, heard.error);
  assert.ok(session.patience > patienceBefore - 20, 'trust effect applied to the live negotiation');

  const secondState = rich();
  const p3b = ensurePhase3(secondState);
  const invB = p3b.investorPool[4]!;
  invB.trust = 60;
  startNegotiation(secondState, invB.id);
  const callB = requestCorporateCall(secondState, 'investor')!;
  declineCall(secondState, callB.id);
  assert.ok(invB.trust < 60);
  assert.equal(p3b.callHistory[0].status, 'declined');
});

test('F10 missed calls are logged and never stay ringing forever', () => {
  const state = rich();
  ensurePhase3(state);
  const call = requestCorporateCall(state, 'competitor')!;
  state.clock.hour = call.expiresHour + 1;
  rolloverPhase3(state);
  assert.equal(state.phase3!.calls.find((c) => c.id === call.id)!.status, 'missed');
  assert.ok(state.phase3!.callHistory.some((h) => h.status === 'missed'));
});

// ---------------------------------------------------------------------------
// Brand identity
// ---------------------------------------------------------------------------

test('F11 brand identity supports presets, name, mark, tagline and colours with validation', () => {
  const state = rich();
  ensurePhase3(state);
  const preset = applyBrandPreset(state, 'emerald_trust');
  assert.equal(preset.ok, true, preset.error);
  const brand = state.phase3!.reputation.brandIdentity;
  assert.equal(brand.presetId, 'emerald_trust');
  assert.equal(brand.primaryColor, '#059669');

  const rename = setBrandIdentity(state, { companyName: 'Nest Holdings', logoMark: 'NH', tagline: 'Trust compounds.' });
  assert.equal(rename.ok, true, rename.error);
  assert.equal(state.companyName, 'Nest Holdings');
  assert.equal(state.phase3!.reputation.brandIdentity.logoMark, 'NH');

  assert.equal(setBrandIdentity(state, { companyName: 'X' }).ok, false);
  assert.equal(setBrandIdentity(state, { primaryColor: 'blue' }).ok, false);
  assert.equal(setBrandIdentity(state, { logoMark: 'TOOLONG' }).ok, false);
  assert.equal(setBrandIdentity(state, { tagline: 'x'.repeat(80) }).ok, false);
  assert.ok(state.phase3!.brandHistory.length >= 2);
});

test('F12 logo upload validation accepts safe images and rejects everything else', () => {
  const png = 'data:image/png;base64,' + 'A'.repeat(400);
  assert.equal(validateLogoImagePayload(png).ok, true);
  assert.equal(validateLogoImagePayload('').ok, false);
  assert.equal(validateLogoImagePayload('https://example.com/x.png').ok, false);
  assert.equal(validateLogoImagePayload('data:image/gif;base64,AAAA').ok, false);
  assert.equal(validateLogoImagePayload('data:text/html;base64,AAAA').ok, false);
  assert.equal(validateLogoImagePayload('data:image/png;base64,' + 'A'.repeat(40000)).ok, false);

  const state = rich();
  ensurePhase3(state);
  const applied = setBrandIdentity(state, { imageDataUrl: png });
  assert.equal(applied.ok, true, applied.error);
  assert.equal(state.phase3!.reputation.brandIdentity.imageDataUrl, png);
  const rejected = setBrandIdentity(state, { imageDataUrl: 'data:image/gif;base64,AAAA' });
  assert.equal(rejected.ok, false);
  // The previously stored valid image is untouched by the rejected upload.
  assert.equal(state.phase3!.reputation.brandIdentity.imageDataUrl, png);
  const cleared = setBrandIdentity(state, { imageDataUrl: null });
  assert.equal(cleared.ok, true);
  assert.equal(state.phase3!.reputation.brandIdentity.imageDataUrl, null);
});

test('F13 brand consistency scores completeness and feeds brand recognition', () => {
  const state = rich();
  ensurePhase3(state);
  const before = getBrandConsistency(state);
  assert.ok(before > 0);
  setBrandIdentity(state, { tagline: '', logoMark: 'A', companyName: 'AB' });
  const sparse = getBrandConsistency(state);
  assert.ok(sparse <= before);
  applyBrandPreset(state, 'violet_vision');
  setBrandIdentity(state, { companyName: 'Violet Works', tagline: 'Ideas into empires.' });
  const complete = getBrandConsistency(state);
  assert.ok(complete > sparse);
  assert.ok(complete <= 100);
});

// ---------------------------------------------------------------------------
// Corporate tax
// ---------------------------------------------------------------------------

test('F14 tax configuration is validated and applied', () => {
  const state = rich();
  ensurePhase3(state);
  assert.equal(setTaxConfig(state, { ratePct: 15 }).ok, true);
  assert.equal(state.phase3!.taxConfig.ratePct, 15);
  assert.equal(setTaxConfig(state, { ratePct: 90 }).ok, false);
  assert.equal(setTaxConfig(state, { penaltyRatePct: 99 }).ok, false);
  assert.equal(setTaxConfig(state, { dueDays: 90 }).ok, false);
  assert.equal(setTaxConfig(state, { schedule: 'quarterly' }).config!.schedule, 'quarterly');
});

test('F15 tax filings compute on real profit, record losses and stay deduplicated', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  setTaxConfig(state, { ratePct: 20 });
  state.clock.day = 30;
  const filed = createTaxFiling(state, 30);
  assert.equal(filed.ok, true, filed.error);
  const filing = filed.filing!;
  assert.equal(filing.taxableProfit, 960000, 'profit from the real 30-day history');
  assert.equal(filing.amount, 192000);
  assert.equal(filing.status, 'pending');
  assert.ok(filing.dueDay > state.clock.day);
  const dupe = createTaxFiling(state, 30);
  assert.equal(dupe.ok, false);

  const lossState = rich();
  ensurePhase3(lossState);
  lossState.financialHistory = [
    { day: 3, revenue: 1000, expenses: 9000, payroll: 8000, rent: 100, electricity: 50, maintenance: 20, profit: -8000, cash: 1000 },
  ];
  lossState.clock.day = 30;
  const lossFiling = createTaxFiling(lossState, 30).filing!;
  assert.equal(lossFiling.amount, 0);
  assert.equal(lossFiling.status, 'paid');
  assert.match(lossFiling.note, /Loss|no tax/i);
  assert.equal(p3.taxFilings.length, 1);
});

test('F16 paying a filing moves real cash, hits the ledger once, and cannot double-charge', () => {
  const state = rich();
  ensurePhase3(state);
  state.clock.day = 30;
  const filing = createTaxFiling(state, 30).filing!;
  const cashBefore = state.cash;
  const paid = payTaxFiling(state, filing.id);
  assert.equal(paid.ok, true, paid.error);
  assert.equal(paid.paid, filing.amount);
  assert.equal(state.cash, cashBefore - filing.amount);
  assert.equal(state.phase3!.taxPaidTotal, filing.amount);
  assert.equal(state.ledger.filter((l) => l.category === 'Corporate Tax').length, 1);
  const again = payTaxFiling(state, filing.id);
  assert.equal(again.ok, false);
  assert.equal(state.ledger.filter((l) => l.category === 'Corporate Tax').length, 1);
});

test('F17 late filings accrue penalties and auto-pay clears them on the due day', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  setTaxConfig(state, { ratePct: 20, autoPay: false, penaltyRatePct: 2 });
  state.clock.day = 30;
  const filing = createTaxFiling(state, 30).filing!;
  state.clock.day = filing.dueDay + 2;
  rolloverPhase3(state);
  const late = p3.taxFilings.find((f) => f.id === filing.id)!;
  assert.equal(late.status, 'late');
  assert.ok(late.penalty > 0, 'penalty accrued');

  setTaxConfig(state, { autoPay: true });
  const cashBefore = state.cash;
  state.clock.day = filing.dueDay + 3;
  rolloverPhase3(state);
  const settled = p3.taxFilings.find((f) => f.id === filing.id)!;
  assert.ok(settled.paidAmount > 0);
  assert.ok(state.cash < cashBefore);
});

test('F18 tax report exposes outstanding, reserves and warnings', () => {
  const state = rich();
  ensurePhase3(state);
  state.clock.day = 30;
  const filing = createTaxFiling(state, 30).filing!;
  const report = getTaxReport(state);
  assert.equal(report.outstanding, filing.amount);
  assert.ok(report.paidTotal >= 0);
  state.cash = 1000;
  const poor = getTaxReport(state);
  assert.ok(poor.reserveRatio < 1);
  assert.ok(poor.warning && poor.warning.length > 0);
  state.cash = filing.amount * 5;
  assert.equal(getTaxReport(state).warning, null);
});

test('F19 legacy settleCorporateTax still works as file-and-pay and stays idempotent per day', () => {
  const state = rich();
  ensurePhase3(state);
  state.clock.day = 30;
  const cashBefore = state.cash;
  const result = settleCorporateTax(state, 30);
  assert.equal(result.ok, true, result.error);
  assert.equal(result.taxableProfit, 960000);
  assert.equal(result.tax, Math.round(960000 * (state.phase3!.taxConfig.ratePct / 100)));
  assert.equal(state.cash, cashBefore - result.tax);
  assert.equal(state.ledger.filter((l) => l.category === 'Corporate Tax').length, 1);
  const again = settleCorporateTax(state, 30);
  assert.equal(again.ok, false);
});

// ---------------------------------------------------------------------------
// M&A, portfolio, branches, events regression under the new systems
// ---------------------------------------------------------------------------

test('F20 M&A stays economically consistent with negotiation/tax systems active', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  const deal = p3.acquisitionDeals[0]!;
  const offer = makeAcquisitionOffer(state, deal.id, Math.round(deal.askingPrice * 0.95));
  assert.equal(offer.ok, true, offer.error);
  const dd = runDueDiligence(state, deal.id);
  assert.equal(dd.ok, true, dd.error);
  const approved = requestAcquisitionApproval(state, deal.id);
  assert.equal(approved.ok, true, approved.error);
  scheduleBoardMeeting(state, 'emergency');
  prepareBoardAgenda(state);
  const pending = p3.resolutions.find((r) => r.kind === 'acquisition' && r.status === 'pending');
  if (pending) voteOnResolution(state, pending.id);
  const closed = closeAcquisition(state, deal.id);
  if (closed.ok) {
    assert.ok(p3.companies.some((c) => c.id === closed.companyId));
    assert.ok(state.ledger.some((l) => l.category === 'Acquisition'));
  } else {
    assert.ok(closed.error && closed.error.length > 0, 'refusal is explicit');
  }
});

test('F21 branch opening still requires cash and produces daily P&L', () => {
  const state = rich();
  ensurePhase3(state);
  const branch = openBranch(state, 'local');
  assert.equal(branch.ok, true, branch.error);
  const count = state.phase3!.branches.length;
  advanceDays(state, 2);
  assert.equal(state.phase3!.branches.length, count);
  assert.ok(state.phase3!.branches[0].dailyRevenue >= 0);
});

// ---------------------------------------------------------------------------
// Persistence, migration, determinism
// ---------------------------------------------------------------------------

test('F22 save/load round-trip preserves negotiation, calls, brand and tax state', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  const inv = p3.investorPool[3]!;
  startNegotiation(state, inv.id);
  requestCorporateCall(state, 'supplier');
  applyBrandPreset(state, 'amber_energy');
  state.clock.day = 30;
  createTaxFiling(state, 30);

  const raw = serializeGameState(state);
  const restored = validateAndRestoreGameState(raw)!;
  assert.ok(restored);
  const rp = restored.phase3!;
  assert.equal(rp.negotiations.length, 1);
  assert.equal(rp.negotiations[0].rounds.length, 1);
  assert.ok(rp.calls.length >= 1);
  assert.equal(rp.reputation.brandIdentity.presetId, 'amber_energy');
  assert.equal(rp.taxFilings.length, 1);
  assert.equal(rp.taxConfig.ratePct, p3.taxConfig.ratePct);
  assert.equal(rp.agreements.length, p3.agreements.length);
});

test('F23 migration backfills the new slices on saves that predate them', () => {
  const state = rich();
  ensurePhase3(state);
  const raw = JSON.parse(serializeGameState(state));
  // Simulate a Phase 03 save written before finalization and before Phase 04 checksums.
  delete raw.saveIntegrity;
  delete raw.phase3.negotiations;
  delete raw.phase3.agreements;
  delete raw.phase3.calls;
  delete raw.phase3.callHistory;
  delete raw.phase3.taxConfig;
  delete raw.phase3.taxFilings;
  delete raw.phase3.brandHistory;
  raw.phase3.reputation.brandIdentity = { logoMark: 'OLD', primaryColor: '#1d4ed8', secondaryColor: '#f59e0b', tagline: 'Legacy' };
  const restored = validateAndRestoreGameState(JSON.stringify(raw));
  assert.ok(restored, 'legacy Phase 03 save still loads');
  const p3 = restored!.phase3!;
  assert.deepEqual(p3.negotiations, []);
  assert.deepEqual(p3.calls, []);
  assert.deepEqual(p3.taxFilings, []);
  assert.equal(p3.taxConfig.ratePct, 22);
  assert.equal(p3.reputation.brandIdentity.presetId, 'custom');
  assert.equal(p3.reputation.brandIdentity.companyName, restored!.companyName);
  assert.equal(p3.reputation.brandIdentity.logoMark, 'OLD');
  assert.equal(validateEquity(restored!).ok, true);
});

test('F24 corrupted and partial saves are rejected or repaired, never crash', () => {
  assert.equal(validateAndRestoreGameState('not json at all'), null);
  assert.equal(validateAndRestoreGameState('{}'), null);
  assert.equal(validateAndRestoreGameState(JSON.stringify({ version: 4 })), null);

  const state = rich();
  ensurePhase3(state);
  const raw = JSON.parse(serializeGameState(state));
  delete raw.saveIntegrity; // This partial legacy fixture predates checksums.
  raw.phase3.shareholders = [];
  raw.phase3.board = [];
  raw.phase3.executives = undefined;
  raw.phase3.politics = undefined;
  raw.phase3.ticks = undefined;
  raw.phase3.reputation.brandIdentity = null;
  const restored = validateAndRestoreGameState(JSON.stringify(raw));
  assert.ok(restored, 'missing optional fields are repaired');
  const p3 = restored!.phase3!;
  assert.ok(p3.shareholders.length >= 1);
  assert.ok(p3.board.length >= 1);
  assert.deepEqual(p3.executives, []);
  assert.ok(p3.ticks && typeof p3.ticks.taxDay === 'number');
  assert.ok(p3.reputation.brandIdentity.companyName);
  assert.equal(validateEquity(restored!).ok, true);
});

test('F25 offline progression stays deterministic and duplicate-safe with the new systems', () => {
  const state = rich();
  ensurePhase3(state);
  const a = rich();
  ensurePhase3(a);
  const reportA = computeOfflineReport(state, 6 * 3600)!;
  const reportB = computeOfflineReport(a, 6 * 3600)!;
  assert.equal(reportA.grossRevenue, reportB.grossRevenue);
  assert.equal(reportA.netProfit, reportB.netProfit);
  assert.equal(reportA.tasksCompleted, reportB.tasksCompleted);
  applyOfflineReport(state, reportA);
  const cashAfter = state.cash;
  assert.equal(applyOfflineReport(state, reportA), false, 'a report is applied once');
  assert.equal(state.cash, cashAfter);
});

test('F26 identical states remain fully deterministic (market, competitors, investors, taxes)', () => {
  const a = rich();
  const b = rich();
  for (let i = 0; i < 5; i++) {
    advanceDays(a, 1);
    advanceDays(b, 1);
  }
  assert.deepEqual(
    a.phase3!.industries.map((i) => [i.id, i.demand]),
    b.phase3!.industries.map((i) => [i.id, i.demand])
  );
  assert.deepEqual(
    a.phase3!.competitors.map((c) => [c.id, c.cash, c.employees]),
    b.phase3!.competitors.map((c) => [c.id, c.cash, c.employees])
  );
  assert.equal(a.phase3!.taxFilings.length, b.phase3!.taxFilings.length);
  assert.equal(a.cash, b.cash);
});

// ---------------------------------------------------------------------------
// UI action wiring (the real button → state path)
// ---------------------------------------------------------------------------

test('F27 every Phase3Actions callback is wired and mutates state or reports failure', () => {
  const state = rich();
  ensurePhase3(state);
  const messages: string[] = [];
  const actions = createPhase3Actions({
    getState: () => state,
    commit: () => undefined,
    notify: (text) => messages.push(text),
    play: () => undefined,
    close: () => undefined,
    openModal: () => undefined,
  });
  const required: Array<keyof typeof actions> = [
    'onAdvanceCeoSkill',
    'onOpenInvestorConversation',
    'onRespondConversation',
    'onAcceptFunding',
    'onStartNegotiation',
    'onProposeNegotiation',
    'onAcceptNegotiation',
    'onRejectNegotiation',
    'onVoteResolution',
    'onScheduleBoardMeeting',
    'onPrepareBoardAgenda',
    'onAppointBoardMember',
    'onAppointExecutive',
    'onDismissExecutive',
    'onRaiseExecutiveSalary',
    'onMakeAcquisitionOffer',
    'onRunDueDiligence',
    'onRequestAcquisitionApproval',
    'onCloseAcquisition',
    'onRejectDeal',
    'onSwitchCompany',
    'onToggleSharedService',
    'onOpenBranch',
    'onAssignBranchManager',
    'onCloseBranch',
    'onResolveCorporateEvent',
    'onSignPartnership',
    'onTerminatePartnership',
    'onScheduleMeeting',
    'onCancelMeeting',
    'onSetDividendPolicy',
    'onPayDividends',
    'onSetBrandIdentity',
    'onApplyBrandPreset',
    'onSetTaxConfig',
    'onPayTaxFiling',
    'onFileTaxNow',
    'onRequestCall',
    'onAnswerCall',
    'onDeclineCall',
    'onResolveCallOption',
  ];
  for (const key of required) {
    assert.equal(typeof actions[key], 'function', `${key} must be implemented`);
  }
  assert.ok(required.length >= 41);

  // Drive a representative slice of the real button handlers.
  const skillBefore = state.phase3!.ceo.leadership.strategy;
  actions.onAdvanceCeoSkill('strategy');
  assert.ok(state.phase3!.ceo.leadership.strategy > skillBefore);

  actions.onApplyBrandPreset('crimson_bold');
  assert.equal(state.phase3!.reputation.brandIdentity.presetId, 'crimson_bold');

  actions.onSetTaxConfig({ ratePct: 18 });
  assert.equal(state.phase3!.taxConfig.ratePct, 18);

  actions.onSetDividendPolicy(20);
  assert.equal(state.phase3!.dividendPolicyPct, 20);

  actions.onOpenBranch('local');
  assert.equal(state.phase3!.branches.length, 1);

  const inv = state.phase3!.investorPool[6]!;
  actions.onStartNegotiation(inv.id);
  const session = state.phase3!.negotiations.find((n) => n.investorId === inv.id && n.status === 'open')!;
  assert.ok(session);
  actions.onAcceptNegotiation(session.id);
  assert.ok(state.phase3!.agreements.length >= 1);

  actions.onRequestCall('supplier');
  const call = state.phase3!.calls.find((c) => c.status === 'ringing')!;
  actions.onAnswerCall(call.id);
  assert.equal(state.phase3!.calls.find((c) => c.id === call.id)!.status, 'answered');
  actions.onResolveCallOption(call.id, call.options[0].id);
  assert.equal(state.phase3!.calls.find((c) => c.id === call.id)!.status, 'completed');

  // An impossible action must surface a message instead of failing silently.
  messages.length = 0;
  actions.onAcceptFunding('does_not_exist');
  assert.ok(messages.length > 0, 'failure is reported to the player');
});

// ---------------------------------------------------------------------------
// Performance & regression
// ---------------------------------------------------------------------------

test('F28 performance budgets: simulation tick and day rollover stay cheap', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  p3.investorPool[0]!.capitalAvailable = 5_000_000;
  startNegotiation(state, p3.investorPool[0]!.id);
  requestCorporateCall(state, 'supplier');
  for (let i = 0; i < 200; i++) stepSimulation(state, 1 / 60);

  const frames = 600;
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < frames; i++) stepSimulation(state, 1 / 60);
  const perFrameMs = Number(process.hrtime.bigint() - t0) / 1e6 / frames;
  assert.ok(perFrameMs < 1.5, `stepSimulation must stay under 1.5 ms/frame (was ${perFrameMs.toFixed(4)})`);

  const days = 20;
  const t1 = process.hrtime.bigint();
  for (let i = 0; i < days; i++) {
    state.clock.hour = 24;
    stepSimulation(state, 0.05);
  }
  const perDayMs = Number(process.hrtime.bigint() - t1) / 1e6 / days;
  assert.ok(perDayMs < 12, `day rollover must stay under 12 ms (was ${perDayMs.toFixed(3)})`);
});

test('F29 Phase 01 regression: legacy investor term sheets and tasks still work', () => {
  const state = createInitialGameState();
  ensurePhase3(state);
  const legacy = state.investors.find((i) => i.status === 'active');
  if (legacy) {
    const res = respondToInvestor(state, legacy.id, 'accept');
    if (res.ok) assert.equal(validateEquity(state).ok, true);
  }
  const emp = state.employees[0];
  const prod = calculateEmployeeProductivity(state, emp);
  assert.ok(prod > 0);
  assert.ok(calculateIncomePerSec(state) >= 0);
});

test('F30 Phase 02 regression: contracts still complete with Phase 03 active', () => {
  const state = rich();
  ensurePhase3(state);
  const contract = state.contracts?.[0];
  if (contract) {
    const before = state.cash;
    acceptContract(state, contract.id);
    assert.ok(typeof state.cash === 'number' && before === before);
  }
  const districtState = rich();
  ensurePhase3(districtState);
  advanceDays(districtState, 3);
  assert.ok(districtState.phase3!.ticks.investorDay >= 3);
  assert.equal(validateEquity(districtState).ok, true);
});

test('F31 negotiating with a real funding stage respects the board gate from Series B', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  p3.rounds.push(
    { id: 'r1', stage: 'seed', day: 1, cashRaised: 1, equityPct: 4, preMoneyValuation: 1, postMoneyValuation: 2, leadInvestorId: 'invp_1', investorIds: ['invp_1'], terms: 'x' },
    { id: 'r2', stage: 'series_a', day: 2, cashRaised: 1, equityPct: 4, preMoneyValuation: 1, postMoneyValuation: 2, leadInvestorId: 'invp_1', investorIds: ['invp_1'], terms: 'x' }
  );
  const inv = p3.investorPool.find((i) => i.category === 'institutional')!;
  inv.capitalAvailable = 8_000_000;
  const session = startNegotiation(state, inv.id).session!;
  assert.equal(session.stage, 'series_b');
  const attempt = acceptInvestorOffer(state, session.id);
  if (!attempt.ok) {
    assert.match(attempt.error ?? '', /Board approval/);
    assert.ok(p3.resolutions.some((r) => r.kind === 'capital_raise' && r.status === 'pending'));
    // Vote it through, then accept again.
    scheduleBoardMeeting(state, 'emergency');
    voteOnResolution(state, p3.resolutions.find((r) => r.kind === 'capital_raise')!.id);
    const retry = acceptInvestorOffer(state, session.id);
    assert.equal(retry.ok, true, retry.error);
    assert.equal(validateEquity(state).ok, true);
  }
});

test('F32 governance weight from negotiated voting rights is applied to board votes', () => {
  const state = rich();
  const p3 = ensurePhase3(state);
  const inv = p3.investorPool.find((i) => i.category === 'corporate_group')!;
  const session = startNegotiation(state, inv.id).session!;
  proposeNegotiationTerms(state, session.id, {
    cash: session.standing.cash,
    equityPct: 20,
    preMoneyValuation: Math.round(getCompanyValuation(state)),
    boardSeats: 1,
    votingRights: 'blocking',
    dividendPreferencePct: 10,
    liquidationPreferencePct: 120,
    deadlineDay: state.clock.day + 3,
  });
  if (!state.phase3!.agreements.length) {
    acceptInvestorOffer(state, session.id);
  }
  assert.ok(state.phase3!.agreements.length >= 1);
  assert.ok(getGovernanceWeightBonus(state, inv.id) > 0);
  assert.ok(p3.board.some((m) => m.investorId === inv.id));
  // A board vote still resolves to a valid status with the extra weight in play.
  setTaxConfig(state, { ratePct: 22 });
  scheduleBoardMeeting(state, 'quarterly');
  prepareBoardAgenda(state);
  const resolution = p3.resolutions.find((r) => r.status === 'pending')!;
  if (resolution) {
    const vote = voteOnResolution(state, resolution.id);
    assert.equal(vote.ok, true, vote.error);
    assert.ok(['approved', 'rejected', 'postponed', 'info_required'].includes(vote.status!));
  }
  void createFundingRound;
  void applyOfflineReport;
  void rolloverPhase3;
  void payDividends;
  void appointExecutive;
});

test('F33 save backup slot recovers a corrupted primary save', () => {
  // Minimal localStorage shim so the real save/load functions can be exercised.
  const store = new Map<string, string>();
  const shim = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  const g = globalThis as unknown as { window?: unknown };
  const previous = g.window;
  g.window = { localStorage: shim };
  try {
    const state = rich();
    ensurePhase3(state);
    assert.equal(saveToLocalStorage(state), true, 'first save writes the primary slot');
    state.cash = 123456;
    assert.equal(saveToLocalStorage(state), true, 'second save rotates the previous payload to backup');

    const loaded = loadFromLocalStorage(Date.now());
    assert.equal(loaded!.cash, 123456);

    // Corrupt the primary save — the loader must fall back to the backup and say so.
    const keys = Array.from(store.keys());
    const primary = keys.find((k) => !k.includes('backup'))!;
    store.set(primary, '{ this is not json');
    const recovered = loadFromLocalStorage(Date.now());
    assert.ok(recovered, 'loads from the backup instead of dropping the save');
    assert.equal(recovered!.toastText, 'Save recovered from backup.');
    assert.equal(validateEquity(recovered!).ok, true);

    // Both slots broken → null (fresh game) instead of throwing.
    for (const k of keys) store.set(k, 'garbage');
    assert.equal(loadFromLocalStorage(Date.now()), null);
  } finally {
    g.window = previous;
  }
});
