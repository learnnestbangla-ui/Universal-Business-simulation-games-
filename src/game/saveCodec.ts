/** Deterministic, dependency-free save checksum. It detects corruption; it is not a security signature. */
export function stableSaveStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((item) => stableSaveStringify(item)).join(',')}]`;
  const record = value as Record<string, unknown>;
  // Match JSON.stringify: undefined/function/symbol object properties are omitted,
  // while array entries become null through the primitive branch above.
  const keys = Object.keys(record).filter((key) => {
    const item = record[key];
    return item !== undefined && typeof item !== 'function' && typeof item !== 'symbol';
  }).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableSaveStringify(record[key])}`).join(',')}}`;
}

export function createSaveIntegrity(payload: unknown): string {
  const copy = Array.isArray(payload) ? [...payload] : { ...(payload as Record<string, unknown>) };
  if (!Array.isArray(copy) && typeof copy === 'object' && copy !== null) delete (copy as Record<string, unknown>).saveIntegrity;
  const text = stableSaveStringify(copy);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}-${text.length}`;
}

export function verifySaveIntegrity(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const record = payload as Record<string, unknown>;
  if (typeof record.saveIntegrity !== 'string') return false;
  return createSaveIntegrity(record) === record.saveIntegrity;
}
