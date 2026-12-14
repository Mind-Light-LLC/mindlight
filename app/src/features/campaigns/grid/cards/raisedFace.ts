/**
 * Raised toward goal (`raised`): what its face shows for the campaign the page is on.
 * Received is gifts in hand, counted by `campaign_totals`. Pledged is what open pledges
 * naming the campaign promise, with how much of that has arrived. Raised is the two
 * together, and it is absent when either could not be read: a failed read never shows as
 * $0. No goal means no percent. The phase is not recorded, so the face says so. Pure.
 */
import type { GoalModel, StencilStatus, StencilView } from '@features/widgets';
import { DEFAULT_PHASES } from '../../timeline/phaseData';
import { commitmentsFor, type CampaignsPageData } from '../data/campaignsPageData';
import {
  PHASE_MISSING,
  SUMMARY_LINE,
  campaignNotReady,
  percentOf,
  plural,
  usd,
  type FaceModel,
} from './faceModel';

export const GIFTS_MISSING = 'Gifts could not be read, so the total is not available.';
export const PLEDGES_MISSING = 'Pledges could not be read, so the total is not available.';
export const NO_GOAL = 'No goal is set, so there is no percent.';

/** One side of the total: its dollars, how many gifts or pledges, and the words for both. */
export interface RaisedPart {
  amount: number;
  count: number;
  detail: string;
}

export interface RaisedReady {
  campaignId: string;
  name: string;
  /** Received and pledged together. Null when either side could not be read. */
  raised: number | null;
  goal: number | null;
  /** "$412,000 of $1,200,000", then the share of the goal. Null with no goal or no total. */
  headline: string;
  percent: number | null;
  line: string;
  /** Gifts in hand. Null when the gift read failed or holds no row for this campaign. */
  received: RaisedPart | null;
  /** Open pledges naming the campaign. Null when the pledge read failed. */
  pledged: RaisedPart | null;
  /** Open pledges that name no campaign, so the face can say why a total looks short. */
  unattributedPledges: number;
  /** The record's own status ("active"), which is not a phase, then the phase if it is held. */
  status: string | null;
  phase: string | null;
  phaseLine: string | null;
}

export type RaisedFace = FaceModel<RaisedReady>;
export type RaisedInput = Pick<
  CampaignsPageData,
  'campaign' | 'giftTotals' | 'pledges' | 'phaseId' | 'reads'
>;

/** The Raised face: raised of goal, split into received and pledged, each with its count. */
export function raisedFace(input: RaisedInput): RaisedFace {
  const notReady = campaignNotReady(input);
  if (notReady || !input.campaign) return notReady ?? { state: 'loading' };
  const { campaign, reads } = input;
  if (reads.giftTotals.state === 'loading' || reads.pledges.state === 'loading') {
    return { state: 'loading' };
  }

  const gifts = reads.giftTotals.state === 'ready' ? input.giftTotals[campaign.id] : undefined;
  const received: RaisedPart | null = gifts
    ? { amount: gifts.received, count: gifts.gifts, detail: plural(gifts.gifts, 'gift', 'gifts') }
    : null;
  const promises = commitmentsFor(input.pledges, campaign.name);
  const pledges = plural(promises.amounts.length, 'pledge', 'pledges');
  const pledged: RaisedPart | null =
    reads.pledges.state === 'ready'
      ? {
          amount: promises.promised,
          count: promises.amounts.length,
          detail: `${pledges}, ${usd(promises.paid)} of it paid so far`,
        }
      : null;

  const raised = received && pledged ? received.amount + pledged.amount : null;
  const percent = raised === null ? null : percentOf(raised, campaign.goal);
  const goal = campaign.goal === null ? 'no goal set' : `of ${usd(campaign.goal)}`;
  const phase = DEFAULT_PHASES.find((entry) => entry.id === input.phaseId)?.name ?? null;
  const line = !received
    ? GIFTS_MISSING
    : !pledged
      ? PLEDGES_MISSING
      : percent === null
        ? NO_GOAL
        : `${percent}% of goal from ${received.detail} and ${pledges}.`;
  return {
    state: 'ready',
    campaignId: campaign.id,
    name: campaign.name,
    raised,
    goal: campaign.goal,
    headline: raised === null ? `Total not available, ${goal}` : `${usd(raised)} ${goal}`,
    percent,
    line,
    received,
    pledged,
    unattributedPledges: pledged ? promises.unattributedCount : 0,
    status: campaign.status,
    phase,
    phaseLine: phase ? null : PHASE_MISSING,
  };
}

function raisedStatus(face: RaisedReady): StencilStatus {
  if (face.received === null || face.pledged === null) {
    return { label: 'Partial read', tone: 'warn' };
  }
  if (face.status === 'active') return { label: 'Active', tone: 'ok' };
  if (face.status === 'completed') return { label: 'Completed', tone: 'ok' };
  return { label: 'Quiet phase', tone: 'quiet' };
}

/** Maps a `RaisedFace` onto `GoalModel`, keeping partial failures and summary visibility honest. */
export function raisedGoalModel(face: RaisedFace, view: StencilView): GoalModel {
  if (face.state !== 'ready') {
    return {
      value: { display: 'Not available' },
      target: 'No goal set',
      pct: 0,
      line: 'Reading gifts and pledges.',
      action: { label: 'Open campaign' },
    };
  }
  const unattributed =
    face.unattributedPledges > 0
      ? ` ${plural(face.unattributedPledges, 'open pledge names', 'open pledges name')} no campaign.`
      : '';
  return {
    value:
      face.raised !== null
        ? { display: usd(face.raised), zero: face.raised === 0 }
        : { display: 'Not available' },
    target: face.goal !== null ? `of ${usd(face.goal)}` : 'No goal set',
    pct: face.percent ?? 0,
    status: raisedStatus(face),
    line:
      view.visibility === 'summary'
        ? `${face.line} ${SUMMARY_LINE}`
        : `${face.name}. ${face.line}${unattributed}`,
    action: { label: 'Open campaign' },
  };
}
