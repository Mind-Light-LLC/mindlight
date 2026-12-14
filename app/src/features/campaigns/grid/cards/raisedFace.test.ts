import { describe, expect, it } from 'vitest';
import type { StencilView } from '@features/widgets';
import { campaignsPageFixture, readOf } from '../data/campaignsPageData';
import { CAMPAIGNS_FAILED, NO_CAMPAIGN, PHASE_MISSING } from './faceModel';
import { GIFTS_MISSING, NO_GOAL, PLEDGES_MISSING, raisedFace, raisedGoalModel } from './raisedFace';

const FULL_VIEW: StencilView = {
  size: { colSpan: 2, rowSpan: 2 },
  sizeClass: 'large',
  visibility: 'full',
};
const SUMMARY_VIEW: StencilView = { ...FULL_VIEW, visibility: 'summary' };

const page = campaignsPageFixture();
const LOADING = readOf(true, null);
const FAILED = readOf(false, 'Network down');
const NONE = campaignsPageFixture({ campaigns: [] });
const withRead = (read: keyof typeof page.reads, state: typeof LOADING) =>
  campaignsPageFixture({ reads: { ...page.reads, [read]: state } });

describe('raisedFace', () => {
  it('shows raised of goal, split into received and pledged, each with its count', () => {
    expect(raisedFace(page)).toEqual({
      state: 'ready',
      campaignId: 'camp-stage',
      name: 'Stage Door',
      raised: 412_000,
      goal: 1_200_000,
      headline: '$412,000 of $1,200,000',
      percent: 34,
      line: '34% of goal from 30 gifts and 3 pledges.',
      received: { amount: 36_000, count: 30, detail: '30 gifts' },
      pledged: { amount: 376_000, count: 3, detail: '3 pledges, $76,000 of it paid so far' },
      unattributedPledges: 1,
      status: 'active',
      phase: null,
      phaseLine: PHASE_MISSING,
    });
  });

  it('waits on its reads, says when campaigns could not load, and says when there are none', () => {
    expect(raisedFace(withRead('campaigns', LOADING))).toEqual({ state: 'loading' });
    expect(raisedFace(withRead('giftTotals', LOADING))).toEqual({ state: 'loading' });
    expect(raisedFace(withRead('pledges', LOADING))).toEqual({ state: 'loading' });
    const [failed, none] = [raisedFace(withRead('campaigns', FAILED)), raisedFace(NONE)];
    expect(failed).toEqual({ state: 'failed', sentence: CAMPAIGNS_FAILED });
    expect(none).toEqual({ state: 'empty', sentence: NO_CAMPAIGN });
  });

  it.each([
    ['the gift read failed', withRead('giftTotals', FAILED)],
    ['the gift read holds no row for the campaign', campaignsPageFixture({ giftTotals: {} })],
  ])('shows no total and no $0 when %s', (_why, input) => {
    expect(raisedFace(input)).toMatchObject({
      state: 'ready',
      raised: null,
      received: null,
      percent: null,
      headline: 'Total not available, of $1,200,000',
      line: GIFTS_MISSING,
      pledged: { amount: 376_000, count: 3 },
    });
  });

  it('shows no total when pledges could not be read, and keeps the gifts it did read', () => {
    expect(raisedFace(withRead('pledges', FAILED))).toMatchObject({
      state: 'ready',
      raised: null,
      pledged: null,
      percent: null,
      line: PLEDGES_MISSING,
      received: { amount: 36_000, count: 30 },
      unattributedPledges: 0,
    });
  });

  it('shows a measured zero as zero, and no percent without a goal', () => {
    const winter = campaignsPageFixture({ campaign: page.campaigns[0] });
    expect(raisedFace(winter)).toMatchObject({
      state: 'ready',
      name: 'Winter Appeal',
      raised: 0,
      goal: null,
      headline: '$0 no goal set',
      percent: null,
      line: NO_GOAL,
      received: { amount: 0, count: 0, detail: '0 gifts' },
      pledged: { amount: 0, count: 0, detail: '0 pledges, $0 of it paid so far' },
      status: 'draft',
    });
  });

  it('names the phase only when the record holds one', () => {
    const quiet = raisedFace(campaignsPageFixture({ phaseId: 'quiet' }));
    expect(quiet).toMatchObject({ phase: 'Quiet Phase', phaseLine: null });
    const unknown = raisedFace(campaignsPageFixture({ phaseId: 'not-a-phase' }));
    expect(unknown).toMatchObject({ phase: null, phaseLine: PHASE_MISSING });
  });
});

describe('raisedGoalModel', () => {
  it('maps ready, completed, quiet phase, and zero states to GoalModel', () => {
    expect(raisedGoalModel(raisedFace(page), FULL_VIEW)).toEqual({
      value: { display: '$412,000', zero: false },
      target: 'of $1,200,000',
      pct: 34,
      status: { label: 'Active', tone: 'ok' },
      line: 'Stage Door. 34% of goal from 30 gifts and 3 pledges. 1 open pledge names no campaign.',
      action: { label: 'Open campaign' },
    });

    const completed = raisedFace(
      campaignsPageFixture({ campaign: { ...page.campaigns[1], status: 'completed' } }),
    );
    expect(raisedGoalModel(completed, FULL_VIEW).status).toEqual({
      label: 'Completed',
      tone: 'ok',
    });

    const winter = raisedFace(campaignsPageFixture({ campaign: page.campaigns[0] }));
    expect(raisedGoalModel(winter, FULL_VIEW)).toEqual({
      value: { display: '$0', zero: true },
      target: 'No goal set',
      pct: 0,
      status: { label: 'Quiet phase', tone: 'quiet' },
      line: `Winter Appeal. ${NO_GOAL} 1 open pledge names no campaign.`,
      action: { label: 'Open campaign' },
    });
  });

  it('keeps partial failures honest (never $0) and omits private names at summary', () => {
    const partialGifts = raisedFace(withRead('giftTotals', FAILED));
    expect(raisedGoalModel(partialGifts, FULL_VIEW)).toEqual({
      value: { display: 'Not available' },
      target: 'of $1,200,000',
      pct: 0,
      status: { label: 'Partial read', tone: 'warn' },
      line: `Stage Door. ${GIFTS_MISSING} 1 open pledge names no campaign.`,
      action: { label: 'Open campaign' },
    });

    const partialPledges = raisedFace(withRead('pledges', FAILED));
    expect(raisedGoalModel(partialPledges, SUMMARY_VIEW)).toEqual({
      value: { display: 'Not available' },
      target: 'of $1,200,000',
      pct: 0,
      status: { label: 'Partial read', tone: 'warn' },
      line: `${PLEDGES_MISSING} Totals only.`,
      action: { label: 'Open campaign' },
    });

    const summaryReady = raisedGoalModel(raisedFace(page), SUMMARY_VIEW);
    expect(summaryReady.line).toBe('34% of goal from 30 gifts and 3 pledges. Totals only.');
    expect(summaryReady.line).not.toContain('Stage Door');

    expect(raisedGoalModel(raisedFace(NONE), FULL_VIEW)).toMatchObject({
      value: { display: 'Not available' },
      target: 'No goal set',
      pct: 0,
    });
  });
});
