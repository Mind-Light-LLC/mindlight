/**
 * @module lib/philUsage
 *
 * The pure arithmetic behind Phil's monthly allowance readout. No React, no
 * fetch, no feature imports.
 *
 * WHY IT IS HERE. `readPhilUsage` was a private function inside
 * `features/billing/components/PhilUsageMeter`. Phil's composer became a second
 * caller on 2026-09-04, and `@features/billing` exports `BillingPage` first, so
 * importing the meter would have pulled the whole billing route into Phil's
 * chunk. That is the same coupling the bundle gate caught on the resting brief
 * the same day. A leaf keeps ONE definition of "how much is left" instead of two
 * that drift.
 *
 * The input is typed STRUCTURALLY rather than against billing's
 * `WorkspaceBillingSummary`, so this module owes that feature nothing at all,
 * not even a type-only import that would trip the deep-import rule.
 */

/** The shape this module needs from a workspace billing summary. */
export interface PhilAllowanceSource {
  aiLimits?: {
    phil_monthly_token_cap?: unknown;
    phil_monthly_tokens_used?: unknown;
    phil_monthly_request_count?: unknown;
  } | null;
}

export interface PhilUsageReadout {
  used: number;
  cap: number;
  requests: number;
  /** Tokens left, floored at zero: an overage reads as spent, never negative. */
  remaining: number;
  /** 0..1 fraction of the cap consumed, clamped. */
  fraction: number;
}

/**
 * Narrow a billing summary to Phil's monthly usage, or null.
 *
 * Returns null when the org exposes no finite positive monthly ceiling, so a
 * workspace without that data shows NOTHING rather than a fabricated allowance.
 * That rule is inherited from the billing meter and is the reason this stays a
 * nullable read instead of defaulting a cap.
 */
export function readPhilUsage(summary: PhilAllowanceSource | null): PhilUsageReadout | null {
  if (!summary) return null;
  const cap = Number(summary.aiLimits?.phil_monthly_token_cap) || 0;
  if (!Number.isFinite(cap) || cap <= 0) return null;
  const used = Number(summary.aiLimits?.phil_monthly_tokens_used) || 0;
  const requests = Number(summary.aiLimits?.phil_monthly_request_count) || 0;
  const safeUsed = Number.isFinite(used) && used > 0 ? used : 0;
  const remaining = Math.max(cap - safeUsed, 0);
  return {
    used: safeUsed,
    cap,
    requests: Number.isFinite(requests) && requests > 0 ? requests : 0,
    remaining,
    fraction: Math.min(Math.max(safeUsed / cap, 0), 1),
  };
}

/**
 * Compact token count for a one-line readout: "820K", "1.2M", "940".
 *
 * Deliberately coarser than billing's own `formatTokenCount`. This sits beside a
 * text composer where an exact figure is noise; the billing page is where the
 * precise number belongs.
 */
export function formatAllowanceTokens(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${millions >= 10 ? Math.round(millions) : millions.toFixed(1)}M`;
  }
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return `${Math.round(value)}`;
}
