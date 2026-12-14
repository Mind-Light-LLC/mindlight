import { getSourceMeta, type DonationRowDonation } from '../DonationRow';

export { fmtCompact } from '../../../utils/incomeFormatters';

export interface DonationSourceAggregate {
  amount: number;
  count: number;
}

export interface DonationSourceRevenue extends DonationSourceAggregate {
  source: string;
  label: string;
  color: string;
  icon: ReturnType<typeof getSourceMeta>['icon'];
  pct: number;
}

/**
 * Gifts grouped by the rail they arrived on, largest first.
 *
 * Lived inside DonationsSection until 2026-09-14 (T377); it is here so the
 * tab can put the "Revenue by source" card in the analytics row under the
 * ledger rather than inside it. The source fallback chain is the one
 * DonationRow reads its badge from, so the card and the rows agree.
 */
export function donationSourceRevenue(
  donations: readonly DonationRowDonation[],
): DonationSourceRevenue[] {
  const bySource: Record<string, DonationSourceAggregate> = {};
  let total = 0;
  donations.forEach((d) => {
    const amount = parseFloat(String(d.amount || 0));
    const source =
      d.source ||
      (d.salesforce_opportunity_id ? 'salesforce' : '') ||
      (d.stripe_payment_intent_id ? 'stripe' : '') ||
      'mindlight';
    if (!bySource[source]) bySource[source] = { amount: 0, count: 0 };
    bySource[source].amount += amount;
    bySource[source].count += 1;
    total += amount;
  });
  return Object.entries(bySource)
    .map(([source, data]) => ({
      source,
      ...getSourceMeta(source),
      amount: data.amount,
      count: data.count,
      pct: total > 0 ? (data.amount / total) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}
