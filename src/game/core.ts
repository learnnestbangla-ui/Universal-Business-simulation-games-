/**
 * Shared simulation primitives.
 *
 * Extracted from simulation.ts in Phase 03 so that the Phase 03 systems module can use
 * ledger writes, inbox messages and formatting without a circular import
 * (simulation.ts -> phase3.ts -> simulation.ts). simulation.ts re-exports these names so
 * every existing importer keeps working unchanged.
 */
import type { GameMessage, GameState } from './types';

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Whole-dollar money rounding used at every financial write (fixed-point friendly). */
export function roundMoney(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.round(v);
}

export function nextId(state: GameState, prefix: string): string {
  state.nextIdCounter += 1;
  return `${prefix}_${state.nextIdCounter}`;
}

export function formatClockTime(hourFloat: number): string {
  const hNorm = ((hourFloat % 24) + 24) % 24;
  const h = Math.floor(hNorm);
  const m = Math.floor((hNorm - h) * 60);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function formatMoney(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}$${abs.toLocaleString('en-US')}`;
}

export function formatCompactMoney(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  return `${sign}$${abs.toLocaleString('en-US')}`;
}

export function addLedger(
  state: GameState,
  txId: string,
  type: 'income' | 'expense',
  category: string,
  description: string,
  amount: number
) {
  const intAmount = Math.round(Math.max(0, amount));
  if (intAmount <= 0) return;
  if (state.processedTxIds.includes(txId)) return;
  state.processedTxIds.push(txId);
  if (state.processedTxIds.length > 250) {
    state.processedTxIds.splice(0, state.processedTxIds.length - 250);
  }
  state.ledger.unshift({
    id: txId,
    day: state.clock.day,
    timeLabel: formatClockTime(state.clock.hour),
    type,
    category,
    description,
    amount: intAmount,
  });
  if (state.ledger.length > 150) {
    state.ledger.length = 150;
  }
}

export function pushMessage(state: GameState, msg: Omit<GameMessage, 'id' | 'day' | 'timeLabel' | 'read'>) {
  state.messages.unshift({
    ...msg,
    id: nextId(state, 'msg'),
    day: state.clock.day,
    timeLabel: formatClockTime(state.clock.hour),
    read: false,
  });
  if (state.messages.length > 75) {
    state.messages.length = 75;
  }
}

// ---------- Deterministic pseudo-randomness (no Math.random in simulation code) ----------

/** FNV-1a style stable hash of any string/number parts. */
export function hashSeed(...parts: Array<string | number>): number {
  let h = 2166136261 >>> 0;
  for (const part of parts) {
    const s = String(part);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= 0x9e3779b9;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32 — small, fast, fully deterministic PRNG. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic RNG bound to a stable set of identifiers. */
export function deterministicRng(...parts: Array<string | number>): () => number {
  return mulberry32(hashSeed(...parts));
}

/** Deterministic float in [lo, hi) for a stable seed. */
export function seededRange(lo: number, hi: number, ...parts: Array<string | number>): number {
  const r = deterministicRng(...parts)();
  return lo + (hi - lo) * r;
}
