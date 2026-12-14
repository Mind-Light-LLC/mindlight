/**
 * The Campaigns "Why now" facts, built only from campaigns the org already has.
 *
 * No reads of its own: `CampaignsView` has already loaded the list, and a
 * second fetch to say "you have four campaigns" would be work nobody asked
 * for. Returns an empty array when the org has nothing yet, which makes the
 * strip render nothing rather than a placeholder.
 */
import { useMemo } from 'react';
import { deriveFinancialScale } from '@features/creation-studio';
import type { FinancialScale, WhyNowFact } from '@features/creation-studio';

export interface UseCampaignWhyNowParams {
  campaigns: Array<Record<string, unknown>>;
}

export interface CampaignWhyNowResult {
  facts: WhyNowFact[];
  scale: FinancialScale;
}

function toNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function useCampaignWhyNow({ campaigns }: UseCampaignWhyNowParams): CampaignWhyNowResult {
  const raisedTotal = useMemo(
    () => campaigns.reduce((sum, campaign) => sum + toNumber(campaign.raised), 0),
    [campaigns],
  );

  const maxGoal = useMemo(
    () => campaigns.reduce((max, campaign) => Math.max(max, toNumber(campaign.goal)), 0),
    [campaigns],
  );

  const facts = useMemo(() => {
    const out: WhyNowFact[] = [];
    if (campaigns.length > 0) {
      out.push({
        id: 'campaigns',
        value: String(campaigns.length),
        label: campaigns.length === 1 ? 'campaign running' : 'campaigns running',
      });
    }
    if (raisedTotal > 0) {
      out.push({
        id: 'raised',
        value: new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: 'USD',
          maximumFractionDigits: 0,
        }).format(raisedTotal),
        label: 'raised across them',
      });
    }
    return out;
  }, [campaigns, raisedTotal]);

  // The slider snaps to the org's own scale, so a $4k appeal is not asked to
  // aim at a six-figure default it will never reach.
  const scale = useMemo(
    () => deriveFinancialScale({ donationTotal: raisedTotal, maxProgramBudget: maxGoal }),
    [raisedTotal, maxGoal],
  );

  return { facts, scale };
}
