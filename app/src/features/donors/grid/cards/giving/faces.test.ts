import { describe, expect, it } from 'vitest';
import { aggregateDonorGiving } from '../../../donor-reports/reportsModel';
import type { RetentionYear } from '../../../donor-reports/reportsSeries';
import type { CardGiving } from '../../data/DonorCardData';
import { GIFT_ROW_CAP, SHORT_READ, givingChartModel, givingFace, monthBars } from './faces';
import { reportsFace, retentionFace, statementsFace } from './faces';

const NOW = new Date(2026, 10, 9);
/** $200 in March and $1,000 in November: this year's $1,200. */
const MONTHS = [0, 0, 200, 0, 0, 0, 0, 0, 0, 0, 1000, 0];

/** A year of the retention table: its donors, its total, and who came back from the year before. */
function row(year: number, donors: number, total: number, prior = 0, back = 0): RetentionYear {
  return {
    year,
    donors,
    gifts: donors + 1,
    total,
    priorYearDonors: prior,
    retained: back,
    retentionRate: prior > 0 ? back / prior : null,
    newDonors: donors - back,
    lapsed: prior - back,
    partialYear: year === 2026,
  };
}
const YEARS = [row(2026, 3, 1200, 4, 2), row(2025, 4, 5000, 5, 3), row(2024, 5, 4000)];
const SEVEN = aggregateDonorGiving([...'abcdefg'].map((name) => ({ donor_name: name }))).donors;

/** Fifteen gifts from seven donors across 2024 to 2026, four of them this year. */
function giving(over: Partial<CardGiving> = {}): CardGiving {
  return {
    year: 2026,
    set: { donors: SEVEN, excludedGifts: 0, countedGifts: 15 },
    retention: { years: YEARS, transitions: 2, totalGifts: 15 },
    thisYear: {
      year: 2026,
      amounts: [50, 150, 400, 600],
      average: 300,
      median: 275,
      months: MONTHS,
    },
    lybunt: [],
    ...over,
  };
}

const NONE = { set: { donors: [], excludedGifts: 0, countedGifts: 0 } };
const UNDATED = { retention: { years: [], transitions: 0, totalGifts: 0 } };
const capped = () => giving({ set: { donors: [], excludedGifts: 0, countedGifts: GIFT_ROW_CAP } });
const said = (face: { stats: { value: number; label: string }[] }) =>
  face.stats.map((stat) => `${stat.value} ${stat.label}`);
const GOAL = 'No giving goal is recorded for 2026, so progress toward one is not shown.';

describe('givingFace', () => {
  it('draws what came in since January 1 at 1x1, labeled with its dates', () => {
    expect(givingFace(giving(), '1x1', NOW)).toEqual({
      state: 'ready',
      value: 1200,
      format: 'money',
      line: 'raised in 2026, January 1 through today',
      caveat: null,
      stats: [],
      bars: null,
      notes: [],
    });
  });

  it('adds last year whole and the months so far when wide', () => {
    const face = givingFace(giving(), 'wide', NOW);
    expect(said(face)).toEqual(['5000 in all of 2025']);
    expect(face.bars?.items).toHaveLength(11);
    expect(face.notes).toEqual([]);
  });

  it('adds counts, average and median when tall or large, and says no goal is recorded', () => {
    const tall = givingFace(giving(), 'tall', NOW);
    expect(said(tall)).toEqual([
      '3 donors',
      '4 gifts',
      '5000 in all of 2025',
      '300 average gift',
      '275 median gift',
    ]);
    expect(tall).toMatchObject({ bars: null, notes: [GOAL] });
    const large = givingFace(giving(), 'large', NOW);
    expect(large).toMatchObject({ stats: tall.stats, notes: [GOAL] });
    expect(large.bars?.label).toBe('Raised by month');
  });

  it('names a missing last year instead of comparing with nothing', () => {
    const retention = { years: [YEARS[0]], transitions: 0, totalGifts: 4 };
    expect(givingFace(giving({ retention }), 'wide', NOW)).toMatchObject({
      stats: [],
      notes: ['Nothing is recorded for 2025 to compare with.'],
    });
  });

  it('draws a real zero when gifts are on record and none is dated this year', () => {
    const retention = { years: YEARS.slice(1), transitions: 1, totalGifts: 11 };
    const thisYear = { year: 2026, amounts: [], average: null, median: null, months: [] };
    const face = givingFace(giving({ retention, thisYear }), 'tall', NOW);
    expect(face).toMatchObject({ state: 'ready', value: 0 });
    expect(said(face)).toEqual(['0 donors', '0 gifts', '5000 in all of 2025']);
  });

  it('holds no number when no gift is recorded', () => {
    expect(givingFace(giving(NONE), 'large', NOW)).toMatchObject({
      state: 'empty',
      value: null,
      line: 'No gifts are recorded yet, so nothing raised can be shown.',
      stats: [],
      bars: null,
    });
  });

  it('never presents a total from a read that may have stopped short as complete', () => {
    for (const size of ['1x1', 'wide', 'tall', 'large'] as const) {
      expect(givingFace(capped(), size, NOW).caveat).toBe(SHORT_READ);
    }
    expect(givingFace(capped(), 'large', NOW).notes).toContain(
      'The workspace loaded 1,000 gifts, the most one read returns, so these figures may leave some out.',
    );
    expect(givingFace(capped(), 'wide', NOW).notes).toEqual([]);
    const under = giving({ set: { donors: [], excludedGifts: 0, countedGifts: GIFT_ROW_CAP - 1 } });
    expect(givingFace(under, '1x1', NOW).caveat).toBeNull();
  });
});

describe('monthBars', () => {
  it('runs from January through this month, each bar against the best month', () => {
    const bars = monthBars(MONTHS, 10);
    expect(bars).toMatchObject({ label: 'Raised by month', kind: 'columns', format: 'money' });
    expect(bars.items.map((bar) => bar.label.slice(0, 3)).join(' ')).toBe(
      'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov',
    );
    expect(bars.items[2]).toEqual({ label: 'March', value: 200, share: 0.2 });
    expect(bars.items[10]).toEqual({ label: 'November', value: 1000, share: 1 });
  });

  it('reaches a later month that holds a gift dated ahead, and draws no share for nothing', () => {
    expect(monthBars(MONTHS, 1).items).toHaveLength(11);
    expect(monthBars([], 3).items.map((bar) => bar.share)).toEqual([0, 0, 0, 0]);
    expect(monthBars([-50, 100], 1).items.map((bar) => bar.share)).toEqual([0, 1]);
  });
});

describe('retentionFace', () => {
  it('draws the newest finished year, leaving the year in progress out', () => {
    expect(retentionFace(giving(), '1x1')).toMatchObject({
      state: 'ready',
      value: 0.6,
      format: 'percent',
      line: "of 2024's donors gave again in 2025",
      stats: [],
    });
    expect(said(retentionFace(giving(), 'wide'))).toEqual(['3 came back', '5 gave in 2024']);
    expect(retentionFace(capped(), '1x1').caveat).toBe(SHORT_READ);
  });

  it('holds no rate until two full years in a row are recorded', () => {
    const retention = { years: [YEARS[0], row(2025, 4, 5000)], transitions: 1, totalGifts: 10 };
    expect(retentionFace(giving({ retention }), 'wide')).toMatchObject({
      state: 'empty',
      value: null,
      line: 'Who came back needs gifts in two full years in a row, and the record does not hold them yet.',
    });
    expect(retentionFace(giving(NONE), '1x1').line).toBe(
      'No gifts are recorded yet, so nobody can have come back.',
    );
  });
});

describe('reportsFace', () => {
  it('counts the gifts every report is drawn from, and the years they span', () => {
    expect(reportsFace(giving(), '1x1')).toMatchObject({
      value: 15,
      line: 'gifts in your reports, 2024 to 2026',
      stats: [],
    });
    const excluded = giving({ set: { donors: SEVEN, excludedGifts: 2, countedGifts: 15 } });
    expect(said(reportsFace(excluded, 'wide'))).toEqual([
      '7 donors',
      '3 years of giving',
      '2 refunded or failed, left out',
    ]);
  });

  it('words one year, one gift, or no dated gift plainly', () => {
    const one = giving({
      set: { donors: [SEVEN[0]], excludedGifts: 0, countedGifts: 1 },
      retention: { years: [YEARS[0]], transitions: 0, totalGifts: 1 },
    });
    expect(reportsFace(one, '1x1').line).toBe('gift in your reports, all in 2026');
    expect(said(reportsFace(one, 'wide'))).toEqual(['1 donor', '1 year of giving']);
    expect(reportsFace(giving(UNDATED), '1x1').line).toBe(
      'gifts in your reports, none of them dated',
    );
    expect(reportsFace(giving(NONE), '1x1')).toMatchObject({ state: 'empty', value: null });
  });
});

describe('statementsFace', () => {
  it('counts the donors of the newest year with a gift, the year its pop-up opens on', () => {
    expect(statementsFace(giving())).toMatchObject({
      state: 'ready',
      value: 3,
      line: 'donors have a 2026 statement so far',
    });
    const past = giving({
      retention: { years: [row(2025, 1, 500)], transitions: 0, totalGifts: 2 },
    });
    expect(statementsFace(past).line).toBe('donor has a 2025 statement');
    expect(statementsFace(capped()).caveat).toBe(SHORT_READ);
  });

  it('holds no number with no gift, or no dated gift', () => {
    expect(statementsFace(giving(NONE)).line).toBe(
      'No gifts are recorded yet, so there are no statements to make.',
    );
    expect(statementsFace(giving(UNDATED))).toMatchObject({
      state: 'empty',
      value: null,
      line: 'No gift carries a date, so no year has a statement.',
    });
  });
});

describe('givingChartModel', () => {
  it('builds 12 monthly bar slots and YoY status without donor names', () => {
    const model = givingChartModel(giving(), NOW);
    expect(model.headline).toEqual({ display: '$1,200', zero: false });
    expect(model.status).toEqual({ label: '$5,000 in all of 2025', tone: 'ok' });
    expect(model.line).toBe('from 3 donors in 2026');
    expect(model.plot.variant).toBe('bars');
    if (model.plot.variant === 'bars') {
      expect(model.plot.columns).toHaveLength(11);
      expect(model.plot.slots).toBe(12);
    }
    expect(givingChartModel(capped(), NOW).status).toEqual({
      label: SHORT_READ,
      tone: 'warn',
    });
  });
});
