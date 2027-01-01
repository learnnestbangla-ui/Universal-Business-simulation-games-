import React, { useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Briefcase,
  Building2,
  Globe2,
  Handshake,
  LineChart,
  MessageSquare,
  Shield,
  Target,
  TrendingUp,
  UserCog,
  Users,
} from 'lucide-react';
import { EXECUTIVE_ROLES, FUNDING_STAGE_INFO, INVESTOR_CATEGORY_INFO, MEETING_KIND_INFO, SHARED_SERVICE_INFO, BRANCH_TIERS, BOARD_CANDIDATE_SEEDS, CEO_LEADERSHIP_LABELS } from '../game/phase3Config';
import {
  getAvailableFundingStage,
  getBranchSetupQuote,
  getCompanyValuation,
  getDailyProfitEstimate,
  getDailyRevenueEstimate,
  getExecutive,
  getPendingResolutions,
  getReputationScore,
  getSuggestedInvestmentTerms,
  validateEquity,
} from '../game/phase3';
import { formatCompactMoney, formatMoney } from '../game/core';
import type { ExecutiveRole, FundingStage, MeetingKind } from '../game/phase3Types';
import type { GameState, ModalId } from '../game/types';
import { ClayModal } from './ClayModal';

export interface Phase3Actions {
  onClose: () => void;
  onOpenModal: (id: ModalId) => void;
  onAdvanceCeoSkill: (skill: 'strategy' | 'finance' | 'people' | 'operations' | 'innovation') => void;
  onOpenInvestorConversation: (investorId: string, topic?: 'performance' | 'expansion' | 'funding' | 'concern' | 'withdrawal' | 'dividend') => void;
  onRespondConversation: (conversationId: string, optionId: string) => void;
  onAcceptFunding: (investorId: string) => void;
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
  onSetBrandIdentity: (patch: { tagline?: string; primaryColor?: string; logoMark?: string }) => void;
}

interface Props {
  state: GameState;
  activeModal: ModalId;
  actions: Phase3Actions;
}

const TABS = [
  { id: 'investors', label: 'Investors', icon: TrendingUp },
  { id: 'funding', label: 'Funding', icon: Banknote },
  { id: 'board', label: 'Board', icon: Shield },
  { id: 'executives', label: 'Executives', icon: UserCog },
  { id: 'competitors', label: 'Rivals', icon: Target },
  { id: 'market', label: 'Market', icon: LineChart },
  { id: 'acquisitions', label: 'M&A', icon: Briefcase },
  { id: 'companies', label: 'Portfolio', icon: Building2 },
  { id: 'branches', label: 'Branches', icon: Globe2 },
  { id: 'reputation', label: 'Brand', icon: Users },
  { id: 'events', label: 'Events', icon: AlertTriangle },
  { id: 'partnerships', label: 'Partners', icon: Handshake },
  { id: 'meetings', label: 'Meetings', icon: MessageSquare },
] as const;

type TabId = (typeof TABS)[number]['id'];

function Stat({ label, value, tone = 'text-[#1e3a8a]' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="clay-card rounded-xl px-2 py-1.5">
      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`font-display tabular-nums text-sm font-extrabold ${tone}`}>{value}</div>
    </div>
  );
}

function Bar({ pct, tone = 'from-[#38bdf8] to-[#2563eb]' }: { pct: number; tone?: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full border border-white bg-[#dbeafe]">
      <div className={`h-full rounded-full bg-gradient-to-r ${tone}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

export function Phase3Modals({ state, activeModal, actions }: Props) {
  const [tab, setTab] = useState<TabId>('investors');
  const [offerDrafts, setOfferDrafts] = useState<Record<string, string>>({});
  const [execRole, setExecRole] = useState<ExecutiveRole>('COO');
  const [execEmployee, setExecEmployee] = useState<string>('');
  const [managerDrafts, setManagerDrafts] = useState<Record<string, string>>({});
  const [dividendDraft, setDividendDraft] = useState('15');
  const p3 = state.phase3;
  if (!p3) return null;

  if (activeModal === 'ceo') {
    const ceo = p3.ceo;
    return (
      <ClayModal title="CEO Office" subtitle="Executive desk · schedule · leadership · decisions" headerAccent="purple" onClose={actions.onClose} maxWidthClass="max-w-3xl">
        <div className="space-y-3">
          <div className="clay-card rounded-2xl p-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-display text-lg font-extrabold text-[#1e3a8a]">{ceo.name}</div>
                <div className="text-xs font-bold text-slate-500">
                  Level {ceo.level} · CEO reputation {Math.round(ceo.reputation)}% · {ceo.daysInOffice} days in office
                </div>
              </div>
              <div className="rounded-xl bg-purple-100 px-2 py-1 text-[11px] font-extrabold text-purple-700">
                {ceo.activity.replace(/_/g, ' ')}
              </div>
            </div>
            <div className="mt-2">
              <Bar pct={(ceo.xp / Math.max(1, ceo.xpToNext)) * 100} tone="from-[#c084fc] to-[#7c3aed]" />
              <div className="mt-1 text-[10px] font-bold text-slate-500">
                {ceo.xp}/{ceo.xpToNext} CEO XP · {ceo.scheduleSlotLabel} ({ceo.meetingsAttended} meetings · {ceo.investorMeetingsHeld} investor meetings)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(Object.keys(CEO_LEADERSHIP_LABELS) as Array<keyof typeof CEO_LEADERSHIP_LABELS>).map((skill) => (
              <button
                key={skill}
                type="button"
                onClick={() => actions.onAdvanceCeoSkill(skill)}
                className="clay-card cursor-pointer rounded-xl p-2 text-left"
              >
                <div className="flex items-center justify-between text-[11px] font-extrabold text-[#1e3a8a]">
                  <span>{CEO_LEADERSHIP_LABELS[skill]}</span>
                  <span className="tabular-nums">{Math.round(ceo.leadership[skill])}</span>
                </div>
                <div className="mt-1">
                  <Bar pct={ceo.leadership[skill]} tone="from-[#fbbf24] to-[#d97706]" />
                </div>
                <div className="mt-0.5 text-[9px] font-bold text-slate-400">Train +1 (costs focus)</div>
              </button>
            ))}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="clay-card rounded-2xl p-3">
              <div className="font-display text-sm font-extrabold text-[#1e3a8a]">Today&apos;s Schedule</div>
              <ul className="mt-1.5 space-y-1 text-[11px] font-bold text-slate-600">
                {ceo.schedule.map((slot) => (
                  <li key={slot.label} className={slot.label === ceo.scheduleSlotLabel ? 'text-[#7c3aed]' : ''}>
                    {String(Math.floor(slot.startHour)).padStart(2, '0')}:00–{String(Math.floor(slot.endHour)).padStart(2, '0')}:00 · {slot.label}
                    <span className="text-slate-400"> · {slot.location}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="clay-card rounded-2xl p-3">
              <div className="font-display text-sm font-extrabold text-[#1e3a8a]">Decision History</div>
              {ceo.decisions.length === 0 ? (
                <p className="mt-1 text-[11px] font-bold text-slate-500">No executive decisions yet. Meet investors, vote board resolutions or resolve a crisis.</p>
              ) : (
                <ul className="mt-1.5 max-h-40 space-y-1.5 overflow-y-auto ube-scroll pr-1">
                  {ceo.decisions.slice(0, 12).map((d) => (
                    <li key={d.id} className="rounded-lg bg-blue-50/70 p-1.5 text-[11px] font-bold text-slate-700">
                      <span className="text-[#1d4ed8]">Day {d.day}</span> · {d.title} → {d.choice}
                      <div className="text-[10px] font-semibold text-slate-500">{d.impact}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="clay-card rounded-2xl p-3">
            <div className="font-display text-sm font-extrabold text-[#1e3a8a]">CEO Achievements</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {ceo.achievements.length === 0 && <span className="text-[11px] font-bold text-slate-500">Locked — close a funding round, build a board, acquire a company…</span>}
              {ceo.achievements.map((a) => (
                <span key={a.id} className="rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-extrabold text-amber-800" title={a.description}>
                  🏆 {a.title}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => actions.onOpenModal('empire')} className="clay-btn-blue cursor-pointer rounded-xl py-2 font-display text-sm font-extrabold">
              Corporate Hub
            </button>
            <button type="button" onClick={() => actions.onOpenModal('investors')} className="clay-btn-purple cursor-pointer rounded-xl py-2 font-display text-sm font-extrabold">
              Legacy Term Sheets
            </button>
          </div>
        </div>
      </ClayModal>
    );
  }

  if (activeModal !== 'empire') return null;

  const valuation = getCompanyValuation(state);
  const equity = validateEquity(state);
  const revenue = getDailyRevenueEstimate(state);
  const profit = getDailyProfitEstimate(state);
  const reputation = getReputationScore(state);
  const activeCompany = p3.companies.find((c) => c.id === p3.activeCompanyId) ?? p3.companies[0];

  return (
    <ClayModal
      title="Corporate Hub"
      subtitle={`${state.companyName} · ${formatCompactMoney(valuation)} valuation · ${Math.round(reputation)}% reputation`}
      headerAccent="blue"
      onClose={actions.onClose}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          <Stat label="Cash" value={formatCompactMoney(state.cash)} />
          <Stat label="Revenue/d" value={formatCompactMoney(revenue)} />
          <Stat label="Profit/d" value={formatCompactMoney(profit)} tone={profit >= 0 ? 'text-[#16a34a]' : 'text-[#dc2626]'} />
          <Stat label="Valuation" value={formatCompactMoney(valuation)} tone="text-[#7c3aed]" />
          <Stat label="CEO Own" value={`${Math.round(equity.ceoPct)}%`} />
          <Stat label="Market" value={p3.market.phase} tone="text-[#0284c7]" />
        </div>

        <div className="flex flex-wrap gap-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`${active ? 'clay-btn-blue' : 'clay-nav-btn text-[#1e3a8a]'} flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-extrabold`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
                {t.id === 'board' && getPendingResolutions(state).length > 0 && (
                  <span className="ml-0.5 rounded-full bg-[#ef4444] px-1 text-[9px] text-white">{getPendingResolutions(state).length}</span>
                )}
                {t.id === 'events' && p3.corporateEvents.filter((e) => e.status === 'open').length > 0 && (
                  <span className="ml-0.5 rounded-full bg-[#ef4444] px-1 text-[9px] text-white">{p3.corporateEvents.filter((e) => e.status === 'open').length}</span>
                )}
                {t.id === 'investors' && p3.conversations.filter((c) => c.status === 'open').length > 0 && (
                  <span className="ml-0.5 rounded-full bg-[#f59e0b] px-1 text-[9px] text-white">{p3.conversations.filter((c) => c.status === 'open').length}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* ---------------- INVESTORS ---------------- */}
        {tab === 'investors' && (
          <div className="space-y-2">
            {p3.conversations.filter((c) => c.status === 'open').map((convo) => {
              const inv = p3.investorPool.find((i) => i.id === convo.investorId);
              return (
                <div key={convo.id} className="clay-card rounded-2xl border-2 border-amber-200 p-2.5">
                  <div className="flex items-center justify-between">
                    <div className="font-display text-sm font-extrabold text-[#1e3a8a]">
                      {inv?.name} <span className="text-[10px] font-bold text-slate-500">· {inv?.firmName}</span>
                    </div>
                    <span className="rounded-lg bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-700">{convo.topic}</span>
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {convo.turns.map((turn) => (
                      <div key={turn.id} className={`rounded-xl px-2 py-1 text-[11px] font-bold ${turn.speaker.startsWith('You') ? 'ml-6 bg-blue-100 text-[#1e3a8a]' : 'mr-6 bg-slate-100 text-slate-700'}`}>
                        <span className="text-[9px] uppercase text-slate-400">{turn.speaker}</span>
                        <div>{turn.text}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-1.5 grid gap-1 sm:grid-cols-2">
                    {convo.options.map((opt) => (
                      <button key={opt.id} type="button" onClick={() => actions.onRespondConversation(convo.id, opt.id)} className="clay-btn-green cursor-pointer rounded-xl px-2 py-1.5 text-left text-[11px] font-extrabold">
                        {opt.label}
                        <span className="block text-[9px] font-semibold text-white/85">{opt.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            <div className="grid gap-2 sm:grid-cols-2">
              {p3.investorPool.map((inv) => {
                const info = INVESTOR_CATEGORY_INFO[inv.category];
                const terms = getSuggestedInvestmentTerms(state, inv.id);
                return (
                  <div key={inv.id} className="clay-card rounded-2xl p-2.5 text-[11px] font-bold">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-sm font-extrabold text-[#1e3a8a]">{inv.name}</div>
                        <div className="text-[10px] text-slate-500">{inv.firmName} · {info.label} · age {inv.age}</div>
                      </div>
                      <span className={`rounded-lg px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${inv.relationship === 'invested' ? 'bg-green-100 text-green-700' : inv.relationship === 'hostile' || inv.relationship === 'withdrawn' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
                        {inv.relationship}
                      </span>
                    </div>
                    <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-slate-600">
                      <span>Trust {Math.round(inv.trust)}%</span>
                      <span>Confidence {Math.round(inv.confidence)}%</span>
                      <span>Risk {inv.riskTolerance}</span>
                      <span>Style {inv.negotiationStyle}</span>
                      <span>Capital {formatCompactMoney(inv.capitalAvailable)}</span>
                      <span>Owns {inv.investedEquityPct.toFixed(1)}%</span>
                      <span className="col-span-2">Interests: {inv.industries.join(', ')}</span>
                      <span className="col-span-2">Expects {inv.expectedReturnPct}% return · {inv.personality}</span>
                    </div>
                    {terms && (
                      <div className="mt-1 rounded-lg bg-slate-100 p-1 text-[10px] text-slate-600">
                        Indicative: {formatMoney(terms.cash)} for {terms.equityPct.toFixed(1)}% ({FUNDING_STAGE_INFO[terms.stage].label})
                        {terms.equityPct < inv.minEquityPct && (
                          <span className="block font-extrabold text-[#dc2626]">
                            Capital too small for their {inv.minEquityPct}% minimum at this valuation
                          </span>
                        )}
                      </div>
                    )}
                    <div className="mt-1.5 flex gap-1">
                      <button type="button" onClick={() => actions.onOpenInvestorConversation(inv.id)} className="clay-btn-blue flex-1 cursor-pointer rounded-lg py-1 text-[10px] font-extrabold">
                        Message
                      </button>
                      <button type="button" onClick={() => actions.onAcceptFunding(inv.id)} className="clay-btn-green flex-1 cursor-pointer rounded-lg py-1 text-[10px] font-extrabold">
                        Take funding
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ---------------- FUNDING ---------------- */}
        {tab === 'funding' && (
          <div className="space-y-2">
            <div className="clay-card rounded-2xl p-3 text-[11px] font-bold text-slate-600">
              Next available stage: <span className="text-[#7c3aed]">{getAvailableFundingStage(state) ? FUNDING_STAGE_INFO[getAvailableFundingStage(state)!].label : 'All stages completed'}</span>
              {' · '}Pre-money valuation {formatMoney(valuation)} · CEO ownership {Math.round(equity.ceoPct)}% · equity valid: {equity.ok ? 'yes' : equity.error}
            </div>
            <div className="space-y-1.5">
              {p3.shareholders.map((sh) => (
                <div key={sh.id} className="clay-card flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] font-bold">
                  <span className="text-[#1e3a8a]">{sh.name} <span className="text-[10px] uppercase text-slate-400">{sh.kind}</span></span>
                  <span className="tabular-nums">{sh.equityPct.toFixed(1)}% · {formatCompactMoney(sh.investedCash)}</span>
                </div>
              ))}
            </div>
            <div className="clay-card rounded-2xl p-3">
              <div className="font-display text-sm font-extrabold text-[#1e3a8a]">Funding Rounds</div>
              {p3.rounds.length === 0 ? (
                <p className="text-[11px] font-bold text-slate-500">No rounds closed yet. Talk to an investor and accept terms.</p>
              ) : (
                <ul className="mt-1 space-y-1 text-[11px] font-bold text-slate-600">
                  {p3.rounds.map((r) => (
                    <li key={r.id}>
                      Day {r.day} · <span className="text-[#7c3aed]">{FUNDING_STAGE_INFO[r.stage].label}</span> · {formatMoney(r.cashRaised)} for {r.equityPct}% · pre-money {formatMoney(r.preMoneyValuation)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="clay-card rounded-2xl p-3">
              <div className="flex items-center justify-between">
                <div className="font-display text-sm font-extrabold text-[#1e3a8a]">Corporate Tax</div>
                <span className="text-[11px] font-extrabold text-[#dc2626]">{formatMoney(p3.taxPaidTotal ?? 0)} paid</span>
              </div>
              <p className="mt-1 text-[11px] font-bold text-slate-500">
                22% of the trailing 30-day profit is settled to the ledger automatically at each 30-day close.
              </p>
            </div>
            <div className="clay-card rounded-2xl p-3">
              <div className="flex items-center justify-between">
                <div className="font-display text-sm font-extrabold text-[#1e3a8a]">Dividend Policy</div>
                <span className="text-[11px] font-extrabold text-[#7c3aed]">{p3.dividendPolicyPct}% of monthly profit</span>
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={dividendDraft}
                  onChange={(e) => setDividendDraft(e.target.value)}
                  className="w-16 rounded-lg border border-blue-200 px-2 py-1 text-xs font-bold text-[#1e3a8a]"
                />
                <button type="button" onClick={() => actions.onSetDividendPolicy(Number(dividendDraft))} className="clay-btn-blue cursor-pointer rounded-lg px-2 py-1 text-[10px] font-extrabold">
                  Set policy
                </button>
                <button type="button" onClick={() => actions.onPayDividends()} className="clay-btn-gold cursor-pointer rounded-lg px-2 py-1 text-[10px] font-extrabold">
                  Pay dividend now
                </button>
              </div>
              {p3.dividends.length > 0 && (
                <ul className="mt-1.5 space-y-0.5 text-[10px] font-bold text-slate-600">
                  {p3.dividends.slice(0, 4).map((d) => (
                    <li key={d.id}>Day {d.day}: {formatMoney(d.totalAmount)} across {d.perShareholder.length} shareholders</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* ---------------- BOARD ---------------- */}
        {tab === 'board' && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1">
              <button type="button" onClick={() => actions.onScheduleBoardMeeting('quarterly')} className="clay-btn-blue cursor-pointer rounded-lg px-2 py-1 text-[10px] font-extrabold">Schedule quarterly meeting</button>
              <button type="button" onClick={() => actions.onScheduleBoardMeeting('emergency')} className="clay-btn-red cursor-pointer rounded-lg px-2 py-1 text-[10px] font-extrabold">Emergency meeting</button>
              <button type="button" onClick={() => actions.onPrepareBoardAgenda()} className="clay-btn-purple cursor-pointer rounded-lg px-2 py-1 text-[10px] font-extrabold">Table resolutions</button>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {p3.board.map((m) => (
                <div key={m.id} className="clay-card rounded-xl p-2 text-[11px] font-bold">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm text-[#1e3a8a]">{m.name}</span>
                    <span className="rounded-lg bg-slate-100 px-1.5 py-0.5 text-[9px] uppercase text-slate-600">{m.seat}</span>
                  </div>
                  <div className="text-[10px] text-slate-500">{m.expertise} · {m.experienceYears}y · power {m.votingPower}</div>
                  <div className="mt-1"><Bar pct={m.relationshipWithCeo} tone="from-[#4ade80] to-[#16a34a]" /></div>
                  <div className="text-[9px] text-slate-400">CEO relationship {Math.round(m.relationshipWithCeo)}% · stipend {formatMoney(m.stipendPerDay)}/d</div>
                </div>
              ))}
            </div>
            <div className="clay-card rounded-2xl p-3">
              <div className="font-display text-sm font-extrabold text-[#1e3a8a]">Pending Resolutions</div>
              {getPendingResolutions(state).length === 0 ? (
                <p className="text-[11px] font-bold text-slate-500">Nothing pending. Table resolutions or wait for the automatic 10-day board cycle.</p>
              ) : (
                <ul className="mt-1 space-y-1.5">
                  {getPendingResolutions(state).map((r) => (
                    <li key={r.id} className="rounded-lg bg-blue-50/70 p-1.5 text-[11px] font-bold text-slate-700">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#1e3a8a]">{r.title}</span>
                        <button type="button" onClick={() => actions.onVoteResolution(r.id)} className="clay-btn-green cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-extrabold">Vote</button>
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500">{r.description} · needs {r.requiredMajorityPct}%</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="clay-card rounded-2xl p-3">
              <div className="font-display text-sm font-extrabold text-[#1e3a8a]">Resolution History</div>
              <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto ube-scroll pr-1 text-[10px] font-bold text-slate-600">
                {p3.resolutions.filter((r) => r.status !== 'pending').slice(0, 10).map((r) => (
                  <li key={r.id}>Day {r.resolvedDay ?? r.createdDay}: {r.title} → <span className={r.status === 'approved' ? 'text-[#16a34a]' : 'text-[#dc2626]'}>{r.status}</span> <span className="text-slate-400">{r.outcomeNote}</span></li>
                ))}
              </ul>
            </div>
            <div className="grid gap-1 sm:grid-cols-2">
              {BOARD_CANDIDATE_SEEDS.map((c, idx) => (
                <button key={c.name} type="button" onClick={() => actions.onAppointBoardMember(idx)} className="clay-btn-purple cursor-pointer rounded-xl px-2 py-1.5 text-left text-[10px] font-extrabold">
                  Appoint {c.name} — {c.expertise} ({c.votingPower} power)
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ---------------- EXECUTIVES ---------------- */}
        {tab === 'executives' && (
          <div className="space-y-2">
            <div className="grid gap-1.5 sm:grid-cols-2">
              {EXECUTIVE_ROLES.map((def) => {
                const exec = getExecutive(state, def.role);
                return (
                  <div key={def.role} className="clay-card rounded-xl p-2 text-[11px] font-bold">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm text-[#1e3a8a]">{def.role}</span>
                      <span className={`rounded-lg px-1.5 py-0.5 text-[9px] uppercase ${exec ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>{exec ? 'filled' : 'vacant'}</span>
                    </div>
                    <div className="text-[10px] text-slate-500">{def.title} · {def.bonusText}</div>
                    {exec ? (
                      <>
                        <div className="mt-1 text-[11px] text-[#1e3a8a]">{exec.name} <span className="text-[10px] text-slate-500">({exec.personality} · {exec.managementStyle})</span></div>
                        <div className="grid grid-cols-2 gap-x-2 text-[10px] text-slate-600">
                          <span>Performance {exec.performance}</span>
                          <span>Loyalty {exec.loyalty}</span>
                          <span>Salary {formatMoney(exec.salaryPerDay)}/d</span>
                          <span>Domain {exec.skills.domain}</span>
                        </div>
                        {exec.reports[0] && <div className="mt-1 rounded-lg bg-slate-100 p-1 text-[10px] text-slate-600">{exec.reports[0]}</div>}
                        <div className="mt-1 flex gap-1">
                          <button type="button" onClick={() => actions.onRaiseExecutiveSalary(exec.id)} className="clay-btn-gold flex-1 cursor-pointer rounded-md py-0.5 text-[10px] font-extrabold">Pay review</button>
                          <button type="button" onClick={() => actions.onDismissExecutive(exec.id)} className="clay-btn-red flex-1 cursor-pointer rounded-md py-0.5 text-[10px] font-extrabold">Dismiss</button>
                        </div>
                      </>
                    ) : (
                      <div className="mt-1 flex gap-1">
                        <select value={execRole === def.role ? execEmployee : ''} onChange={(e) => { setExecRole(def.role); setExecEmployee(e.target.value); }} className="flex-1 rounded-lg border border-blue-200 px-1 py-0.5 text-[10px] font-bold text-[#1e3a8a]">
                          <option value="">Select employee…</option>
                          {state.employees.filter((e) => e.skill >= def.minSkill).map((e) => (
                            <option key={e.id} value={e.id}>{e.name} (skill {e.skill})</option>
                          ))}
                        </select>
                        <button type="button" onClick={() => actions.onAppointExecutive(def.role, execEmployee)} className="clay-btn-green cursor-pointer rounded-lg px-2 py-0.5 text-[10px] font-extrabold">Appoint</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-[10px] font-bold text-slate-500">
              Executives need skill ≥ role threshold. Once an investor holds a board seat, appointments require board approval (a resolution is tabled automatically).
            </p>
          </div>
        )}

        {/* ---------------- COMPETITORS ---------------- */}
        {tab === 'competitors' && (
          <div className="space-y-1.5">
            {p3.competitors.map((c) => (
              <div key={c.id} className="clay-card rounded-xl p-2 text-[11px] font-bold">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm text-[#1e3a8a]">{c.name}</span>
                  <span className={`rounded-lg px-1.5 py-0.5 text-[9px] uppercase ${c.condition === 'thriving' ? 'bg-green-100 text-green-700' : c.condition === 'distressed' ? 'bg-red-100 text-red-700' : c.condition === 'struggling' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{c.condition}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-2 text-[10px] text-slate-600 sm:grid-cols-4">
                  <span>{c.industry} · {c.strategy}</span>
                  <span>Share {c.marketSharePct}%</span>
                  <span>Revenue {formatCompactMoney(c.revenuePerDay)}/d</span>
                  <span>Cash {formatCompactMoney(c.cash)}</span>
                  <span>Staff {c.employees}/{c.officeCapacity}</span>
                  <span>Reputation {c.reputation}</span>
                  <span>Growth {c.growthRatePct}%</span>
                  <span>{c.lastActivity}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ---------------- MARKET ---------------- */}
        {tab === 'market' && (
          <div className="space-y-2">
            <div className="clay-card rounded-2xl p-3 text-[11px] font-bold text-slate-600">
              Phase <span className="text-[#0284c7]">{p3.market.phase}</span> · index {Math.round(p3.market.index)} · revenue ×{p3.market.revenueMultiplier.toFixed(2)} · valuation ×{p3.market.valuationMultiplier.toFixed(2)}
              <div className="text-[10px] text-slate-500">{p3.market.lastHeadline}</div>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {p3.industries.map((i) => (
                <div key={i.id} className="clay-card rounded-xl p-2 text-[11px] font-bold">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm text-[#1e3a8a]">{i.name}</span>
                    <span className="tabular-nums text-[10px] text-slate-500">demand {i.demand}</span>
                  </div>
                  <div className="mt-1"><Bar pct={i.demand} tone="from-[#38bdf8] to-[#0284c7]" /></div>
                  <div className="grid grid-cols-2 gap-x-2 text-[10px] text-slate-600">
                    <span>Growth {i.growthPct.toFixed(2)}%/d</span>
                    <span>Saturation {i.saturationPct}%</span>
                    <span>Price ×{i.priceIndex.toFixed(2)}</span>
                    <span>Cost ×{i.costIndex.toFixed(2)}</span>
                    <span>Tech {i.techTrend}</span>
                    <span>Disruption {i.disruptionRisk}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ---------------- ACQUISITIONS ---------------- */}
        {tab === 'acquisitions' && (
          <div className="space-y-2">
            {p3.acquisitionDeals.length === 0 && <p className="text-[11px] font-bold text-slate-500">No targets listed. Distressed competitors and inbound interest appear here.</p>}
            {p3.acquisitionDeals.map((deal) => (
              <div key={deal.id} className="clay-card rounded-2xl p-2.5 text-[11px] font-bold">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm text-[#1e3a8a]">{deal.targetName}</span>
                  <span className="rounded-lg bg-slate-100 px-1.5 py-0.5 text-[9px] uppercase text-slate-600">{deal.stage.replace('_', ' ')}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-2 text-[10px] text-slate-600 sm:grid-cols-4">
                  <span>{deal.industry}</span>
                  <span>{deal.employees} staff</span>
                  <span>Revenue {formatCompactMoney(deal.revenuePerDay)}/d</span>
                  <span>Debt {formatCompactMoney(deal.debt)}</span>
                  <span>Valuation {formatCompactMoney(deal.valuation)}</span>
                  <span>Asking {formatCompactMoney(deal.askingPrice)}</span>
                  <span>Reputation {deal.reputation}</span>
                  <span>Integration {formatCompactMoney(deal.integrationCost)}</span>
                </div>
                <div className="mt-1 text-[10px] font-semibold text-slate-500">{deal.note}</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  <input
                    type="number"
                    placeholder={String(deal.askingPrice)}
                    value={offerDrafts[deal.id] ?? ''}
                    onChange={(e) => setOfferDrafts({ ...offerDrafts, [deal.id]: e.target.value })}
                    className="w-24 rounded-lg border border-blue-200 px-1.5 py-0.5 text-[10px] font-bold text-[#1e3a8a]"
                  />
                  <button type="button" onClick={() => actions.onMakeAcquisitionOffer(deal.id, Number(offerDrafts[deal.id] ?? deal.askingPrice))} className="clay-btn-blue cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-extrabold">Offer</button>
                  <button type="button" onClick={() => actions.onRunDueDiligence(deal.id)} className="clay-btn-purple cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-extrabold">Due diligence</button>
                  <button type="button" onClick={() => actions.onRequestAcquisitionApproval(deal.id)} className="clay-btn-gold cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-extrabold">Board approval</button>
                  <button type="button" onClick={() => actions.onCloseAcquisition(deal.id)} className="clay-btn-green cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-extrabold">Close deal</button>
                  <button type="button" onClick={() => actions.onRejectDeal(deal.id)} className="clay-btn-red cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-extrabold">Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ---------------- COMPANIES ---------------- */}
        {tab === 'companies' && (
          <div className="space-y-2">
            {p3.companies.map((c) => (
              <div key={c.id} className={`clay-card rounded-xl p-2 text-[11px] font-bold ${c.id === p3.activeCompanyId ? 'border-2 border-[#7c3aed]' : ''}`}>
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm text-[#1e3a8a]">{c.name} {c.isHq ? '(HQ)' : ''}</span>
                  <span className="rounded-lg bg-slate-100 px-1.5 py-0.5 text-[9px] uppercase text-slate-600">{c.status}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-2 text-[10px] text-slate-600 sm:grid-cols-4">
                  <span>{c.industry}</span>
                  <span>Valuation {formatCompactMoney(c.valuation)}</span>
                  <span>Revenue {formatCompactMoney(c.revenuePerDay)}/d</span>
                  <span>Expenses {formatCompactMoney(c.expensePerDay)}/d</span>
                  <span>Staff {c.employees}</span>
                  <span>Reputation {Math.round(c.reputation)}</span>
                  <span>Performance {Math.round(c.performance)}</span>
                  <span>Integration {Math.round(c.integrationProgress * 100)}%</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {c.id !== p3.activeCompanyId && (
                    <button type="button" onClick={() => actions.onSwitchCompany(c.id)} className="clay-btn-blue cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-extrabold">Manage</button>
                  )}
                  {!c.isHq &&
                    (Object.keys(SHARED_SERVICE_INFO) as Array<keyof typeof SHARED_SERVICE_INFO>).map((svc) => (
                      <button
                        key={svc}
                        type="button"
                        onClick={() => actions.onToggleSharedService(c.id, svc)}
                        className={`${c.sharedServices[svc] ? 'clay-btn-green' : 'clay-nav-btn text-[#1e3a8a]'} cursor-pointer rounded-md px-1.5 py-0.5 text-[9px] font-extrabold`}
                        title={`${SHARED_SERVICE_INFO[svc].description} · ${formatMoney(SHARED_SERVICE_INFO[svc].dailyCost)}/d`}
                      >
                        {SHARED_SERVICE_INFO[svc].label} {c.sharedServices[svc] ? 'on' : 'off'}
                      </button>
                    ))}
                </div>
              </div>
            ))}
            <p className="text-[10px] font-bold text-slate-500">
              Active company: {activeCompany.name}. Shared services cost the group cash daily and reduce subsidiary expenses — subsidiaries trade independently using their own revenue, reputation and market demand.
            </p>
          </div>
        )}

        {/* ---------------- BRANCHES ---------------- */}
        {tab === 'branches' && (
          <div className="space-y-2">
            <div className="grid gap-1.5 sm:grid-cols-2">
              {BRANCH_TIERS.map((tier) => {
                const quote = getBranchSetupQuote(state, tier.tier);
                return (
                  <div key={tier.tier} className="clay-card rounded-xl p-2 text-[11px] font-bold">
                    <div className="font-display text-sm text-[#1e3a8a]">{tier.label}</div>
                    <div className="text-[10px] text-slate-500">Setup {formatMoney(quote.setupCost)} · fixed {formatMoney(quote.dailyExpense)}/d · projected {formatMoney(quote.dailyRevenue)}/d</div>
                    <div className="text-[10px] text-slate-500">Capacity {tier.capacity} · needs reputation {tier.minReputation}{tier.requiresBoard ? ' · board approval' : ''}</div>
                    <button
                      type="button"
                      disabled={!quote.eligible || state.cash < quote.setupCost}
                      onClick={() => actions.onOpenBranch(tier.tier)}
                      className="clay-btn-green mt-1 w-full cursor-pointer rounded-lg py-1 text-[10px] font-extrabold disabled:opacity-50"
                    >
                      {quote.eligible ? `Open (${formatMoney(quote.setupCost)})` : quote.error}
                    </button>
                  </div>
                );
              })}
            </div>
            {p3.branches.map((b) => (
              <div key={b.id} className="clay-card rounded-xl p-2 text-[11px] font-bold">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm text-[#1e3a8a]">{b.locationName} <span className="text-[10px] uppercase text-slate-500">{b.tier}</span></span>
                  <span className={`rounded-lg px-1.5 py-0.5 text-[9px] uppercase ${b.active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>{b.active ? 'active' : 'closed'}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-2 text-[10px] text-slate-600 sm:grid-cols-4">
                  <span>Revenue {formatCompactMoney(b.dailyRevenue)}/d</span>
                  <span>Cost {formatCompactMoney(b.dailyExpense)}/d</span>
                  <span>Performance {Math.round(b.performance)}</span>
                  <span>Local reputation {Math.round(b.localReputation)}</span>
                  <span>Staff {b.employees}/{b.capacity}</span>
                  <span>Manager {b.managerName ?? 'unassigned'}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <select
                    value={managerDrafts[b.id] ?? b.managerEmployeeId ?? ''}
                    onChange={(e) => setManagerDrafts({ ...managerDrafts, [b.id]: e.target.value })}
                    className="rounded-lg border border-blue-200 px-1 py-0.5 text-[10px] font-bold text-[#1e3a8a]"
                  >
                    <option value="">No manager</option>
                    {state.employees.slice(0, 20).map((e) => (
                      <option key={e.id} value={e.id}>{e.name} (skill {e.skill})</option>
                    ))}
                  </select>
                  <button type="button" onClick={() => actions.onAssignBranchManager(b.id, managerDrafts[b.id] || null)} className="clay-btn-blue cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-extrabold">Assign</button>
                  {b.active && (
                    <button type="button" onClick={() => actions.onCloseBranch(b.id)} className="clay-btn-red cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-extrabold">Close branch</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ---------------- REPUTATION ---------------- */}
        {tab === 'reputation' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {(['company', 'customerTrust', 'employeeSatisfaction', 'investorConfidence', 'marketCredibility', 'brandRecognition', 'reliability'] as const).map((key) => (
                <div key={key} className="clay-card rounded-xl p-2">
                  <div className="text-[10px] font-bold uppercase text-slate-500">{key.replace(/([A-Z])/g, ' $1')}</div>
                  <div className="font-display tabular-nums text-sm font-extrabold text-[#1e3a8a]">{Math.round(p3.reputation[key])}</div>
                  <Bar pct={p3.reputation[key]} tone="from-[#fbbf24] to-[#d97706]" />
                </div>
              ))}
            </div>
            <div className="clay-card rounded-2xl p-3">
              <div className="font-display text-sm font-extrabold text-[#1e3a8a]">Brand Identity</div>
              <div className="mt-1 flex items-center gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl font-display text-xs font-extrabold text-white" style={{ background: p3.reputation.brandIdentity.primaryColor }}>
                  {p3.reputation.brandIdentity.logoMark}
                </div>
                <input
                  defaultValue={p3.reputation.brandIdentity.tagline}
                  onBlur={(e) => actions.onSetBrandIdentity({ tagline: e.target.value })}
                  className="flex-1 rounded-lg border border-blue-200 px-2 py-1 text-xs font-bold text-[#1e3a8a]"
                  aria-label="Brand tagline"
                />
                <input
                  type="color"
                  defaultValue={p3.reputation.brandIdentity.primaryColor}
                  onChange={(e) => actions.onSetBrandIdentity({ primaryColor: e.target.value })}
                  className="h-8 w-10 cursor-pointer rounded-lg border border-blue-200"
                  aria-label="Brand colour"
                />
              </div>
            </div>
            <div className="clay-card rounded-2xl p-3">
              <div className="font-display text-sm font-extrabold text-[#1e3a8a]">Reputation History</div>
              <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto ube-scroll pr-1 text-[10px] font-bold text-slate-600">
                {p3.reputation.history.slice(0, 12).map((h) => (
                  <li key={h.id}>Day {h.day}: {h.metric} {h.delta > 0 ? '+' : ''}{h.delta} — {h.reason}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* ---------------- EVENTS ---------------- */}
        {tab === 'events' && (
          <div className="space-y-2">
            {p3.corporateEvents.filter((e) => e.status === 'open').length === 0 && (
              <p className="text-[11px] font-bold text-slate-500">No active corporate events. Events are raised only when real conditions trigger them (low cash, unhappy staff, investor concern, competitor pressure…).</p>
            )}
            {p3.corporateEvents.filter((e) => e.status === 'open').map((ev) => (
              <div key={ev.id} className={`clay-card rounded-2xl p-2.5 ${ev.severity === 'critical' ? 'border-2 border-red-300' : ''}`}>
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm text-[#1e3a8a]">{ev.title}</span>
                  <span className="rounded-lg bg-red-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-red-700">{ev.severity}</span>
                </div>
                <p className="mt-1 text-[11px] font-bold text-slate-600">{ev.description}</p>
                <div className="text-[10px] font-semibold text-slate-500">Trigger: {ev.triggerReason} · stakeholders: {ev.stakeholders.join(', ')} · expires day {ev.expiresDay}</div>
                <div className="mt-1.5 grid gap-1 sm:grid-cols-2">
                  {ev.options.map((opt) => (
                    <button key={opt.id} type="button" onClick={() => actions.onResolveCorporateEvent(ev.id, opt.id)} className="clay-btn-blue cursor-pointer rounded-xl px-2 py-1.5 text-left text-[11px] font-extrabold">
                      {opt.label}
                      <span className="block text-[9px] font-semibold text-white/85">{opt.description}{opt.cost > 0 ? ` · costs ${formatMoney(opt.cost)}` : ''}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="clay-card rounded-2xl p-3">
              <div className="font-display text-sm font-extrabold text-[#1e3a8a]">Corporate Event History</div>
              <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto ube-scroll pr-1 text-[10px] font-bold text-slate-600">
                {p3.corporateEventHistory.slice(0, 10).map((h) => (
                  <li key={h.id}>Day {h.day}: {h.title} → {h.option} ({h.financial >= 0 ? '+' : ''}{formatMoney(h.financial)})</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* ---------------- PARTNERSHIPS ---------------- */}
        {tab === 'partnerships' && (
          <div className="space-y-2">
            <div className="grid gap-1.5 sm:grid-cols-2">
              {[
                { kind: 'Strategic Alliance', duration: 45, share: 12, commit: 420, bonus: 6, rep: 40 },
                { kind: 'Revenue Share', duration: 30, share: 22, commit: 0, bonus: 11, rep: 34 },
                { kind: 'Joint Contract', duration: 60, share: 18, commit: 780, bonus: 14, rep: 50 },
                { kind: 'Service Exchange', duration: 24, share: 0, commit: 260, bonus: 4, rep: 26 },
              ].map((p, idx) => (
                <div key={p.kind} className="clay-card rounded-xl p-2 text-[11px] font-bold">
                  <div className="font-display text-sm text-[#1e3a8a]">{p.kind}</div>
                  <div className="text-[10px] text-slate-500">{p.duration} days · +{p.bonus}% revenue (partner takes {p.share}%) · commitment {formatMoney(p.commit)}/d · needs reputation {p.rep}</div>
                  <button type="button" disabled={reputation < p.rep} onClick={() => actions.onSignPartnership(idx)} className="clay-btn-green mt-1 w-full cursor-pointer rounded-lg py-1 text-[10px] font-extrabold disabled:opacity-50">
                    Negotiate & sign
                  </button>
                </div>
              ))}
            </div>
            {p3.partnerships.map((p) => (
              <div key={p.id} className="clay-card rounded-xl p-2 text-[11px] font-bold">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm text-[#1e3a8a]">{p.partnerName}</span>
                  <span className={`rounded-lg px-1.5 py-0.5 text-[9px] uppercase ${p.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>{p.status}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-2 text-[10px] text-slate-600 sm:grid-cols-4">
                  <span>{p.kind.replace(/_/g, ' ')}</span>
                  <span>Ends day {p.startDay + p.durationDays}</span>
                  <span>Earned {formatCompactMoney(p.totalEarned)}</span>
                  <span>Paid {formatCompactMoney(p.totalPaid)}</span>
                </div>
                {p.status === 'active' && (
                  <button type="button" onClick={() => actions.onTerminatePartnership(p.id)} className="clay-btn-red mt-1 cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-extrabold">Terminate</button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* ---------------- MEETINGS ---------------- */}
        {tab === 'meetings' && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1">
              {(Object.keys(MEETING_KIND_INFO) as MeetingKind[]).map((kind) => (
                <button key={kind} type="button" onClick={() => actions.onScheduleMeeting(kind)} className="clay-btn-blue cursor-pointer rounded-lg px-2 py-1 text-[10px] font-extrabold" title={MEETING_KIND_INFO[kind].description}>
                  + {MEETING_KIND_INFO[kind].label}
                </button>
              ))}
            </div>
            {p3.meetings.length === 0 && <p className="text-[11px] font-bold text-slate-500">No meetings yet. Schedule one — attendees physically walk to the meeting room in the 3D office and their work pauses.</p>}
            {p3.meetings.map((m) => (
              <div key={m.id} className="clay-card rounded-xl p-2 text-[11px] font-bold">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm text-[#1e3a8a]">{m.title}</span>
                  <span className={`rounded-lg px-1.5 py-0.5 text-[9px] uppercase ${m.status === 'completed' ? 'bg-green-100 text-green-700' : m.status === 'in_progress' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{m.status.replace('_', ' ')}</span>
                </div>
                <div className="text-[10px] text-slate-500">Day {m.day} {m.hour}:00 · {m.roomId.replace('room_', '').replace(/_/g, ' ')} · {m.durationHours}h · attendees: {m.attendeeNames.join(', ') || 'CEO'}</div>
                <div className="text-[10px] text-slate-500">Agenda: {m.agenda.join(' · ')}</div>
                {m.outcome && <div className="mt-1 rounded-lg bg-slate-100 p-1 text-[10px] text-slate-600">{m.outcome}</div>}
                {m.status !== 'completed' && m.status !== 'cancelled' && (
                  <button type="button" onClick={() => actions.onCancelMeeting(m.id)} className="clay-btn-red mt-1 cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-extrabold">Cancel</button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </ClayModal>
  );
}
