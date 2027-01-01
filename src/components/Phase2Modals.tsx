import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  Check,
  Clock,
  FileSignature,
  Gift,
  Lock,
  MapPin,
  Newspaper,
  RefreshCw,
  Sparkles,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import {
  LUCKY_SPIN_SLICES,
  MAX_UPGRADE_LEVEL,
  SPIN_DIAMOND_COST,
  getBranchUpgradeCost,
} from '../game/config';
import {
  formatCompactMoney,
  formatMoney,
  getActiveEventMultipliers,
  getBranchDailyExpense,
  getBranchDailyIncome,
} from '../game/simulation';
import type { GameState, ModalId, SpinSlice } from '../game/types';
import { ClayModal } from './ClayModal';
import { DiamondIconSvg, StarIconSvg, TrophyIconSvg } from './GameIcons';

export interface Phase2ModalActions {
  onClose: () => void;
  onOpenModal: (id: ModalId) => void;
  onPurchaseProperty: (id: string) => void;
  onUpgradeProperty: (id: string) => void;
  onTogglePropertyManager: (id: string) => void;
  onAcceptContract: (id: string) => void;
  onCancelContract: (id: string) => void;
  onResolveEvent: (id: string, choice: 'act' | 'dismiss') => void;
  onTriggerNewsEvent: () => void;
  onSpinWheel: (useFree: boolean) => { ok: boolean; sliceIndex?: number; slice?: SpinSlice; error?: string };
  onClaimAchievement: (id: string) => void;
  onDismissLevelUp: () => void;
}

interface Phase2ModalsProps {
  state: GameState;
  activeModal: ModalId;
  actions: Phase2ModalActions;
}

export function Phase2Modals({ state, activeModal, actions }: Phase2ModalsProps) {
  const [selectedPropId, setSelectedPropId] = useState<string>('prop_cafe');
  const [contractTab, setContractTab] = useState<'available' | 'active' | 'history'>('available');
  const [wheelAngle, setWheelAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [lastSpinReward, setLastSpinReward] = useState<SpinSlice | null>(null);

  // ---------- Level-Up Celebration Banner (priority!) ----------
  if (state.pendingLevelUp) {
    const lv = state.pendingLevelUp;
    return (
      <ClayModal
        title="Level Up!"
        subtitle={`You reached CEO Level ${lv.newLevel}`}
        headerAccent="gold"
        onClose={actions.onDismissLevelUp}
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-4 border-white bg-gradient-to-b from-[#fde047] to-[#f59e0b] shadow-lg">
            <span className="font-display text-3xl font-bold text-white text-stroke-blue">{lv.newLevel}</span>
          </div>
          <div className="clay-card rounded-2xl p-3.5 space-y-2 text-sm font-bold text-slate-700">
            <div className="flex justify-between">
              <span>Bonus Cash</span>
              <span className="tabular-nums text-[#16a34a]">+{formatMoney(lv.bonusCash)}</span>
            </div>
            <div className="flex justify-between">
              <span>Bonus Diamonds</span>
              <span className="tabular-nums text-[#7c3aed]">+{lv.bonusDiamonds} Gems</span>
            </div>
            <div className="flex justify-between">
              <span>Energy</span>
              <span className="text-[#d97706]">Fully Refilled!</span>
            </div>
            <div className="rounded-xl bg-blue-50 px-3 py-2 text-xs font-extrabold text-[#1d4ed8]">
              {lv.unlockNote}
            </div>
          </div>
          <button
            type="button"
            onClick={actions.onDismissLevelUp}
            className="clay-btn-green w-full cursor-pointer rounded-2xl py-3 font-display text-lg font-bold"
          >
            Awesome!
          </button>
        </div>
      </ClayModal>
    );
  }

  // ---------- Interactive City Map ----------
  if (activeModal === 'city_map') {
    const selected = state.cityProperties.find((p) => p.id === selectedPropId) ?? state.cityProperties[0];
    const ownedCount = state.cityProperties.filter((p) => p.owned).length;
    const totalDailyNet = state.cityProperties.reduce(
      (acc, p) => acc + getBranchDailyIncome(p) - getBranchDailyExpense(p),
      0
    );

    return (
      <ClayModal
        title="Business City Map"
        subtitle={`${ownedCount}/${state.cityProperties.length} Properties · Branches Net ${formatCompactMoney(totalDailyNet)}/day`}
        headerAccent="blue"
        onClose={actions.onClose}
        maxWidthClass="max-w-3xl"
      >
        <div className="grid gap-3.5 md:grid-cols-[1.25fr_1fr]">
          {/* Stylized Colorful Isometric Vector District Map */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border-[3px] border-white bg-gradient-to-br from-[#a7f3d0] via-[#bae6fd] to-[#ddd6fe] shadow-inner">
            {/* Roads & river SVG */}
            <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
              {/* Gentle blue river */}
              <path
                d="M -5 72 Q 25 62, 50 78 T 105 70 L 105 105 L -5 105 Z"
                fill="#7dd3fc"
                opacity="0.7"
              />
              {/* Main avenues */}
              <path d="M 0 46 L 100 46" stroke="#cbd5e1" strokeWidth="6" />
              <path d="M 0 46 L 100 46" stroke="#f8fafc" strokeWidth="0.6" strokeDasharray="2.5 2.5" />
              <path d="M 50 0 L 50 100" stroke="#cbd5e1" strokeWidth="5.5" />
              <path d="M 50 0 L 50 100" stroke="#f8fafc" strokeWidth="0.6" strokeDasharray="2.5 2.5" />
              <path d="M 22 22 L 78 22 L 78 64 L 22 64 Z" fill="none" stroke="#cbd5e1" strokeWidth="3.2" />
              {/* Green park patch */}
              <rect x="8" y="32" width="16" height="10" rx="4" fill="#86efac" opacity="0.85" />
              <rect x="64" y="34" width="14" height="9" rx="4" fill="#86efac" opacity="0.85" />
            </svg>

            {/* Interactive Property Pins */}
            {state.cityProperties.map((prop) => {
              const locked = !prop.owned && state.level < prop.requiredLevel;
              const isSelected = selected?.id === prop.id;
              return (
                <button
                  key={prop.id}
                  type="button"
                  onClick={() => setSelectedPropId(prop.id)}
                  style={{ left: `${prop.mapX}%`, top: `${prop.mapY}%` }}
                  aria-label={`${prop.name} in ${prop.district}`}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform ${
                    isSelected ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                  }`}
                >
                  <div
                    className={`flex flex-col items-center rounded-xl border-2 px-1.5 py-1 shadow-md ${
                      isSelected
                        ? 'border-yellow-300 bg-white ring-2 ring-amber-400'
                        : prop.owned
                        ? 'border-white bg-white'
                        : locked
                        ? 'border-slate-300 bg-slate-200/95'
                        : 'border-white bg-blue-50/95'
                    }`}
                  >
                    <div
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-white"
                      style={{ backgroundColor: locked ? '#64748b' : prop.color }}
                    >
                      {locked ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : prop.isHeadquarters ? (
                        <Building2 className="h-4 w-4" />
                      ) : (
                        <MapPin className="h-4 w-4" />
                      )}
                    </div>
                    <span className="mt-0.5 max-w-[74px] truncate text-[9px] font-extrabold text-[#1e3a8a]">
                      {prop.isHeadquarters ? 'HQ' : prop.owned ? `Lv.${prop.branchLevel}` : formatCompactMoney(prop.purchaseCost)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Property Details Panel */}
          <div className="flex flex-col gap-2.5">
            {selected && (
              <div className="clay-card rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display text-lg font-bold text-[#1e3a8a] leading-tight">
                      {selected.name}
                    </div>
                    <div className="text-[11px] font-bold text-slate-500">
                      {selected.district} · {selected.category.toUpperCase()}
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-extrabold uppercase text-white"
                    style={{ backgroundColor: selected.owned ? '#16a34a' : state.level < selected.requiredLevel ? '#64748b' : '#2563eb' }}
                  >
                    {selected.isHeadquarters
                      ? 'Flagship HQ'
                      : selected.owned
                      ? `Owned Lv.${selected.branchLevel}`
                      : state.level < selected.requiredLevel
                      ? `Lv.${selected.requiredLevel} Lock`
                      : 'For Sale'}
                  </span>
                </div>

                <p className="text-xs font-semibold text-slate-600">{selected.description}</p>

                {selected.isHeadquarters ? (
                  <div className="rounded-xl bg-blue-50 p-2.5 text-xs font-bold text-[#1d4ed8]">
                    Your main 3D office generates live revenue strictly from seated employees completing real work tasks.
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-blue-50/80 p-2.5 text-center text-xs font-bold">
                      <div>
                        <div className="text-[10px] text-slate-500">Income / day</div>
                        <div className="tabular-nums text-[#16a34a]">
                          {formatMoney(selected.owned ? getBranchDailyIncome(selected) : selected.baseIncomePerDay)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">Expense / day</div>
                        <div className="tabular-nums text-[#e11d48]">
                          {formatMoney(selected.owned ? getBranchDailyExpense(selected) : selected.dailyExpense)}
                        </div>
                      </div>
                    </div>

                    {!selected.owned ? (
                      <button
                        type="button"
                        disabled={state.level < selected.requiredLevel || state.cash < selected.purchaseCost}
                        onClick={() => actions.onPurchaseProperty(selected.id)}
                        className="clay-btn-green w-full cursor-pointer rounded-xl py-2.5 text-xs font-extrabold"
                      >
                        {state.level < selected.requiredLevel
                          ? `Unlock at CEO Level ${selected.requiredLevel}`
                          : `Buy Property (${formatMoney(selected.purchaseCost)})`}
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <button
                          type="button"
                          disabled={
                            selected.branchLevel >= MAX_UPGRADE_LEVEL ||
                            state.cash < getBranchUpgradeCost(selected)
                          }
                          onClick={() => actions.onUpgradeProperty(selected.id)}
                          className="clay-btn-purple w-full cursor-pointer rounded-xl py-2 text-xs font-extrabold"
                        >
                          {selected.branchLevel >= MAX_UPGRADE_LEVEL
                            ? 'Branch Max Level'
                            : `Upgrade Lv.${selected.branchLevel + 1} (${formatCompactMoney(getBranchUpgradeCost(selected))})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => actions.onTogglePropertyManager(selected.id)}
                          className={`${
                            selected.managerAssigned ? 'clay-btn-blue' : 'clay-nav-btn text-[#1e3a8a]'
                          } flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold`}
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          {selected.managerAssigned ? 'Manager Assigned (+15%)' : 'Assign Manager (+15%)'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Quick Property List */}
            <div className="max-h-56 space-y-1.5 overflow-y-auto ube-scroll pr-1">
              {state.cityProperties.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPropId(p.id)}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-[11px] font-extrabold ${
                    selected?.id === p.id ? 'bg-blue-100 text-[#1d4ed8]' : 'bg-white/90 text-slate-700 hover:bg-blue-50'
                  }`}
                >
                  <span className="truncate">{p.name}</span>
                  <span className="ml-2 shrink-0 tabular-nums">
                    {p.owned ? (p.isHeadquarters ? 'HQ' : `Lv.${p.branchLevel}`) : state.level < p.requiredLevel ? `Lv.${p.requiredLevel}` : formatCompactMoney(p.purchaseCost)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </ClayModal>
    );
  }

  // ---------- Dynamic Business Events ----------
  if (activeModal === 'events') {
    const active = state.activeEvents.filter((e) => !e.resolved);
    const mults = getActiveEventMultipliers(state);
    return (
      <ClayModal
        title="Live Business Events"
        subtitle={`Rev ${Math.round(mults.revenueMul * 100)}% · Speed ${Math.round(mults.productivityMul * 100)}%`}
        headerAccent="purple"
        onClose={actions.onClose}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-[#4c1d95]">
              {active.length} Active Event{active.length === 1 ? '' : 's'}
            </div>
            <button
              type="button"
              disabled={active.length >= 2}
              onClick={actions.onTriggerNewsEvent}
              className="clay-btn-blue flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold"
            >
              <Newspaper className="h-3.5 w-3.5" /> Check Market News
            </button>
          </div>

          {active.length === 0 ? (
            <div className="clay-card rounded-2xl p-5 text-center space-y-2">
              <StarIconSvg className="mx-auto h-10 w-10" />
              <div className="font-display text-base font-bold text-[#1e3a8a]">Calm Market Right Now</div>
              <p className="text-xs font-semibold text-slate-500">
                Dynamic surges, outages, VIP orders, and grants arrive automatically during work hours — or tap Check Market News above.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {active.map((ev) => (
                <div key={ev.id} className="clay-card rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {ev.category === 'negative' ? (
                        <AlertTriangle className="h-5 w-5 shrink-0 text-rose-500" />
                      ) : ev.category === 'opportunity' ? (
                        <Sparkles className="h-5 w-5 shrink-0 text-amber-500" />
                      ) : (
                        <TrendingUp className="h-5 w-5 shrink-0 text-emerald-500" />
                      )}
                      <div>
                        <div className="font-display text-base font-bold text-[#1e3a8a]">{ev.title}</div>
                        <div className="text-[11px] font-bold text-slate-500">
                          {ev.category.toUpperCase()} · {ev.remainingHours.toFixed(1)}h remaining
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs font-semibold text-slate-700">{ev.description}</p>
                  <div className="flex flex-wrap gap-2 text-[11px] font-extrabold">
                    {ev.revenueMultiplier !== 1 && (
                      <span className={`rounded-lg px-2 py-0.5 ${ev.revenueMultiplier > 1 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                        Revenue {ev.revenueMultiplier > 1 ? '+' : ''}{Math.round((ev.revenueMultiplier - 1) * 100)}%
                      </span>
                    )}
                    {ev.productivityMultiplier !== 1 && (
                      <span className={`rounded-lg px-2 py-0.5 ${ev.productivityMultiplier > 1 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                        Speed {ev.productivityMultiplier > 1 ? '+' : ''}{Math.round((ev.productivityMultiplier - 1) * 100)}%
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2 pt-1">
                    {ev.actionLabel && (
                      <button
                        type="button"
                        disabled={(ev.actionCost ?? 0) > 0 && state.cash < (ev.actionCost ?? 0)}
                        onClick={() => actions.onResolveEvent(ev.id, 'act')}
                        className="clay-btn-green flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold"
                      >
                        {ev.actionLabel}{(ev.actionCost ?? 0) > 0 ? ` (${formatMoney(ev.actionCost!)})` : ''}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => actions.onResolveEvent(ev.id, 'dismiss')}
                      className="clay-nav-btn cursor-pointer rounded-xl px-3.5 py-2 text-xs font-extrabold text-slate-600"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {state.eventHistory.length > 0 && (
            <div className="pt-2">
              <div className="mb-1.5 text-xs font-extrabold text-[#1e3a8a]">Recent Event History</div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto ube-scroll">
                {state.eventHistory.slice(0, 8).map((log) => (
                  <div key={log.id} className="clay-card flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-[11px] font-bold">
                    <span className="truncate text-[#1e3a8a]">Day {log.day} · {log.title}</span>
                    <span className="shrink-0 text-slate-500">{log.outcome}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </ClayModal>
    );
  }

  // ---------- Business Contracts ----------
  if (activeModal === 'contracts') {
    const available = state.contracts.filter((c) => c.status === 'available');
    const active = state.contracts.filter((c) => c.status === 'active');
    const history = state.contracts.filter((c) => c.status === 'completed' || c.status === 'failed');
    const list = contractTab === 'available' ? available : contractTab === 'active' ? active : history;

    return (
      <ClayModal
        title="Business Contracts"
        subtitle={`${active.length}/3 Active · Completed via real department work`}
        headerAccent="blue"
        onClose={actions.onClose}
        maxWidthClass="max-w-2xl"
      >
        <div className="mb-3 flex gap-2">
          {([
            ['available', `Available (${available.length})`],
            ['active', `Active (${active.length})`],
            ['history', `History (${history.length})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setContractTab(key)}
              className={`${contractTab === key ? 'clay-btn-blue' : 'clay-nav-btn text-[#1e3a8a]'} flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {list.length === 0 ? (
            <div className="clay-card rounded-2xl p-6 text-center text-xs font-bold text-slate-500">
              No contracts in this tab yet.
            </div>
          ) : (
            list.map((ctr) => {
              const pct = Math.min(100, Math.round((ctr.tasksCompleted / Math.max(1, ctr.tasksRequired)) * 100));
              const deptName = state.departments[ctr.departmentId]?.name ?? ctr.departmentId;
              return (
                <div key={ctr.id} className="clay-card rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileSignature className="h-5 w-5 shrink-0 text-[#2563eb]" />
                      <div className="min-w-0">
                        <div className="font-display truncate text-base font-bold text-[#1e3a8a]">
                          {ctr.title}
                        </div>
                        <div className="text-[11px] font-bold text-slate-500">
                          {ctr.clientName} · {deptName} Dept
                          {ctr.recurring ? ' · Recurring' : ''}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="tabular-nums text-sm font-extrabold text-[#16a34a]">
                        +{formatMoney(ctr.rewardCash)}
                      </div>
                      <div className="tabular-nums text-[10px] font-bold text-rose-500">
                        Penalty -{formatCompactMoney(ctr.penaltyCash)}
                      </div>
                    </div>
                  </div>

                  {ctr.status === 'active' ? (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px] font-bold text-slate-600">
                        <span>Progress: {ctr.tasksCompleted}/{ctr.tasksRequired} tasks</span>
                        <span className="flex items-center gap-1 text-amber-600">
                          <Clock className="h-3 w-3" /> Due Day {ctr.deadlineDay}
                        </span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-blue-100">
                        <div className="h-full rounded-full bg-[#22c55e]" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => actions.onCancelContract(ctr.id)}
                          className="clay-btn-red cursor-pointer rounded-xl px-3 py-1 text-[11px] font-extrabold"
                        >
                          Cancel (50% fee)
                        </button>
                      </div>
                    </div>
                  ) : ctr.status === 'available' ? (
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-bold text-slate-600">
                        Requires {ctr.tasksRequired} {deptName} tasks in {ctr.durationDays} days
                      </span>
                      <button
                        type="button"
                        disabled={active.length >= 3}
                        onClick={() => actions.onAcceptContract(ctr.id)}
                        className="clay-btn-green cursor-pointer rounded-xl px-4 py-1.5 text-xs font-extrabold"
                      >
                        Accept
                      </button>
                    </div>
                  ) : (
                    <div className={`text-xs font-extrabold uppercase ${ctr.status === 'completed' ? 'text-emerald-600' : 'text-rose-500'}`}>
                      {ctr.status}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </ClayModal>
    );
  }

  // ---------- Lucky Spin Wheel ----------
  if (activeModal === 'lucky_spin') {
    const sliceDeg = 360 / LUCKY_SPIN_SLICES.length;
    const triggerSpin = (useFree: boolean) => {
      if (spinning) return;
      const res = actions.onSpinWheel(useFree);
      if (!res.ok || res.sliceIndex === undefined || !res.slice) return;
      setSpinning(true);
      // Calculate exact rotation so winning slice centers under the top pointer arrow (0 deg)
      const targetCenterDeg = res.sliceIndex * sliceDeg + sliceDeg / 2;
      const nextAngle = wheelAngle + 1440 + ((360 - targetCenterDeg - (wheelAngle % 360) + 360) % 360);
      setWheelAngle(nextAngle);
      window.setTimeout(() => {
        setSpinning(false);
        setLastSpinReward(res.slice!);
      }, 2800);
    };

    return (
      <ClayModal
        title="Lucky Spin Wheel"
        subtitle={state.spinFreeAvailable ? '1 Free Daily Spin Ready!' : `Extra spins: ${SPIN_DIAMOND_COST} Diamonds`}
        headerAccent="gold"
        onClose={actions.onClose}
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col items-center gap-3">
          {/* Pointer + Spinning SVG Wheel */}
          <div className="relative h-60 w-60">
            <div className="absolute left-1/2 -top-2 z-20 -translate-x-1/2 border-x-[12px] border-t-[20px] border-x-transparent border-t-[#ef4444] drop-shadow" />
            <div
              className="h-full w-full rounded-full border-[6px] border-white shadow-[0_6px_0_#d97706,0_12px_24px_rgba(30,58,138,0.28)]"
              style={{
                transform: `rotate(${wheelAngle}deg)`,
                transition: spinning ? 'transform 2.7s cubic-bezier(0.18, 0.89, 0.32, 1.05)' : 'none',
              }}
            >
              <svg viewBox="0 0 200 200" className="h-full w-full">
                {LUCKY_SPIN_SLICES.map((s, idx) => {
                  const startRad = ((idx * sliceDeg - 90) * Math.PI) / 180;
                  const endRad = (((idx + 1) * sliceDeg - 90) * Math.PI) / 180;
                  const x1 = 100 + 98 * Math.cos(startRad);
                  const y1 = 100 + 98 * Math.sin(startRad);
                  const x2 = 100 + 98 * Math.cos(endRad);
                  const y2 = 100 + 98 * Math.sin(endRad);
                  const midAngle = idx * sliceDeg + sliceDeg / 2;
                  return (
                    <g key={s.id}>
                      <path
                        d={`M 100 100 L ${x1} ${y1} A 98 98 0 0 1 ${x2} ${y2} Z`}
                        fill={s.color}
                        stroke="#ffffff"
                        strokeWidth="2.5"
                      />
                      <text
                        x="100"
                        y="38"
                        fill="#ffffff"
                        fontSize="11"
                        fontWeight="800"
                        textAnchor="middle"
                        transform={`rotate(${midAngle} 100 100)`}
                      >
                        {s.label}
                      </text>
                    </g>
                  );
                })}
                <circle cx="100" cy="100" r="18" fill="#1d4ed8" stroke="#ffffff" strokeWidth="4" />
                <circle cx="100" cy="100" r="7" fill="#fde047" />
              </svg>
            </div>
          </div>

          {lastSpinReward && !spinning && (
            <div className="clay-purple-card flex items-center gap-2 rounded-full px-4 py-1 text-xs font-extrabold text-[#5b21b6]">
              <Gift className="h-4 w-4" /> Won: {lastSpinReward.label}!
            </div>
          )}

          <div className="flex w-full gap-2">
            <button
              type="button"
              disabled={!state.spinFreeAvailable || spinning}
              onClick={() => triggerSpin(true)}
              className="clay-btn-green flex-1 flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl py-2.5 font-display text-sm font-bold"
            >
              <RefreshCw className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`} />
              {state.spinFreeAvailable ? 'Free Spin' : 'Used Today'}
            </button>
            <button
              type="button"
              disabled={state.diamonds < SPIN_DIAMOND_COST || spinning}
              onClick={() => triggerSpin(false)}
              className="clay-btn-purple flex-1 flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl py-2.5 font-display text-sm font-bold"
            >
              <DiamondIconSvg className="h-4 w-4" />
              {SPIN_DIAMOND_COST} Gems
            </button>
          </div>

          {state.spinHistory.length > 0 && (
            <div className="w-full pt-1">
              <div className="mb-1 text-[11px] font-extrabold text-[#1e3a8a]">Recent Rewards</div>
              <div className="flex flex-wrap gap-1.5">
                {state.spinHistory.slice(0, 6).map((h) => (
                  <span key={h.id} className="rounded-lg bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-[#1d4ed8]">
                    D{h.day}: {h.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </ClayModal>
    );
  }

  // ---------- Achievements ----------
  if (activeModal === 'achievements') {
    return (
      <ClayModal
        title="Achievements"
        subtitle="Permanent milestones awarding bonus Diamonds"
        headerAccent="purple"
        onClose={actions.onClose}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-2.5">
          {state.achievements.map((a) => {
            const pct = Math.min(100, Math.round((a.progress / Math.max(1, a.target)) * 100));
            const done = a.progress >= a.target;
            return (
              <div key={a.id} className="clay-card flex items-center justify-between gap-3 rounded-2xl p-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-[#7c3aed]">
                    {a.claimed ? <TrophyIconSvg className="h-7 w-7" /> : <Award className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display truncate text-sm font-bold text-[#1e3a8a]">{a.title}</div>
                    <div className="text-[11px] font-bold text-slate-500">{a.description}</div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-purple-100">
                        <div className="h-full rounded-full bg-[#7c3aed]" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="tabular-nums text-[10px] font-extrabold text-slate-600">
                        {Math.round(a.progress)}/{a.target}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="shrink-0">
                  {a.claimed ? (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-600">
                      <Check className="h-4 w-4" /> Done
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!done}
                      onClick={() => actions.onClaimAchievement(a.id)}
                      className="clay-btn-purple cursor-pointer rounded-xl px-3 py-1.5 text-xs font-extrabold"
                    >
                      +{a.rewardDiamonds} Gems
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </ClayModal>
    );
  }

  return null;
}
