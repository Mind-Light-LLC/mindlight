/**
 * Aggregation over evaluated obligations.
 *
 * Deliberately takes an obligation LIST rather than the raw organization data,
 * so each rule family can arrive in its own cell without this file changing. It
 * knows how to count and how to order; it knows nothing about the IRS.
 *
 * The ordering is the product decision here. A reader opens this surface with
 * one question, which is what to do now, so the sort puts what is broken above
 * what is expiring above what nobody has answered, and everything satisfied
 * last. Sorting by domain instead would group the rules the way we happen to
 * have written them, which is convenient for us and useless to a director.
 */

import type { CompliancePosture, FindingSeverity, Obligation, ObligationStatus } from './types.ts';

/** Worst first. Index doubles as the comparison key. */
const SEVERITY_ORDER: readonly FindingSeverity[] = ['critical', 'high', 'medium', 'low'];

/** What to do now, then what is coming, then what nobody has answered. */
const STATUS_ORDER: readonly ObligationStatus[] = [
  'unmet',
  'at_risk',
  'unknown',
  'met',
  'not_applicable',
];

const rankStatus = (s: ObligationStatus): number => STATUS_ORDER.indexOf(s);

const rankSeverity = (s: FindingSeverity | null): number =>
  s === null ? SEVERITY_ORDER.length : SEVERITY_ORDER.indexOf(s);

const EMPTY_COUNTS: Record<ObligationStatus, number> = {
  unmet: 0,
  at_risk: 0,
  unknown: 0,
  met: 0,
  not_applicable: 0,
};

/**
 * Orders obligations the way a reader should meet them, without mutating the
 * caller's array. Ties fall back to id so the order is stable across renders
 * and a re-evaluation does not reshuffle a list somebody is reading.
 */
export function orderObligations(obligations: Obligation[]): Obligation[] {
  return [...obligations].sort((a, b) => {
    const byStatus = rankStatus(a.status) - rankStatus(b.status);
    if (byStatus !== 0) return byStatus;
    const bySeverity = rankSeverity(a.severity) - rankSeverity(b.severity);
    if (bySeverity !== 0) return bySeverity;
    return a.id.localeCompare(b.id);
  });
}

/**
 * The posture for a set of evaluated obligations.
 *
 * `coverage` excludes `not_applicable` from the denominator on purpose: a rule
 * that does not bind this organization is not a gap in our reading of it, and
 * counting it as one would make a small organization look less understood than
 * it is for the sole reason that fewer rules apply to it.
 */
export function summarize(obligations: Obligation[], evaluatedAt: Date): CompliancePosture {
  const counts: Record<ObligationStatus, number> = { ...EMPTY_COUNTS };
  for (const o of obligations) counts[o.status] += 1;

  const total = obligations.length - counts.not_applicable;
  const judged = total - counts.unknown;

  const unmetSeverities = obligations
    .filter((o) => o.status === 'unmet' && o.severity !== null)
    .map((o) => o.severity as FindingSeverity);
  const headlineSeverity =
    unmetSeverities.length === 0
      ? null
      : (SEVERITY_ORDER.find((s) => unmetSeverities.includes(s)) ?? null);

  return {
    obligations: orderObligations(obligations),
    counts,
    coverage: { judged, total, ratio: total === 0 ? 0 : judged / total },
    headlineSeverity,
    evaluatedAt: evaluatedAt.toISOString(),
  };
}
