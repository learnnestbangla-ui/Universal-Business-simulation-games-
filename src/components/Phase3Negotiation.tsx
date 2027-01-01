import React, { useState } from 'react';
import { ArrowLeftRight, Check, Clock, Handshake, X } from 'lucide-react';
import { NEGOTIATION_LIMITS, VOTING_RIGHTS_INFO, FUNDING_STAGE_INFO } from '../game/phase3Config';
import { getInvestorAppetite, getNegotiationSummary } from '../game/phase3';
import { formatMoney } from '../game/core';
import type { InvestmentTerms, NegotiationSession, VotingRightsLevel } from '../game/phase3Types';
import type { Phase3Actions } from '../game/phase3Actions';
import type { GameState } from '../game/types';

interface Props {
  state: GameState;
  actions: Phase3Actions;
}

const VOTING_OPTIONS: VotingRightsLevel[] = ['none', 'observer', 'protective', 'blocking'];

function PatienceBar({ patience }: { patience: number }) {
  const tone = patience >= 60 ? 'from-[#34d399] to-[#059669]' : patience >= 35 ? 'from-[#fbbf24] to-[#d97706]' : 'from-[#f87171] to-[#dc2626]';
  return (
    <div className="h-2 w-full overflow-hidden rounded-full border border-white bg-[#fee2e2]">
      <div className={`h-full rounded-full bg-gradient-to-r ${tone}`} style={{ width: `${Math.max(0, Math.min(100, patience))}%` }} />
    </div>
  );
}

function SessionCard({ state, session, actions }: { state: GameState; session: NegotiationSession; actions: Phase3Actions }) {
  const standing = session.standing;
  const [cash, setCash] = useState(String(standing.cash));
  const [equity, setEquity] = useState(String(standing.equityPct));
  const [boardSeats, setBoardSeats] = useState(String(standing.boardSeats));
  const [voting, setVoting] = useState<VotingRightsLevel>(standing.votingRights);
  const [dividendPref, setDividendPref] = useState(String(standing.dividendPreferencePct));
  const [liqPref, setLiqPref] = useState(String(standing.liquidationPreferencePct));
  const [deadline, setDeadline] = useState(String(Math.max(state.clock.day + 2, Math.min(session.deadlineDay, state.clock.day + NEGOTIATION_LIMITS.maxDeadlineDays))));
  const [showHistory, setShowHistory] = useState(false);

  const p3 = state.phase3!;
  const inv = p3.investorPool.find((i) => i.id === session.investorId);
  const summary = getNegotiationSummary(state, session.id);
  const appetite = inv ? getInvestorAppetite(state, inv) : null;
  const diffEquity = Number(equity) - standing.equityPct;
  const diffCash = Number(cash) - standing.cash;

  const terms: Partial<InvestmentTerms> = {
    cash: Number(cash),
    equityPct: Number(equity),
    boardSeats: Number(boardSeats),
    votingRights: voting,
    dividendPreferencePct: Number(dividendPref),
    liquidationPreferencePct: Number(liqPref),
    deadlineDay: Number(deadline),
    preMoneyValuation: standing.preMoneyValuation,
  };

  return (
    <div className="clay-card rounded-2xl border-2 border-violet-200 p-2.5" data-testid={`negotiation-${session.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-display text-sm font-extrabold text-[#1e3a8a]">
            {inv?.name} <span className="text-[10px] font-bold text-slate-500">· {inv?.firmName}</span>
          </div>
          <div className="text-[10px] font-bold text-slate-500">
            {FUNDING_STAGE_INFO[session.stage].label} · round {session.rounds.length} · deadline day {session.deadlineDay} · mood {session.mood}
          </div>
        </div>
        <span className="rounded-lg bg-violet-100 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-violet-700">{session.status}</span>
      </div>

      <div className="mt-2 rounded-xl bg-slate-100 p-2 text-[11px] font-bold text-slate-700">
        <div className="flex items-center gap-1 text-[10px] uppercase text-slate-500">
          <Handshake className="h-3 w-3" /> Standing investor offer
        </div>
        <div className="mt-0.5 tabular-nums text-[#1e3a8a]">
          {formatMoney(standing.cash)} for {standing.equityPct}% · {formatMoney(standing.preMoneyValuation)} pre-money
        </div>
        <div className="text-[10px] text-slate-600">
          {standing.boardSeats} board seat(s) · {VOTING_RIGHTS_INFO[standing.votingRights].label} · {standing.liquidationPreferencePct}% liq pref ·{' '}
          {standing.dividendPreferencePct}% dividend pref
        </div>
        {appetite && (
          <div className="mt-1 text-[10px] text-slate-500">
            Their target: {appetite.targetEquityPct.toFixed(1)}% · fair pre-money {formatMoney(appetite.fairPreMoney)} · will not exceed {formatMoney(appetite.maxPreMoney)}
          </div>
        )}
      </div>

      <div className="mt-1.5">
        <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
          <span>Patience</span>
          <span>{Math.round(session.patience)}/100</span>
        </div>
        <PatienceBar patience={session.patience} />
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px] font-bold text-slate-600 sm:grid-cols-3">
        <label className="flex flex-col">
          Cash ($)
          <input
            type="number"
            value={cash}
            onChange={(e) => setCash(e.target.value)}
            className="mt-0.5 rounded-lg border border-blue-200 px-1.5 py-1 text-[11px] font-bold text-[#1e3a8a]"
          />
        </label>
        <label className="flex flex-col">
          Equity (%)
          <input
            type="number"
            step="0.1"
            value={equity}
            onChange={(e) => setEquity(e.target.value)}
            className="mt-0.5 rounded-lg border border-blue-200 px-1.5 py-1 text-[11px] font-bold text-[#1e3a8a]"
          />
        </label>
        <label className="flex flex-col">
          Board seats
          <input
            type="number"
            min={0}
            max={NEGOTIATION_LIMITS.maxBoardSeats}
            value={boardSeats}
            onChange={(e) => setBoardSeats(e.target.value)}
            className="mt-0.5 rounded-lg border border-blue-200 px-1.5 py-1 text-[11px] font-bold text-[#1e3a8a]"
          />
        </label>
        <label className="flex flex-col">
          Voting rights
          <select
            value={voting}
            onChange={(e) => setVoting(e.target.value as VotingRightsLevel)}
            className="mt-0.5 rounded-lg border border-blue-200 px-1 py-1 text-[11px] font-bold text-[#1e3a8a]"
          >
            {VOTING_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {VOTING_RIGHTS_INFO[v].label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col">
          Dividend pref (%)
          <input
            type="number"
            value={dividendPref}
            onChange={(e) => setDividendPref(e.target.value)}
            className="mt-0.5 rounded-lg border border-blue-200 px-1.5 py-1 text-[11px] font-bold text-[#1e3a8a]"
          />
        </label>
        <label className="flex flex-col">
          Liquidation pref (%)
          <input
            type="number"
            value={liqPref}
            onChange={(e) => setLiqPref(e.target.value)}
            className="mt-0.5 rounded-lg border border-blue-200 px-1.5 py-1 text-[11px] font-bold text-[#1e3a8a]"
          />
        </label>
        <label className="col-span-2 flex flex-col sm:col-span-1">
          Deadline (day)
          <input
            type="number"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            className="mt-0.5 rounded-lg border border-blue-200 px-1.5 py-1 text-[11px] font-bold text-[#1e3a8a]"
          />
        </label>
      </div>

      {(diffEquity !== 0 || diffCash !== 0) && (
        <div className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">
          Your counter vs. their offer: {diffCash >= 0 ? '+' : ''}
          {formatMoney(diffCash)} cash, {diffEquity >= 0 ? '+' : ''}
          {diffEquity.toFixed(1)}% equity.
        </div>
      )}

      <div className="mt-1.5 flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => actions.onProposeNegotiation(session.id, terms)}
          className="clay-btn-blue flex-1 cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-extrabold"
        >
          <ArrowLeftRight className="mr-0.5 inline h-3 w-3" /> Send counter
        </button>
        <button
          type="button"
          onClick={() => actions.onAcceptNegotiation(session.id)}
          className="clay-btn-green flex-1 cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-extrabold"
        >
          <Check className="mr-0.5 inline h-3 w-3" /> Accept offer
        </button>
        <button
          type="button"
          onClick={() => actions.onRejectNegotiation(session.id)}
          className="clay-btn-red cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-extrabold"
        >
          <X className="mr-0.5 inline h-3 w-3" /> Walk away
        </button>
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="clay-nav-btn cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-extrabold text-[#1e3a8a]"
        >
          <Clock className="mr-0.5 inline h-3 w-3" /> {showHistory ? 'Hide' : 'History'}
        </button>
      </div>

      {showHistory && (
        <div className="mt-1.5 space-y-1 rounded-xl bg-white/70 p-1.5">
          {session.rounds
            .slice()
            .reverse()
            .map((round) => (
              <div key={round.id} className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">
                <div className="flex items-center justify-between text-[9px] uppercase text-slate-400">
                  <span>
                    #{round.roundNo} · {round.by} · day {round.day}
                  </span>
                  <span>{round.response}</span>
                </div>
                {formatMoney(round.terms.cash)} for {round.terms.equityPct}% · {round.terms.boardSeats} seat(s) ·{' '}
                {VOTING_RIGHTS_INFO[round.terms.votingRights].label} · {round.terms.liquidationPreferencePct}% liq
                <div className="mt-0.5 font-semibold text-slate-500">{round.message}</div>
              </div>
            ))}
          {session.notes.length > 0 && (
            <div className="rounded-lg bg-violet-50 px-2 py-1 text-[10px] font-bold text-violet-700">{session.notes.join(' · ')}</div>
          )}
          <div className="rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-slate-500">{summary.lines.join(' · ')}</div>
        </div>
      )}
    </div>
  );
}

export function NegotiationPanel({ state, actions }: Props) {
  const p3 = state.phase3;
  // NOTE: the simulation mutates state in place (stable object identity), so these lists are
  // derived on every render rather than memoised — a memo keyed on `p3` would go stale and
  // hide a freshly opened negotiation.
  const openSessions = (p3?.negotiations ?? []).filter((n) => n.status === 'open');
  const closedSessions = (p3?.negotiations ?? []).filter((n) => n.status !== 'open').slice(0, 3);

  return (
    <div className="space-y-2" data-testid="negotiation-panel">
      <div className="flex items-center justify-between rounded-2xl border-2 border-violet-200 bg-violet-50 px-2.5 py-1.5">
        <div className="font-display text-sm font-extrabold text-[#4c1d95]">Investor negotiation room</div>
        <div className="text-[10px] font-bold text-violet-700">
          {openSessions.length} open · {p3?.agreements.length ?? 0} signed
        </div>
      </div>

      {openSessions.length === 0 && (
        <div className="clay-card rounded-2xl p-2.5 text-[11px] font-bold text-slate-500">
          No live negotiation. Pick an investor below and press <span className="text-[#1e3a8a]">Negotiate</span> to open a multi-round term sheet.
        </div>
      )}

      {openSessions.map((session) => (
        <SessionCard key={session.id} state={state} session={session} actions={actions} />
      ))}

      {closedSessions.length > 0 && (
        <div className="clay-card rounded-2xl p-2 text-[10px] font-bold text-slate-500">
          <div className="mb-1 uppercase tracking-wide text-slate-400">Recent negotiations</div>
          {closedSessions.map((s) => {
            const inv = p3?.investorPool.find((i) => i.id === s.investorId);
            return (
              <div key={s.id} className="flex items-center justify-between gap-2 border-t border-slate-200 py-0.5 first:border-0">
                <span>
                  {inv?.name} · {FUNDING_STAGE_INFO[s.stage].label} · {s.rounds.length} round(s)
                </span>
                <span className={s.status === 'accepted' ? 'text-green-600' : 'text-red-500'}>{s.status}</span>
              </div>
            );
          })}
        </div>
      )}

      {(p3?.agreements.length ?? 0) > 0 && (
        <div className="clay-card rounded-2xl p-2 text-[10px] font-bold text-slate-600">
          <div className="mb-1 uppercase tracking-wide text-slate-400">Signed agreements</div>
          {p3!.agreements.slice(0, 4).map((a) => (
            <div key={a.id} className="border-t border-slate-200 py-0.5 first:border-0">
              {a.investorName} ({a.firmName}) · {formatMoney(a.cashRaised)} for {a.equityPct}% ·{' '}
              {VOTING_RIGHTS_INFO[a.votingRights].label}
              {a.boardSeatAwarded ? ' · board seat' : ''} · day {a.day}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
