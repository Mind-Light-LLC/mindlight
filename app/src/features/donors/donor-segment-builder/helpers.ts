import { classifyGivingRecency, matchesGivingRecency } from '@lib/fiscalYear';
import { orgLocalDate } from '@lib/orgLocalDate';

/**
 * Org-level context the filters need but a donor row does not carry.
 *
 * `fiscalYearStartMonth` defaults to 1 (calendar year), because that is the
 * honest assumption for an org that has not set one and it keeps every existing
 * caller working. The risk it carries is real though: a LYBUNT list computed
 * against January for a July-June org is wrong and looks fine. That is why the
 * panel prints the fiscal year it used next to the count, so a wrong default is
 * visible on screen rather than buried in a number.
 */
export interface DonorFilterContext {
  fiscalYearStartMonth?: number;
  /** Injectable for tests. Defaults to now. */
  now?: Date;
}

// ── Group donations into donors + score them ────────────────────
// Since D1.8d the aggregation lives in `@lib/donorAggregate`, because the
// dashboard entry counts the rail badge from it on every load and a runtime
// import from this feature put the whole Donors chunk on the cold path.
export { aggregateAndScoreDonors } from '@lib/donorAggregate';

// ── Apply filters ──────────────────────────────────────────────
export function donorMatchesFilters(donor, filters, context: DonorFilterContext = {}) {
  const { fiscalYearStartMonth = 1, now = new Date() } = context;
  const daysSinceLastGift = donor.lastGift
    ? Math.floor((now.getTime() - new Date(donor.lastGift).getTime()) / (1000 * 60 * 60 * 24))
    : 9999;

  // Amount range
  if (donor.totalGiven < filters.amountRange[0]) return false;
  if (filters.amountRange[1] !== Infinity && donor.totalGiven > filters.amountRange[1])
    return false;

  // Gift count range
  if (donor.giftCount < filters.giftCountRange[0]) return false;
  if (filters.giftCountRange[1] !== Infinity && donor.giftCount > filters.giftCountRange[1])
    return false;

  // Recency (in days)
  if (daysSinceLastGift < filters.recencyDays[0]) return false;
  if (filters.recencyDays[1] !== Infinity && daysSinceLastGift > filters.recencyDays[1])
    return false;

  // Source filter
  if (filters.sources.length > 0) {
    if (!donor.sources?.some((s) => filters.sources.includes(s))) return false;
  }

  // Affinity tier
  if (filters.affinityTiers.length > 0) {
    if (!filters.affinityTiers.includes(donor.affinity?.tier)) return false;
  }

  // Risk level
  if (filters.riskLevels.length > 0) {
    if (!filters.riskLevels.includes(donor.affinity?.riskLevel)) return false;
  }

  // Campaign filter
  if (filters.hasCampaign === true && (donor.campaigns || []).length === 0) return false;
  if (filters.hasCampaign === false && (donor.campaigns || []).length > 0) return false;

  // Email filter
  if (filters.hasEmail === true && !donor.email) return false;
  if (filters.hasEmail === false && donor.email) return false;

  // Fiscal-year giving status (LYBUNT / SYBUNT). Unlike recencyDays above this
  // is anchored to the org's fiscal year, not a rolling window, so the two can
  // and do disagree. That is the point: a board reviews fiscal years.
  if (filters.givingRecency) {
    const bucket = classifyGivingRecency(donor.lastGift, now, fiscalYearStartMonth);
    if (!matchesGivingRecency(bucket, filters.givingRecency)) return false;
  }

  return true;
}

// ── Export filtered donors to CSV ──────────────────────────────
export function exportDonorsToCSV(filteredDonors, segmentName) {
  const headers = [
    'Name',
    'Email',
    'Total Given',
    'Gift Count',
    'Avg Gift',
    'Last Gift',
    'Affinity Score',
    'Tier',
    'Risk',
  ];
  const rows = filteredDonors.map((d) => [
    d.name,
    d.email,
    d.totalGiven.toFixed(2),
    d.giftCount,
    d.avgGift.toFixed(2),
    d.lastGift ? new Date(d.lastGift).toLocaleDateString() : '',
    d.affinity?.score || 0,
    d.affinity?.tier || '',
    d.affinity?.riskLevel || '',
  ]);
  const csv = [headers, ...rows].map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `segment_${segmentName || 'export'}_${orgLocalDate()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
