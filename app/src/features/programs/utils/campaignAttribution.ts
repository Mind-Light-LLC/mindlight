/**
 * Campaign money, and the gap between what was given and what a campaign can
 * report.
 *
 * WHY THIS EXISTS. `campaigns.raised` is a stored column nothing recomputes.
 * Verified on prod 2026-08-04: three live campaigns displayed $6,200 / $18,450 /
 * $12,000 with zero gifts behind any of them, while $120,100 of real gifts sat
 * labelled with campaign names that had no row at all. So the product showed
 * fundraising results that were seed values, and hid the actual money.
 *
 * The fix is two numbers presented together, never one alone:
 *   - `raisedDerived`, joined from gifts through `donations.campaign_id`. True
 *     or zero, never invented.
 *   - the UNATTRIBUTED pool, which is what explains a zero. Without it, a
 *     correct $0 reads as a broken page.
 *
 * A derived zero next to "$120,100 across 4 labels needs a campaign" is
 * actionable. A derived zero alone is just alarming.
 */

export interface CampaignDerivedTotals {
  raisedDerived: number;
  giftsCount: number;
  donorCount: number;
  averageGift: number | null;
}

/** One legacy gift label that names no campaign. */
export interface UnattributedLabel {
  label: string;
  gifts: number;
  total: number;
}

export interface AttributionGap {
  labels: UnattributedLabel[];
  /** Money that no campaign can currently report. */
  totalUnattributed: number;
  giftsUnattributed: number;
}

function toNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Normalise one `campaign_totals` row. Absent or null fields become a true zero. */
export function readDerivedTotals(
  row: Record<string, unknown> | null | undefined,
): CampaignDerivedTotals {
  const gifts = toNumber(row?.gifts_count);
  const avg = row?.average_gift;
  return {
    raisedDerived: toNumber(row?.raised_derived),
    giftsCount: gifts,
    donorCount: toNumber(row?.donor_count_derived),
    // Null when there are no gifts, rather than 0, so a caller does not print
    // "$0 average gift" for a campaign nobody has given to.
    averageGift: gifts > 0 && avg !== null && avg !== undefined ? toNumber(avg) : null,
  };
}

/**
 * Group unattributed gift rows by their legacy label, largest pool first.
 *
 * Trims and collapses case so "Year-end appeal" and "year-end Appeal " are one
 * pool. The DISPLAY label keeps the first spelling seen rather than a lowercased
 * one, because it is what the organisation actually typed and what they will
 * recognise when deciding whether to create the campaign.
 */
export function groupUnattributedLabels(
  rows: Array<{ campaign?: unknown; amount?: unknown }>,
): AttributionGap {
  const pools = new Map<string, UnattributedLabel>();

  for (const row of rows) {
    const raw = typeof row.campaign === 'string' ? row.campaign.trim() : '';
    if (raw.length === 0) continue;
    const key = raw.toLowerCase();
    const amount = toNumber(row.amount);
    const existing = pools.get(key);
    if (existing) {
      existing.gifts += 1;
      existing.total += amount;
    } else {
      pools.set(key, { label: raw, gifts: 1, total: amount });
    }
  }

  const labels = Array.from(pools.values()).sort((a, b) => b.total - a.total);
  return {
    labels,
    totalUnattributed: labels.reduce((s, l) => s + l.total, 0),
    giftsUnattributed: labels.reduce((s, l) => s + l.gifts, 0),
  };
}
