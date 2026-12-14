/**
 * Gift range chart (`gift-range`): what the goal needs at each gift level, and what is in.
 * The record holds no gift table: nothing says how many gifts of each size a goal needs.
 * The one target the app does hold is the quiet phase's lead gift, one gift of at least 20
 * percent of the goal (`QUIET_PHASE_MILESTONES`). So the face has that level with its
 * target, and every smaller pledge in a level that says it has no target. With no goal the
 * lead gift cannot be sized, and with no goal and no pledges there is nothing to chart. Pure.
 */
import type { ChartModel, StencilStatus, StencilView } from '@features/widgets';
import { QUIET_PHASE_MILESTONES } from '../../quiet-phase-dashboard/constants';
import { commitmentsFor, type CampaignsPageData } from '../data/campaignsPageData';
import {
  PLEDGES_FAILED,
  SUMMARY_LINE,
  campaignNotReady,
  plural,
  readNotReady,
  usd,
  type FaceModel,
} from './faceModel';

/** The lead gift's share of the goal, and how many the quiet phase checklist asks for. */
export const LEAD_GIFT_SHARE = QUIET_PHASE_MILESTONES[0].percentage;
export const LEAD_GIFTS_NEEDED = 1;

export const NO_GIFT_TABLE = 'No gift table is recorded for this campaign yet.';
export const LEAD_ONLY = 'No gift table is recorded, so only the lead gift has a target.';
export const NO_GOAL_TO_SIZE = 'No goal is set, so the lead gift cannot be sized.';

/**
 * One level ("$240,000 and up"): the open pledges at it, how many the goal needs there
 * (null: no target is recorded), the words for both ("1 of 1", "2 pledges, no target
 * set"), and what those pledges promise together.
 */
export interface GiftLevel {
  key: 'lead' | 'other' | 'all';
  label: string;
  secured: number;
  needed: number | null;
  text: string;
  amount: number;
}

export interface GiftRangeReady {
  campaignId: string;
  levels: GiftLevel[];
  line: string;
  /** Open pledges that name no campaign, which no level can count. */
  unattributedPledges: number;
}

export type GiftRangeFace = FaceModel<GiftRangeReady>;
export type GiftRangeInput = Pick<CampaignsPageData, 'campaign' | 'pledges' | 'reads'>;

const sum = (amounts: number[]): number => amounts.reduce((total, amount) => total + amount, 0);

function untargeted(key: 'other' | 'all', label: string, amounts: number[]): GiftLevel {
  const text = `${plural(amounts.length, 'pledge', 'pledges')}, no target set`;
  return { key, label, secured: amounts.length, needed: null, text, amount: sum(amounts) };
}

/** The Gift range face: the lead gift level with its target, and the rest without one. */
export function giftRangeFace(input: GiftRangeInput): GiftRangeFace {
  const notReady = campaignNotReady(input) ?? readNotReady(input.reads.pledges, PLEDGES_FAILED);
  if (notReady || !input.campaign) return notReady ?? { state: 'loading' };
  const { campaign } = input;
  const { amounts, unattributedCount } = commitmentsFor(input.pledges, campaign.name);
  const shared = { state: 'ready' as const, campaignId: campaign.id };

  if (campaign.goal === null) {
    if (amounts.length === 0) return { state: 'empty', sentence: NO_GIFT_TABLE };
    const levels = [untargeted('all', 'All pledges', amounts)];
    return { ...shared, levels, line: NO_GOAL_TO_SIZE, unattributedPledges: unattributedCount };
  }

  const bar = campaign.goal * LEAD_GIFT_SHARE;
  const lead = amounts.filter((amount) => amount >= bar);
  const [secured, needed, text] = [lead.length, LEAD_GIFTS_NEEDED, `${lead.length} of 1`];
  const levels: GiftLevel[] = [
    { key: 'lead', label: `${usd(bar)} and up`, secured, needed, text, amount: sum(lead) },
    untargeted('other', `Under ${usd(bar)}`, amounts.slice(lead.length)),
  ];
  return { ...shared, levels, line: LEAD_ONLY, unattributedPledges: unattributedCount };
}

function giftRangeStatus(levels: readonly GiftLevel[]): StencilStatus {
  const lead = levels.find((level) => level.key === 'lead');
  if (!lead) return { label: 'No goal set', tone: 'quiet' };
  return lead.secured >= (lead.needed ?? 1)
    ? { label: 'Lead gift met', tone: 'ok' }
    : { label: 'Lead gift needed', tone: 'warn' };
}

/** Maps a `GiftRangeFace` onto `ChartModel` (`meters`), giving only the lead level a target. */
export function giftRangeChartModel(face: GiftRangeFace, view: StencilView): ChartModel {
  if (face.state !== 'ready') {
    return {
      headline: { display: '$0', zero: true, unit: '0 pledges' },
      plot: { variant: 'meters', rows: [] },
      plotLabel: 'Campaign gift range levels',
      zeroLine: NO_GIFT_TABLE,
      action: { label: 'Open gift pyramid' },
    };
  }
  const totalAmount = face.levels.reduce((total, level) => total + level.amount, 0);
  const totalCount = face.levels.reduce((total, level) => total + level.secured, 0);
  const unattributed =
    face.unattributedPledges > 0
      ? ` ${plural(face.unattributedPledges, 'pledge', 'pledges')} without a campaign.`
      : '';
  return {
    headline: {
      display: usd(totalAmount),
      zero: totalCount === 0,
      unit: plural(totalCount, 'pledge', 'pledges'),
    },
    status: giftRangeStatus(face.levels),
    line:
      view.visibility === 'summary'
        ? `${face.line} ${SUMMARY_LINE}`
        : `${face.line}${unattributed}`,
    plot: {
      variant: 'meters',
      rows: face.levels.map((level) => ({
        id: level.key,
        label: level.label,
        display: `${usd(level.amount)} (${level.text})`,
        value: level.needed !== null ? level.secured : 0,
        max: level.needed ?? 0,
      })),
    },
    plotLabel: 'Campaign gift range levels',
    zeroLine: NO_GIFT_TABLE,
    action: { label: 'Open gift pyramid' },
  };
}
