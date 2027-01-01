import React, { useState } from 'react';
import { Building2, Landmark, RefreshCw, UserPlus, Wrench, Zap } from 'lucide-react';
import { EQUIPMENT_CATALOG, FLOOR_EXPANSION_COST, GENERATOR_COST } from '../game/config';
import {
  calculatePowerConsumptionWatts,
  formatMoney,
  getCreditLimit,
  getOutstandingLoanTotal,
} from '../game/simulation';
import type { GameState, ModalId, OutageKind } from '../game/types';
import { ClayModal } from './ClayModal';

export interface Phase2SystemsActions {
  onClose: () => void;
  onUnlockFloor: (floorId: string) => void;
  onUnlockRoom: (roomId: string) => void;
  onRenovateRoom: (roomId: string) => void;
  onDecorateRoom: (roomId: string) => void;
  onPurchaseEquipment: (catalogIndex: number, workstationId: string | null, roomId: string | null) => void;
  onRepairEquipment: (id: string) => void;
  onUpgradeEquipment: (id: string) => void;
  onReplaceEquipment: (id: string) => void;
  onRelocateEquipment: (id: string, workstationId: string | null, roomId: string | null) => void;
  onSellEquipment: (id: string) => void;
  onHireCandidate: (candidateId: string) => void;
  onRefreshCandidates: () => void;
  onBankDeposit: (amount: number) => void;
  onBankWithdraw: (amount: number) => void;
  onTakeLoan: (amount: number) => void;
  onRepayLoan: (loanId: string, amount: number) => void;
  onStartRepair: () => void;
  onBuyGenerator: () => void;
  onTriggerFault: (kind: OutageKind) => void;
}

interface Props {
  state: GameState;
  activeModal: ModalId;
  actions: Phase2SystemsActions;
}

export function Phase2SystemsModals({ state, activeModal, actions }: Props) {
  const [eqWs, setEqWs] = useState<string>('');
  const [bankAmt, setBankAmt] = useState('5000');
  const [tab, setTab] = useState<'rooms' | 'equipment'>('rooms');

  if (activeModal === 'expansion') {
    const floors = state.floors ?? [];
    const rooms = state.rooms ?? [];
    const equipment = state.equipment ?? [];
    return (
      <ClayModal title="Office Expansion" subtitle="Floors · Rooms · Equipment — all affect live simulation" headerAccent="blue" onClose={actions.onClose} maxWidthClass="max-w-3xl">
        <div className="mb-3 flex gap-2">
          <button type="button" onClick={() => setTab('rooms')} className={`${tab === 'rooms' ? 'clay-btn-blue' : 'clay-nav-btn text-[#1e3a8a]'} flex-1 cursor-pointer rounded-xl py-2 font-display text-sm font-bold`}>
            <Building2 className="mr-1 inline h-4 w-4" /> Floors & Rooms
          </button>
          <button type="button" onClick={() => setTab('equipment')} className={`${tab === 'equipment' ? 'clay-btn-green' : 'clay-nav-btn text-[#1e3a8a]'} flex-1 cursor-pointer rounded-xl py-2 font-display text-sm font-bold`}>
            <Wrench className="mr-1 inline h-4 w-4" /> Equipment ({equipment.length})
          </button>
        </div>

        {tab === 'rooms' ? (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              {floors.map((f) => (
                <div key={f.id} className="clay-card rounded-2xl p-3 text-xs font-bold">
                  <div className="font-display text-sm font-bold text-[#1e3a8a]">{f.name}</div>
                  <div className="mt-1 text-slate-500">{f.description}</div>
                  {f.unlocked ? (
                    <div className="mt-2 text-[#16a34a]">✓ Unlocked</div>
                  ) : (
                    <button
                      type="button"
                      disabled={state.cash < f.unlockCost}
                      onClick={() => actions.onUnlockFloor(f.id)}
                      className="clay-btn-blue mt-2 w-full cursor-pointer rounded-xl py-1.5 text-xs font-extrabold disabled:opacity-50"
                    >
                      Unlock {formatMoney(f.id === 'floor_2' ? FLOOR_EXPANSION_COST : f.unlockCost)}
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {rooms.map((r) => (
                <div key={r.id} className="clay-card rounded-2xl p-3 text-xs font-bold">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-[#1e3a8a]">{r.name}</span>
                    <span className="rounded-lg bg-blue-100 px-1.5 py-0.5 text-[10px] font-extrabold text-[#1d4ed8]">{r.zone}</span>
                  </div>
                  <div className="mt-1 text-slate-500">{r.description}</div>
                  {r.unlocked ? (
                    <div className="mt-2">
                      <div className="text-slate-600">Renovation Lv.{r.level} · Decor Lv.{r.decorationLevel}</div>
                      <div className="mt-1.5 flex gap-1.5">
                        <button type="button" disabled={state.cash < r.renovateCost || r.level >= 5} onClick={() => actions.onRenovateRoom(r.id)} className="clay-btn-green flex-1 cursor-pointer rounded-lg py-1.5 text-[11px] font-extrabold disabled:opacity-50">
                          Renovate {formatMoney(r.renovateCost)}
                        </button>
                        <button type="button" disabled={state.cash < 1200 || r.decorationLevel >= 5} onClick={() => actions.onDecorateRoom(r.id)} className="clay-btn-gold flex-1 cursor-pointer rounded-lg py-1.5 text-[11px] font-extrabold disabled:opacity-50">
                          Decorate
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" disabled={state.cash < r.unlockCost} onClick={() => actions.onUnlockRoom(r.id)} className="clay-btn-purple mt-2 w-full cursor-pointer rounded-xl py-1.5 text-xs font-extrabold disabled:opacity-50">
                      Unlock {formatMoney(r.unlockCost)}
                    </button>
                  )}
                </div>
              ))}
            </div>
            <p className="text-[11px] font-bold text-slate-500">Rooms are zones on the isometric floor plan linked by the corridor — staff walk to kitchen, lounge, restroom, meeting and server spots, and Floor 2 desks appear in the expansion wing.</p>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="clay-card flex flex-col gap-1 rounded-xl p-2.5 text-xs font-bold">
              <span className="text-slate-500">Buy equipment for desk (blank = room equipment)</span>
              <select value={eqWs} onChange={(e) => setEqWs(e.target.value)} className="rounded-lg border border-blue-200 bg-white px-2 py-1 font-bold text-[#1e3a8a]">
                <option value="">Room equipment</option>
                {state.workstations.filter((w) => w.unlocked).map((w) => (
                  <option key={w.id} value={w.id}>{w.label}</option>
                ))}
              </select>
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {EQUIPMENT_CATALOG.map((tpl, idx) => (
                <div key={`${tpl.category}-${tpl.name}`} className="clay-card flex items-center justify-between gap-2 rounded-2xl p-3 text-xs font-bold">
                  <div>
                    <div className="font-display text-sm font-bold text-[#1e3a8a]">{tpl.name}</div>
                    <div className="text-slate-500">Q{tpl.quality} · {tpl.energyWatts}W · +{Math.round(tpl.productivityBonus * 100)}% prod · {formatMoney(tpl.maintenancePerDay)}/d maint</div>
                  </div>
                  <button type="button" disabled={state.cash < tpl.purchaseCost} onClick={() => actions.onPurchaseEquipment(idx, eqWs || null, eqWs ? null : 'room_lounge')} className="clay-btn-green shrink-0 cursor-pointer rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold disabled:opacity-50">
                    {formatMoney(tpl.purchaseCost)}
                  </button>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <div className="font-display text-sm font-bold text-[#1e3a8a]">Owned Equipment — condition degrades with use</div>
              {equipment.map((eq) => (
                <div key={eq.id} className="clay-card rounded-2xl p-3 text-xs font-bold">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>{eq.name} {eq.broken ? <span className="text-rose-600">(BROKEN)</span> : ''} · +{eq.upgradeLevel} · {eq.condition.toFixed(0)}% cond · {eq.workstationId ? state.workstations.find((w) => w.id === eq.workstationId)?.label : (eq.roomId ?? 'storage')}</span>
                    <span className="text-slate-500">{eq.energyWatts}W · {formatMoney(eq.maintenancePerDay)}/d</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-[#22c55e]" style={{ width: `${eq.condition}%`, backgroundColor: eq.condition < 35 ? '#ef4444' : eq.condition < 65 ? '#f59e0b' : '#22c55e' }} /></div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => actions.onRepairEquipment(eq.id)} className="clay-btn-blue cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold">Repair</button>
                    <button type="button" onClick={() => actions.onUpgradeEquipment(eq.id)} className="clay-btn-green cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold">Upgrade</button>
                    <button type="button" onClick={() => actions.onReplaceEquipment(eq.id)} className="clay-btn-gold cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold">Replace</button>
                    <button type="button" onClick={() => actions.onSellEquipment(eq.id)} className="clay-btn-red cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold">Sell</button>
                  </div>
                </div>
              ))}
              {equipment.length === 0 && <div className="clay-card rounded-2xl p-4 text-center text-xs font-bold text-slate-500">No equipment yet. Buy items above.</div>}
            </div>
          </div>
        )}
      </ClayModal>
    );
  }

  if (activeModal === 'recruitment') {
    const cands = (state.candidates ?? []).filter((c) => c.status === 'available');
    const freeDesks = state.workstations.filter((ws) => ws.unlocked && !ws.isExecutive && !state.employees.some((e) => e.assignedWorkstationId === ws.id)).length;
    return (
      <ClayModal title="Recruitment" subtitle={`${cands.length} candidates · ${freeDesks} open desk${freeDesks === 1 ? '' : 's'} · Cash ${formatMoney(state.cash)}`} headerAccent="green" onClose={actions.onClose} maxWidthClass="max-w-3xl">
        <button type="button" onClick={actions.onRefreshCandidates} className="clay-btn-blue mb-3 flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold">
          <RefreshCw className="h-4 w-4" /> Refresh Candidates
        </button>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {cands.map((c) => (
            <div key={c.id} className="clay-card rounded-2xl p-3 text-xs font-bold">
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-bold text-[#1e3a8a]">{c.name}</span>
                <span className="rounded-lg bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-700">{c.tier}</span>
              </div>
              <div className="text-slate-600">{c.role} · {state.departments[c.departmentId]?.name} · Age {c.age} · {c.education}</div>
              <div className="mt-1.5 grid grid-cols-2 gap-x-2 text-slate-600">
                <span>Skill: {c.skill} · Potential: {c.potential}</span>
                <span>Experience: {c.experienceYears}y</span>
                <span>Ethic: {c.workEthic} · Mood: {c.happiness}</span>
                <span>Salary exp: {formatMoney(c.salaryExpectation)}/d</span>
                <span>Tech {c.skills.technical} · Comms {c.skills.communication}</span>
                <span>Offer until Day {c.availableUntilDay}</span>
              </div>
              <div className="mt-1 text-slate-500">{c.personality} · ✓ {c.strengths.join(', ')} · ! {c.weaknesses.join(', ')}</div>
              <button type="button" disabled={freeDesks === 0 || state.cash < c.hireCost} onClick={() => actions.onHireCandidate(c.id)} className="clay-btn-green mt-2 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold disabled:opacity-50">
                <UserPlus className="h-4 w-4" /> Hire for {formatMoney(c.hireCost)} (signing)
              </button>
            </div>
          ))}
          {cands.length === 0 && <div className="clay-card rounded-2xl p-5 text-center text-xs font-bold text-slate-500 sm:col-span-2">No candidates available. Refresh the pool.</div>}
        </div>
      </ClayModal>
    );
  }

  if (activeModal === 'banking') {
    const bank = state.bank ?? { balance: 0, loans: [], totalInterestPaid: 0 };
    const outstanding = getOutstandingLoanTotal(state);
    const limit = getCreditLimit(state);
    const amt = Math.max(0, Math.floor(Number(bankAmt) || 0));
    return (
      <ClayModal title="Business Banking" subtitle="Deposits · Loans · Interest — real consequences, capped credit" headerAccent="gold" onClose={actions.onClose} maxWidthClass="max-w-2xl">
        <div className="space-y-3 text-xs font-bold">
          <div className="clay-card grid grid-cols-3 gap-2 rounded-2xl p-3 text-center">
            <div><div className="text-slate-500">Cash in Hand</div><div className="font-display tabular-nums text-base font-bold text-[#1e3a8a]">{formatMoney(state.cash)}</div></div>
            <div><div className="text-slate-500">Bank Balance</div><div className="font-display tabular-nums text-base font-bold text-[#16a34a]">{formatMoney(bank.balance)}</div></div>
            <div><div className="text-slate-500">Loan Debt</div><div className="font-display tabular-nums text-base font-bold text-[#e11d48]">{formatMoney(outstanding)}</div></div>
          </div>
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-amber-600" />
            <span>Credit limit {formatMoney(limit)} · Interest paid so far {formatMoney(bank.totalInterestPaid)} · Daily loan rate 0.2%</span>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">Amount (USD)</span>
            <input type="number" min={100} step={100} value={bankAmt} onChange={(e) => setBankAmt(e.target.value)} className="rounded-xl border-2 border-blue-200 bg-white px-3 py-2 font-bold text-[#1e3a8a]" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={amt <= 0 || state.cash < amt} onClick={() => actions.onBankDeposit(amt)} className="clay-btn-blue flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold disabled:opacity-50">Deposit</button>
            <button type="button" disabled={amt <= 0 || bank.balance < amt} onClick={() => actions.onBankWithdraw(amt)} className="clay-btn-green flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold disabled:opacity-50">Withdraw</button>
            <button type="button" disabled={amt <= 0 || outstanding + amt > limit} onClick={() => actions.onTakeLoan(amt)} className="clay-btn-gold flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold disabled:opacity-50">Take Loan</button>
          </div>
          <div className="space-y-2">
            <div className="font-display text-sm font-bold text-[#1e3a8a]">Loan Records</div>
            {bank.loans.length === 0 && <div className="clay-card rounded-xl p-3 text-slate-500">No loans taken.</div>}
            {bank.loans.map((l) => (
              <div key={l.id} className="clay-card flex flex-wrap items-center justify-between gap-2 rounded-xl p-3">
                <span>{l.id} · Principal {formatMoney(l.principal)} · Remaining {formatMoney(Math.round(l.remaining))} · Day {l.startDay} · {l.status}</span>
                {l.status === 'active' && (
                  <button type="button" disabled={amt <= 0} onClick={() => actions.onRepayLoan(l.id, amt)} className="clay-btn-green cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold disabled:opacity-50">
                    Repay {formatMoney(amt)}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </ClayModal>
    );
  }

  if (activeModal === 'infrastructure') {
    const infra = state.infrastructure ?? { active: false, outageKind: 'none' as OutageKind, repairing: false, repairProgress: 0, repairCost: 0, generatorOwned: false, lastConsumptionKwh: 0, lastBill: 0, workstationId: null, startedDay: 0 };
    const watts = calculatePowerConsumptionWatts(state);
    const broken = (state.equipment ?? []).filter((e) => e.broken);
    return (
      <ClayModal title="Power & Infrastructure" subtitle={`Live draw ${watts}W · Last bill ${formatMoney(infra.lastBill)} (${infra.lastConsumptionKwh} kWh)`} headerAccent="purple" onClose={actions.onClose} maxWidthClass="max-w-2xl">
        <div className="space-y-3 text-xs font-bold">
          <div className={`clay-card rounded-2xl p-4 ${infra.active ? 'border-2 border-rose-300 bg-rose-50' : ''}`}>
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#1e3a8a]"><Zap className="h-5 w-5 text-amber-500" /> {infra.active ? `Fault active: ${String(infra.outageKind).replace(/_/g, ' ')}` : 'Grid healthy — all systems normal'}</div>
            {infra.active && (
              <div className="mt-2 space-y-2">
                <div className="text-slate-600">Repair progress: {Math.round(infra.repairProgress * 100)}% · Cost {formatMoney(infra.repairCost)} · Generator {infra.generatorOwned ? 'ON (cushioned)' : 'not installed'}</div>
                <div className="h-3 overflow-hidden rounded-full bg-white"><div className="h-full bg-[#f59e0b]" style={{ width: `${infra.repairProgress * 100}%` }} /></div>
                <button type="button" disabled={infra.repairing || state.cash < infra.repairCost} onClick={actions.onStartRepair} className="clay-btn-red cursor-pointer rounded-xl px-3 py-2 text-xs font-extrabold disabled:opacity-50">
                  {infra.repairing ? 'Repair crew working...' : `Authorize Repair (${formatMoney(infra.repairCost)})`}
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={infra.generatorOwned || state.cash < GENERATOR_COST} onClick={actions.onBuyGenerator} className="clay-btn-gold flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold disabled:opacity-50">
              {infra.generatorOwned ? 'Generator Installed ✓' : `Buy Generator (${formatMoney(GENERATOR_COST)})`}
            </button>
            <button type="button" onClick={() => actions.onTriggerFault('power_outage')} className="clay-btn-blue flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold">Simulate Grid Fault</button>
          </div>
          <div className="space-y-2">
            <div className="font-display text-sm font-bold text-[#1e3a8a]">Broken Equipment ({broken.length})</div>
            {broken.length === 0 && <div className="clay-card rounded-xl p-3 text-slate-500">No broken equipment. Condition falls with daily use — repair from Expansion → Equipment.</div>}
            {broken.map((eq) => (
              <div key={eq.id} className="clay-card flex items-center justify-between gap-2 rounded-xl p-3">
                <span>{eq.name} · {eq.condition.toFixed(0)}% condition</span>
                <button type="button" onClick={() => actions.onRepairEquipment(eq.id)} className="clay-btn-blue cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold">Repair</button>
              </div>
            ))}
          </div>
          <p className="text-slate-500">Electricity is billed daily from actual drawn watts (desks, PCs, server room and every powered equipment item). During an outage PCs stop earning until repair completes; a generator cushions productivity.</p>
        </div>
      </ClayModal>
    );
  }

  return null;
}
