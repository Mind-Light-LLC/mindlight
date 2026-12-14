/**
 * Pure per-program financial-health rules for the Programs Portfolio (P1).
 *
 * Read-only surfacing of signals that already exist elsewhere:
 *  - `spend`    — from `computeProgramCostSnapshot` bucket matched to the program.
 *  - `budget`   — from the program record.
 *  - `coverage` — from `v_grant_allocation_coverage` (allocated vs spend).
 *  - `moneyIn`  — funding raised via linked campaigns (a partial inflow signal).
 *
 * Health gate in v1 is spend-vs-budget only, because it is the one complete
 * signal per program. `moneyIn` (campaigns only) and `coverage` are shown but do
 * NOT gate the pill — the approved "money-in ≥ spend" rule turns on in P2 once
 * full inflow (donations + grants + campaigns) is wired. See spec §4.
 */

export type ProgramFinancials = {
  /** Funding raised toward this program via linked campaigns (partial inflow). */
  moneyIn: number | null;
  /** Program-tagged expense in the rolling window (program_area bucket match). */
  spend: number | null;
  /** Planned budget from the program record. */
  budget: number | null;
  /** 0–100: share of spend backed by secured grant allocations. */
  coverage: number | null;
};

export type ProgramHealth = 'good' | 'watch' | 'risk' | 'unknown';

/** Fraction of budget at which a program moves from on-track to watch. */
export const WATCH_BUDGET_RATIO = 0.85;

/**
 * Derive the health pill from spend vs budget. Returns `unknown` when we lack the
 * signals to judge honestly (rather than defaulting to a misleading "on track").
 */
export function deriveProgramHealth(f: ProgramFinancials): ProgramHealth {
  const budget = typeof f.budget === 'number' && f.budget > 0 ? f.budget : null;
  const spend = typeof f.spend === 'number' && f.spend >= 0 ? f.spend : null;

  if (budget === null || spend === null) return 'unknown';
  if (spend > budget) return 'risk';
  if (spend >= WATCH_BUDGET_RATIO * budget) return 'watch';
  return 'good';
}

export const HEALTH_LABEL: Record<ProgramHealth, string> = {
  good: 'On track',
  watch: 'Watch',
  risk: 'At risk',
  unknown: 'No finance data',
};

/** Compact USD formatting matching the financials surfaces ($1.2M / $84k / $512). */
export function fmtUsd(n: number | null | undefined): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}k`;
  return `${sign}$${Math.round(abs)}`;
}
