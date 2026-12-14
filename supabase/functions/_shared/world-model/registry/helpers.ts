/**
 * Shared helpers for capability handlers.
 * Lifted from phil-v2/tools/helpers.ts — same logic, no coupling.
 */

/** Clamp an unknown value into [min, max], falling back when non-numeric. */
export const clampLimit = (raw: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
};

/** Format an ISO timestamp as YYYY-MM-DD; returns null on bad input. */
export const fmtDate = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};

/** Format an ISO timestamp as full ISO string; returns null on bad input. */
export const fmtDateTime = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
};

/** Coerce a value that might already be numeric or a string into a number. */
export const toNumber = (value: unknown, fallback = 0): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value == null) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};
