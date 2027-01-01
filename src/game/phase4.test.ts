import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOfflineReport,
  computeOfflineReport,
  createInitialGameState,
  loadFromLocalStorage,
  saveToLocalStorage,
  serializeGameState,
  stepSimulation,
  validateAndRestoreGameState,
} from './simulation';
import {
  acquireBusiness,
  appointExecutive,
  castBoardVote,
  proposeBoardMotion,
  removeExecutive,
  respondToPartnership,
  resolveBoardMotion,
  settleCorporateDay,
  settleCorporateTax,
} from './corporate';
import { getExecutiveFinanceMultiplier } from './phase3';
import { createSaveIntegrity, verifySaveIntegrity } from './saveCodec';
import { SAVE_BACKUP_KEY, SAVE_CORRUPTED_KEY, SAVE_STORAGE_KEY, SAVE_VERSION } from './config';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, String(value)); },
    removeItem: (key: string) => { values.delete(key); },
    clear: () => values.clear(),
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}

function withStorage(run: (storage: ReturnType<typeof memoryStorage>) => void) {
  const previous = (globalThis as any).window;
  const storage = memoryStorage();
  (globalThis as any).window = { localStorage: storage };
  try { run(storage); } finally {
    if (previous === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = previous;
  }
}

test('P04 corporate leadership requires a real eligible employee and prevents duplicate roles', () => {
  const state = createInitialGameState();
  const executiveEmployeeId = state.corporate?.executives.find((item) => item.employeeId)?.employeeId;
  const employee = state.employees.find((item) => item.id !== executiveEmployeeId)!;
  employee.tier = 'Department Manager';
  employee.isManager = true;
  const result = appointExecutive(state, employee.id, 'CFO');
  assert.equal(result.ok, true);
  assert.equal(state.corporate?.executives.filter((item) => item.active && item.role === 'CFO').length, 1);
  assert.equal(appointExecutive(state, employee.id, 'CTO').ok, false);
  assert.equal(appointExecutive(state, 'missing', 'CMO').ok, false);
});

test('P04 board acquisition charges once and records a real portfolio asset', () => {
  const state = createInitialGameState();
  state.cash = 200000;
  state.level = 2;
  const offer = state.corporate!.acquisitionOffers.find((item) => item.id === 'offer_pixel')!;
  const proposed = proposeBoardMotion(state, {
    title: 'Acquire Pixel Works', description: 'Acquire the existing client pipeline.', kind: 'acquisition', cost: offer.askingPrice, relatedId: offer.id,
  });
  assert.equal(proposed.ok, true);
  const motionId = proposed.motion!.id;
  assert.equal(castBoardVote(state, motionId, 'board_ceo', 'for').ok, true);
  assert.equal(castBoardVote(state, motionId, 'board_independent', 'for').ok, true);
  assert.equal(castBoardVote(state, motionId, 'board_ceo', 'against').ok, false);
  const before = state.cash;
  assert.equal(resolveBoardMotion(state, motionId).ok, true);
  assert.equal(state.cash, before - offer.askingPrice);
  assert.equal(state.corporate!.acquiredBusinesses.length, 1);
  assert.equal(state.ledger.filter((entry) => entry.category === 'Acquisition').length, 1);
  assert.equal(resolveBoardMotion(state, motionId).ok, false);
});

test('P04 corporate daily results and tax settle once on the previous day', () => {
  const state = createInitialGameState();
  state.cash = 100000;
  state.level = 2;
  assert.equal(acquireBusiness(state, 'offer_pixel').ok, true);
  assert.equal(respondToPartnership(state, 'partner_retail', 'accept').ok, true);
  state.clock.day = 2;
  const before = state.cash;
  const result = settleCorporateDay(state);
  assert.ok(result.income > 0);
  assert.ok(result.expenses > 0);
  assert.equal(state.cash, before + result.income - result.expenses);
  assert.equal(state.ledger.filter((entry) => entry.day === 1 && (entry.category.includes('Business') || entry.category.includes('Partnership'))).length >= 4, true);
  const afterDailySettlement = state.cash;
  assert.deepEqual(settleCorporateDay(state), { income: 0, expenses: 0 });
  assert.equal(state.cash, afterDailySettlement);
  const tax = settleCorporateTax(state, 10000, 2000);
  assert.equal(tax, 1200);
  assert.equal(settleCorporateTax(state, 10000, 2000), 0);
  assert.equal(state.corporate!.totalTaxPaid, 1200);
});

test('P04 rollover keeps branch and corporate revenue in one daily ledger total', () => {
  const state = createInitialGameState();
  state.cash = 100000;
  state.level = 2;
  const property = state.cityProperties.find((item) => !item.isHeadquarters)!;
  property.owned = true;
  property.branchLevel = 1;
  assert.equal(acquireBusiness(state, 'offer_pixel').ok, true);
  state.clock.hour = 23.999;
  state.clock.speed = 4;
  for (const employee of state.employees) { employee.state = 'off_duty'; employee.seated = false; }
  stepSimulation(state, 0.05);
  assert.equal(state.clock.day, 2);
  const previous = state.clock.day - 1;
  const totals = state.dailyTotals?.[String(previous)];
  assert.ok(totals);
  const operatingRevenue = state.ledger.filter((entry) => entry.day === previous && entry.type === 'income' && entry.financialClass !== 'financing' && entry.financialClass !== 'reward').reduce((sum, entry) => sum + entry.amount, 0);
  assert.equal(totals.revenue, operatingRevenue);
  const snapshot = state.financialHistory?.find((item) => item.day === previous);
  assert.ok(snapshot);
  assert.equal(snapshot.revenue, totals.revenue);
  assert.ok(state.ledger.some((entry) => entry.category === 'Acquired Business Income'));
});

test('P04 partnership board approval charges the approved motion once', () => {
  const state = createInitialGameState();
  state.cash = 100000;
  state.level = 2;
  const partnership = state.corporate!.partnerships.find((item) => item.id === 'partner_retail')!;
  const proposed = proposeBoardMotion(state, {
    title: 'Activate retail partnership', description: 'Approve the agreed integration budget.', kind: 'partnership', cost: 1234, relatedId: partnership.id,
  });
  assert.equal(proposed.ok, true);
  const motionId = proposed.motion!.id;
  assert.equal(castBoardVote(state, motionId, 'board_ceo', 'for').ok, true);
  assert.equal(castBoardVote(state, motionId, 'board_independent', 'for').ok, true);
  const before = state.cash;
  assert.equal(resolveBoardMotion(state, motionId).ok, true);
  assert.equal(state.cash, before - 1234);
  assert.equal(partnership.status, 'active');
  const charges = state.ledger.filter((entry) => entry.category === 'Partnership');
  assert.equal(charges.length, 1);
  assert.equal(charges[0].amount, 1234);
});

test('P04 explicit executive appointments feed Phase 03 finance multipliers', () => {
  const state = createInitialGameState();
  const corporateExecutiveId = state.corporate?.executives.find((item) => item.employeeId)?.employeeId;
  const employee = state.employees.find((item) => item.id !== corporateExecutiveId)!;
  employee.tier = 'Department Manager';
  employee.isManager = true;
  const before = getExecutiveFinanceMultiplier(state);
  assert.equal(appointExecutive(state, employee.id, 'CFO').ok, true);
  const appointed = getExecutiveFinanceMultiplier(state);
  assert.ok(appointed < before);
  const appointment = state.corporate!.executives.find((item) => item.active && item.role === 'CFO')!;
  assert.equal(removeExecutive(state, appointment.id).ok, true);
  assert.equal(getExecutiveFinanceMultiplier(state), before);
});

test('P04 offline reports preserve losses and duplicate claims do not move cash', () => {
  const state = createInitialGameState();
  const report = computeOfflineReport(state, 6 * 3600);
  assert.ok(report);
  const before = state.cash;
  assert.equal(applyOfflineReport(state, report!), true);
  const after = state.cash;
  assert.equal(state.cash, before + report!.netProfit);
  assert.equal(applyOfflineReport(state, report!), false);
  assert.equal(state.cash, after);
  const invalid = computeOfflineReport(state, 3600);
  if (invalid) {
    invalid.salaryExpenses = -100;
    assert.equal(applyOfflineReport(state, invalid), false);
  }
});

test('P04 offline settlement cannot be replayed from a backup with the same save lineage', () => {
  withStorage(() => {
    const state = createInitialGameState();
    const backupRaw = serializeGameState(state);
    const report = computeOfflineReport(state, 6 * 3600);
    assert.ok(report);
    assert.equal(applyOfflineReport(state, report!), true);
    const backup = validateAndRestoreGameState(backupRaw);
    assert.ok(backup);
    assert.equal(backup!.saveId, state.saveId);
    backup!.lastSavedAtMs -= 1000;
    backup!.simTimeSec -= 1;
    const replay = computeOfflineReport(backup!, 6 * 3600);
    assert.ok(replay);
    const cash = backup!.cash;
    assert.equal(applyOfflineReport(backup!, replay!), false);
    assert.equal(backup!.cash, cash);
  });
});

test('P04 save checksums reject tampering and v3 saves migrate without data loss', () => {
  const state = createInitialGameState();
  state.cash = 45678;
  const serialized = serializeGameState(state);
  const payload = JSON.parse(serialized);
  assert.equal(verifySaveIntegrity(payload), true);
  assert.equal(createSaveIntegrity(payload), payload.saveIntegrity);
  const optionalUndefined = { ...payload, optionalUndefined: undefined };
  assert.equal(verifySaveIntegrity(JSON.parse(JSON.stringify(optionalUndefined))), true);
  payload.cash += 1;
  assert.equal(verifySaveIntegrity(payload), false);
  assert.equal(validateAndRestoreGameState(JSON.stringify(payload)), null);

  const legacy = JSON.parse(serializeGameState(state));
  legacy.version = 3;
  delete legacy.saveIntegrity;
  const restored = validateAndRestoreGameState(JSON.stringify(legacy));
  assert.ok(restored);
  assert.equal(restored.version, SAVE_VERSION);
  assert.equal(restored.cash, 45678);
  assert.ok(restored.corporate);
});

test('P04 local save recovery restores a valid backup and quarantines corruption', () => {
  withStorage((storage) => {
    const state = createInitialGameState();
    state.cash = 1000;
    assert.equal(saveToLocalStorage(state), true);
    state.cash = 2000;
    assert.equal(saveToLocalStorage(state), true);
    assert.ok(storage.getItem(SAVE_BACKUP_KEY));
    storage.setItem(SAVE_STORAGE_KEY, '{not valid json');
    const restored = loadFromLocalStorage();
    assert.ok(restored);
    assert.equal(restored!.cash, 1000);
    assert.equal(storage.getItem(SAVE_CORRUPTED_KEY), '{not valid json');
    assert.ok(storage.getItem(SAVE_BACKUP_KEY));
  });
});
