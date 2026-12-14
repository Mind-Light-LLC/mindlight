import { describe, expect, it, vi } from 'vitest';
import { cardSize, type StencilView } from '@features/widgets';
import type { EnrichedApplicationRow } from '../../../workspace-v2/hooks/usePortfolioData';
import {
  APPLICATIONS_LENS_VIEWS,
  applicationsInLens,
} from '../../../workspace-v2/portfolio/applicationsLensViews';
import type { GrantsPageReads, GrantsRead } from '../../data/GrantsPageDataProvider';
import {
  DECLINES_VIEW,
  MONEY,
  awardsFace,
  awardsModel,
  cardStateOf,
  declinesFace,
  declinesModel,
  reportsFace,
  reportsModel,
} from './faceModels';

const NOW = new Date('2026-11-10T12:00:00Z');
const READY: GrantsRead = { state: 'ready', error: null };
const NOT_HELD = 'Money spent and report dates are not on the grant record.';

function app(id: string, fields: Partial<EnrichedApplicationRow> = {}): EnrichedApplicationRow {
  return {
    id,
    status: 'awarded',
    grant_opportunity: { title: `Grant ${id}`, funder_name: `Funder ${id}`, deadline: null },
    ...fields,
  } as EnrichedApplicationRow;
}

function reads(overrides: Partial<GrantsPageReads> = {}): GrantsPageReads {
  return { applications: READY, roster: READY, milestones: READY, library: READY, ...overrides };
}

const input = (applications: EnrichedApplicationRow[]) => ({ applications, reads: reads() });

const portfolio = [
  app('city', { amount_awarded: 99000, decision_date: '2026-10-02' }),
  app('hern', { amount_awarded: 60000, decision_date: '2026-08-15' }),
  app('youth', { amount_awarded: 12000, decision_date: '2026-10-20' }),
  app('open', { status: 'in_progress', amount_requested: 50000 }),
  app('lost', { status: 'declined', decision_date: '2026-09-01' }),
  app('nope', { status: 'rejected', decision_date: '2026-10-28' }),
  app('gone', { status: 'dismissed' }),
];

describe('every face waits for the applications read', () => {
  const loading = {
    applications: [],
    reads: reads({ applications: { state: 'loading', error: null } }),
  };
  const failed = {
    applications: [],
    reads: reads({ applications: { state: 'failed', error: 'x' } }),
  };

  it('is loading, then says when the read failed', () => {
    for (const face of [
      awardsFace(loading, 'large', NOW),
      declinesFace(loading, NOW),
      reportsFace(loading, NOW),
    ]) {
      expect(face).toEqual({ state: 'loading' });
    }
    for (const face of [
      awardsFace(failed, '1x1', NOW),
      declinesFace(failed),
      reportsFace(failed),
    ]) {
      expect(face).toEqual({ state: 'failed', sentence: 'Could not load your applications.' });
    }
  });

  it('hands the frame its state, with the retry on a failed read', () => {
    const retry = vi.fn();
    expect(cardStateOf({ state: 'loading' }, retry)).toEqual({ status: 'loading' });
    const failed = cardStateOf({ state: 'failed', sentence: 'x' }, retry);
    if (failed.status === 'error') failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
    const open = vi.fn();
    const door = { title: 'None', action: { label: 'Open it', onClick: open } };
    expect(cardStateOf({ state: 'empty', sentence: 'None.' }, retry, door)).toEqual({
      status: 'empty',
      title: 'None',
      message: 'None.',
      action: door.action,
    });
    expect(cardStateOf(reportsFace(input(portfolio), NOW), retry)).toEqual({ status: 'ready' });
  });
});

describe('awardsFace', () => {
  it('says plainly when nothing is awarded yet', () => {
    expect(awardsFace(input([]), 'large', NOW)).toEqual({
      state: 'empty',
      sentence: 'No awards on record yet.',
    });
    expect(awardsFace(input(portfolio.slice(3)), 'large', NOW).state).toBe('empty');
  });

  it('leads with money awarded and names the newest awards as it grows', () => {
    expect(awardsFace(input(portfolio), '1x1', NOW)).toEqual({
      state: 'ready',
      figure: { value: 171000, unit: 'awarded', money: true },
      line: 'Across 3 awards.',
      rows: [],
      more: null,
      note: NOT_HELD,
    });
    const wide = awardsFace(input(portfolio), 'wide', NOW);
    expect(wide.state === 'ready' && wide.rows).toEqual([
      {
        applicationId: 'youth',
        title: 'Grant youth',
        meta: 'Funder youth · Oct 20, 2026',
        amount: '$12K',
        amountMissing: false,
      },
      {
        applicationId: 'city',
        title: 'Grant city',
        meta: 'Funder city · Oct 2, 2026',
        amount: '$99K',
        amountMissing: false,
      },
    ]);
    const large = awardsFace(input(portfolio), 'large', NOW);
    expect(large.state === 'ready' && large.rows.map((row) => row.applicationId)).toEqual([
      'youth',
      'city',
      'hern',
    ]);
  });

  it('counts exactly the rows the Awards view of the pipeline lists', () => {
    const listed = applicationsInLens(portfolio, APPLICATIONS_LENS_VIEWS.awards, NOW);
    const large = awardsFace(input(portfolio), 'large', NOW);
    const named = large.state === 'ready' ? large.rows.map((row) => row.applicationId) : [];
    expect(named.sort()).toEqual(listed.map((row) => row.id).sort());
  });

  it('says how many the list leaves out, where the list is long', () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, index) =>
      app(id, { amount_awarded: 1000, decision_date: `2026-0${index + 1}-01` }),
    );
    expect(awardsFace(input(many), 'large', NOW)).toMatchObject({
      line: 'Across 6 awards.',
      more: '2 more awards in the full list.',
    });
    expect(awardsFace(input(many.slice(0, 4)), 'tall', NOW)).toMatchObject({
      more: '1 more award in the full list.',
    });
    expect(awardsFace(input(many), 'wide', NOW)).toMatchObject({ more: null });
  });

  it('totals only amounts on record, and says how many have none', () => {
    const mixed = [
      app('a', { amount_awarded: 5000 }),
      app('b'),
      app('c', { amount_awarded: 0 }),
      app('d', { amount_awarded: '2500' as unknown as number }),
    ];
    expect(awardsFace(input(mixed), '1x1', NOW)).toMatchObject({
      figure: { value: 7500, unit: 'awarded', money: true },
      line: 'Across 4 awards; 2 have no amount on record.',
    });
    expect(awardsFace(input([app('a', { amount_awarded: 25000 })]), '1x1', NOW)).toMatchObject({
      line: 'From 1 award.',
    });
  });

  it('counts awards instead of inventing a total when no amount is on record', () => {
    expect(awardsFace(input([app('a'), app('b')]), '1x1', NOW)).toMatchObject({
      figure: { value: 2, unit: 'awards', money: false },
      line: 'None has an amount on record.',
    });
    expect(awardsFace(input([app('a')]), '1x1', NOW)).toMatchObject({
      figure: { value: 1, unit: 'award', money: false },
      line: 'It has no amount on record.',
    });
  });

  it('puts undated awards last and never writes a date it does not hold', () => {
    const rows = [
      app('b', { decision_date: null }),
      app('a', { decision_date: 'not a date' }),
      app('c', { decision_date: '2026-01-05', amount_awarded: 8000 }),
    ];
    const tall = awardsFace(input(rows), 'tall', NOW);
    expect(tall.state === 'ready' && tall.rows).toEqual([
      {
        applicationId: 'c',
        title: 'Grant c',
        meta: 'Funder c · Jan 5, 2026',
        amount: '$8K',
        amountMissing: false,
      },
      {
        applicationId: 'a',
        title: 'Grant a',
        meta: 'Funder a',
        amount: 'No amount',
        amountMissing: true,
      },
      {
        applicationId: 'b',
        title: 'Grant b',
        meta: 'Funder b',
        amount: 'No amount',
        amountMissing: true,
      },
    ]);
  });
});

describe('declinesFace', () => {
  it('counts what the pipeline labels Declined and names the most recent decision', () => {
    expect(declinesFace(input(portfolio), NOW)).toEqual({
      state: 'ready',
      figure: { value: 3, unit: 'declines', money: false },
      line: 'Most recent: Grant nope, Oct 28, 2026.',
      note: 'Reasons are not on record.',
    });
    expect(applicationsInLens(portfolio, DECLINES_VIEW, NOW)).toHaveLength(3);
  });

  it('says so when no decline has a date, and when there is none at all', () => {
    expect(declinesFace(input([app('x', { status: 'declined' })]), NOW)).toMatchObject({
      figure: { value: 1, unit: 'decline', money: false },
      line: 'It has no decision date on record.',
    });
    const undated = [app('x', { status: 'declined' }), app('y', { status: 'rejected' })];
    expect(declinesFace(input(undated), NOW)).toMatchObject({
      line: 'None has a decision date on record.',
    });
    expect(declinesFace(input(portfolio.slice(0, 4)), NOW)).toEqual({
      state: 'empty',
      sentence: 'No declines on record.',
    });
  });
});

describe('reportsFace', () => {
  it('counts the awards that owe reports, never reports due', () => {
    expect(reportsFace(input(portfolio), NOW)).toEqual({
      state: 'ready',
      figure: { value: 3, unit: 'awards', money: false },
      line: 'Report dates are kept in the funder’s own words.',
      note: 'Open one to read its rules.',
    });
    expect(reportsFace(input(portfolio.slice(0, 1)), NOW)).toMatchObject({
      figure: { value: 1, unit: 'award', money: false },
      note: 'Open it to read its rules.',
    });
  });

  it('says where funder reports start when nothing is awarded', () => {
    expect(reportsFace(input(portfolio.slice(3)), NOW)).toEqual({
      state: 'empty',
      sentence: 'No awards on record yet. Funder reports start with an award.',
    });
  });
});

describe('awardsModel, declinesModel, and reportsModel', () => {
  const fullView: StencilView = { size: cardSize(2, 2), sizeClass: 'large', visibility: 'full' };
  const summaryView: StencilView = { ...fullView, visibility: 'summary' };
  const usd = new Intl.NumberFormat('en-US', MONEY);

  it('builds awardsModel with funder members at full and byStatus-only at summary', () => {
    const full = awardsModel(input(portfolio), fullView, NOW);
    expect(full.total).toBe(3);
    expect(full.unit).toBe(`awards · ${usd.format(171_000)} awarded`);
    expect(full.byStatus).toEqual([{ label: 'Amount recorded', tone: 'ok', count: 3 }]);
    expect(full.members.map((m) => [m.id, m.title, m.kind, m.status.label])).toEqual([
      ['youth', 'Funder youth', 'organization', usd.format(12_000)],
      ['city', 'Funder city', 'organization', usd.format(99_000)],
      ['hern', 'Funder hern', 'organization', usd.format(60_000)],
    ]);

    const summary = awardsModel(input(portfolio), summaryView, NOW);
    expect(summary.total).toBe(3);
    expect(summary.members).toEqual([]);
    expect(summary.byStatus).toEqual([{ label: 'Amount recorded', tone: 'ok', count: 3 }]);
  });

  it('uses short chip and summary-safe line on declinesModel and reportsModel', () => {
    const view1x1: StencilView = { size: cardSize(1, 1), sizeClass: '1x1', visibility: 'full' };
    expect(declinesModel(input(portfolio), view1x1, NOW)).toEqual({
      value: { display: '3', unit: 'declines' },
      status: { label: 'No reason logged', tone: 'quiet' },
      line: 'Most recent: Grant nope, Oct 28, 2026.',
    });
    expect(declinesModel(input(portfolio), { ...view1x1, visibility: 'summary' }, NOW)).toEqual({
      value: { display: '3', unit: 'declines' },
      status: { label: 'No reason logged', tone: 'quiet' },
      line: '3 declines on record.',
    });
    expect(reportsModel(input(portfolio), NOW)).toEqual({
      value: { display: '3', unit: 'awards' },
      status: { label: 'Rules per award', tone: 'quiet' },
      line: 'Report dates are kept in the funder’s own words.',
    });
  });
});
