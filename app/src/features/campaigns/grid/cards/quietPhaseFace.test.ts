import { describe, expect, it } from 'vitest';
import type { StencilView } from '@features/widgets';
import { campaignsPageFixture, readOf } from '../data/campaignsPageData';
import { PLEDGES_FAILED } from './faceModel';
import { NO_GOAL_TO_SIZE } from './giftRangeFace';
import { PROSPECTS_MISSING, quietPhaseFace, quietPhaseFigureModel } from './quietPhaseFace';

const FULL_VIEW: StencilView = {
  size: { colSpan: 1, rowSpan: 1 },
  sizeClass: '1x1',
  visibility: 'full',
};
const SUMMARY_VIEW: StencilView = { ...FULL_VIEW, visibility: 'summary' };

const page = campaignsPageFixture();
const [, stage] = page.campaigns;
const faceWith = (overrides: Parameters<typeof campaignsPageFixture>[0]) =>
  quietPhaseFace(campaignsPageFixture(overrides));

describe('quietPhaseFace', () => {
  it('shows lead gifts against the one needed, and says prospects are not tracked', () => {
    expect(quietPhaseFace(page)).toEqual({
      state: 'ready',
      campaignId: 'camp-stage',
      leadGifts: { secured: 1, needed: 1 },
      headline: '1 of 1 lead gift',
      largest: 250_000,
      largestLine: '21% of goal · 3 pledges',
      prospects: null,
      prospectsLine: PROSPECTS_MISSING,
    });
  });

  it('counts prospects once a source is read, and an empty source as a measured zero', () => {
    const stages = [{ stage: 'cultivate' }, { stage: 'solicit' }, { stage: 'Steward ' }];
    expect(faceWith({ prospects: stages })).toMatchObject({
      prospects: { identified: 3, asked: 2 },
      prospectsLine: '3 prospects identified, 2 asked.',
    });
    expect(faceWith({ prospects: [] })).toMatchObject({
      prospects: { identified: 0, asked: 0 },
      prospectsLine: '0 prospects identified, 0 asked.',
    });
  });

  it('counts no lead gift when no pledge names the campaign, and says why', () => {
    const nameless = [{ campaign: null, status: 'active', total_amount: 900_000 }];
    expect(faceWith({ pledges: nameless })).toMatchObject({
      leadGifts: { secured: 0, needed: 1 },
      headline: '0 of 1 lead gift',
      largest: null,
      largestLine: '1 pledge names no campaign',
    });
    expect(faceWith({ pledges: [] })).toMatchObject({ largestLine: 'No pledges recorded yet' });
  });

  it('sizes no lead gift without a goal, and states no share of one', () => {
    expect(faceWith({ campaign: { ...stage, goal: null } })).toMatchObject({
      leadGifts: null,
      headline: NO_GOAL_TO_SIZE,
      largest: 250_000,
      largestLine: '3 pledges on record.',
    });
  });

  it('waits on pledges, and says when they could not load', () => {
    const pledgesRead = (pledges: ReturnType<typeof readOf>) =>
      faceWith({ reads: { ...page.reads, pledges } });
    const failed = { state: 'failed', sentence: PLEDGES_FAILED };
    expect(pledgesRead(readOf(true, null))).toEqual({ state: 'loading' });
    expect(pledgesRead(readOf(false, 'Network down'))).toEqual(failed);
    expect(faceWith({ campaigns: [] }).state).toBe('empty');
  });
});

describe('quietPhaseFigureModel', () => {
  it('maps ready, zero lead gift, no goal, summary, and non-ready states to FigureModel', () => {
    expect(quietPhaseFigureModel(quietPhaseFace(page), FULL_VIEW)).toEqual({
      value: { display: '1', unit: 'of 1 lead gift', zero: false },
      status: { label: 'Lead gift met', tone: 'ok' },
      line: `$250,000 largest (21% of goal · 3 pledges). ${PROSPECTS_MISSING}`,
      action: { label: 'Open quiet phase' },
    });

    const zeroLead = quietPhaseFigureModel(faceWith({ pledges: [] }), FULL_VIEW);
    expect(zeroLead).toEqual({
      value: { display: '0', unit: 'of 1 lead gift', zero: true },
      status: { label: 'Lead gift needed', tone: 'warn' },
      line: `No pledges recorded yet. ${PROSPECTS_MISSING}`,
      action: { label: 'Open quiet phase' },
    });

    const noGoal = quietPhaseFigureModel(
      faceWith({ campaign: { ...stage, goal: null } }),
      FULL_VIEW,
    );
    expect(noGoal).toEqual({
      value: { display: '$250,000', unit: 'largest pledge' },
      status: { label: 'No goal set', tone: 'quiet' },
      line: `${NO_GOAL_TO_SIZE} ${PROSPECTS_MISSING}`,
      action: { label: 'Open quiet phase' },
    });

    expect(
      quietPhaseFigureModel(
        faceWith({ campaign: { ...stage, goal: null }, pledges: [] }),
        FULL_VIEW,
      ).value,
    ).toEqual({ display: 'No goal' });

    const summaryWithGoal = quietPhaseFigureModel(
      faceWith({ prospects: [{ stage: 'cultivate' }] }),
      SUMMARY_VIEW,
    );
    expect(summaryWithGoal.line).toBe('1 prospect identified, 0 asked. Totals only.');

    const summaryNoGoal = quietPhaseFigureModel(
      faceWith({ campaign: { ...stage, goal: null } }),
      SUMMARY_VIEW,
    );
    expect(summaryNoGoal.line).toBe(`${NO_GOAL_TO_SIZE} Totals only.`);

    expect(quietPhaseFigureModel(faceWith({ campaigns: [] }), FULL_VIEW)).toEqual({
      value: { display: '0', unit: 'of 1 lead gift', zero: true },
      line: PROSPECTS_MISSING,
      action: { label: 'Open quiet phase' },
    });
  });
});
