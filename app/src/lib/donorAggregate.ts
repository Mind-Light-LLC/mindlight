/**
 * Gift rows to donors, scored.
 *
 * Pure and React-free. Lived in the Donors feature's segment-builder helpers
 * until D1.8d, when the dashboard entry needed it for the rail badge count and
 * the runtime import dragged the whole Donors chunk onto every cold load. The
 * feature re-exports it, so its own callers did not move.
 */
import { scoreDonorList } from '@lib/algorithms/affinityScoring';

export interface DonorAggregate {
  id: string;
  name: string;
  email: string;
  totalGiven: number;
  giftCount: number;
  firstGift: string;
  lastGift: string;
  campaigns: Set<string>;
  sources: Set<string>;
}

// ── Group donations into donors + score them ────────────────────
export function aggregateAndScoreDonors(donations) {
  const map: Record<string, DonorAggregate> = {};
  donations.forEach((d) => {
    const key = d.donor_email || d.donor_name || d.funder_name || 'anonymous';
    // The gift date is when the gift was received, not when the row was
    // inserted; created_at is only the fallback for rows without one.
    const giftDate = d.received_date || d.created_at;
    if (!map[key]) {
      map[key] = {
        id: key,
        name: d.donor_name || d.funder_name || '',
        email: d.donor_email || '',
        totalGiven: 0,
        giftCount: 0,
        firstGift: giftDate,
        lastGift: giftDate,
        campaigns: new Set(),
        sources: new Set(),
      };
    }
    const donor = map[key];
    donor.totalGiven += parseFloat(d.amount || 0);
    donor.giftCount += 1;
    if (giftDate && (!donor.firstGift || new Date(giftDate) < new Date(donor.firstGift)))
      donor.firstGift = giftDate;
    if (giftDate && (!donor.lastGift || new Date(giftDate) > new Date(donor.lastGift)))
      donor.lastGift = giftDate;
    if (d.campaign) donor.campaigns.add(d.campaign);
    const source =
      d.source ||
      (d.salesforce_opportunity_id
        ? 'salesforce'
        : d.stripe_payment_intent_id
          ? 'stripe'
          : 'mindlight');
    donor.sources.add(source);
  });

  const donors = Object.values(map).map((d) => ({
    ...d,
    campaigns: [...d.campaigns],
    sources: [...d.sources],
    avgGift: d.giftCount > 0 ? d.totalGiven / d.giftCount : 0,
  }));

  return scoreDonorList(donors);
}
