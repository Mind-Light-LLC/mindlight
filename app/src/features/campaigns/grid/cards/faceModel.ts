/**
 * The face every Campaigns card draws, and the words the faces share. The same shape as the
 * Programs and Grants faces, so one card frame draws any page's cards. Pure.
 */
import { pluralCount, readNotReady, type CardDataRead, type FaceModel } from '@lib/workspaceGrid';
import type { CampaignsPageData } from '../data/campaignsPageData';

export { pluralCount as plural, readNotReady, type FaceModel };

export const CAMPAIGNS_FAILED = 'Could not load your campaigns.';
export const PLEDGES_FAILED = 'Could not load your pledges.';
export const NO_CAMPAIGN = 'No campaign yet. Start one to see it here.';
export const PHASE_MISSING = 'The current phase is not recorded yet.';
export const SUMMARY_LINE = 'Totals only.';

/** Formatted en-US count, clamped at zero. */
export function countText(count: number): string {
  return Math.max(0, Math.round(count)).toLocaleString('en-US');
}

/** What every face says before it has a campaign to show: waiting, failed, or none at all. */
export function campaignNotReady(
  input: Pick<CampaignsPageData, 'campaign' | 'reads'>,
): FaceModel<never> | null {
  const read: CardDataRead = input.reads.campaigns;
  const waiting = readNotReady(read, CAMPAIGNS_FAILED);
  if (waiting) return waiting;
  return input.campaign ? null : { state: 'empty', sentence: NO_CAMPAIGN };
}

/** Whole dollars, in full: a campaign total is read against its goal, not rounded to "$1.2M". */
export function usd(amount: number): string {
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

/** A share in whole percent. Null when there is nothing above zero to divide by. */
export function percentOf(part: number, whole: number | null): number | null {
  return whole !== null && whole > 0 ? Math.round((part / whole) * 100) : null;
}
