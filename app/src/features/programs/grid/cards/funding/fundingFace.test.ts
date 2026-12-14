import { describe, expect, it } from 'vitest';
import { programsPageFixture } from '../../data/programsPageFixture';
import { allocationWindowsOf, type AllocationWindowsRead } from './allocationWindowsRead';
import {
  compactUsd,
  fundingChartModel,
  fundingFace,
  portfolioFace,
  portfolioRosterModel,
} from './fundingFace';
import { awardedGrantsOf, reportsFace } from './reportsFace';

const readyWin = (rows: unknown[]): Pick<AllocationWindowsRead, 'state' | 'windows'> => ({
  state: 'ready',
  windows: allocationWindowsOf(rows),
});
const alloc = (
  program_id: string,
  status: string,
  time_window_end: string | null,
  allocated_amount = 10000,
  grant_name?: string,
) => ({ program_id, status, time_window_end, allocated_amount, grant_name });
const blank = {
  moneyIn: null,
  spend: null,
  budget: null,
  coverage: null,
  health: 'unknown' as const,
};

describe('allocationWindowsOf and compactUsd', () => {
  it('folds approved vs proposed allocations in UTC, rejects impossible dates and formats ASCII USD', () => {
    expect(allocationWindowsOf(null)).toBeNull();
    const folded = allocationWindowsOf([
      alloc('prog-pantry', 'approved', '2026-06-30', 25000, 'Spring Grant'),
      alloc('prog-pantry', 'approved', '2026-12-31', 40000, 'Winter Grant'),
      alloc('prog-mentors', 'proposed', '2027-09-30', 15000),
      alloc('prog-reading', 'approved', '2026-02-31', 10000),
      alloc('prog-housing', 'retired', '2025-12-31', 5000),
    ]);
    expect(folded?.totalApproved).toBe(3);
    expect(folded?.totalProposed).toBe(1);
    expect(folded?.byProgram['prog-pantry']).toEqual({
      approvedCount: 2,
      proposedCount: 0,
      approvedAmount: 65000,
      latestEnd: 'Dec 31, 2026',
      latestEndMs: Date.UTC(2026, 11, 31),
      grantName: 'Winter Grant',
    });
    expect(folded?.byProgram['prog-mentors']?.latestEnd).toBeNull();
    expect(folded?.byProgram['prog-reading']?.latestEnd).toBeNull();
    expect(folded?.byProgram['prog-housing']).toBeUndefined();
    expect([0, 850, 1500, 85000, 1250000].map(compactUsd)).toEqual([
      '$0',
      '$850',
      '$1.5K',
      '$85K',
      '$1.3M',
    ]);
  });
});

describe('fundingFace', () => {
  it('propagates loading, failed and empty states honestly', () => {
    const base = programsPageFixture();
    const loading = {
      ...base,
      reads: { ...base.reads, programs: { state: 'loading' as const, error: null } },
    };
    expect(fundingFace(loading, readyWin([]), 'large')).toEqual({ state: 'loading' });
    expect(fundingFace(base, { state: 'failed', windows: null }, 'large')).toEqual({
      state: 'failed',
      sentence: 'Grant allocations could not be read.',
    });
    expect(fundingFace({ ...base, programs: [] }, readyWin([]), 'large')).toEqual({
      state: 'empty',
      sentence: 'No programs yet, so no funding is tracked.',
    });
    const blankMoney = programsPageFixture({
      financials: {
        'prog-pantry': blank,
        'prog-mentors': blank,
        'prog-housing': blank,
        'prog-reading': blank,
      },
    });
    expect(fundingFace(blankMoney, readyWin([]), 'large')).toEqual({
      state: 'empty',
      sentence: 'No grant allocations, budgets or spending recorded for your programs yet.',
    });
  });

  it('orders programs by soonest approved end date, states derivation, and ignores proposed dates', () => {
    const base = programsPageFixture();
    const windows = readyWin([
      alloc('prog-pantry', 'approved', '2027-03-31', 50000),
      alloc('prog-mentors', 'approved', '2026-09-30', 20000),
    ]);
    expect(fundingFace(base, windows, '1x1')).toEqual({
      state: 'ready',
      figure: { value: 2, unit: 'of 4 with end dates' },
      line: 'Latest approved grant allocation end date per program.',
      rows: [],
      hiddenCount: 0,
    });
    expect(fundingFace(base, windows, 'wide')).toMatchObject({
      state: 'ready',
      figure: { value: 2, unit: 'of 4 with end dates' },
      line: 'Soonest end is Sep 30, 2026; each date is the latest approved grant allocation on that program.',
      rows: [
        { programId: 'prog-mentors', name: 'Youth Mentoring', detail: 'Through Sep 30, 2026' },
        { programId: 'prog-pantry', name: 'Community Food Pantry', detail: 'Through Mar 31, 2027' },
      ],
      hiddenCount: 2,
    });
    expect(
      fundingFace(base, readyWin([alloc('prog-pantry', 'proposed', '2027-06-30')]), 'large'),
    ).toMatchObject({
      state: 'ready',
      figure: null,
      line: 'Grant allocations are still proposed, so no approved end date applies yet.',
    });
  });
});

describe('portfolioFace and reportsFace', () => {
  it('summarizes portfolio health and extracts awarded grants with honest reporting copy', () => {
    const base = programsPageFixture();
    expect(portfolioFace(base, 'wide')).toEqual({
      state: 'ready',
      figure: { value: 1, unit: 'of 4 on track' },
      line: '1 at risk, 1 to watch and 1 without enough data.',
      rows: [
        { programId: 'prog-reading', name: 'Summer Reading', detail: 'At risk, $14K of $12K' },
        { programId: 'prog-mentors', name: 'Youth Mentoring', detail: 'Watch, $36K of $40K' },
      ],
      hiddenCount: 2,
    });
    const unjudged = programsPageFixture({
      financials: {
        'prog-pantry': { ...blank, budget: 85000 },
        'prog-mentors': blank,
        'prog-housing': blank,
        'prog-reading': blank,
      },
    });
    expect(portfolioFace(unjudged, 'tall')).toMatchObject({
      state: 'ready',
      figure: null,
      line: 'Health needs both a program budget and 90-day spending.',
    });

    const opp = { title: 'CalFood', funder_name: 'CDSS' };
    const awards = awardedGrantsOf([
      { id: 'app-1', status: 'awarded', amount_awarded: 50000, grant_opportunity: opp },
      { id: 'app-2', status: 'submitted', title: 'Pending Grant' },
    ]);
    expect(awards).toEqual([
      { id: 'app-1', title: 'CalFood', funder: 'CDSS', awardedAmount: 50000 },
    ]);
    expect(reportsFace(base.reads, { state: 'ready', awards: [] })).toEqual({
      state: 'empty',
      sentence: 'No awards on record yet. Funder reports start with an award.',
    });
    expect(reportsFace(base.reads, { state: 'ready', awards })).toEqual({
      state: 'ready',
      figure: { value: 1, unit: 'award' },
      line: 'Report dates live in each award notice and are not linked to programs.',
    });
  });
});

describe('fundingChartModel and portfolioRosterModel', () => {
  it('builds gantt lanes, hides lanes at summary, and keeps portfolio total equal to programs.length even with 0 on track', () => {
    const base = programsPageFixture();
    const windows = readyWin([
      alloc('prog-pantry', 'approved', '2027-03-31', 50000, 'CalFood'),
      alloc('prog-mentors', 'approved', '2026-09-30', 20000, 'Youth Grant'),
    ]);
    const gantt = fundingChartModel(base, windows, { visibility: 'full', sizeClass: 'large' });
    expect(gantt.headline).toEqual({ display: 'Sep 30, 2026' });
    expect(gantt.plot.variant).toBe('gantt');
    if (gantt.plot.variant === 'gantt') {
      expect(gantt.plot.lanes).toHaveLength(4);
      expect(gantt.plot.lanes[0]).toMatchObject({
        id: 'prog-mentors',
        label: 'Youth Mentoring',
        sublabel: 'Youth Grant',
        amountLabel: 'Through Sep 30, 2026',
      });
    }
    const ganttSummary = fundingChartModel(base, windows, {
      visibility: 'summary',
      sizeClass: 'large',
    });
    expect(ganttSummary.zeroLine).toBe('Totals only.');
    if (ganttSummary.plot.variant === 'gantt') expect(ganttSummary.plot.lanes).toEqual([]);

    // Even when 0 programs are on track, RosterModel.total uses programs.length so rows stay visible.
    const allRisk = programsPageFixture({
      financials: {
        'prog-pantry': {
          moneyIn: null,
          spend: 95000,
          budget: 85000,
          coverage: null,
          health: 'risk',
        },
        'prog-mentors': {
          moneyIn: null,
          spend: 45000,
          budget: 40000,
          coverage: null,
          health: 'risk',
        },
        'prog-housing': blank,
        'prog-reading': {
          moneyIn: null,
          spend: 14000,
          budget: 12000,
          coverage: null,
          health: 'risk',
        },
      },
    });
    const roster = portfolioRosterModel(allRisk, { visibility: 'full' });
    expect(roster.total).toBe(4);
    expect(roster.members).toHaveLength(4);
    expect(roster.byStatus).toEqual([
      { label: 'At risk', tone: 'danger', count: 3 },
      { label: 'Needs budget', tone: 'quiet', count: 1 },
    ]);
    const rosterSummary = portfolioRosterModel(allRisk, { visibility: 'summary' });
    expect(rosterSummary.total).toBe(4);
    expect(rosterSummary.members).toEqual([]);
  });
});
