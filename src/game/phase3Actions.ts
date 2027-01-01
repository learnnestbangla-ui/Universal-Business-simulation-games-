/**
 * Phase 03 action layer.
 *
 * Every button in the CEO Office / Corporate Hub funnels through one of these callbacks.
 * Extracted from App.tsx so the full user-interaction → state-mutation path is testable
 * without a browser (see `phase3Actions.test.ts`): no UI control can be "wired" without an
 * action here, and every action reports failures instead of silently doing nothing.
 */
import {
  acceptInvestorOffer,
  answerCall,
  appointExecutive,
  appointIndependentBoardMember,
  applyBrandPreset,
  assignBranchManager,
  cancelMeeting,
  closeAcquisition,
  closeBranch,
  createFundingRound,
  declineCall,
  dismissExecutive,
  improveCeoSkill,
  makeAcquisitionOffer,
  openBranch,
  openInvestorConversation,
  payDividends,
  payTaxFiling,
  prepareBoardAgenda,
  proposeNegotiationTerms,
  raiseExecutiveSalary,
  rejectAcquisitionDeal,
  rejectNegotiation,
  requestAcquisitionApproval,
  requestCorporateCall,
  resolveCall,
  resolveCorporateEvent,
  respondToInvestorConversation,
  runDueDiligence,
  scheduleBoardMeeting,
  scheduleMeeting,
  setBrandIdentity,
  setDividendPolicy,
  setTaxConfig,
  settleCorporateTax,
  signPartnership,
  startNegotiation,
  switchActiveCompany,
  terminatePartnership,
  toggleSharedService,
  voteOnResolution,
} from './phase3';
import type {
  BrandIdentity,
  CallKind,
  ExecutiveRole,
  FundingStage,
  InvestmentTerms,
  MeetingKind,
  TaxConfig,
} from './phase3Types';
import type { GameState, ModalId } from './types';

export interface Phase3Actions {
  onClose: () => void;
  onOpenModal: (id: ModalId) => void;
  onAdvanceCeoSkill: (skill: 'strategy' | 'finance' | 'people' | 'operations' | 'innovation') => void;
  onOpenInvestorConversation: (investorId: string, topic?: 'performance' | 'expansion' | 'funding' | 'concern' | 'withdrawal' | 'dividend') => void;
  onRespondConversation: (conversationId: string, optionId: string) => void;
  onAcceptFunding: (investorId: string) => void;
  onStartNegotiation: (investorId: string, stage?: FundingStage) => void;
  onProposeNegotiation: (sessionId: string, terms: Partial<InvestmentTerms>) => void;
  onAcceptNegotiation: (sessionId: string) => void;
  onRejectNegotiation: (sessionId: string) => void;
  onVoteResolution: (resolutionId: string) => void;
  onScheduleBoardMeeting: (kind: 'quarterly' | 'annual' | 'emergency') => void;
  onPrepareBoardAgenda: () => void;
  onAppointBoardMember: (seedIndex: number) => void;
  onAppointExecutive: (role: ExecutiveRole, employeeId: string) => void;
  onDismissExecutive: (execId: string) => void;
  onRaiseExecutiveSalary: (execId: string) => void;
  onMakeAcquisitionOffer: (dealId: string, amount: number) => void;
  onRunDueDiligence: (dealId: string) => void;
  onRequestAcquisitionApproval: (dealId: string) => void;
  onCloseAcquisition: (dealId: string) => void;
  onRejectDeal: (dealId: string) => void;
  onSwitchCompany: (companyId: string) => void;
  onToggleSharedService: (companyId: string, service: 'finance' | 'hr' | 'it' | 'marketing' | 'executive') => void;
  onOpenBranch: (tier: 'local' | 'regional' | 'national' | 'international') => void;
  onAssignBranchManager: (branchId: string, employeeId: string | null) => void;
  onCloseBranch: (branchId: string) => void;
  onResolveCorporateEvent: (eventId: string, optionId: string) => void;
  onSignPartnership: (index: number) => void;
  onTerminatePartnership: (id: string) => void;
  onScheduleMeeting: (kind: MeetingKind) => void;
  onCancelMeeting: (id: string) => void;
  onSetDividendPolicy: (pct: number) => void;
  onPayDividends: () => void;
  onSetBrandIdentity: (patch: Partial<BrandIdentity>) => void;
  onApplyBrandPreset: (presetId: string) => void;
  onSetTaxConfig: (patch: Partial<TaxConfig>) => void;
  onPayTaxFiling: (filingId: string) => void;
  onFileTaxNow: () => void;
  onRequestCall: (kind?: CallKind) => void;
  onAnswerCall: (callId: string) => void;
  onDeclineCall: (callId: string) => void;
  onResolveCallOption: (callId: string, optionId: string) => void;
}

export type Phase3Sound = 'click' | 'cash' | 'upgrade' | 'levelup' | 'notify' | 'error';

export interface Phase3ActionContext {
  /** Always returns the live game state (never a stale copy). */
  getState: () => GameState;
  /** Persist + re-render after a mutation. */
  commit: () => void;
  /** Player-facing feedback (toast). */
  notify: (text: string) => void;
  /** Optional audio hook. */
  play?: (sound: Phase3Sound) => void;
  close: () => void;
  openModal: (id: ModalId) => void;
}

/** 25 legacy actions + the finalization additions, all backed by validated simulation calls. */
export function createPhase3Actions(ctx: Phase3ActionContext): Phase3Actions {
  const state = () => ctx.getState();
  const play = (sound: Phase3Sound) => ctx.play?.(sound);
  const ok = (sound: Phase3Sound, text?: string) => {
    play(sound);
    if (text) ctx.notify(text);
    ctx.commit();
  };
  const fail = (error?: string, fallback = 'That action is not available right now.') => {
    play('error');
    ctx.notify(error ?? fallback);
    ctx.commit();
  };

  return {
    onClose: ctx.close,
    onOpenModal: ctx.openModal,

    // ---------------- CEO ----------------
    onAdvanceCeoSkill: (skill) => {
      improveCeoSkill(state(), skill, 1);
      ok('upgrade', `CEO ${skill} improved.`);
    },

    // ---------------- Investors & negotiation ----------------
    onOpenInvestorConversation: (investorId, topic) => {
      const r = openInvestorConversation(state(), investorId, topic);
      if (r.ok) ok('notify');
      else fail(r.error);
    },
    onRespondConversation: (conversationId, optionId) => {
      const r = respondToInvestorConversation(state(), conversationId, optionId);
      if (r.ok) ok('upgrade', r.outcome);
      else fail(r.error);
    },
    onAcceptFunding: (investorId) => {
      const r = createFundingRound(state(), investorId);
      if (r.ok) ok('levelup', `Funding closed: +${(r.cashRaised ?? 0).toLocaleString()} for ${r.equityPct}%`);
      else fail(r.error);
    },
    onStartNegotiation: (investorId, stage) => {
      const r = startNegotiation(state(), investorId, stage);
      if (r.ok) ok('notify', r.session ? `${r.session.investorId} negotiation opened.` : 'Negotiation opened.');
      else fail(r.error);
    },
    onProposeNegotiation: (sessionId, terms) => {
      const r = proposeNegotiationTerms(state(), sessionId, terms);
      if (r.ok) ok(r.verdict === 'counter' ? 'notify' : 'levelup', r.message);
      else fail(r.error);
    },
    onAcceptNegotiation: (sessionId) => {
      const r = acceptInvestorOffer(state(), sessionId);
      if (r.ok) {
        ok('levelup', r.agreement ? `Signed: +${r.agreement.cashRaised.toLocaleString()} for ${r.agreement.equityPct}%` : 'Agreement signed.');
      } else {
        fail(r.error);
      }
    },
    onRejectNegotiation: (sessionId) => {
      const r = rejectNegotiation(state(), sessionId);
      if (r.ok) ok('click', 'You walked away from the negotiation.');
      else fail(r.error);
    },

    // ---------------- Board ----------------
    onVoteResolution: (resolutionId) => {
      const r = voteOnResolution(state(), resolutionId);
      if (r.ok) ok('notify', r.status ? `Board ${r.status}${r.note ? `: ${r.note}` : ''}` : undefined);
      else fail(r.error);
    },
    onScheduleBoardMeeting: (kind) => {
      const r = scheduleBoardMeeting(state(), kind);
      if (r.ok) ok('notify', 'Board meeting scheduled.');
      else fail(r.error);
    },
    onPrepareBoardAgenda: () => {
      const r = prepareBoardAgenda(state());
      ok('notify', `${r.resolutions.length} resolution(s) tabled.`);
    },
    onAppointBoardMember: (seedIndex) => {
      const r = appointIndependentBoardMember(state(), seedIndex);
      if (r.ok) ok('upgrade', `${r.member?.name ?? 'Director'} joined the board.`);
      else fail(r.error);
    },

    // ---------------- Executives ----------------
    onAppointExecutive: (role, employeeId) => {
      if (!employeeId) {
        ctx.notify('Select an employee first.');
        return;
      }
      const r = appointExecutive(state(), role, employeeId);
      if (r.ok) ok('upgrade', r.pendingBoard ? `${role} appointment tabled for board approval.` : `${role} appointed.`);
      else fail(r.error);
    },
    onDismissExecutive: (execId) => {
      const r = dismissExecutive(state(), execId);
      if (r.ok) ok('click');
      else fail(r.error);
    },
    onRaiseExecutiveSalary: (execId) => {
      const r = raiseExecutiveSalary(state(), execId, 10);
      if (r.ok) ok('cash', 'Pay review approved (+10%).');
      else fail(r.error);
    },

    // ---------------- M&A ----------------
    onMakeAcquisitionOffer: (dealId, amount) => {
      const r = makeAcquisitionOffer(state(), dealId, amount);
      if (r.ok) ok('notify', r.message);
      else fail(r.error);
    },
    onRunDueDiligence: (dealId) => {
      const r = runDueDiligence(state(), dealId);
      if (r.ok) ok('notify', r.findings);
      else fail(r.error);
    },
    onRequestAcquisitionApproval: (dealId) => {
      const r = requestAcquisitionApproval(state(), dealId);
      if (r.ok) ok('notify', 'Board resolution opened for the acquisition.');
      else fail(r.error);
    },
    onCloseAcquisition: (dealId) => {
      const r = closeAcquisition(state(), dealId);
      if (r.ok) ok('levelup', 'Acquisition closed — company added to the portfolio.');
      else fail(r.error);
    },
    onRejectDeal: (dealId) => {
      const r = rejectAcquisitionDeal(state(), dealId);
      if (r.ok) ok('click');
      else fail(r.error);
    },

    // ---------------- Portfolio / branches ----------------
    onSwitchCompany: (companyId) => {
      const r = switchActiveCompany(state(), companyId);
      if (r.ok) ok('click');
      else fail(r.error);
    },
    onToggleSharedService: (companyId, service) => {
      const r = toggleSharedService(state(), companyId, service);
      if (r.ok) ok('click');
      else fail(r.error);
    },
    onOpenBranch: (tier) => {
      const r = openBranch(state(), tier);
      if (r.ok) ok('levelup', `${r.branch?.locationName ?? 'Branch'} opened!`);
      else fail(r.error);
    },
    onAssignBranchManager: (branchId, employeeId) => {
      const r = assignBranchManager(state(), branchId, employeeId);
      if (r.ok) ok('click');
      else fail(r.error);
    },
    onCloseBranch: (branchId) => {
      const r = closeBranch(state(), branchId);
      if (r.ok) ok('click');
      else fail(r.error);
    },

    // ---------------- Events / partnerships / meetings ----------------
    onResolveCorporateEvent: (eventId, optionId) => {
      const r = resolveCorporateEvent(state(), eventId, optionId);
      if (r.ok) ok('upgrade', r.outcome);
      else fail(r.error);
    },
    onSignPartnership: (index) => {
      const r = signPartnership(state(), index);
      if (r.ok) ok('upgrade', `Partnership signed with ${r.partnership?.partnerName ?? 'partner'}.`);
      else fail(r.error);
    },
    onTerminatePartnership: (id) => {
      const r = terminatePartnership(state(), id);
      if (r.ok) ok('click');
      else fail(r.error);
    },
    onScheduleMeeting: (kind) => {
      const r = scheduleMeeting(state(), kind);
      if (r.ok) ok('notify', `${r.meeting?.title ?? 'Meeting'} scheduled.`);
      else fail(r.error);
    },
    onCancelMeeting: (id) => {
      const r = cancelMeeting(state(), id);
      if (r.ok) ok('click');
      else fail(r.error);
    },

    // ---------------- Dividends ----------------
    onSetDividendPolicy: (pct) => {
      setDividendPolicy(state(), pct);
      ok('click');
    },
    onPayDividends: () => {
      const r = payDividends(state(), true);
      if (r.ok) ok('cash', `Dividend paid: $${r.paid.toLocaleString()}`);
      else fail(r.error);
    },

    // ---------------- Brand ----------------
    onSetBrandIdentity: (patch) => {
      const r = setBrandIdentity(state(), patch);
      if (r.ok) ok('click');
      else fail(r.error);
    },
    onApplyBrandPreset: (presetId) => {
      const r = applyBrandPreset(state(), presetId);
      if (r.ok) ok('click', 'Brand preset applied.');
      else fail(r.error);
    },

    // ---------------- Tax ----------------
    onSetTaxConfig: (patch) => {
      const r = setTaxConfig(state(), patch);
      if (r.ok) ok('click');
      else fail(r.error);
    },
    onPayTaxFiling: (filingId) => {
      const r = payTaxFiling(state(), filingId);
      if (r.ok) ok('cash', `Tax paid: $${(r.paid ?? 0).toLocaleString()}`);
      else fail(r.error);
    },
    onFileTaxNow: () => {
      const r = settleCorporateTax(state());
      if (r.ok) ok('cash', `Tax filed: $${r.tax.toLocaleString()}`);
      else fail(r.error, r.error);
    },

    // ---------------- Calls ----------------
    onRequestCall: (kind) => {
      const call = requestCorporateCall(state(), kind);
      if (call) ok('notify', `Incoming call: ${call.fromName}`);
      else {
        ctx.notify('No one is calling right now.');
        ctx.commit();
      }
    },
    onAnswerCall: (callId) => {
      const r = answerCall(state(), callId);
      if (r.ok) ok('click');
      else fail(r.error);
    },
    onDeclineCall: (callId) => {
      const r = declineCall(state(), callId);
      if (r.ok) ok('click', 'Call declined.');
      else fail(r.error);
    },
    onResolveCallOption: (callId, optionId) => {
      const r = resolveCall(state(), callId, optionId);
      if (r.ok) ok('upgrade', r.outcome);
      else fail(r.error);
    },
  };
}
