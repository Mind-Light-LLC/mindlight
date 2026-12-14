/**
 * Quiet phase (`quiet-phase`): lead gifts secured of needed, and prospects in conversation.
 * Both come from today's quiet phase models. A lead gift is an open pledge naming the
 * campaign of at least 20 percent of its goal, and the quiet phase checklist asks for one
 * (`leadGift.ts`, `giftRangeFace.ts`). No surface records a prospect, so the page hands in
 * null and the face says prospects are not tracked: never "0 prospects" (`prospects.ts`).
 * The Quiet Phase tab's own rows are sample copy and no part of this face. Pure.
 */
import type { FigureModel, StencilStatus, StencilView } from '@features/widgets';
import {
  leadGiftPercentOfGoal,
  leadGiftSubvalue,
  readLeadGift,
} from '../../quiet-phase-dashboard/leadGift';
import { readProspects } from '../../quiet-phase-dashboard/prospects';
import { commitmentsFor, type CampaignsPageData } from '../data/campaignsPageData';
import {
  PLEDGES_FAILED,
  SUMMARY_LINE,
  campaignNotReady,
  countText,
  plural,
  readNotReady,
  usd,
  type FaceModel,
} from './faceModel';
import { LEAD_GIFTS_NEEDED, LEAD_GIFT_SHARE, NO_GOAL_TO_SIZE } from './giftRangeFace';

export const PROSPECTS_MISSING = 'Prospects are not tracked yet.';

export interface QuietPhaseReady {
  campaignId: string;
  /** Lead gifts in, against the one the checklist asks for. Null with no goal to size one. */
  leadGifts: { secured: number; needed: number } | null;
  /** "1 of 1 lead gift", or why there is no count. */
  headline: string;
  /** The largest pledge naming the campaign (null when none does), and where it stands. */
  largest: number | null;
  largestLine: string;
  /** Prospects identified, and of those the ones asked. Null: not tracked. */
  prospects: { identified: number; asked: number } | null;
  prospectsLine: string;
}

export type QuietPhaseFace = FaceModel<QuietPhaseReady>;
export type QuietPhaseInput = Pick<
  CampaignsPageData,
  'campaign' | 'pledges' | 'prospects' | 'reads'
>;

/** The Quiet phase face: lead gifts against the one needed, then the prospect pipeline. */
export function quietPhaseFace(input: QuietPhaseInput): QuietPhaseFace {
  const notReady = campaignNotReady(input) ?? readNotReady(input.reads.pledges, PLEDGES_FAILED);
  if (notReady || !input.campaign) return notReady ?? { state: 'loading' };
  const { campaign } = input;

  const reading = readLeadGift(input.pledges, campaign.name);
  const { amounts } = commitmentsFor(input.pledges, campaign.name);
  const bar = campaign.goal === null ? null : campaign.goal * LEAD_GIFT_SHARE;
  const leadGifts =
    bar === null
      ? null
      : { secured: amounts.filter((amount) => amount >= bar).length, needed: LEAD_GIFTS_NEEDED };

  const pipeline = readProspects(input.prospects);
  const prospects = pipeline.measured
    ? { identified: pipeline.count, asked: pipeline.solicitedCount }
    : null;
  return {
    state: 'ready',
    campaignId: campaign.id,
    leadGifts,
    headline: leadGifts
      ? `${leadGifts.secured} of ${plural(leadGifts.needed, 'lead gift', 'lead gifts')}`
      : NO_GOAL_TO_SIZE,
    largest: reading.measured ? reading.amount : null,
    // With no goal there is no share to state, and `leadGiftSubvalue` would print "0% of goal".
    largestLine:
      reading.measured && campaign.goal === null
        ? `${plural(reading.attributedCount, 'pledge', 'pledges')} on record.`
        : leadGiftSubvalue(reading, leadGiftPercentOfGoal(reading, campaign.goal)),
    prospects,
    prospectsLine: prospects
      ? `${plural(prospects.identified, 'prospect', 'prospects')} identified, ${prospects.asked} asked.`
      : PROSPECTS_MISSING,
  };
}

function endSentence(text: string): string {
  return text.endsWith('.') ? text : `${text}.`;
}

/** Maps a `QuietPhaseFace` onto `FigureModel`, keeping totals-only copy at `summary`. */
export function quietPhaseFigureModel(face: QuietPhaseFace, view: StencilView): FigureModel {
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'of 1 lead gift', zero: true },
      line: PROSPECTS_MISSING,
      action: { label: 'Open quiet phase' },
    };
  }
  if (!face.leadGifts) {
    return {
      value:
        face.largest !== null
          ? { display: usd(face.largest), unit: 'largest pledge' }
          : { display: 'No goal' },
      status: { label: 'No goal set', tone: 'quiet' },
      line:
        view.visibility === 'summary'
          ? `${NO_GOAL_TO_SIZE} ${SUMMARY_LINE}`
          : `${NO_GOAL_TO_SIZE} ${face.prospectsLine}`,
      action: { label: 'Open quiet phase' },
    };
  }
  const met = face.leadGifts.secured >= face.leadGifts.needed;
  const status: StencilStatus = met
    ? { label: 'Lead gift met', tone: 'ok' }
    : { label: 'Lead gift needed', tone: 'warn' };
  const largestPart =
    face.largest !== null
      ? `${usd(face.largest)} largest (${face.largestLine}).`
      : endSentence(face.largestLine);
  return {
    value: {
      display: countText(face.leadGifts.secured),
      unit: `of ${plural(face.leadGifts.needed, 'lead gift', 'lead gifts')}`,
      zero: face.leadGifts.secured === 0,
    },
    status,
    line:
      view.visibility === 'summary'
        ? `${face.prospectsLine} ${SUMMARY_LINE}`
        : `${largestPart} ${face.prospectsLine}`,
    action: { label: 'Open quiet phase' },
  };
}
