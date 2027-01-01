import React, { useState } from 'react';
import {
  ArrowUp,
  Briefcase,
  Building2,
  Check,
  Clock,
  Coffee,
  Coins,
  Cpu,
  FileSignature,
  Heart,
  Home,
  Lock,
  Mail,
  MapPin,
  Monitor,
  Music,
  Play,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  DAILY_REWARDS,
  FLOOR_EXPANSION_COST,
  HIRE_CANDIDATE_POOL,
  HIRE_COST,
  MAX_UPGRADE_LEVEL,
  PROMOTE_COST,
  TRAIN_COST,
  getChairUpgradeCost,
  getComputerUpgradeCost,
  getDeskUpgradeCost,
  getOfficeUpgradeCost,
} from '../game/config';
import {
  calculateAverageProductivity,
  calculateDailyNetProjection,
  calculateEmployeeProductivity,
  calculateIncomePerSec,
  calculateOfficeValuation,
  calculateTotalAssets,
  formatClockTime,
  formatCompactMoney,
  formatMoney,
  getFinancialReport,
  getProfitAndLoss,
  getBranchDailyExpense,
  getBranchDailyIncome,
} from '../game/simulation';
import type {
  DepartmentId,
  GameState,
  ModalId,
  OfficeUpgrades,
} from '../game/types';
import { ClayModal } from './ClayModal';
import { CashIconSvg, CeoAvatarSvg, DiamondIconSvg, GiftIconSvg, TrophyIconSvg } from './GameIcons';

export interface ModalActions {
  onClose: () => void;
  onOpenModal: (id: ModalId) => void;
  onSelectEmployee: (id: string) => void;
  onSelectWorkstation: (id: string) => void;
  onHire: (idx: number) => void;
  onTrain: (id: string) => void;
  onPromote: (id: string) => void;
  onFire: (id: string) => void;
  onReassignDept: (empId: string, deptId: DepartmentId) => void;
  onReassignWs: (empId: string, wsId: string) => void;
  onUpgradeWs: (wsId: string, part: 'computer' | 'desk' | 'chair') => void;
  onUpgradeFacility: (kind: keyof OfficeUpgrades) => void;
  onExpandFloor: () => void;
  onSetDeptBudget: (deptId: DepartmentId, budgetPct: number) => void;
  onReviewEmployee: (empId: string) => void;
  onNegotiateSalary: (empId: string, newSalary: number) => void;
  onRespondRequest: (reqId: string, action: 'accept' | 'reject' | 'postpone') => void;
  onMarkMessageRead: (msgId: string) => void;
  onRespondInvestor: (invId: string, action: 'accept' | 'reject' | 'negotiate') => void;
  onClaimMission: (missionId: string) => void;
  onClaimDaily: () => void;
  onCollectOffline: () => void;
  onSimulateOffline: (hours: number) => void;
  onUpdateSettings: (patch: Partial<GameState['settings']>) => void;
  onSaveGame: () => void;
  onResetGame: () => void;
  onResumeGame: () => void;
  onReturnToTitle: () => void;
  onAdvanceClockTo: (hour: number) => void;
  onGrantBonus: (empId: string) => void;
  onGrantLeave: (empId: string) => void;
  onDemote: (empId: string) => void;
  onRepairEquipment: (id: string) => void;
  onUpgradeEquipment: (id: string) => void;
  onReplaceEquipment: (id: string) => void;
  onSellEquipment: (id: string) => void;
  onRespondManager: (reqId: string, action: 'approve' | 'reject' | 'postpone') => void;
  onCreateDepartment: (name: string) => void;
}

interface ManagementModalsProps {
  state: GameState;
  activeModal: ModalId;
  selectedEmployeeId: string | null;
  selectedWorkstationId: string | null;
  isPaused: boolean;
  actions: ModalActions;
}

function MeterBar({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div>
      <div className="flex justify-between text-[11px] font-bold text-slate-600">
        <span>{label}</span>
        <span className="tabular-nums">{pct}%</span>
      </div>
      <div className="mt-0.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 border border-white">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

const STATE_LABELS: Record<string, string> = {
  entering_office: 'Entering Office',
  walking: 'Walking',
  finding_workstation: 'Finding Desk',
  sitting_down: 'Sitting Down',
  working: 'Working',
  thinking: 'Thinking',
  taking_break: 'Taking a Break',
  drinking_coffee: 'Drinking Coffee',
  eating: 'Eating Lunch',
  using_restroom: 'Using Restroom',
  talking: 'Talking',
  gossiping: 'Chatting',
  checking_phone: 'Checking Phone',
  requesting_assistance: 'Needs Help',
  complaining: 'Complaining',
  meeting_manager: 'Meeting Manager',
  leaving_office: 'Leaving Office',
  going_home: 'Going Home',
  off_duty: 'Off Duty',
};

export function ManagementModals({
  state,
  activeModal,
  selectedEmployeeId,
  selectedWorkstationId,
  isPaused,
  actions,
}: ManagementModalsProps) {
  const [empTab, setEmpTab] = useState<'roster' | 'hire'>('roster');
  const [upgTab, setUpgTab] = useState<'workstations' | 'facilities'>('workstations');
  const [msgTab, setMsgTab] = useState<'all' | 'manager' | 'employee' | 'investor' | 'board' | 'executive' | 'competitor' | 'crisis' | 'finance' | 'event' | 'contract'>('all');
  const [newDeptName, setNewDeptName] = useState('');

  // Offline earnings modal takes priority if pending
  if (state.pendingOfflineReport && !state.pendingOfflineReport.claimed && activeModal !== 'settings') {
    const r = state.pendingOfflineReport;
    const hrs = Math.floor(r.awaySeconds / 3600);
    const mins = Math.floor((r.awaySeconds % 3600) / 60);
    return (
      <ClayModal
        title="Offline Earnings Report"
        subtitle={`You were away for ${hrs > 0 ? `${hrs}h ` : ''}${mins}m`}
        headerAccent="gold"
        onClose={actions.onCollectOffline}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-yellow-100 border-2 border-yellow-300">
            <Clock className="h-9 w-9 text-amber-600" />
          </div>
          <div className="clay-card rounded-2xl p-4 space-y-2 text-sm font-bold text-slate-700">
            <div className="flex justify-between">
              <span>Work Hours Simulated</span>
              <span className="tabular-nums text-[#2563eb]">{r.simulatedWorkHours}h</span>
            </div>
            <div className="flex justify-between">
              <span>Tasks Completed</span>
              <span className="tabular-nums text-[#7c3aed]">{r.tasksCompleted}</span>
            </div>
            <div className="flex justify-between">
              <span>HQ Task Revenue</span>
              <span className="tabular-nums text-[#16a34a]">{formatMoney(r.taskRevenue ?? r.grossRevenue)}</span>
            </div>
            {r.branchIncome > 0 && (
              <div className="flex justify-between">
                <span>City Branch Income</span>
                <span className="tabular-nums text-[#16a34a]">{formatMoney(r.branchIncome)}</span>
              </div>
            )}
            {(r.contractPayout ?? 0) > 0 && <div className="flex justify-between"><span>Contract Payouts</span><span className="tabular-nums text-[#16a34a]">{formatMoney(r.contractPayout!)}</span></div>}
            {(r.corporateIncome ?? 0) > 0 && <div className="flex justify-between"><span>Corporate Portfolio Income</span><span className="tabular-nums text-[#16a34a]">{formatMoney(r.corporateIncome!)}</span></div>}
            <div className="flex justify-between">
              <span>Salaries & Rent</span>
              <span className="tabular-nums text-[#e11d48]">-{formatMoney(r.salaryExpenses + r.rentExpenses)}</span>
            </div>
            <div className="flex justify-between">
              <span>Operating Costs</span>
              <span className="tabular-nums text-[#e11d48]">-{formatMoney(r.operatingExpenses)}</span>
            </div>
            {(r.taxExpenses ?? 0) > 0 && <div className="flex justify-between"><span>Corporate Tax</span><span className="tabular-nums text-[#e11d48]">-{formatMoney(r.taxExpenses!)}</span></div>}
            {(r.loanInterest ?? 0) > 0 && <div className="flex justify-between"><span>Loan Interest Accrued</span><span className="tabular-nums text-[#e11d48]">{formatMoney(r.loanInterest!)} (debt)</span></div>}
            <div className="border-t-2 border-blue-100 pt-2 flex justify-between text-base">
              <span className="font-display text-[#1e3a8a]">Cash Result</span>
              <span className={`font-display tabular-nums ${r.netProfit >= 0 ? 'text-[#16a34a]' : 'text-[#e11d48]'}`}>{r.netProfit >= 0 ? '+' : ''}{formatMoney(r.netProfit)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={actions.onCollectOffline}
            className="clay-btn-green w-full cursor-pointer rounded-2xl py-3 font-display text-lg font-bold"
          >
            {r.netProfit >= 0 ? 'Collect ' : 'Settle Loss '}{formatMoney(Math.abs(r.netProfit))}
          </button>
        </div>
      </ClayModal>
    );
  }

  // Pause menu
  if (isPaused && activeModal === 'none') {
    return (
      <ClayModal title="Game Paused" subtitle={`Day ${state.clock.day} · ${formatClockTime(state.clock.hour)}`} headerAccent="blue" onClose={actions.onResumeGame} maxWidthClass="max-w-sm">
        <div className="flex flex-col gap-3">
          <button type="button" onClick={actions.onResumeGame} className="clay-btn-green flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3 font-display text-lg font-bold">
            <Play className="h-5 w-5" /> Resume
          </button>
          <button type="button" onClick={() => actions.onSaveGame()} className="clay-btn-blue flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3 font-display text-lg font-bold">
            <Save className="h-5 w-5" /> Save Game
          </button>
          <button type="button" onClick={() => actions.onOpenModal('settings')} className="clay-btn-purple flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3 font-display text-lg font-bold">
            Settings
          </button>
          <button type="button" onClick={() => actions.onOpenModal('exit_confirm')} className="clay-btn-gold flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3 font-display text-lg font-bold">
            <Home className="h-5 w-5" /> Main Menu
          </button>
        </div>
      </ClayModal>
    );
  }

  if (activeModal === 'none') return null;

  // ---------- Employees Roster & Hire ----------
  if (activeModal === 'employees') {
    const freeDesks = state.workstations.filter(
      (ws) => ws.unlocked && !ws.isExecutive && !state.employees.some((e) => e.assignedWorkstationId === ws.id)
    ).length;

    return (
      <ClayModal
        title="Employee Management"
        subtitle={`${state.employees.length} Staff · ${freeDesks} Open Desk${freeDesks === 1 ? '' : 's'}`}
        headerAccent="blue"
        onClose={actions.onClose}
        maxWidthClass="max-w-3xl"
      >
        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => setEmpTab('roster')}
            className={`${empTab === 'roster' ? 'clay-btn-blue' : 'clay-nav-btn text-[#1e3a8a]'} flex-1 cursor-pointer rounded-xl py-2 font-display text-sm font-bold`}
          >
            Our Team ({state.employees.length})
          </button>
          <button
            type="button"
            onClick={() => setEmpTab('hire')}
            className={`${empTab === 'hire' ? 'clay-btn-green' : 'clay-nav-btn text-[#1e3a8a]'} flex-1 cursor-pointer rounded-xl py-2 font-display text-sm font-bold`}
          >
            Hire Staff ({freeDesks} Open)
          </button>
        </div>

        {empTab === 'roster' ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {state.employees.map((emp) => {
              const prod = calculateEmployeeProductivity(state, emp);
              const dept = state.departments[emp.departmentId];
              return (
                <div key={emp.id} className="clay-card flex flex-col gap-2 rounded-2xl p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display truncate text-base font-bold text-[#1e3a8a]">
                        {emp.name}
                      </div>
                      <div className="truncate text-xs font-bold text-slate-500">
                        {emp.position} · {dept?.name}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg bg-blue-100 px-2 py-0.5 text-[11px] font-extrabold text-[#1d4ed8]">
                      Lv.{emp.level}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                    <span>{STATE_LABELS[emp.state] ?? emp.state}</span>
                    <span className="tabular-nums text-[#16a34a]">{prod}% prod</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span className="tabular-nums">Happy: {Math.round(emp.happiness)}%</span>
                    <span className="tabular-nums">Salary: {formatMoney(emp.salaryPerDay)}/d</span>
                  </div>
                  <div className="mt-1 flex gap-2">
                    <button
                      type="button"
                      onClick={() => actions.onSelectEmployee(emp.id)}
                      className="clay-btn-blue flex-1 cursor-pointer rounded-xl py-1.5 text-xs font-extrabold"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      disabled={state.cash < TRAIN_COST || emp.skill >= 100}
                      onClick={() => actions.onTrain(emp.id)}
                      className="clay-btn-purple flex-1 cursor-pointer rounded-xl py-1.5 text-xs font-extrabold"
                    >
                      Train ({formatCompactMoney(TRAIN_COST)})
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" onClick={() => actions.onOpenModal('recruitment')} className="clay-btn-purple cursor-pointer rounded-2xl p-3 text-left text-xs font-extrabold sm:col-span-2">
              Open Advanced Recruitment — full candidate profiles, tiers (Junior → Executive), offers & availability →
            </button>
            {HIRE_CANDIDATE_POOL.map((c, idx) => (
              <div key={c.name} className="clay-card flex items-center justify-between gap-3 rounded-2xl p-3">
                <div className="min-w-0">
                  <div className="font-display truncate text-base font-bold text-[#1e3a8a]">{c.name}</div>
                  <div className="text-xs font-bold text-slate-500">
                    {c.pos} · {state.departments[c.dept]?.name}
                  </div>
                  <div className="mt-1 text-[11px] font-bold text-slate-600">
                    Skill {c.skill} · {formatMoney(c.salary)}/day
                  </div>
                </div>
                <button
                  type="button"
                  disabled={freeDesks === 0 || state.cash < HIRE_COST}
                  onClick={() => actions.onHire(idx)}
                  className="clay-btn-green flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold"
                >
                  <UserPlus className="h-4 w-4" />
                  Hire {formatCompactMoney(HIRE_COST)}
                </button>
              </div>
            ))}
            {freeDesks === 0 && !state.floorExpanded && (
              <div className="sm:col-span-2 clay-purple-card flex items-center justify-between gap-3 rounded-2xl p-3">
                <div className="text-xs font-bold text-[#4c1d95]">
                  Need more desks? Expand the Office Floor to unlock 2 new workstations!
                </div>
                <button
                  type="button"
                  disabled={state.cash < FLOOR_EXPANSION_COST}
                  onClick={actions.onExpandFloor}
                  className="clay-btn-purple shrink-0 cursor-pointer rounded-xl px-3 py-2 text-xs font-extrabold"
                >
                  Expand {formatCompactMoney(FLOOR_EXPANSION_COST)}
                </button>
              </div>
            )}
          </div>
        )}
      </ClayModal>
    );
  }

  // ---------- Employee Details ----------
  if (activeModal === 'employee_detail') {
    const emp = state.employees.find((e) => e.id === selectedEmployeeId) ?? state.employees[0];
    if (!emp) return null;
    const prod = calculateEmployeeProductivity(state, emp);
    const taskPct = emp.activeTask
      ? Math.min(100, Math.round((emp.activeTask.progressSec / Math.max(0.1, emp.activeTask.durationSec)) * 100))
      : 0;

    return (
      <ClayModal
        title={emp.name}
        subtitle={`${emp.position} · ${state.departments[emp.departmentId]?.name} · Lv.${emp.level}`}
        headerAccent="purple"
        onClose={() => actions.onOpenModal('employees')}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-3">
          <div className="clay-purple-card grid grid-cols-3 gap-2 rounded-2xl p-3 text-center">
            <div>
              <div className="text-[11px] font-bold text-slate-500">Productivity</div>
              <div className="font-display tabular-nums text-lg font-bold text-[#16a34a]">{prod}%</div>
            </div>
            <div>
              <div className="text-[11px] font-bold text-slate-500">Skill</div>
              <div className="font-display tabular-nums text-lg font-bold text-[#2563eb]">{emp.skill}</div>
            </div>
            <div>
              <div className="text-[11px] font-bold text-slate-500">Earned Total</div>
              <div className="font-display tabular-nums text-lg font-bold text-[#7c3aed]">
                {formatCompactMoney(emp.totalRevenueGenerated)}
              </div>
            </div>
          </div>

          <div className="clay-card rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-extrabold text-[#1e3a8a]">
              <span>Activity: {STATE_LABELS[emp.state] ?? emp.state}</span>
              <span className="tabular-nums">{emp.completedTasksToday} tasks today</span>
            </div>
            {emp.activeTask && (
              <div>
                <div className="flex justify-between text-[11px] font-bold text-slate-600">
                  <span>Task: {emp.activeTask.title}</span>
                  <span className="tabular-nums">{taskPct}%</span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-blue-100">
                  <div className="h-full rounded-full bg-[#2563eb]" style={{ width: `${taskPct}%` }} />
                </div>
              </div>
            )}
          </div>

          <div className="clay-card grid grid-cols-2 gap-3 rounded-2xl p-3">
            <MeterBar label="Happiness" value={emp.happiness} color="#22c55e" />
            <MeterBar label="Energy" value={emp.needs.energy} color="#f59e0b" />
            <MeterBar label="Hunger (lower better)" value={emp.needs.hunger} color="#f97316" />
            <MeterBar label="Bladder (lower better)" value={emp.needs.bladder} color="#06b6d4" />
            <MeterBar label="Social" value={emp.needs.social} color="#a855f7" />
            <MeterBar label="Stress (lower better)" value={emp.needs.stress} color="#ef4444" />
            <MeterBar label="Thirst (lower better)" value={emp.needs.thirst ?? 25} color="#38bdf8" />
            <MeterBar label="Comfort" value={emp.needs.comfort ?? 60} color="#34d399" />
            <MeterBar label="Hygiene" value={emp.needs.hygiene ?? 70} color="#2dd4bf" />
            <MeterBar label="Recreation" value={emp.needs.recreation ?? 60} color="#f472b6" />
          </div>

          <div className="clay-card rounded-2xl p-3 text-xs font-bold text-slate-600">
            <div className="font-display text-sm font-bold text-[#1e3a8a]">Profile — {emp.tier ?? 'Regular'} · Age {(emp as any).age ?? '—'}</div>
            <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">
              <span>Education: {(emp as any).education ?? '—'}</span>
              <span>Personality: {(emp as any).personality ?? '—'}</span>
              <span>Motivation: {Math.round((emp as any).motivation ?? emp.happiness)}%</span>
              <span>Career satisfaction: {Math.round((emp as any).careerSatisfaction ?? emp.happiness)}%</span>
              <span>Work ethic: {(emp as any).workEthic ?? '—'} · Potential: {(emp as any).potential ?? '—'}</span>
              <span>Experience: {(emp as any).experienceYears ?? '—'}y · Shift: {(emp as any).shiftPattern ?? 'standard'}</span>
              <span>Tech {(emp.skills as any)?.technical ?? emp.skill} · Comms {(emp.skills as any)?.communication ?? '—'}</span>
              <span>Salary earned: {formatCompactMoney((emp as any).totalSalaryEarned ?? 0)}</span>
            </div>
            {Array.isArray(emp.workHistory) && emp.workHistory.length > 0 && (
              <div className="mt-1.5 text-[11px] text-slate-500">History: {emp.workHistory.slice(-3).join(' · ')}</div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs font-bold">
            <label className="clay-card flex flex-col gap-1 rounded-xl p-2.5">
              <span className="text-slate-500">Department</span>
              <select
                value={emp.departmentId}
                onChange={(e) => actions.onReassignDept(emp.id, e.target.value as DepartmentId)}
                className="rounded-lg border border-blue-200 bg-white px-2 py-1 font-bold text-[#1e3a8a]"
              >
                {Object.values(state.departments).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>

            <label className="clay-card flex flex-col gap-1 rounded-xl p-2.5">
              <span className="text-slate-500">Assigned Desk</span>
              <select
                value={emp.assignedWorkstationId ?? ''}
                onChange={(e) => actions.onReassignWs(emp.id, e.target.value)}
                className="rounded-lg border border-blue-200 bg-white px-2 py-1 font-bold text-[#1e3a8a]"
              >
                {state.workstations.filter((w) => w.unlocked).map((w) => {
                  const taken = state.employees.some((e) => e.id !== emp.id && e.assignedWorkstationId === w.id);
                  return (
                    <option key={w.id} value={w.id} disabled={taken}>
                      {w.label}{taken ? ' (Taken)' : ''}
                    </option>
                  );
                })}
              </select>
            </label>
          </div>

          {emp.lowHappyDays > 0 && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-extrabold text-rose-700">
              Resignation Risk! Low happiness for {emp.lowHappyDays} day(s). Give a review or raise!
            </div>
          )}

          {/* Salary Negotiation */}
          <div className="clay-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 text-xs font-bold">
            <div>
              <span className="text-slate-500">Daily Salary: </span>
              <span className="tabular-nums font-extrabold text-[#1e3a8a]">{formatMoney(emp.salaryPerDay)}/day</span>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => actions.onNegotiateSalary(emp.id, emp.salaryPerDay - 100)}
                className="clay-nav-btn cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-extrabold text-rose-600"
              >
                -$100
              </button>
              <button
                type="button"
                onClick={() => actions.onNegotiateSalary(emp.id, emp.salaryPerDay + 150)}
                className="clay-btn-green cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-extrabold"
              >
                +$150 Raise
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={state.cash < TRAIN_COST || emp.skill >= 100}
              onClick={() => actions.onTrain(emp.id)}
              className="clay-btn-blue flex-1 cursor-pointer rounded-xl py-2.5 text-xs font-extrabold"
            >
              Train ({formatCompactMoney(TRAIN_COST)})
            </button>
            <button
              type="button"
              disabled={emp.lastReviewDay >= state.clock.day || state.cash < 450}
              onClick={() => actions.onReviewEmployee(emp.id)}
              className="clay-btn-gold flex-1 cursor-pointer rounded-xl py-2.5 text-xs font-extrabold"
            >
              {emp.lastReviewDay >= state.clock.day ? 'Reviewed' : 'Review ($450)'}
            </button>
            <button
              type="button"
              disabled={state.cash < PROMOTE_COST}
              onClick={() => actions.onPromote(emp.id)}
              className="clay-btn-purple flex-1 cursor-pointer rounded-xl py-2.5 text-xs font-extrabold"
            >
              Promote ({formatCompactMoney(PROMOTE_COST)})
            </button>
            <button
              type="button"
              disabled={state.employees.length <= 1}
              onClick={() => {
                actions.onFire(emp.id);
                actions.onOpenModal('employees');
              }}
              className="clay-btn-red cursor-pointer rounded-xl px-4 py-2.5 text-xs font-extrabold"
            >
              Fire
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={state.cash < 600} onClick={() => actions.onGrantBonus(emp.id)} className="clay-btn-gold flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold disabled:opacity-50">
              Bonus ($600)
            </button>
            <button type="button" onClick={() => actions.onGrantLeave(emp.id)} className="clay-btn-blue flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold">
              Leave 2 Days
            </button>
            <button type="button" disabled={emp.level <= 1} onClick={() => actions.onDemote(emp.id)} className="clay-btn-red flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold disabled:opacity-50">
              Demote
            </button>
          </div>
        </div>
      </ClayModal>
    );
  }

  // ---------- Furniture Detail (Click 3D Desk) ----------
  if (activeModal === 'furniture_detail') {
    const ws = state.workstations.find((w) => w.id === selectedWorkstationId) ?? state.workstations[0];
    if (!ws) return null;
    const owner = state.employees.find((e) => e.assignedWorkstationId === ws.id);
    const items: Array<{ part: 'computer' | 'desk' | 'chair'; label: string; level: number; cost: number; bonus: string }> = [
      { part: 'computer', label: 'Computer Rig', level: ws.computerLevel, cost: getComputerUpgradeCost(ws.computerLevel), bonus: '+18% speed & multi-monitor' },
      { part: 'desk', label: 'Workstation Desk', level: ws.deskLevel, cost: getDeskUpgradeCost(ws.deskLevel), bonus: '+8% quality & executive finish' },
      { part: 'chair', label: 'Ergonomic Chair', level: ws.chairLevel, cost: getChairUpgradeCost(ws.chairLevel), bonus: '+6% energy & high-back style' },
    ];

    return (
      <ClayModal
        title={ws.label}
        subtitle={`${owner ? `Assigned to ${owner.name}` : 'Unassigned Open Desk'} · Condition ${ws.condition}%`}
        headerAccent="green"
        onClose={actions.onClose}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3">
          {items.map((it) => (
            <div key={it.part} className="clay-card flex items-center justify-between gap-3 rounded-2xl p-3">
              <div>
                <div className="font-display text-base font-bold text-[#1e3a8a]">
                  {it.label} · Lv.{it.level}
                </div>
                <div className="text-xs font-bold text-slate-500">{it.bonus}</div>
              </div>
              <button
                type="button"
                disabled={it.level >= MAX_UPGRADE_LEVEL || state.cash < it.cost}
                onClick={() => actions.onUpgradeWs(ws.id, it.part)}
                className="clay-btn-green shrink-0 cursor-pointer rounded-xl px-3.5 py-2 text-xs font-extrabold"
              >
                {it.level >= MAX_UPGRADE_LEVEL ? 'Max' : `Upgrade ${formatCompactMoney(it.cost)}`}
              </button>
            </div>
          ))}
          <div className="pt-1">
            <div className="font-display text-sm font-bold text-[#1e3a8a]">Equipment at this desk</div>
            {(state.equipment ?? []).filter((eq) => eq.workstationId === ws.id).length === 0 && (
              <div className="mt-1 text-xs font-bold text-slate-500">None — buy equipment from Expansion → Equipment.</div>
            )}
            {(state.equipment ?? []).filter((eq) => eq.workstationId === ws.id).map((eq) => (
              <div key={eq.id} className="clay-card mt-2 rounded-2xl p-3 text-xs font-bold">
                <div className="flex justify-between"><span>{eq.name} +{eq.upgradeLevel}{eq.broken ? ' (BROKEN)' : ''}</span><span>{eq.condition.toFixed(0)}% cond · {eq.energyWatts}W</span></div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => actions.onRepairEquipment(eq.id)} className="clay-btn-blue cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold">Repair</button>
                  <button type="button" onClick={() => actions.onUpgradeEquipment(eq.id)} className="clay-btn-green cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold">Upgrade</button>
                  <button type="button" onClick={() => actions.onReplaceEquipment(eq.id)} className="clay-btn-gold cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold">Replace</button>
                  <button type="button" onClick={() => actions.onSellEquipment(eq.id)} className="clay-btn-red cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold">Sell</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </ClayModal>
    );
  }

  // ---------- Office Upgrades ----------
  if (activeModal === 'upgrades') {
    const facilityMeta: Array<{ key: keyof OfficeUpgrades; name: string; desc: string; icon: React.ReactNode }> = [
      { key: 'decorLevel', name: 'Office Decor & Plants', desc: 'Adds lush indoor plants and +5% office productivity.', icon: <Sparkles className="h-5 w-5 text-emerald-600" /> },
      { key: 'coffeeBarLevel', name: 'Espresso Coffee Bar', desc: 'Restores employee energy 25% faster during breaks.', icon: <Coffee className="h-5 w-5 text-amber-700" /> },
      { key: 'restroomLevel', name: 'Restroom Facilities', desc: 'Speeds restroom breaks & refreshes cleanliness.', icon: <ShieldCheck className="h-5 w-5 text-sky-600" /> },
      { key: 'loungeLevel', name: 'Executive Lounge', desc: 'Reduces stress & raises team happiness.', icon: <Heart className="h-5 w-5 text-rose-500" /> },
      { key: 'lightingLevel', name: 'Smart Office Lighting', desc: 'Improves focus (+4% productivity per level).', icon: <Zap className="h-5 w-5 text-yellow-500" /> },
      { key: 'powerLevel', name: 'Power & Server Room', desc: 'Adds server racks, +4% speed & lowers outage costs.', icon: <Server className="h-5 w-5 text-indigo-600" /> },
      { key: 'securityLevel', name: 'Security Systems', desc: 'Adds badge terminal & softens negative market dips.', icon: <Lock className="h-5 w-5 text-slate-700" /> },
      { key: 'meetingRoomLevel', name: 'Conference & Meeting Room', desc: 'Upgrades conference table, +3% speed & morale.', icon: <Users className="h-5 w-5 text-violet-600" /> },
    ];

    return (
      <ClayModal
        title="Office Upgrades"
        subtitle={`Cash Available: ${formatMoney(state.cash)} · Visual 3D Upgrades`}
        headerAccent="green"
        onClose={actions.onClose}
        maxWidthClass="max-w-3xl"
      >
        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => setUpgTab('workstations')}
            className={`${upgTab === 'workstations' ? 'clay-btn-blue' : 'clay-nav-btn text-[#1e3a8a]'} flex-1 cursor-pointer rounded-xl py-2 font-display text-sm font-bold`}
          >
            Workstations
          </button>
          <button
            type="button"
            onClick={() => setUpgTab('facilities')}
            className={`${upgTab === 'facilities' ? 'clay-btn-purple' : 'clay-nav-btn text-[#1e3a8a]'} flex-1 cursor-pointer rounded-xl py-2 font-display text-sm font-bold`}
          >
            Facilities & Expansion
          </button>
        </div>

        {upgTab === 'workstations' ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {state.workstations.map((ws) => (
              <div key={ws.id} className={`clay-card rounded-2xl p-3 space-y-2 ${!ws.unlocked ? 'opacity-75' : ''}`}>
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-[#1e3a8a]">{ws.label}</span>
                  <span className="text-[11px] font-bold text-slate-500">
                    {ws.unlocked ? state.departments[ws.departmentId]?.name : 'Locked'}
                  </span>
                </div>
                {ws.unlocked ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      ['computer', 'PC', ws.computerLevel, getComputerUpgradeCost(ws.computerLevel), Monitor],
                      ['desk', 'Desk', ws.deskLevel, getDeskUpgradeCost(ws.deskLevel), Briefcase],
                      ['chair', 'Chair', ws.chairLevel, getChairUpgradeCost(ws.chairLevel), ArrowUp],
                    ] as const).map(([part, lbl, lv, cost, Icon]) => (
                      <button
                        key={part}
                        type="button"
                        disabled={lv >= MAX_UPGRADE_LEVEL || state.cash < cost}
                        onClick={() => actions.onUpgradeWs(ws.id, part)}
                        className="clay-btn-green flex cursor-pointer flex-col items-center rounded-xl py-1.5 text-[10px] font-extrabold"
                      >
                        <Icon className="h-3.5 w-3.5 mb-0.5" />
                        <span>{lbl} Lv.{lv}</span>
                        <span className="tabular-nums opacity-95">{lv >= MAX_UPGRADE_LEVEL ? 'MAX' : formatCompactMoney(cost)}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={state.cash < FLOOR_EXPANSION_COST}
                    onClick={actions.onExpandFloor}
                    className="clay-btn-purple w-full cursor-pointer rounded-xl py-2 text-xs font-extrabold"
                  >
                    Expand Floor ({formatCompactMoney(FLOOR_EXPANSION_COST)})
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* Floor Expansion Feature Card */}
            <div className="clay-purple-card flex items-center justify-between gap-3 rounded-2xl p-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-100 border border-purple-300">
                  <Building2 className="h-5 w-5 text-[#7c3aed]" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-base font-bold text-[#4c1d95]">
                    Office Floor Expansion {state.floorExpanded ? '· Unlocked' : ''}
                  </div>
                  <div className="text-xs font-bold text-slate-600">
                    Unlocks Growth Desk G1 & Tech Desk T2 (+$600/day rent).
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={state.floorExpanded || state.cash < FLOOR_EXPANSION_COST}
                onClick={actions.onExpandFloor}
                className="clay-btn-green shrink-0 cursor-pointer rounded-xl px-4 py-2 text-xs font-extrabold"
              >
                {state.floorExpanded ? 'OWNED' : formatCompactMoney(FLOOR_EXPANSION_COST)}
              </button>
            </div>

            {facilityMeta.map((f) => {
              const lv = state.officeUpgrades[f.key];
              const cost = getOfficeUpgradeCost(f.key, lv);
              return (
                <div key={f.key} className="clay-card flex items-center justify-between gap-3 rounded-2xl p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 border border-blue-200">
                      {f.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-base font-bold text-[#1e3a8a]">
                        {f.name} · Lv.{lv}
                      </div>
                      <div className="text-xs font-bold text-slate-500">{f.desc}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={lv >= MAX_UPGRADE_LEVEL || state.cash < cost}
                    onClick={() => actions.onUpgradeFacility(f.key)}
                    className="clay-btn-purple shrink-0 cursor-pointer rounded-xl px-4 py-2 text-xs font-extrabold"
                  >
                    {lv >= MAX_UPGRADE_LEVEL ? 'MAX' : formatCompactMoney(cost)}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </ClayModal>
    );
  }

  // ---------- Office Information ----------
  if (activeModal === 'office_info') {
    const workingCount = state.employees.filter((e) => e.state === 'working').length;
    const avgHappy = state.employees.length
      ? Math.round(state.employees.reduce((a, e) => a + e.happiness, 0) / state.employees.length)
      : 0;
    return (
      <ClayModal title="Office Information" subtitle={`${state.companyName} · Day ${state.clock.day}`} headerAccent="blue" onClose={actions.onClose} maxWidthClass="max-w-xl">
        <div className="space-y-3">
          <div className="flex items-center gap-3 clay-card rounded-2xl p-3">
            <CeoAvatarSvg className="h-14 w-14 shrink-0" />
            <div>
              <div className="font-display text-lg font-bold text-[#1e3a8a]">{state.playerName}</div>
              <div className="text-xs font-bold text-slate-500">
                CEO Level {state.level} · Ownership Equity {state.ownershipPct}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {[
              ['Valuation', formatCompactMoney(calculateOfficeValuation(state)), '#7c3aed'],
              ['Income / sec', formatMoney(calculateIncomePerSec(state)), '#16a34a'],
              ['Avg Productivity', `${calculateAverageProductivity(state)}%`, '#2563eb'],
              ['Active Working', `${workingCount} / ${state.employees.length}`, '#0284c7'],
              ['Avg Happiness', `${avgHappy}%`, '#22c55e'],
              ['Cleanliness', `${Math.round(state.cleanliness)}%`, '#f59e0b'],
            ].map(([label, val, col]) => (
              <div key={label} className="clay-card rounded-2xl p-3 text-center">
                <div className="text-[11px] font-bold text-slate-500">{label}</div>
                <div className="font-display tabular-nums text-lg font-bold" style={{ color: col }}>{val}</div>
              </div>
            ))}
          </div>

          <div className="clay-card rounded-2xl p-3">
            <div className="text-xs font-extrabold text-[#1e3a8a] mb-2">Quick Time-of-Day Preview</div>
            <div className="grid grid-cols-4 gap-2">
              {[
                ['Morning', 8.2],
                ['Lunch', 12.2],
                ['Evening', 17.8],
                ['Night', 21.0],
              ].map(([lbl, h]) => (
                <button
                  key={lbl as string}
                  type="button"
                  onClick={() => actions.onAdvanceClockTo(h as number)}
                  className="clay-nav-btn cursor-pointer rounded-xl py-1.5 text-xs font-extrabold text-[#1e3a8a]"
                >
                  {lbl as string}
                </button>
              ))}
            </div>
          </div>
        </div>
      </ClayModal>
    );
  }

  // ---------- Business Hub: Departments, Budgets, Contracts & Branches ----------
  if (activeModal === 'departments') {
    const ownedBranches = state.cityProperties.filter((p) => p.owned && !p.isHeadquarters);
    const activeContracts = state.contracts.filter((c) => c.status === 'active').length;
    return (
      <ClayModal title="Business & Departments" subtitle="Budgets · Contracts · Branches" headerAccent="purple" onClose={actions.onClose} maxWidthClass="max-w-3xl">
        {/* Quick Business Actions Bar */}
        <div className="mb-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => actions.onOpenModal('contracts')}
            className="clay-btn-blue flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold"
          >
            <FileSignature className="h-4 w-4" /> Contracts ({activeContracts}/3)
          </button>
          <button
            type="button"
            onClick={() => actions.onOpenModal('city_map')}
            className="clay-btn-green flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold"
          >
            <MapPin className="h-4 w-4" /> City Map ({ownedBranches.length} Branches)
          </button>
          <button
            type="button"
            onClick={() => actions.onOpenModal('corporate')}
            className="clay-btn-purple flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold"
          >
            <Building2 className="h-4 w-4" /> Corporate Empire
          </button>
          {!state.floorExpanded && (
            <button
              type="button"
              disabled={state.cash < FLOOR_EXPANSION_COST}
              onClick={actions.onExpandFloor}
              className="clay-btn-purple flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold"
            >
              <Building2 className="h-4 w-4" /> Expand Floor ({formatCompactMoney(FLOOR_EXPANSION_COST)})
            </button>
          )}
        </div>

        {(state.managerRequests ?? []).filter((r) => r.status === 'pending' || r.status === 'postponed').length > 0 && (
          <div className="mb-3 space-y-2">
            <div className="font-display text-sm font-bold text-[#1e3a8a]">Manager Requests to CEO</div>
            {(state.managerRequests ?? []).filter((r) => r.status === 'pending' || r.status === 'postponed').map((r) => (
              <div key={r.id} className="clay-purple-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 text-xs font-bold">
                <div className="min-w-0">
                  <div className="text-[#4c1d95]">{r.managerName} · {state.departments[r.departmentId]?.name} · {r.kind} · {formatMoney(r.cost)}{r.status === 'postponed' ? ' (postponed)' : ''}</div>
                  <div className="text-slate-600">{r.message}</div>
                </div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => actions.onRespondManager(r.id, 'approve')} className="clay-btn-green cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold">Approve</button>
                  <button type="button" onClick={() => actions.onRespondManager(r.id, 'postpone')} className="clay-nav-btn cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold text-[#1e3a8a]">Postpone</button>
                  <button type="button" onClick={() => actions.onRespondManager(r.id, 'reject')} className="clay-btn-red cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold">Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="mb-3 flex gap-2">
          <input value={newDeptName} onChange={(e) => setNewDeptName(e.target.value)} placeholder="New department name (e.g. Data Team)" className="min-w-0 flex-1 rounded-xl border-2 border-purple-200 bg-white px-3 py-2 text-xs font-bold text-[#1e3a8a]" />
          <button type="button" disabled={!newDeptName.trim()} onClick={() => { actions.onCreateDepartment(newDeptName.trim()); setNewDeptName(''); }} className="clay-btn-purple shrink-0 cursor-pointer rounded-xl px-3 py-2 text-xs font-extrabold disabled:opacity-50">
            + Department
          </button>
          <button type="button" onClick={() => actions.onOpenModal('expansion')} className="clay-btn-blue shrink-0 cursor-pointer rounded-xl px-3 py-2 text-xs font-extrabold">Expansion</button>
        </div>

        {ownedBranches.length > 0 && (
          <div className="mb-3 clay-purple-card rounded-2xl p-3">
            <div className="mb-1.5 text-xs font-extrabold text-[#4c1d95]">Owned City Branches</div>
            <div className="flex flex-wrap gap-2">
              {ownedBranches.map((b) => (
                <div key={b.id} className="rounded-xl bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#1e3a8a]">
                  {b.name} Lv.{b.branchLevel} · <span className="text-[#16a34a]">+{formatCompactMoney(getBranchDailyIncome(b) - getBranchDailyExpense(b))}/d</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {Object.values(state.departments).map((dept) => {
            const staff = state.employees.filter((e) => e.departmentId === dept.id);
            const mgr = state.employees.find((e) => e.id === dept.managerId);
            return (
              <div key={dept.id} className="clay-card rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-display text-base font-bold text-[#1e3a8a]">{dept.name}</div>
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: dept.color }} />
                </div>
                <div className="text-xs font-bold text-slate-600">
                  Manager: <span className="text-[#1e3a8a]">{mgr?.name ?? 'Unassigned'}</span>
                </div>
                <div className="text-[11px] font-bold text-slate-500">
                  Workload today: {staff.reduce((a, e) => a + e.completedTasksToday, 0)} tasks · Avg prod: {staff.length ? Math.round(staff.reduce((a, e) => a + calculateEmployeeProductivity(state, e), 0) / staff.length) : 0}% · Expenses: {formatCompactMoney(dept.expensesTotal)}
                </div>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-blue-50/80 p-2 text-center text-[11px] font-bold">
                  <div>
                    <div className="text-slate-500">Staff</div>
                    <div className="tabular-nums text-[#1e3a8a]">{staff.length}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Tasks</div>
                    <div className="tabular-nums text-[#7c3aed]">{dept.completedTasks}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Revenue</div>
                    <div className="tabular-nums text-[#16a34a]">{formatCompactMoney(dept.revenueTotal)}</div>
                  </div>
                </div>
                <div className="pt-0.5">
                  <div className="flex justify-between text-[11px] font-bold text-slate-600">
                    <span>Budget Allocation</span>
                    <span className="tabular-nums text-[#2563eb]">{dept.budgetPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    step={10}
                    value={dept.budgetPct}
                    onChange={(e) => actions.onSetDeptBudget(dept.id, Number(e.target.value))}
                    className="w-full accent-[#2563eb] cursor-pointer"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </ClayModal>
    );
  }

  // ---------- CEO Mobile Messages & Requests ----------
  if (activeModal === 'messages') {
    const filtered = state.messages.filter((m) => msgTab === 'all' || m.category === msgTab);
    return (
      <ClayModal title="CEO Mobile Inbox" subtitle="Managers · Employees · Investors" headerAccent="blue" onClose={actions.onClose} maxWidthClass="max-w-2xl">
        <div className="mb-3 flex flex-wrap gap-1.5">
          {(['all', 'manager', 'employee', 'investor', 'board', 'executive', 'competitor', 'crisis', 'finance', 'event', 'contract'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setMsgTab(t)}
              className={`${msgTab === t ? 'clay-btn-blue' : 'clay-nav-btn text-[#1e3a8a]'} cursor-pointer rounded-xl px-2.5 py-1.5 text-xs font-extrabold capitalize`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {filtered.length === 0 ? (
            <div className="clay-card rounded-2xl p-6 text-center text-sm font-bold text-slate-500">
              No messages in this category yet.
            </div>
          ) : (
            filtered.map((msg) => {
              const req = msg.linkedRequestId ? state.requests.find((r) => r.id === msg.linkedRequestId) : undefined;
              return (
                <div
                  key={msg.id}
                  onClick={() => {
                    if (!msg.read) actions.onMarkMessageRead(msg.id);
                  }}
                  className={`clay-card rounded-2xl p-3.5 space-y-2 ${!msg.read ? 'ring-2 ring-blue-400' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-[#2563eb]">
                        <Mail className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-display truncate text-sm font-bold text-[#1e3a8a]">
                          {msg.subject}
                        </div>
                        <div className="text-[11px] font-bold text-slate-500">
                          {msg.senderName} ({msg.senderRole}) · Day {msg.day} {msg.timeLabel}
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs font-semibold leading-relaxed text-slate-700">{msg.body}</p>

                  {req && req.status === 'pending' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => actions.onRespondRequest(req.id, 'accept')}
                        className="clay-btn-green cursor-pointer rounded-xl px-3 py-1.5 text-xs font-extrabold"
                      >
                        Approve ({formatMoney(req.cost)})
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.onRespondRequest(req.id, 'postpone')}
                        className="clay-btn-gold cursor-pointer rounded-xl px-3 py-1.5 text-xs font-extrabold"
                      >
                        Postpone
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.onRespondRequest(req.id, 'reject')}
                        className="clay-btn-red cursor-pointer rounded-xl px-3 py-1.5 text-xs font-extrabold"
                      >
                        Decline
                      </button>
                    </div>
                  )}

                  {req && req.status !== 'pending' && (
                    <div className="text-[11px] font-extrabold capitalize text-slate-500">
                      Request {req.status}
                    </div>
                  )}

                  {msg.linkedInvestorId && (
                    <button
                      type="button"
                      onClick={() => actions.onOpenModal('investors')}
                      className="clay-btn-purple cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-extrabold"
                    >
                      Open Investor Proposal
                    </button>
                  )}
                  {msg.linkedContractId && (
                    <button
                      type="button"
                      onClick={() => actions.onOpenModal('contracts')}
                      className="clay-btn-blue cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-extrabold"
                    >
                      Open Contracts
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </ClayModal>
    );
  }

  // ---------- Investor Proposals ----------
  if (activeModal === 'investors') {
    return (
      <ClayModal
        title="Investor Negotiations"
        subtitle={`Your CEO Ownership: ${state.ownershipPct}% · Valuation: ${formatCompactMoney(calculateOfficeValuation(state))}`}
        headerAccent="purple"
        onClose={actions.onClose}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-3">
          {state.investors.map((inv) => (
            <div key={inv.id} className="clay-card rounded-2xl p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-display text-lg font-bold text-[#1e3a8a]">{inv.investorName}</div>
                  <div className="text-xs font-bold text-slate-500">{inv.firmName} · Risk: {inv.riskTolerance}</div>
                </div>
                <span className="rounded-lg bg-purple-100 px-2.5 py-1 text-[11px] font-extrabold uppercase text-[#6d28d9]">
                  {inv.status}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-700">
                Interested in investing <strong className="text-[#16a34a]">{formatMoney(inv.offerCash)}</strong> for{' '}
                <strong className="text-[#7c3aed]">{inv.equityPct}% ownership</strong>. Focus: {inv.focus}.
              </p>
              {inv.status === 'active' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => actions.onRespondInvestor(inv.id, 'accept')}
                    className="clay-btn-green flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold"
                  >
                    Accept Offer
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.onRespondInvestor(inv.id, 'negotiate')}
                    className="clay-btn-gold flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold"
                  >
                    Negotiate ({2 - inv.counterOfferCount} left)
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.onRespondInvestor(inv.id, 'reject')}
                    className="clay-btn-red cursor-pointer rounded-xl px-4 py-2 text-xs font-extrabold"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </ClayModal>
    );
  }

  // ---------- Missions ----------
  if (activeModal === 'missions') {
    const claimableAch = state.achievements.filter((a) => !a.claimed && a.progress >= a.target).length;
    return (
      <ClayModal title="Missions & Goals" subtitle="Earn Cash & Diamonds from real progress" headerAccent="gold" onClose={actions.onClose} maxWidthClass="max-w-xl">
        <div className="mb-3 flex gap-2">
          <button
            type="button"
            className="clay-btn-gold flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold"
          >
            Missions ({state.missions.filter((m) => !m.claimed).length})
          </button>
          <button
            type="button"
            onClick={() => actions.onOpenModal('achievements')}
            className="clay-nav-btn flex-1 cursor-pointer rounded-xl py-2 text-xs font-extrabold text-[#1e3a8a]"
          >
            Achievements {claimableAch > 0 ? `(${claimableAch}!)` : ''}
          </button>
        </div>
        <div className="space-y-3">
          {state.missions.map((m) => {
            const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
            const done = m.progress >= m.target;
            return (
              <div key={m.id} className="clay-card flex items-center justify-between gap-3 rounded-2xl p-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <TrophyIconSvg className="h-9 w-9 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-display truncate text-sm font-bold text-[#1e3a8a]">{m.title}</div>
                    <div className="text-[11px] font-bold text-slate-500">{m.description}</div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-blue-100">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#22c55e] to-[#4ade80]" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="tabular-nums text-[11px] font-extrabold text-slate-600">
                        {Math.round(m.progress)}/{m.target}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  {m.claimed ? (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-600">
                      <Check className="h-4 w-4" /> Claimed
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!done}
                      onClick={() => actions.onClaimMission(m.id)}
                      className="clay-btn-gold cursor-pointer rounded-xl px-3 py-2 text-xs font-extrabold"
                    >
                      Claim {formatCompactMoney(m.rewardCash)}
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

  // ---------- Daily Rewards ----------
  if (activeModal === 'daily_reward') {
    return (
      <ClayModal title="Daily Login Reward" subtitle="Claim free Cash & Diamonds each day" headerAccent="gold" onClose={actions.onClose} maxWidthClass="max-w-lg">
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
          {DAILY_REWARDS.map((r) => {
            const isToday = r.day === state.dailyRewardDay;
            const past = r.day < state.dailyRewardDay;
            return (
              <div
                key={r.day}
                className={`clay-card flex flex-col items-center rounded-2xl p-2.5 text-center ${
                  isToday ? 'ring-2 ring-amber-400 bg-yellow-50' : ''
                } ${r.day === 7 ? 'col-span-3 sm:col-span-2' : ''}`}
              >
                <div className="text-[11px] font-extrabold text-[#1e3a8a]">Day {r.day}</div>
                <GiftIconSvg className="my-1 h-8 w-8" />
                <div className="tabular-nums text-xs font-extrabold text-[#16a34a]">{formatCompactMoney(r.cash)}</div>
                <div className="tabular-nums text-[11px] font-bold text-[#7c3aed]">+{r.diamonds} Gems</div>
                {past && <div className="mt-1 text-[10px] font-extrabold text-emerald-600">Claimed</div>}
              </div>
            );
          })}
        </div>
        <button
          type="button"
          disabled={state.dailyRewardClaimedToday}
          onClick={actions.onClaimDaily}
          className="clay-btn-green mt-4 w-full cursor-pointer rounded-2xl py-3 font-display text-lg font-bold"
        >
          {state.dailyRewardClaimedToday ? 'Claimed for Today' : 'Claim Daily Reward'}
        </button>
      </ClayModal>
    );
  }

  // ---------- Financial Overview ----------
  if (activeModal === 'finance') {
    const netProfit = state.totalRevenue - state.totalExpenses;
    const proj = calculateDailyNetProjection(state);
    const totalAssets = calculateTotalAssets(state);
    const valuation = calculateOfficeValuation(state);
    return (
      <ClayModal title="Financial Overview" subtitle="Real Task-Driven Accounting & Assets" headerAccent="green" onClose={actions.onClose} maxWidthClass="max-w-2xl">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 mb-3">
          <div className="clay-card rounded-2xl p-3 text-center">
            <CashIconSvg className="mx-auto h-6 w-6 mb-1" />
            <div className="text-[11px] font-bold text-slate-500">Cash</div>
            <div className="font-display tabular-nums text-base font-bold text-[#1e3a8a]">{formatCompactMoney(state.cash)}</div>
          </div>
          <div className="clay-card rounded-2xl p-3 text-center">
            <TrendingUp className="mx-auto h-6 w-6 mb-1 text-emerald-600" />
            <div className="text-[11px] font-bold text-slate-500">Revenue</div>
            <div className="font-display tabular-nums text-base font-bold text-[#16a34a]">{formatCompactMoney(state.totalRevenue)}</div>
          </div>
          <div className="clay-card rounded-2xl p-3 text-center">
            <Coins className="mx-auto h-6 w-6 mb-1 text-rose-500" />
            <div className="text-[11px] font-bold text-slate-500">Expenses</div>
            <div className="font-display tabular-nums text-base font-bold text-[#e11d48]">{formatCompactMoney(state.totalExpenses)}</div>
          </div>
          <div className="clay-card rounded-2xl p-3 text-center">
            <DiamondIconSvg className="mx-auto h-6 w-6 mb-1" />
            <div className="text-[11px] font-bold text-slate-500">Net Profit</div>
            <div className={`font-display tabular-nums text-base font-bold ${netProfit >= 0 ? 'text-[#16a34a]' : 'text-[#e11d48]'}`}>
              {formatCompactMoney(netProfit)}
            </div>
          </div>
        </div>

        <div className="clay-purple-card mb-3 grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-2xl px-3.5 py-2.5 text-[11px] font-extrabold text-[#4c1d95]">
          <span>Payroll: {formatCompactMoney(proj.payroll)}/d</span>
          <span>Rent: {formatCompactMoney(proj.rent)}/d</span>
          <span>Branches: +{formatCompactMoney(proj.branchIncome - proj.branchExpense)}/d</span>
          <span>Assets: {formatCompactMoney(totalAssets)}</span>
          <span>Valuation: {formatCompactMoney(valuation)}</span>
          <span>Equity: {state.ownershipPct}%</span>
          <span>Investor Cap: {formatCompactMoney(state.investorCapital)}</span>
          <span className={state.liabilities > 0 ? 'text-rose-600' : ''}>Liabilities: {formatCompactMoney(state.liabilities)}</span>
          <span>Dept Overhead: {formatCompactMoney(proj.deptOverhead)}/d</span>
          <span>Electricity: {formatCompactMoney((proj as any).electricity ?? 0)}/d</span>
          <span>Equip Maint: {formatCompactMoney((proj as any).maintenance ?? 0)}/d</span>
          <span>Bank: {formatCompactMoney(state.bank?.balance ?? 0)} · Loans: {formatCompactMoney((state.bank?.loans ?? []).filter((l) => l.status === 'active').reduce((a, l) => a + l.remaining, 0))}</span>
        </div>
        {(() => {
          const wk = getFinancialReport(state, 'weekly');
          const mo = getFinancialReport(state, 'monthly');
          const pl = getProfitAndLoss(state);
          return (
            <div className="clay-card mb-3 rounded-2xl p-3 text-[11px] font-extrabold text-slate-600">
              <div className="font-display text-sm font-bold text-[#1e3a8a]">Reports (from daily snapshots &amp; ledger)</div>
              <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                <span>Weekly profit: <b className={wk.profit >= 0 ? 'text-[#16a34a]' : 'text-rose-600'}>{formatMoney(wk.profit)}</b></span>
                <span>Weekly revenue: {formatMoney(wk.revenue)}</span>
                <span>Monthly profit: <b className={mo.profit >= 0 ? 'text-[#16a34a]' : 'text-rose-600'}>{formatMoney(mo.profit)}</b> ({mo.days}d)</span>
                <span>P&amp;L (ledger): {formatMoney(pl.profit)}</span>
              </div>
              <div className="mt-1 text-slate-500">Payroll {formatMoney(wk.payroll)} · Rent {formatMoney(wk.rent)} · Electricity {formatMoney(wk.electricity)} · Maintenance {formatMoney(wk.maintenance)} (weekly snapshots)</div>
              <button type="button" onClick={() => actions.onOpenModal('banking')} className="clay-btn-gold mt-2 cursor-pointer rounded-xl px-3 py-1.5 text-[11px] font-extrabold">Open Banking &amp; Loans</button>
              <button type="button" onClick={() => actions.onOpenModal('infrastructure')} className="clay-btn-blue ml-2 mt-2 cursor-pointer rounded-xl px-3 py-1.5 text-[11px] font-extrabold">Power &amp; Infrastructure</button>
            </div>
          );
        })()}

        <div className="space-y-1.5">
          {state.ledger.length === 0 ? (
            <div className="clay-card rounded-2xl p-5 text-center text-xs font-bold text-slate-500">
              Transactions appear here as employees complete real work tasks.
            </div>
          ) : (
            state.ledger.slice(0, 20).map((entry) => (
              <div key={entry.id} className="clay-card flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold">
                <div className="min-w-0">
                  <div className="truncate text-[#1e3a8a]">{entry.description}</div>
                  <div className="text-[10px] text-slate-500">Day {entry.day} {entry.timeLabel} · {entry.category}</div>
                </div>
                <span className={`tabular-nums shrink-0 font-extrabold ${entry.type === 'income' ? 'text-[#16a34a]' : 'text-[#e11d48]'}`}>
                  {entry.type === 'income' ? '+' : '-'}{formatMoney(entry.amount)}
                </span>
              </div>
            ))
          )}
        </div>
      </ClayModal>
    );
  }

  // ---------- Settings ----------
  if (activeModal === 'settings') {
    const bn = state.settings.language === 'bn';
    return (
      <ClayModal title={bn ? 'সেটিংস' : 'Settings'} subtitle={bn ? 'স্থানীয় সংরক্ষণ · অডিও · প্রবেশযোগ্যতা' : 'Local saves · audio · accessibility'} headerAccent="blue" onClose={actions.onClose} maxWidthClass="max-w-md">
        <div className="space-y-3">
          <div className="clay-card rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-[#1e3a8a]">{state.settings.soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}{bn ? 'শব্দ প্রভাব' : 'Sound Effects'}</div>
              <button type="button" onClick={() => actions.onUpdateSettings({ soundEnabled: !state.settings.soundEnabled })} className={`${state.settings.soundEnabled ? 'clay-btn-green' : 'clay-nav-btn text-slate-600'} cursor-pointer rounded-xl px-4 py-1.5 text-xs font-extrabold`}>{state.settings.soundEnabled ? 'ON' : 'OFF'}</button>
            </div>
            <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600"><span>SFX</span><input aria-label="Sound effects volume" type="range" min={0} max={100} value={Math.round(state.settings.sfxVolume * 100)} onChange={(e) => actions.onUpdateSettings({ sfxVolume: Number(e.target.value) / 100 })} className="flex-1 accent-[#2563eb]" /><span className="tabular-nums w-8 text-right">{Math.round(state.settings.sfxVolume * 100)}%</span></label>
          </div>

          <div className="clay-card rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between"><div className="flex items-center gap-2 font-bold text-sm text-[#1e3a8a]"><Music className="h-5 w-5" />{bn ? 'আবহ সঙ্গীত' : 'Ambient Music'}</div><button type="button" onClick={() => actions.onUpdateSettings({ musicEnabled: !state.settings.musicEnabled })} className={`${state.settings.musicEnabled ? 'clay-btn-green' : 'clay-nav-btn text-slate-600'} cursor-pointer rounded-xl px-4 py-1.5 text-xs font-extrabold`}>{state.settings.musicEnabled ? 'ON' : 'OFF'}</button></div>
            <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600"><span>Music</span><input aria-label="Music volume" type="range" min={0} max={100} value={Math.round(state.settings.musicVolume * 100)} onChange={(e) => actions.onUpdateSettings({ musicVolume: Number(e.target.value) / 100 })} className="flex-1 accent-[#7c3aed]" /><span className="tabular-nums w-8 text-right">{Math.round(state.settings.musicVolume * 100)}%</span></label>
          </div>

          <div className="clay-card rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between"><span className="text-sm font-bold text-[#1e3a8a]">{bn ? 'মাস্টার ভলিউম' : 'Master Volume'}</span><button type="button" onClick={() => actions.onUpdateSettings({ masterMuted: !(state.settings.masterMuted ?? false) })} className={`${state.settings.masterMuted ? 'clay-btn-red' : 'clay-btn-green'} cursor-pointer rounded-xl px-3 py-1 text-xs font-extrabold`}>{state.settings.masterMuted ? 'MUTED' : 'MUTE'}</button></div>
            <input aria-label="Master volume" type="range" min={0} max={100} value={Math.round((state.settings.masterVolume ?? 1) * 100)} onChange={(e) => actions.onUpdateSettings({ masterVolume: Number(e.target.value) / 100 })} className="w-full accent-[#16a34a]" />
          </div>

          <div className="clay-card flex items-center justify-between rounded-2xl p-3">
            <div className="flex items-center gap-2 font-bold text-sm text-[#1e3a8a]">
              <Cpu className="h-5 w-5" />
              Graphics Quality
            </div>
            <button
              type="button"
              onClick={() => {
                const next = state.settings.graphicsQuality === 'high' ? 'balanced' : state.settings.graphicsQuality === 'balanced' ? 'low' : 'high';
                actions.onUpdateSettings({ graphicsQuality: next });
              }}
              className="clay-btn-blue cursor-pointer rounded-xl px-4 py-1.5 text-xs font-extrabold uppercase"
            >
              {state.settings.graphicsQuality}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="clay-card rounded-2xl p-3 text-xs font-bold text-slate-600"><span className="flex items-center gap-1 text-[#1e3a8a]"><Cpu className="h-4 w-4" />{bn ? 'গ্রাফিক্স' : 'Graphics'}</span><select aria-label="Graphics quality" value={state.settings.graphicsQuality} onChange={(e) => actions.onUpdateSettings({ graphicsQuality: e.target.value as 'low' | 'balanced' | 'high' })} className="mt-1 w-full rounded-lg border border-blue-200 bg-white p-2"><option value="low">Low</option><option value="balanced">Balanced</option><option value="high">High</option></select></label>
            <label className="clay-card rounded-2xl p-3 text-xs font-bold text-slate-600"><span>{bn ? 'অ্যানিমেশন' : 'Animation'}</span><select aria-label="Animation quality" value={state.settings.animationQuality ?? 'high'} onChange={(e) => actions.onUpdateSettings({ animationQuality: e.target.value as 'low' | 'high' })} className="mt-1 w-full rounded-lg border border-blue-200 bg-white p-2"><option value="high">High</option><option value="low">Low</option></select></label>
          </div>

          <div className="clay-card rounded-2xl p-3 space-y-2">
            <label className="flex items-center gap-2 text-xs font-bold text-[#1e3a8a]"><input type="checkbox" checked={state.settings.reduceMotion ?? false} onChange={(e) => actions.onUpdateSettings({ reduceMotion: e.target.checked })} />{bn ? 'কম গতির মোড' : 'Reduce motion'}</label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600"><span>UI scale</span><input aria-label="UI scale" type="range" min={85} max={120} value={Math.round((state.settings.uiScale ?? 1) * 100)} onChange={(e) => actions.onUpdateSettings({ uiScale: Number(e.target.value) / 100 })} className="flex-1" /><span>{Math.round((state.settings.uiScale ?? 1) * 100)}%</span></label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600"><span>{bn ? 'ভাষা' : 'Language'}</span><select aria-label="Language" value={state.settings.language ?? 'en'} onChange={(e) => actions.onUpdateSettings({ language: e.target.value as 'en' | 'bn' })} className="rounded-lg border border-blue-200 bg-white p-1.5"><option value="en">English</option><option value="bn">বাংলা</option></select></label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => actions.onUpdateSettings({ showBubbles: !state.settings.showBubbles })} className={`${state.settings.showBubbles ? 'clay-btn-green' : 'clay-nav-btn text-slate-600'} cursor-pointer rounded-xl px-3 py-2 text-xs font-extrabold`}>{bn ? 'বুদবুদ' : 'Thought Bubbles'}: {state.settings.showBubbles ? 'ON' : 'OFF'}</button>
            <button type="button" onClick={() => actions.onUpdateSettings({ tutorialEnabled: !(state.settings.tutorialEnabled ?? true) })} className={`${state.settings.tutorialEnabled !== false ? 'clay-btn-green' : 'clay-nav-btn text-slate-600'} cursor-pointer rounded-xl px-3 py-2 text-xs font-extrabold`}>{bn ? 'গাইড' : 'CEO Guide'}: {state.settings.tutorialEnabled !== false ? 'ON' : 'OFF'}</button>
          </div>
          <button type="button" onClick={() => actions.onOpenModal('tutorial')} className="clay-btn-purple w-full cursor-pointer rounded-xl py-2 text-xs font-extrabold">{bn ? 'গাইড খুলুন' : 'Open CEO Guide'}</button>
          <label className="clay-card flex items-center gap-2 rounded-xl p-3 text-xs font-bold text-slate-600"><input type="checkbox" checked={state.settings.confirmDestructive ?? true} onChange={(e) => actions.onUpdateSettings({ confirmDestructive: e.target.checked })} />{bn ? 'ধ্বংসাত্মক কাজের আগে নিশ্চিত করুন' : 'Confirm before destructive actions'}</label>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button type="button" onClick={actions.onSaveGame} className="clay-btn-green flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold"><Save className="h-4 w-4" /> Save Now</button>
            <button type="button" onClick={() => actions.onSimulateOffline(4)} className="clay-btn-purple flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold"><Clock className="h-4 w-4" /> Test 4h Away</button>
          </div>
          <button type="button" onClick={() => actions.onOpenModal('save_recovery')} className="clay-btn-gold w-full cursor-pointer rounded-xl py-2.5 text-xs font-extrabold">Save Recovery & Backup</button>
          <button type="button" onClick={() => actions.onOpenModal('about')} className="clay-nav-btn w-full cursor-pointer rounded-xl py-2.5 text-xs font-extrabold text-[#1e3a8a]">{bn ? 'অ্যাপ সম্পর্কে' : 'About Universal Business Empire'}</button>
          <button type="button" onClick={actions.onResetGame} className="clay-btn-red flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold"><RotateCcw className="h-4 w-4" /> {bn ? 'কোম্পানির সংরক্ষণ রিসেট করুন' : 'Reset Company Save'}</button>
        </div>
      </ClayModal>
    );
  }

  // ---------- Save Confirm ----------
  if (activeModal === 'save_confirm') {
    return (
      <ClayModal title="Game Saved" headerAccent="green" onClose={actions.onClose} maxWidthClass="max-w-xs">
        <div className="space-y-3 text-center">
          <p className="text-sm font-bold text-slate-700">
            Your progress, staff, tasks, and cash balance ({formatMoney(state.cash)}) are saved locally.
          </p>
          <button type="button" onClick={actions.onClose} className="clay-btn-green w-full cursor-pointer rounded-2xl py-2.5 font-display font-bold">
            OK
          </button>
        </div>
      </ClayModal>
    );
  }

  // ---------- Exit Confirm ----------
  if (activeModal === 'exit_confirm') {
    return (
      <ClayModal title="Return to Title?" headerAccent="gold" onClose={actions.onClose} maxWidthClass="max-w-xs">
        <div className="space-y-3 text-center">
          <p className="text-sm font-bold text-slate-700">Your progress will be saved automatically.</p>
          <div className="flex gap-2">
            <button type="button" onClick={actions.onClose} className="clay-btn-blue flex-1 cursor-pointer rounded-xl py-2.5 font-display font-bold">
              Cancel
            </button>
            <button type="button" onClick={actions.onReturnToTitle} className="clay-btn-gold flex-1 cursor-pointer rounded-xl py-2.5 font-display font-bold">
              Main Menu
            </button>
          </div>
        </div>
      </ClayModal>
    );
  }

  // ---------- About ----------
  if (activeModal === 'about') {
    return (
      <ClayModal title="About" subtitle="Phase 1 + Phase 2: Complete Business Tycoon" headerAccent="purple" onClose={actions.onClose} maxWidthClass="max-w-sm">
        <div className="space-y-2.5 text-center text-sm font-bold text-slate-700">
          <div className="font-display text-xl text-[#1e3a8a]">Universal Business Empire</div>
          <p className="text-xs leading-relaxed text-slate-600">
            Interactive 3D isometric office simulation with autonomous employee AI, department budgets, floor expansion, interactive City Map branches, client contracts, live dynamic events, Lucky Spin wheel, investor negotiations, achievements, and offline-first local saves.
          </p>
          <button type="button" onClick={actions.onClose} className="clay-btn-blue mt-2 w-full cursor-pointer rounded-2xl py-2.5 font-display font-bold">
            OK
          </button>
        </div>
      </ClayModal>
    );
  }

  return null;
}
