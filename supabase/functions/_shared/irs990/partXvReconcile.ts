/**
 * partXvReconcile.ts - integrity gate for parsed 990-PF Part XV grant ledgers.
 *
 * A 990-PF reports the money it paid out TWICE: once as a single Part I total
 * (`TotalGrantOrContriPdDurYrAmt`) and once as the itemized Part XV grantee rows
 * that `partXvGrants.ts` parses. Those two numbers are independently filed, so
 * summing the parsed rows and comparing against the reported total is a free
 * per-filing check that the parse actually captured the whole ledger. Verified
 * against live filings: a complete parse reconciles EXACTLY to the dollar.
 *
 * Why this matters for ingestion: a silently PARTIAL parse is worse than a
 * failed one. It writes a foundation that looks like it gave $50,000 to three
 * grantees when it actually gave $362,340 to thirty-two, and nothing downstream
 * can tell the difference. This module turns that class of bug into a verdict
 * the caller must handle before writing a row.
 *
 * Dormant foundations are a legitimate, common case rather than a failure: many
 * 990-PF filers report a $0 payout and carry no grantee rows at all. Those are
 * `dormant`, and ingestible (there is simply nothing to write).
 *
 * Pure: no I/O, no DB, no network, no Deno APIs. Any malformed input yields a
 * verdict rather than throwing.
 *
 * No `any`. Strict Deno. No em dashes.
 */

import type { Form990PfGrant } from './partXvGrants.ts';
import { firstLeafNumber } from './xmlScan.ts';

/**
 * The Part I line for grants and contributions PAID during the year (modern tag
 * first, legacy synonyms after). Deliberately does NOT include the
 * approved-for-future line, which is a different number entirely.
 */
export const PAID_TOTAL_TAGS = [
  'TotalGrantOrContriPdDurYrAmt',
  'TotalGrantsContriPaidDurYrAmt',
  'ContributionsGiftsGrantsPaidAmt',
] as const;

/** How a parsed ledger compared against the filing's own reported total. */
export type ReconciliationVerdict =
  /** Parsed rows sum exactly to the reported total. Full confidence. */
  | 'exact'
  /** Reported total and row count are both zero. A dormant foundation. */
  | 'dormant'
  /** Rows are present and reconcile within the caller's tolerance. */
  | 'within_tolerance'
  /** The filing reports no usable Part I total, so no cross-check is possible. */
  | 'no_reported_total'
  /** Rows and reported total disagree beyond tolerance. Do not ingest. */
  | 'mismatch';

export interface GrantLedgerReconciliation {
  /** The filing's own Part I total, or null when the line is absent. */
  reportedTotal: number | null;
  /** Sum of the parsed Part XV grant amounts. */
  parsedTotal: number;
  /** How many grantee rows the parser produced. */
  parsedRowCount: number;
  verdict: ReconciliationVerdict;
  /** `parsedTotal - reportedTotal`, or null when there is no reported total. */
  differenceAmt: number | null;
  /**
   * Whether the caller may write this filing's rows. False ONLY on `mismatch`:
   * an unreconciled ledger is the one case where writing corrupts the graph.
   */
  ingestible: boolean;
  /** Operator-facing one-liner. Safe to log; carries no PII beyond amounts. */
  detail: string;
}

/** Read the filing's own Part I paid-during-year total, or null when absent. */
export function readReportedPaidTotal(xml: string): number | null {
  if (!xml) return null;
  const amount = firstLeafNumber(xml, PAID_TOTAL_TAGS);
  if (amount === undefined) return null;
  return Number.isFinite(amount) ? amount : null;
}

/** Sum parsed grant amounts, ignoring any row whose amount is not finite. */
export function sumGrantAmounts(grants: readonly Form990PfGrant[]): number {
  let total = 0;
  for (const grant of grants) {
    if (Number.isFinite(grant.amount)) total += grant.amount;
  }
  return total;
}

/**
 * Reconcile a parsed Part XV ledger against the filing's reported Part I total.
 *
 * `toleranceAmt` is an absolute dollar allowance, default 0 (require an exact
 * match). Raise it only with evidence; live filings reconcile to the dollar, so
 * a nonzero tolerance trades away the strongest signal this gate provides.
 */
export function reconcileGrantLedger(
  xml: string,
  grants: readonly Form990PfGrant[],
  toleranceAmt = 0,
): GrantLedgerReconciliation {
  const reportedTotal = readReportedPaidTotal(xml);
  const parsedTotal = sumGrantAmounts(grants);
  const parsedRowCount = grants.length;
  const tolerance = Number.isFinite(toleranceAmt) ? Math.abs(toleranceAmt) : 0;

  if (reportedTotal === null) {
    // No cross-check available. Not a failure, but not verified either: the
    // caller should keep these separable from reconciled rows.
    return {
      reportedTotal: null,
      parsedTotal,
      parsedRowCount,
      verdict: 'no_reported_total',
      differenceAmt: null,
      ingestible: true,
      detail: `no Part I paid total on the filing; ${parsedRowCount} row(s) summing to ${parsedTotal} are unverified`,
    };
  }

  const differenceAmt = parsedTotal - reportedTotal;

  if (reportedTotal === 0 && parsedRowCount === 0) {
    return {
      reportedTotal,
      parsedTotal,
      parsedRowCount,
      verdict: 'dormant',
      differenceAmt,
      ingestible: true,
      detail: 'foundation reported no grants paid and filed no grantee rows',
    };
  }

  if (differenceAmt === 0) {
    return {
      reportedTotal,
      parsedTotal,
      parsedRowCount,
      verdict: 'exact',
      differenceAmt,
      ingestible: true,
      detail: `${parsedRowCount} row(s) reconcile exactly to the reported ${reportedTotal}`,
    };
  }

  if (Math.abs(differenceAmt) <= tolerance) {
    return {
      reportedTotal,
      parsedTotal,
      parsedRowCount,
      verdict: 'within_tolerance',
      differenceAmt,
      ingestible: true,
      detail: `${parsedRowCount} row(s) sum to ${parsedTotal} vs reported ${reportedTotal}, within tolerance ${tolerance}`,
    };
  }

  return {
    reportedTotal,
    parsedTotal,
    parsedRowCount,
    verdict: 'mismatch',
    differenceAmt,
    ingestible: false,
    detail:
      `LEDGER MISMATCH: ${parsedRowCount} row(s) sum to ${parsedTotal} but the filing reports ` +
      `${reportedTotal} paid (off by ${differenceAmt}); refusing to ingest a partial ledger`,
  };
}
