import React, { useState } from 'react';
import { Building2, CheckCircle2, CircleDollarSign, Landmark, ShieldCheck, Users } from 'lucide-react';
import type {
  BoardMotion,
  BoardVoteChoice,
  ExecutiveRole,
  GameState,
  ModalId,
} from '../game/types';
import { formatMoney } from '../game/simulation';
import { getBoardVoteTotals } from '../game/corporate';
import { ClayModal } from './ClayModal';

export interface Phase4Actions {
  onClose: () => void;
  onOpenModal: (id: ModalId) => void;
  onAppointExecutive: (employeeId: string, role: ExecutiveRole) => void;
  onRemoveExecutive: (executiveId: string) => void;
  onProposeMotion: (input: { title: string; description: string; kind: BoardMotion['kind']; cost: number; relatedId?: string }) => void;
  onVote: (motionId: string, memberId: string, choice: BoardVoteChoice) => void;
  onResolveMotion: (motionId: string) => void;
  onAcquire: (offerId: string) => void;
  onDeclineAcquisition: (offerId: string) => void;
  onPartnership: (partnershipId: string, action: 'accept' | 'decline') => void;
  onRestoreBackup: () => void;
  onTutorialStep: (step: number) => void;
  onDismissTutorial: () => void;
}

interface Props {
  state: GameState;
  activeModal: ModalId;
  actions: Phase4Actions;
}

const roles: ExecutiveRole[] = ['CFO', 'COO', 'CMO', 'CTO', 'CHRO'];

function ActionButton({ children, onClick, disabled = false, tone = 'blue' }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; tone?: 'blue' | 'green' | 'purple' | 'red' }) {
  return <button type="button" disabled={disabled} onClick={onClick} className={`clay-btn-${tone} cursor-pointer rounded-xl px-3 py-2 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-50`}>{children}</button>;
}

function CorporateOverview({ state, actions }: { state: GameState; actions: Phase4Actions }) {
  const corporate = state.corporate!;
  const openMotions = corporate.motions.filter((motion) => motion.status === 'open').length;
  const activePartners = corporate.partnerships.filter((partner) => partner.status === 'active').length;
  return <ClayModal title="Corporate Empire" subtitle={`Reputation ${corporate.reputation}/100 · Market ${corporate.marketIndex.toFixed(1)} · ${openMotions} open motions`} headerAccent="purple" onClose={actions.onClose} maxWidthClass="max-w-3xl">
    <div className="grid gap-3 sm:grid-cols-2">
      {[
        { title: 'Executives', text: `${corporate.executives.filter((item) => item.active).length} active appointments`, modal: 'executives' as ModalId, icon: Users },
        { title: 'Board of Directors', text: `${corporate.boardMembers.length} voting seats`, modal: 'board' as ModalId, icon: ShieldCheck },
        { title: 'Acquisitions', text: `${corporate.acquiredBusinesses.length} owned businesses`, modal: 'acquisitions' as ModalId, icon: Building2 },
        { title: 'Partnerships', text: `${activePartners} active partnerships`, modal: 'partnerships' as ModalId, icon: Landmark },
      ].map((item) => <button key={item.title} type="button" onClick={() => actions.onOpenModal(item.modal)} className="clay-card flex cursor-pointer items-center gap-3 rounded-2xl p-4 text-left">
        <item.icon className="h-7 w-7 text-[#7c3aed]" />
        <span><span className="block font-display text-base font-bold text-[#1e3a8a]">{item.title}</span><span className="text-xs font-bold text-slate-500">{item.text}</span></span>
      </button>)}
    </div>
    <div className="mt-4 clay-purple-card rounded-2xl p-4 text-xs font-bold text-[#4c1d95]">
      <div className="flex justify-between"><span>Portfolio daily projection</span><span>{formatMoney(corporate.acquiredBusinesses.reduce((sum, business) => sum + business.dailyRevenue - business.dailyExpense, 0))}/day</span></div>
      <div className="mt-2">Corporate tax rate: {Math.round(corporate.taxRate * 100)}% · Total tax paid: {formatMoney(corporate.totalTaxPaid)}</div>
      <div className="mt-2">Market movement and portfolio income settle during day rollover. Competitors never create free cash.</div>
    </div>
    <div className="mt-4">
      <div className="mb-2 font-display text-sm font-bold text-[#1e3a8a]">Market Watch</div>
      <div className="grid gap-2 sm:grid-cols-2">{corporate.competitors.map((competitor) => <div key={competitor.id} className="clay-card rounded-xl p-3 text-xs font-bold"><div className="flex justify-between text-[#1e3a8a]"><span>{competitor.name}</span><span>{competitor.marketShare}% share</span></div><div className="mt-1 text-slate-500">{competitor.sector} · valuation {formatMoney(competitor.valuation)} · reputation {competitor.reputation}</div></div>)}</div>
    </div>
  </ClayModal>;
}

function ExecutivesModal({ state, actions }: { state: GameState; actions: Phase4Actions }) {
  const [employeeId, setEmployeeId] = useState('');
  const [role, setRole] = useState<ExecutiveRole>('CFO');
  const corporate = state.corporate!;
  const eligible = state.employees.filter((employee) => !corporate.executives.some((executive) => executive.active && executive.employeeId === employee.id));
  return <ClayModal title="Executive Appointments" subtitle="Leadership changes affect department efficiency and employee roles" headerAccent="purple" onClose={() => actions.onOpenModal('corporate')} maxWidthClass="max-w-3xl">
    <div className="mb-4 grid gap-2 sm:grid-cols-2">
      <label className="clay-card rounded-xl p-3 text-xs font-bold text-slate-600">Employee<select value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} className="mt-1 w-full rounded-lg border border-blue-200 bg-white p-2 text-[#1e3a8a]"><option value="">Select an employee</option>{eligible.map((employee) => <option key={employee.id} value={employee.id}>{employee.name} · {employee.position}</option>)}</select></label>
      <label className="clay-card rounded-xl p-3 text-xs font-bold text-slate-600">Role<select value={role} onChange={(event) => setRole(event.target.value as ExecutiveRole)} className="mt-1 w-full rounded-lg border border-blue-200 bg-white p-2 text-[#1e3a8a]">{roles.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
    </div>
    <ActionButton tone="purple" disabled={!employeeId} onClick={() => { actions.onAppointExecutive(employeeId, role); setEmployeeId(''); }}>Appoint Executive</ActionButton>
    <div className="mt-4 space-y-2">{corporate.executives.filter((executive) => executive.active).map((executive) => <div key={executive.id} className="clay-card flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-xs font-bold"><div><span className="font-display text-sm text-[#1e3a8a]">{executive.role}</span><div className="text-slate-500">{executive.name} · appointed day {executive.appointedDay}</div></div>{executive.role !== 'CEO' && <ActionButton tone="red" onClick={() => actions.onRemoveExecutive(executive.id)}>Remove</ActionButton>}</div>)}</div>
  </ClayModal>;
}

function BoardModal({ state, actions }: { state: GameState; actions: Phase4Actions }) {
  const corporate = state.corporate!;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<BoardMotion['kind']>('governance');
  const [cost, setCost] = useState(0);
  return <ClayModal title="Board of Directors" subtitle="Weighted votes require a majority; implementation charges cash once" headerAccent="purple" onClose={() => actions.onOpenModal('corporate')} maxWidthClass="max-w-4xl">
    <div className="mb-4 grid gap-2 rounded-2xl bg-white/70 p-3 sm:grid-cols-2">
      <input aria-label="Motion title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Motion title" className="rounded-xl border border-purple-200 p-2 text-xs font-bold" />
      <input aria-label="Motion cost" type="number" min={0} value={cost} onChange={(event) => setCost(Number(event.target.value))} placeholder="Cost" className="rounded-xl border border-purple-200 p-2 text-xs font-bold" />
      <textarea aria-label="Motion description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Explain the business case" className="rounded-xl border border-purple-200 p-2 text-xs font-bold sm:col-span-2" />
      <select aria-label="Motion kind" value={kind} onChange={(event) => setKind(event.target.value as BoardMotion['kind'])} className="rounded-xl border border-purple-200 p-2 text-xs font-bold"><option value="governance">Governance program</option><option value="budget">Department budget</option></select>
      <ActionButton tone="purple" disabled={!title.trim() || !description.trim()} onClick={() => { actions.onProposeMotion({ title, description, kind, cost }); setTitle(''); setDescription(''); setCost(0); }}>Propose Motion</ActionButton>
    </div>
    <div className="space-y-3">{corporate.motions.length === 0 && <div className="clay-card rounded-xl p-4 text-center text-xs font-bold text-slate-500">No motions yet. Propose a governance or budget program above.</div>}{corporate.motions.map((motion) => {
      const totals = getBoardVoteTotals(state, motion.id);
      return <div key={motion.id} className="clay-card rounded-2xl p-3 text-xs font-bold">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><div className="font-display text-sm text-[#1e3a8a]">{motion.title}</div><div className="mt-1 text-slate-500">{motion.description}</div><div className="mt-1 text-[#7c3aed]">{motion.kind} · cost {formatMoney(motion.cost)} · {motion.status}</div></div>{motion.status === 'open' && <ActionButton tone="green" disabled={totals.votes < 2} onClick={() => actions.onResolveMotion(motion.id)}>Resolve ({totals.for}–{totals.against})</ActionButton>}</div>
        {motion.status === 'open' && <div className="mt-3 grid gap-2 sm:grid-cols-3">{corporate.boardMembers.map((member) => {
          const voted = corporate.boardVotes.some((vote) => vote.motionId === motion.id && vote.memberId === member.id);
          return <div key={member.id} className="rounded-xl bg-white p-2"><div className="mb-1 text-[11px] text-[#1e3a8a]">{member.name} · weight {member.influence}</div><div className="flex gap-1">{(['for', 'against', 'abstain'] as BoardVoteChoice[]).map((choice) => <button key={choice} type="button" disabled={voted} onClick={() => actions.onVote(motion.id, member.id, choice)} className={`clay-nav-btn flex-1 cursor-pointer rounded-lg px-1 py-1 text-[10px] font-extrabold disabled:opacity-40 ${voted && corporate.boardVotes.find((vote) => vote.motionId === motion.id && vote.memberId === member.id)?.choice === choice ? 'clay-btn-green' : 'text-[#1e3a8a]'}`}>{choice}</button>)}</div></div>;
        })}</div>}
        {motion.outcome && <div className="mt-2 text-[#16a34a]">{motion.outcome}</div>}
      </div>;
    })}</div>
  </ClayModal>;
}

function AcquisitionsModal({ state, actions }: { state: GameState; actions: Phase4Actions }) {
  const corporate = state.corporate!;
  return <ClayModal title="Acquisitions & Portfolio" subtitle="Owned businesses generate daily income and incur real upkeep" headerAccent="green" onClose={() => actions.onOpenModal('corporate')} maxWidthClass="max-w-4xl">
    <div className="mb-3 grid gap-2 sm:grid-cols-3">{corporate.acquiredBusinesses.length === 0 ? <div className="clay-card rounded-xl p-4 text-xs font-bold text-slate-500 sm:col-span-3">No acquired businesses yet.</div> : corporate.acquiredBusinesses.map((business) => <div key={business.id} className="clay-card rounded-xl p-3 text-xs font-bold"><div className="font-display text-sm text-[#1e3a8a]">{business.name}</div><div className="mt-1 text-slate-500">Integration Lv.{business.integrationLevel} · {formatMoney(business.dailyRevenue)}/day income · {formatMoney(business.dailyExpense)}/day costs</div></div>)}</div>
    <div className="space-y-2">{corporate.acquisitionOffers.map((offer) => <div key={offer.id} className="clay-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 text-xs font-bold"><div className="min-w-0"><div className="font-display text-sm text-[#1e3a8a]">{offer.name} · {offer.sector}</div><div className="mt-1 text-slate-500">{offer.description}</div><div className="mt-1 text-[#7c3aed]">Ask {formatMoney(offer.askingPrice)} · {formatMoney(offer.dailyRevenue)}/day revenue · {formatMoney(offer.dailyExpense)}/day upkeep · requires level {offer.requiredLevel}</div></div><div className="flex gap-2">{offer.status === 'available' ? <><ActionButton tone="green" disabled={state.level < offer.requiredLevel || state.cash < offer.askingPrice} onClick={() => actions.onAcquire(offer.id)}>Acquire</ActionButton><ActionButton tone="purple" onClick={() => actions.onProposeMotion({ title: `Acquire ${offer.name}`, description: offer.description, kind: 'acquisition', cost: offer.askingPrice, relatedId: offer.id })}>Board vote</ActionButton><ActionButton tone="red" onClick={() => actions.onDeclineAcquisition(offer.id)}>Decline</ActionButton></> : <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-500">{offer.status}</span>}</div></div>)}</div>
  </ClayModal>;
}

function PartnershipsModal({ state, actions }: { state: GameState; actions: Phase4Actions }) {
  const corporate = state.corporate!;
  return <ClayModal title="Partnerships" subtitle="Terms, setup costs, duration and daily results are persisted" headerAccent="blue" onClose={() => actions.onOpenModal('corporate')} maxWidthClass="max-w-3xl">
    <div className="space-y-3">{corporate.partnerships.map((partner) => <div key={partner.id} className="clay-card rounded-2xl p-4 text-xs font-bold"><div className="flex flex-wrap items-start justify-between gap-2"><div><div className="font-display text-base text-[#1e3a8a]">{partner.name}</div><div className="mt-1 text-slate-500">{partner.description}</div><div className="mt-1 text-[#7c3aed]">{partner.partnerType} · setup {formatMoney(partner.setupCost)} · {formatMoney(partner.dailyRevenue)}/day income · {formatMoney(partner.dailyExpense)}/day costs · {partner.durationDays} days</div></div><span className="rounded-lg bg-blue-100 px-2 py-1 text-[#1d4ed8]">{partner.status}</span></div>{partner.status === 'available' && <div className="mt-3 flex gap-2"><ActionButton tone="green" disabled={state.cash < partner.setupCost} onClick={() => actions.onPartnership(partner.id, 'accept')}>Activate</ActionButton><ActionButton tone="purple" onClick={() => actions.onProposeMotion({ title: `Partner with ${partner.name}`, description: partner.description, kind: 'partnership', cost: partner.setupCost, relatedId: partner.id })}>Board vote</ActionButton><ActionButton tone="red" onClick={() => actions.onPartnership(partner.id, 'decline')}>Decline</ActionButton></div>}{partner.startsDay !== undefined && <div className="mt-2 text-slate-500">Active days {partner.startsDay}–{partner.endsDay}</div>}</div>)}</div>
  </ClayModal>;
}

function SaveRecoveryModal({ state, actions }: { state: GameState; actions: Phase4Actions }) {
  return <ClayModal title="Save Recovery" subtitle={`Save format ${state.version} · ${state.saveStatus ?? 'local'}`} headerAccent="gold" onClose={actions.onClose} maxWidthClass="max-w-md">
    <div className="space-y-3 text-xs font-bold text-slate-600"><p>The primary save is checked for structural validity and checksum mismatches. A previous valid save is retained as a backup.</p>{state.saveStatus === 'recovered' && <div className="rounded-xl bg-amber-100 p-3 text-amber-800">A valid backup was restored. Review the company state before continuing.</div>}<ActionButton tone="green" onClick={actions.onRestoreBackup}>Restore Last Valid Backup</ActionButton><ActionButton tone="blue" onClick={actions.onClose}>Return to Game</ActionButton></div>
  </ClayModal>;
}

const tutorialSteps = [
  { title: 'Welcome to your office', text: 'Your employees walk to assigned desks and complete real work. Revenue is generated only by seated productive work.' },
  { title: 'Manage your team', text: 'Open Employees to review morale, training, schedules and department assignments. Avoid duplicate desk assignments.' },
  { title: 'Grow the business', text: 'Use Finance, City Map and Corporate Empire to invest in branches, acquisitions and partnerships. Every purchase has a real cash cost.' },
  { title: 'Keep your save safe', text: 'The game autosaves locally and keeps a backup. Use Settings → Save Recovery if a save is damaged.' },
];

function TutorialModal({ state, actions }: { state: GameState; actions: Phase4Actions }) {
  const tutorial = state.tutorial!;
  const step = Math.max(0, Math.min(tutorialSteps.length - 1, tutorial.step));
  const item = tutorialSteps[step];
  return <ClayModal title={`CEO Guide · ${step + 1}/${tutorialSteps.length}`} subtitle={state.settings.language === 'bn' ? 'একটি সংক্ষিপ্ত অফিস নির্দেশিকা' : 'A short, practical office guide'} headerAccent="gold" onClose={actions.onDismissTutorial} maxWidthClass="max-w-md">
    <div className="clay-card rounded-2xl p-4"><div className="font-display text-lg font-bold text-[#1e3a8a]">{item.title}</div><p className="mt-2 text-sm font-bold leading-6 text-slate-600">{item.text}</p></div>
    <div className="mt-4 flex flex-wrap gap-2">{step > 0 && <ActionButton tone="blue" onClick={() => actions.onTutorialStep(step - 1)}>Back</ActionButton>}{step < tutorialSteps.length - 1 ? <ActionButton tone="green" onClick={() => actions.onTutorialStep(step + 1)}>Next</ActionButton> : <ActionButton tone="green" onClick={() => actions.onTutorialStep(tutorialSteps.length)}>Finish Guide</ActionButton>}<ActionButton tone="red" onClick={actions.onDismissTutorial}>Dismiss</ActionButton></div>
  </ClayModal>;
}

export function Phase4Modals({ state, activeModal, actions }: Props) {
  if (!['corporate', 'executives', 'board', 'acquisitions', 'partnerships', 'save_recovery', 'tutorial'].includes(activeModal)) return null;
  if (activeModal === 'corporate') return <CorporateOverview state={state} actions={actions} />;
  if (activeModal === 'executives') return <ExecutivesModal state={state} actions={actions} />;
  if (activeModal === 'board') return <BoardModal state={state} actions={actions} />;
  if (activeModal === 'acquisitions') return <AcquisitionsModal state={state} actions={actions} />;
  if (activeModal === 'partnerships') return <PartnershipsModal state={state} actions={actions} />;
  if (activeModal === 'save_recovery') return <SaveRecoveryModal state={state} actions={actions} />;
  return <TutorialModal state={state} actions={actions} />;
}
