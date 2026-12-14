/**
 * Live stewardship-queue size for the Donors rail badge.
 *
 * Derived purely from the in-memory donation rows the dashboard already holds,
 * no extra fetch. It aggregates gifts into donors, calibrates the lapse window
 * to the org's own giving cadence, then counts the three stewardship buckets
 * (thank-yous + lapsing + new donors) exactly as the Today surface does.
 *
 * Lives in `src/lib` rather than the Donors feature (D1.8d) because the
 * dashboard entry reads it on every load: a runtime import from the feature
 * barrel put the whole Donors chunk on the cold path for this one number.
 * Everything it touches is pure and lib-owned.
 *
 * Honest-framing note: this counts stewardship items derived from recorded gift
 * rows. The full Today surface additionally folds in CRM contacts (via an
 * org-scoped fetch); the rail badge deliberately stays fetch-free, so on orgs
 * whose CRM contacts have no gift rows the badge can read slightly lower than
 * Today. It never overstates.
 */
import { computeOrgCadenceDays } from '@lib/algorithms/donorReadiness';
import { aggregateAndScoreDonors } from '@lib/donorAggregate';
import { computeAttention } from '@lib/donorAttentionSignals';

export const computeAttentionCount = (donations: unknown[] | null | undefined): number => {
  const rows = donations ?? [];
  if (rows.length === 0) return 0;
  const donors = aggregateAndScoreDonors(rows);
  const cadence = computeOrgCadenceDays(donors);
  const { thankYous, lapsing, newDonors } = computeAttention(donors, cadence);
  return thankYous.length + lapsing.length + newDonors.length;
};
