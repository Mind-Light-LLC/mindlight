/**
 * Coercion and bounding helpers shared by every grant scoring signal.
 * Split out of `../grantScoring.ts` to hold it under the Edge modularity cap.
 */

export const clamp = (n: number, min = 0, max = 100): number => Math.min(max, Math.max(min, n));

export const safeArray = (v: unknown): string[] => {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
};

export const safeString = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
export const safeNumber = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
