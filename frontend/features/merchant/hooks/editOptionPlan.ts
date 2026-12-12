import type { VariantRowState } from '../types/product-studio.types';

export type OptionSnapshot = { keys: string[]; values: Record<string, string[]> };
export function snapshotOptions(keys: string[], values: Record<string, string[]>): OptionSnapshot {
  return { keys: [...keys], values: Object.fromEntries(keys.map((key) => [key, [...(values[key] || [])]])) };
}
const normalized = (value: string) => value.trim().toLowerCase();
export const sameCombination = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(b).every(([key, value]) => normalized(String(a[key] ?? '')) === normalized(value));

/** Only explicit deselections remove rows; legacy shapes and the simple default survive. */
export function planEditOptions(applied: OptionSnapshot, draft: OptionSnapshot, rows: VariantRowState[], stashed: VariantRowState[] = []) {
  const valid = draft.keys.length > 0 && draft.keys.every((key) => (draft.values[key]?.length ?? 0) > 0);
  if (!valid) return { valid, additions: [] as Record<string, string>[], removals: [] as VariantRowState[], restored: [] as VariantRowState[] };
  const combos = draft.keys.reduce<Record<string, string>[]>((acc, key) =>
    acc.flatMap((base) => draft.values[key].map((value) => ({ ...base, [key]: value }))), [{}]);
  const removals = rows.filter((row) => row.source !== 'manual' && Object.keys(row.attributes).length > 0 && applied.keys.some((key) => {
    const rowValue = row.attributes[key];
    if (rowValue == null || !(applied.values[key] || []).some((value) => normalized(value) === normalized(String(rowValue)))) return false;
    return !draft.keys.includes(key) || !(draft.values[key] || []).some((value) => normalized(value) === normalized(String(rowValue)));
  }));
  const restored = stashed.filter((row) => combos.some((combo) => sameCombination(row.attributes, combo)) && !rows.some((existing) => sameCombination(existing.attributes, row.attributes)));
  const additions = combos.filter((combo) => ![...rows.filter((row) => !removals.includes(row)), ...restored].some((row) => sameCombination(row.attributes, combo)));
  return { valid, additions, removals, restored };
}
