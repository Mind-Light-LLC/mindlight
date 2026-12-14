/**
 * In-kind (non-cash) totals, for the runway trust guard.
 *
 * `daysCashIsTrustworthy` refuses to show days-cash-on-hand when an org books
 * in-kind REVENUE and no in-kind EXPENSE, because the burn it would divide by
 * counts goods that never cost cash. That guard has existed and been tested
 * since it was written, against a fixture carrying the Los Angeles Regional
 * Food Bank's roughly $195M of donated food, and it has never been able to fire
 * in production: `OverviewTab` passed `nonCashRevenue={0}` and
 * `nonCashExpenses={0}` as literals.
 *
 * So the guard read as protection in every test and every code review while the
 * live surface had none. This module is the read that arms it.
 *
 * ## The two sides are derived differently, on purpose
 *
 * **Expenses come from the ledger only.** The figure is shown to the user
 * ("Cash basis, excludes $X non-cash") and is SUBTRACTED inside
 * `computeDaysCashOnHand`. It has to come from the same table the burn is
 * computed from, or the numerator and the denominator disagree and the
 * correction is worse than the error.
 *
 * **Revenue is a presence signal, and is deliberately generous.** Its only
 * consumer tests `nonCashRevenue > 0`; nothing displays or divides it. So it
 * unions in-kind donations with in-kind ledger income and does NOT attempt to
 * de-duplicate the overlap, which is real: a Stripe gift is written to
 * `donations` AND upserted into `financial_transactions`. Double counting a
 * number that is only ever compared to zero costs nothing, and the failure it
 * avoids is the one that matters: an in-kind gift recorded only against
 * `donations`, never reaching the ledger, would otherwise leave the guard
 * asleep for exactly the org it was written for.
 *
 * Erring toward firing is the safe direction. The guard's effect is to WITHHOLD
 * a number, so a false positive costs a director one honest sentence, while a
 * false negative hands them a runway that is too optimistic.
 *
 * ## Today this changes nothing visible
 *
 * Measured against production 2026-08-25: `is_noncash` is true on 0 of 211
 * donations and 0 of 7 financial_transactions. Landing the read now means the
 * guard is already armed when the first org records in-kind, rather than being
 * wired in a hurry afterwards.
 *
 * This block also said "no surface in the product can set it", which was true
 * when it was written and stopped being true the same day: Money In's
 * record-a-gift sheet writes `is_noncash` with its ASU 2020-07 disclosure
 * through `finance-orchestrator`. The zero above is still the live count; the
 * claim about reachability is the part that expired.
 */

/** Minimal shapes, so this stays testable without the generated row types. */
export interface InKindTxnLike {
  transaction_type?: string | null;
  is_noncash?: boolean | null;
  amount?: number | string | null;
}

export interface InKindDonationLike {
  is_noncash?: boolean | null;
  amount?: number | string | null;
  status?: string | null;
}

export interface InKindTotals {
  /** Presence signal for the trust guard. Never displayed, never divided. */
  nonCashRevenue: number;
  /** Real figure: displayed, and subtracted from expenses in the days-cash maths. */
  nonCashExpenses: number;
}

/** Refunded and failed gifts are not revenue, in kind or otherwise. */
const COUNTED_DONATION_STATUSES = new Set(['completed', 'succeeded', 'paid', 'settled']);

const toAmount = (v: number | string | null | undefined): number => {
  const n = typeof v === 'string' ? Number(v) : (v ?? 0);
  // A negative or non-finite amount is a data problem, not a negative in-kind
  // gift; clamping keeps one bad row from cancelling out real ones.
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function deriveInKindTotals(
  transactions: readonly InKindTxnLike[] | null | undefined,
  donations: readonly InKindDonationLike[] | null | undefined,
): InKindTotals {
  const txns = transactions ?? [];
  const gifts = donations ?? [];

  let nonCashExpenses = 0;
  let ledgerNonCashIncome = 0;

  for (const t of txns) {
    if (t?.is_noncash !== true) continue;
    const amount = toAmount(t.amount);
    if (amount === 0) continue;
    // Anything not explicitly income is treated as expense, matching the
    // default the rest of the finance surfaces use for an untyped row.
    if (t.transaction_type === 'income') ledgerNonCashIncome += amount;
    else nonCashExpenses += amount;
  }

  let donationNonCash = 0;
  for (const d of gifts) {
    if (d?.is_noncash !== true) continue;
    const status = (d.status ?? '').toString().trim().toLowerCase();
    // An unset status is counted: several import paths leave it null, and the
    // consumer only asks whether ANY in-kind revenue exists.
    if (status && !COUNTED_DONATION_STATUSES.has(status)) continue;
    donationNonCash += toAmount(d.amount);
  }

  return {
    nonCashRevenue: ledgerNonCashIncome + donationNonCash,
    nonCashExpenses,
  };
}
