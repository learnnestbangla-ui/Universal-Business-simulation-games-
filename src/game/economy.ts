import type { GameState, LedgerFinancialClass } from './types';

const NON_OPERATING_INCOME = new Set([
  'Investment',
  'Bank Loan',
  'Loan Principal',
  'Milestone Bonus',
  'Daily Reward',
  'Mission Reward',
  'Lucky Spin',
  'Equipment Sale',
]);
const NON_EXPENSE_CATEGORIES = new Set(['Bank Loan', 'Loan Repayment', 'Banking', 'Bank Deposit', 'Bank Withdrawal']);

export function inferFinancialClass(
  type: 'income' | 'expense',
  category: string,
): LedgerFinancialClass {
  if (NON_EXPENSE_CATEGORIES.has(category)) return 'financing';
  if (type === 'income') {
    if (NON_OPERATING_INCOME.has(category)) {
      return category === 'Equipment Sale' ? 'other' : category === 'Investment' || category === 'Bank Loan' || category === 'Loan Principal' ? 'financing' : 'reward';
    }
    return 'operating';
  }
  return 'operating';
}

/** Allocate an ID without reusing a ledger transaction after a restored save. */
export function nextEconomyId(state: GameState, prefix: string): string {
  let id = '';
  do {
    state.nextIdCounter += 1;
    id = `${prefix}_${state.nextIdCounter}`;
  } while (state.ledger.some((entry) => entry.id === id) || state.processedTxIds.includes(id));
  return id;
}

/**
 * Single ledger write path used by the original simulation and the corporate layer.
 * Daily totals make financial snapshots independent of the capped visible ledger.
 */
export function appendLedger(
  state: GameState,
  txId: string,
  type: 'income' | 'expense',
  category: string,
  description: string,
  amount: number,
  financialClass?: LedgerFinancialClass,
  entryDay?: number,
): void {
  const intAmount = Math.round(Math.max(0, Number.isFinite(amount) ? amount : 0));
  if (intAmount <= 0 || state.processedTxIds.includes(txId)) return;
  const resolvedClass = financialClass ?? inferFinancialClass(type, category);
  state.processedTxIds.push(txId);
  if (state.processedTxIds.length > 400) state.processedTxIds.splice(0, state.processedTxIds.length - 400);
  const ledgerDay = entryDay ?? state.clock.day;
  state.ledger.unshift({
    id: txId,
    day: ledgerDay,
    timeLabel: formatTime(state.clock.hour),
    type,
    category,
    description,
    amount: intAmount,
    financialClass: resolvedClass,
  });
  if (state.ledger.length > 180) state.ledger.length = 180;

  state.dailyTotals = state.dailyTotals ?? {};
  const key = String(ledgerDay);
  const total = state.dailyTotals[key] ?? { revenue: 0, expenses: 0 };
  if (type === 'income' && resolvedClass === 'operating') total.revenue += intAmount;
  if (type === 'expense' && resolvedClass !== 'financing' && resolvedClass !== 'transfer' && resolvedClass !== 'reward') {
    total.expenses += intAmount;
  }
  state.dailyTotals[key] = total;
}

function formatTime(hourFloat: number): string {
  const normalized = ((hourFloat % 24) + 24) % 24;
  const hour = Math.floor(normalized);
  const minute = Math.floor((normalized - hour) * 60);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:${String(minute).padStart(2, '0')} ${suffix}`;
}

export interface CashCreditOptions {
  revenue?: boolean;
  financialClass?: LedgerFinancialClass;
  recentIncome?: boolean;
  day?: number;
}

/** Credit cash and write exactly one auditable ledger entry. */
export function creditCash(
  state: GameState,
  txId: string,
  category: string,
  description: string,
  amount: number,
  options: CashCreditOptions = {},
): number {
  const value = Math.round(Math.max(0, Number.isFinite(amount) ? amount : 0));
  if (value <= 0) return 0;
  state.cash += value;
  if (options.revenue) state.totalRevenue += value;
  if (options.recentIncome) state.recentIncomeSamples.push({ timeSec: state.simTimeSec, amount: value });
  appendLedger(state, txId, 'income', category, description, value, options.financialClass, options.day);
  return value;
}

export interface CashDebitResult {
  paid: number;
  shortfall: number;
  amount: number;
}

/** Debit cash, recording any unpaid portion as a real liability instead of hiding it. */
export function debitCash(
  state: GameState,
  txId: string,
  category: string,
  description: string,
  amount: number,
  financialClass?: LedgerFinancialClass,
  entryDay?: number,
): CashDebitResult {
  const value = Math.round(Math.max(0, Number.isFinite(amount) ? amount : 0));
  if (value <= 0) return { paid: 0, shortfall: 0, amount: 0 };
  const paid = Math.min(Math.max(0, state.cash), value);
  const shortfall = value - paid;
  state.cash -= paid;
  state.liabilities += shortfall;
  state.totalExpenses += value;
  appendLedger(state, txId, 'expense', category, description, value, financialClass, entryDay);
  return { paid, shortfall, amount: value };
}
