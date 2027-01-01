import React from 'react';
import {
  ArrowUpCircle,
  Briefcase,
  Building2,
  CheckCircle2,
  FastForward,
  Info,
  Lock,
  Mail,
  MapPin,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Star,
  TrendingUp,
  Zap,
  Users,
  Wallet,
} from 'lucide-react';
import {
  calculateAverageProductivity,
  calculateIncomePerSec,
  calculateOfficeValuation,
  formatClockTime,
  formatCompactMoney,
  formatMoney,
} from '../game/simulation';
import type { GameState, ModalId } from '../game/types';
import {
  CashIconSvg,
  CeoAvatarSvg,
  DiamondIconSvg,
  EnergyIconSvg,
  GiftIconSvg,
  StarIconSvg,
  TrophyIconSvg,
} from './GameIcons';
import { BrandLogo } from './BrandLogo';

interface GameHudProps {
  state: GameState;
  activeModal: ModalId;
  onSwitchFloor: (floorId: string) => void;
  onOpenModal: (modal: ModalId) => void;
  onSetSpeed: (speed: 0 | 1 | 2 | 4) => void;
  onZoom: (delta: number) => void;
  onResetCam: () => void;
  onPause: () => void;
}

export function GameHud({
  state,
  activeModal,
  onSwitchFloor,
  onOpenModal,
  onSetSpeed,
  onZoom,
  onResetCam,
  onPause,
}: GameHudProps) {
  const productivity = calculateAverageProductivity(state);
  const incomePerSec = calculateIncomePerSec(state);
  const valuation = calculateOfficeValuation(state);
  const unreadMessages = state.messages.filter((m) => !m.read).length;
  const pendingRequests = state.requests.filter((r) => r.status === 'pending').length;
  const activeInvestors = state.investors.filter((i) => i.status === 'active').length;
  const claimableMissions = state.missions.filter((m) => !m.claimed && m.progress >= m.target).length;
  const claimableAchievements = state.achievements.filter((a) => !a.claimed && a.progress >= a.target).length;
  const activeEventsCount = state.activeEvents.filter((e) => !e.resolved).length;
  const xpPct = Math.min(100, Math.round((state.xp / Math.max(1, state.xpToNext)) * 100));
  const isNight = state.clock.hour >= 19 || state.clock.hour < 6;
  const viewedFloor = state.viewFloorId ?? 'floor_1';
  const activeWorkers = state.employees.filter((e) => e.state === 'working').length;
  const localize = (label: string) => state.settings.language === 'bn'
    ? (({ Office: 'অফিস', Business: 'ব্যবসা', Mission: 'মিশন', Finance: 'অর্থ', Corp: 'কর্পোরেট', 'City Map': 'সিটি ম্যাপ' } as Record<string, string>)[label] ?? label)
    : label;
  const p3 = state.phase3;
  const openInvestorThreads = (p3?.conversations ?? []).filter((c) => c.status === 'open').length;
  const pendingBoard = (p3?.resolutions ?? []).filter((r) => r.status === 'pending').length;
  const openCorporateEvents = (p3?.corporateEvents ?? []).filter((e) => e.status === 'open').length;
  const ringingCalls = (p3?.calls ?? []).filter((c) => c.status === 'ringing').length;
  const empireAlerts = openInvestorThreads + pendingBoard + openCorporateEvents + ringingCalls;
  const brand = p3?.reputation.brandIdentity;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-3">
      {/* ========== TOP STATUS BAR ========== */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-2">
        {/* Player Profile + Level + XP */}
        <button
          type="button"
          onClick={() => onOpenModal('office_info')}
          aria-label="Open CEO Profile and Office Info"
          className="clay-hud-pill pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-2xl py-1 pl-1 pr-2 text-left text-white cursor-pointer sm:gap-2 sm:pl-1.5 sm:pr-3"
        >
          <CeoAvatarSvg className="h-9 w-9 shrink-0 sm:h-11 sm:w-11" />
          <div className="min-w-[58px] sm:min-w-[108px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs font-bold leading-none sm:text-base">
                Lv.{state.level}
              </span>
              <span className="hidden text-[11px] font-bold text-blue-100 sm:inline">
                {state.playerName}
              </span>
            </div>
            <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full border border-white/70 bg-[#1e3a8a] sm:h-3">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#fde047] to-[#f59e0b]"
                style={{ width: `${xpPct}%` }}
              />
            </div>
            <div className="tabular-nums mt-0.5 hidden text-[10px] font-extrabold leading-none text-yellow-200 sm:block">
              {state.xp}/{state.xpToNext} XP
            </div>
          </div>
        </button>

        {/* Currency Pills: Cash, Diamonds, Energy */}
        <div className="pointer-events-auto flex min-w-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => onOpenModal('finance')}
            aria-label={`Cash Balance ${formatMoney(state.cash)}`}
            className="clay-hud-pill flex items-center gap-1 rounded-2xl px-2 py-1.5 text-white cursor-pointer sm:gap-1.5 sm:px-2.5"
          >
            <CashIconSvg className="h-4 w-4 shrink-0 sm:h-6 sm:w-6" />
            <span className="font-display tabular-nums text-xs font-bold sm:text-lg" data-testid="hud-cash">
              {formatMoney(state.cash)}
            </span>
            <span className="ml-0.5 hidden h-5 w-5 items-center justify-center rounded-full border border-white/80 bg-[#22c55e] text-white sm:flex">
              <Plus className="h-3.5 w-3.5 stroke-[3]" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('daily_reward')}
            aria-label={`Diamond Balance ${state.diamonds}`}
            className="clay-hud-pill hidden items-center gap-1.5 rounded-2xl px-2.5 py-1.5 text-white sm:flex cursor-pointer"
          >
            <DiamondIconSvg className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
            <span className="font-display tabular-nums text-sm font-bold sm:text-lg">
              {state.diamonds}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('office_info')}
            aria-label={`Energy ${state.energy} of ${state.maxEnergy}`}
            className="clay-hud-pill hidden items-center gap-1.5 rounded-2xl px-2.5 py-1.5 text-white md:flex cursor-pointer"
          >
            <EnergyIconSvg className="h-5 w-5 shrink-0" />
            <span className="font-display tabular-nums text-base font-bold">
              {state.energy}/{state.maxEnergy}
            </span>
          </button>
        </div>

        {/* Company brand (Phase 03 brand identity) */}
        {brand && (
          <div className="pointer-events-auto hidden shrink-0 items-center gap-1.5 rounded-2xl border-[3px] border-white bg-white/95 px-2 py-1 shadow-[0_4px_0_#7c3aed] sm:flex">
            <BrandLogo brand={brand} size={26} />
            <div className="hidden max-w-[110px] leading-tight lg:block">
              <div className="truncate font-display text-[11px] font-extrabold text-[#1e3a8a]">{brand.companyName}</div>
              <div className="truncate text-[9px] font-bold text-slate-500">{brand.tagline || 'No tagline'}</div>
            </div>
          </div>
        )}

        {/* Floor Switcher (real stacked floors) */}
        <div className="pointer-events-auto hidden shrink-0 items-center gap-1 rounded-2xl border-[3px] border-white bg-[#dbeafe]/95 p-1 shadow-[0_4px_0_#2563eb] sm:flex" role="tablist" aria-label="Office floor">
          {(state.floors ?? []).map((f) => {
            const active = viewedFloor === f.id;
            const label = f.id === 'floor_1' ? 'F1' : f.id === 'floor_2' ? 'F2' : 'F3';
            return (
              <button key={f.id} type="button" role="tab" aria-selected={active} aria-label={f.unlocked ? `View ${f.name}` : `${f.name} locked`} disabled={!f.unlocked} onClick={() => onSwitchFloor(f.id)} className={`${active ? 'clay-btn-blue' : f.unlocked ? 'clay-nav-btn text-[#1e3a8a]' : 'text-slate-400'} flex h-8 min-w-[40px] cursor-pointer items-center justify-center gap-0.5 rounded-xl px-1.5 font-display text-xs font-bold disabled:cursor-not-allowed disabled:opacity-60`}>
                {!f.unlocked && <Lock className="h-3 w-3" />}{label}
              </button>
            );
          })}
        </div>

        {/* Clock, Speed & Settings Cluster */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <div className="clay-hud-pill hidden items-center gap-1.5 rounded-2xl px-2.5 py-1 text-white lg:flex">
            <div className="text-right leading-tight">
              <div className="tabular-nums text-[10px] font-extrabold text-blue-100">
                Day {state.clock.day} · {isNight ? 'Night' : 'Day'}
              </div>
              <div className="font-display tabular-nums text-sm font-bold">
                {formatClockTime(state.clock.hour)}
              </div>
            </div>
            <div className="ml-1 flex items-center gap-1 rounded-xl bg-[#1e3a8a]/70 p-0.5">
              {([0, 1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onSetSpeed(spd)}
                  aria-label={spd === 0 ? 'Pause simulation speed' : `Set simulation speed ${spd}x`}
                  className={`flex h-7 min-w-[26px] cursor-pointer items-center justify-center rounded-lg px-1 text-[11px] font-extrabold transition-colors ${
                    state.clock.speed === spd
                      ? 'bg-[#facc15] text-[#451a03]'
                      : 'text-blue-100 hover:bg-white/15'
                  }`}
                >
                  {spd === 0 ? <Pause className="h-3.5 w-3.5" /> : spd === 4 ? <FastForward className="h-3.5 w-3.5" /> : `${spd}x`}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause Menu"
            className="clay-nav-btn flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#1e3a8a] sm:h-11 sm:w-11 sm:rounded-2xl"
          >
            <Pause className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('settings')}
            aria-label="Settings"
            className="clay-nav-btn flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#2563eb] sm:h-11 sm:w-11 sm:rounded-2xl"
          >
            <Settings className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>
      </div>

      {/* ========== MIDDLE LEFT & RIGHT ICON RAILS ========== */}
      <div className="flex flex-1 items-center justify-between py-2">
        {/* Left Navigation Rail */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onOpenModal('missions')}
            aria-label="Missions"
            className="clay-nav-btn relative flex w-16 cursor-pointer flex-col items-center rounded-2xl px-1.5 py-2 text-[#1e3a8a] sm:w-[74px]"
          >
            <TrophyIconSvg className="h-7 w-7" />
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Mission</span>
            {(claimableMissions + claimableAchievements) > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-[#ef4444] px-1 text-[10px] font-extrabold text-white">
                {claimableMissions + claimableAchievements}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('daily_reward')}
            aria-label="Daily Reward"
            className="clay-nav-btn relative flex w-14 cursor-pointer flex-col items-center rounded-2xl px-1 py-1.5 text-[#1e3a8a] sm:w-[74px] sm:px-1.5 sm:py-2"
          >
            <GiftIconSvg className="h-6 w-6 sm:h-7 sm:w-7" />
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Daily</span>
            {!state.dailyRewardClaimedToday && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-[#22c55e] px-1 text-[10px] font-extrabold text-white">
                !
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('lucky_spin')}
            aria-label="Lucky Spin"
            className="clay-nav-btn relative flex w-14 cursor-pointer flex-col items-center rounded-2xl px-1 py-1.5 text-[#1e3a8a] sm:w-[74px] sm:px-1.5 sm:py-2"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-xl bg-gradient-to-b from-[#fbbf24] to-[#f97316] text-white sm:h-7 sm:w-7">
              <RefreshCw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Spin</span>
            {state.spinFreeAvailable && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-[#22c55e] px-1 text-[10px] font-extrabold text-white">
                !
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('messages')}
            aria-label="CEO Messages Inbox"
            className="clay-nav-btn relative flex w-14 cursor-pointer flex-col items-center rounded-2xl px-1 py-1.5 text-[#1e3a8a] sm:w-[74px] sm:px-1.5 sm:py-2"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-xl bg-gradient-to-b from-[#60a5fa] to-[#2563eb] text-white sm:h-7 sm:w-7">
              <Mail className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Inbox</span>
            {(unreadMessages + pendingRequests) > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-[#f59e0b] px-1 text-[10px] font-extrabold text-white">
                {unreadMessages + pendingRequests}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('events')}
            aria-label="Events"
            className="clay-nav-btn relative hidden w-[74px] cursor-pointer flex-col items-center rounded-2xl px-1.5 py-2 text-[#1e3a8a] sm:flex"
          >
            <StarIconSvg className="h-7 w-7" />
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Event</span>
            {activeEventsCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-[#ef4444] px-1 text-[10px] font-extrabold text-white">
                {activeEventsCount}
              </span>
            )}
          </button>
        </div>

        {/* Right Navigation Rail: keep the dock reachable when Phase 03 adds more actions. */}
        <div className="pointer-events-auto flex max-h-[60vh] flex-col gap-2 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={() => onOpenModal('office_info')}
            aria-label="Office Information"
            className="clay-nav-btn flex w-16 cursor-pointer flex-col items-center rounded-2xl px-1.5 py-2 text-[#1e3a8a] sm:w-[76px]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-b from-[#60a5fa] to-[#1d4ed8] text-white">
              <Info className="h-4 w-4" />
            </span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Office</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('employees')}
            aria-label="Employee Management"
            className="clay-nav-btn flex w-16 cursor-pointer flex-col items-center rounded-2xl px-1.5 py-2 text-[#1e3a8a] sm:w-[76px]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-b from-[#fbbf24] to-[#d97706] text-white">
              <Users className="h-4 w-4" />
            </span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Employees</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('events')}
            aria-label="Events Mobile"
            className="clay-nav-btn relative flex w-14 cursor-pointer flex-col items-center rounded-2xl px-1 py-1.5 text-[#1e3a8a] sm:hidden"
          >
            <StarIconSvg className="h-6 w-6" />
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Event</span>
            {activeEventsCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-[#ef4444] px-1 text-[10px] font-extrabold text-white">
                {activeEventsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('upgrades')}
            aria-label="Office Upgrades"
            className="clay-nav-btn flex w-14 cursor-pointer flex-col items-center rounded-2xl px-1 py-1.5 text-[#1e3a8a] sm:w-[76px] sm:px-1.5 sm:py-2"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-xl bg-gradient-to-b from-[#4ade80] to-[#16a34a] text-white sm:h-7 sm:w-7">
              <ArrowUpCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Upgrade</span>
          </button>

          <button type="button" onClick={() => onOpenModal('expansion')} aria-label="Office Expansion" className="clay-nav-btn flex w-14 cursor-pointer flex-col items-center rounded-2xl px-1 py-1.5 text-[#1e3a8a] sm:w-[76px]">
            <span className="flex h-6 w-6 items-center justify-center rounded-xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white sm:h-7 sm:w-7"><Building2 className="h-4 w-4" /></span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Expand</span>
          </button>
          <button type="button" onClick={() => onOpenModal('banking')} aria-label="Banking" className="clay-nav-btn relative flex w-14 cursor-pointer flex-col items-center rounded-2xl px-1 py-1.5 text-[#1e3a8a] sm:w-[76px] sm:px-1.5 sm:py-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] text-white"><Wallet className="h-4 w-4" /></span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Bank</span>
            {(state.bank?.loans ?? []).some((l) => l.status === 'active') && <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-[#ef4444] px-1 text-[10px] font-extrabold text-white">!</span>}
          </button>
          <button type="button" onClick={() => onOpenModal('recruitment')} aria-label="Recruitment" className="clay-nav-btn relative hidden w-16 cursor-pointer flex-col items-center rounded-2xl px-1.5 py-2 text-[#1e3a8a] sm:flex sm:w-[76px]">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-b from-[#4ade80] to-[#15803d] text-white"><Users className="h-4 w-4" /></span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Recruit</span>
          </button>
          <button type="button" onClick={() => onOpenModal('infrastructure')} aria-label="Infrastructure" className="clay-nav-btn relative hidden w-16 cursor-pointer flex-col items-center rounded-2xl px-1.5 py-2 text-[#1e3a8a] sm:flex sm:w-[76px]">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-b from-[#a78bfa] to-[#7c3aed] text-white"><Zap className="h-4 w-4" /></span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Power</span>
            {state.infrastructure?.active && <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-[#ef4444] px-1 text-[10px] font-extrabold text-white">!</span>}
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('ceo')}
            aria-label="CEO Office"
            className="clay-nav-btn relative hidden w-16 cursor-pointer flex-col items-center rounded-2xl px-1.5 py-2 text-[#1e3a8a] sm:flex sm:w-[76px]"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-xl bg-gradient-to-b from-[#a78bfa] to-[#6d28d9] text-white sm:h-7 sm:w-7">
              <Star className="h-4 w-4" />
            </span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">CEO</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('empire')}
            aria-label="Corporate Hub"
            className="clay-nav-btn relative flex w-14 cursor-pointer flex-col items-center rounded-2xl px-1 py-1.5 text-[#1e3a8a] sm:w-[76px] sm:px-1.5 sm:py-2"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-xl bg-gradient-to-b from-[#fbbf24] to-[#b45309] text-white sm:h-7 sm:w-7">
              <TrendingUp className="h-4 w-4" />
            </span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Empire</span>
            {empireAlerts > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-[#ef4444] px-1 text-[10px] font-extrabold text-white">
                {empireAlerts}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('investors')}
            aria-label="Investor Proposals"
            className="clay-nav-btn relative hidden w-16 cursor-pointer flex-col items-center rounded-2xl px-1.5 py-2 text-[#1e3a8a] sm:flex sm:w-[76px]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-b from-[#a78bfa] to-[#7c3aed] text-white">
              <TrendingUp className="h-4 w-4" />
            </span>
            <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">Investors</span>
            {activeInvestors > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-[#7c3aed] px-1 text-[10px] font-extrabold text-white">
                {activeInvestors}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ========== BOTTOM STATUS, TOAST & NAV BAR ========== */}
      <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-end sm:justify-between">
        {/* Bottom-Left Compact Office Status Card (matches Reference 3!) */}
        <div className="clay-panel pointer-events-auto hidden w-[212px] overflow-hidden rounded-2xl lg:block">
          <div className="flex items-center gap-1.5 bg-gradient-to-r from-[#2563eb] to-[#3b82f6] px-3 py-1.5 text-white">
            <Building2 className="h-4 w-4" />
            <span className="font-display text-xs font-bold">Office Status</span>
          </div>
          <div className="space-y-1 px-3 py-2 text-xs font-bold text-slate-700">
            <div className="flex items-center justify-between">
              <span>Productivity</span>
              <span className="tabular-nums font-extrabold text-[#16a34a]">{productivity}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Income / sec</span>
              <span className="tabular-nums font-extrabold text-[#2563eb]">{formatMoney(incomePerSec)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Valuation</span>
              <span className="tabular-nums font-extrabold text-[#7c3aed]">{formatCompactMoney(valuation)}</span>
            </div>
          </div>
        </div>

        {/* Center: Live Toast + Bottom Mobile-Game Nav Dock */}
        <div className="flex flex-col items-center gap-1.5">
          {state.toastTimer > 0 && state.toastText ? (
            <div className="clay-card pointer-events-auto flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-extrabold text-[#1e3a8a]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22c55e]" />
              <span className="truncate max-w-[260px] sm:max-w-[380px]">{state.toastText}</span>
            </div>
          ) : (
            <div className="clay-card hidden items-center gap-2 rounded-full px-3.5 py-1 text-xs font-bold text-[#1e3a8a] md:flex">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22c55e]" />
              <span>
                {activeWorkers > 0
                  ? `${activeWorkers}/${state.employees.length} employees working · ${formatMoney(incomePerSec)}/s`
                  : isNight
                  ? 'Off duty for the night · Morning shift starts at 8:00 AM'
                  : 'Team taking breaks & moving to workstations'}
              </span>
            </div>
          )}

          <nav
            aria-label="Game Navigation"
            className="pointer-events-auto flex items-center gap-1.5 rounded-3xl border-[3px] border-white bg-[#dbeafe]/95 px-2 py-1.5 shadow-[0_6px_0_#2563eb,0_12px_24px_rgba(30,58,138,0.28)]"
          >
            {[
              { id: 'none' as ModalId, label: 'Office', icon: Building2 },
              { id: 'departments' as ModalId, label: 'Business', icon: Briefcase },
              { id: 'missions' as ModalId, label: 'Mission', icon: Play },
              { id: 'finance' as ModalId, label: 'Finance', icon: Wallet },
              { id: 'corporate' as ModalId, label: 'Corp', icon: Briefcase },
              { id: 'city_map' as ModalId, label: 'City Map', icon: MapPin },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeModal === item.id;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onOpenModal(item.id)}
                  aria-label={localize(item.label)}
                  className={`${
                    isActive ? 'clay-nav-btn-active' : 'clay-nav-btn text-[#1e3a8a]'
                  } flex h-12 min-w-[46px] cursor-pointer flex-col items-center justify-center rounded-2xl px-1 sm:min-w-[68px] sm:px-2`}
                >
                  <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                  <span className="mt-0.5 text-[10px] font-extrabold whitespace-nowrap">{localize(item.label)}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom-Right Compact Camera Controls */}
        <div className="pointer-events-auto hidden items-center gap-1.5 lg:flex">
          <button
            type="button"
            onClick={() => onZoom(0.18)}
            aria-label="Zoom In"
            className="clay-nav-btn flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#1e3a8a]"
          >
            <Plus className="h-4 w-4 stroke-[3]" />
          </button>
          <button
            type="button"
            onClick={() => onZoom(-0.18)}
            aria-label="Zoom Out"
            className="clay-nav-btn flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#1e3a8a]"
          >
            <Minus className="h-4 w-4 stroke-[3]" />
          </button>
          <button
            type="button"
            onClick={onResetCam}
            aria-label="Reset Camera"
            className="clay-nav-btn flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#1e3a8a]"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
