import { describe, expect, it } from 'vitest';
import type { StencilView } from '@features/widgets';
import { campaignsPageFixture, readOf } from '../data/campaignsPageData';
import { PLEDGES_FAILED } from './faceModel';
import {
  LEAD_ONLY,
  NO_GIFT_TABLE,
  NO_GOAL_TO_SIZE,
  giftRangeChartModel,
  giftRangeFace,
} from './giftRangeFace';

const WIDE_VIEW: StencilView = {
  size: { colSpan: 2, rowSpan: 1 },
  sizeClass: 'wide',
  visibility: 'full',
};
const SUMMARY_VIEW: StencilView = { ...WIDE_VIEW, visibility: 'summary' };

const page = campaignsPageFixture();
const [winter, stage] = page.campaigns;
const lead = { key: 'lead', label: '$240,000 and up', needed: 1 };
const other = { key: 'other', label: 'Under $240,000', needed: null };

describe('giftRangeFace', () => {
  it('gives the lead gift level its target, and says the rest has none', () => {
    expect(giftRangeFace(page)).toEqual({
      state: 'ready',
      campaignId: 'camp-stage',
      levels: [
        { ...lead, secured: 1, text: '1 of 1', amount: 250_000 },
        { ...other, secured: 2, text: '2 pledges, no target set', amount: 126_000 },
      ],
      line: LEAD_ONLY,
      unattributedPledges: 1,
    });
  });

  it('counts none secured as a measured zero when pledges were read and none name it', () => {
    expect(giftRangeFace(campaignsPageFixture({ pledges: [] }))).toMatchObject({
      levels: [
        { ...lead, secured: 0, text: '0 of 1', amount: 0 },
        { ...other, secured: 0, text: '0 pledges, no target set', amount: 0 },
      ],
    });
  });

  it('sizes no lead gift without a goal, and has nothing to chart with no pledges either', () => {
    const noGoal = campaignsPageFixture({ campaign: { ...stage, goal: null } });
    const all = { key: 'all', label: 'All pledges', secured: 3, needed: null, amount: 376_000 };
    expect(giftRangeFace(noGoal)).toMatchObject({
      levels: [{ ...all, text: '3 pledges, no target set' }],
      line: NO_GOAL_TO_SIZE,
    });
    const none = { state: 'empty', sentence: NO_GIFT_TABLE };
    expect(giftRangeFace(campaignsPageFixture({ campaign: winter }))).toEqual(none);
  });

  it('waits on pledges, and says when they could not load', () => {
    const pledgesRead = (pledges: ReturnType<typeof readOf>) =>
      giftRangeFace(campaignsPageFixture({ reads: { ...page.reads, pledges } }));
    const failed = { state: 'failed', sentence: PLEDGES_FAILED };
    expect(pledgesRead(readOf(true, null))).toEqual({ state: 'loading' });
    expect(pledgesRead(readOf(false, 'Network down'))).toEqual(failed);
    expect(giftRangeFace(campaignsPageFixture({ campaigns: [] })).state).toBe('empty');
  });
});

describe('giftRangeChartModel', () => {
  it('maps ready levels to meters with a target only on the lead level', () => {
    expect(giftRangeChartModel(giftRangeFace(page), WIDE_VIEW)).toEqual({
      headline: { display: '$376,000', zero: false, unit: '3 pledges' },
      status: { label: 'Lead gift met', tone: 'ok' },
      line: `${LEAD_ONLY} 1 pledge without a campaign.`,
      plot: {
        variant: 'meters',
        rows: [
          {
            id: 'lead',
            label: '$240,000 and up',
            display: '$250,000 (1 of 1)',
            value: 1,
            max: 1,
          },
          {
            id: 'other',
            label: 'Under $240,000',
            display: '$126,000 (2 pledges, no target set)',
            value: 0,
            max: 0,
          },
        ],
      },
      plotLabel: 'Campaign gift range levels',
      zeroLine: NO_GIFT_TABLE,
      action: { label: 'Open gift pyramid' },
    });
  });

  it('handles zero pledges, no goal, non-ready fallback, and summary visibility', () => {
    const zero = giftRangeChartModel(
      giftRangeFace(campaignsPageFixture({ pledges: [] })),
      WIDE_VIEW,
    );
    expect(zero.headline).toEqual({ display: '$0', zero: true, unit: '0 pledges' });
    expect(zero.status).toEqual({ label: 'Lead gift needed', tone: 'warn' });

    const noGoal = giftRangeChartModel(
      giftRangeFace(campaignsPageFixture({ campaign: { ...stage, goal: null } })),
      SUMMARY_VIEW,
    );
    expect(noGoal.status).toEqual({ label: 'No goal set', tone: 'quiet' });
    expect(noGoal.line).toBe(`${NO_GOAL_TO_SIZE} Totals only.`);
    expect(noGoal.plot).toEqual({
      variant: 'meters',
      rows: [
        {
          id: 'all',
          label: 'All pledges',
          display: '$376,000 (3 pledges, no target set)',
          value: 0,
          max: 0,
        },
      ],
    });

    const summary = giftRangeChartModel(giftRangeFace(page), SUMMARY_VIEW);
    expect(summary.line).toBe(`${LEAD_ONLY} Totals only.`);

    const empty = giftRangeChartModel(
      giftRangeFace(campaignsPageFixture({ campaign: winter })),
      WIDE_VIEW,
    );
    expect(empty.headline).toEqual({ display: '$0', zero: true, unit: '0 pledges' });
    expect(empty.zeroLine).toBe(NO_GIFT_TABLE);
  });
});
