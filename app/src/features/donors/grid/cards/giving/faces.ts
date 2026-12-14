/**
 * Face models for the giving cards: pure functions from the page's giving fold to what a
 * face draws at each size (spec.md, "The card"). `giving` is Giving this year, `retention`
 * Who came back, and the gallery's `reports` and `statements`; Gift sizes has its own file.
 * Every figure is one the gift rows hold. A figure they do not hold is left off and named in
 * one plain sentence, never drawn as a zero or an estimate (grid/README.md, "Face rules").
 */
import { v8Usd } from '@features/widgets';
import type { CardSizeClass, ChartModel } from '@features/widgets';
import type { RetentionYear } from '../../../donor-reports/reportsSeries';
import type { CardGiving } from '../../data/DonorCardData';

export type FaceFormat = 'count' | 'money' | 'percent';

/** A figure and the words after it: "42 donors", "$50,210 in all of 2025". */
export interface FaceStat {
  value: number;
  format: FaceFormat;
  label: string;
}

/** A month or a gift size. `share` is its length against the longest, from 0 to 1. */
export interface FaceBar {
  label: string;
  value: number;
  share: number;
}

export interface FaceBars {
  /** The list's name for a screen reader. */
  label: string;
  /** Months stand as columns; gift sizes lie as rows beside their counts. */
  kind: 'columns' | 'rows';
  format: FaceFormat;
  items: FaceBar[];
}

export interface GivingFace {
  /** The gift rows arrive with the workspace, so a giving face is empty or ready. */
  state: 'empty' | 'ready';
  /** The one number. Null when empty, so nothing stands in for a missing figure. */
  value: number | null;
  format: FaceFormat;
  /** One line under the number, or the empty state's own sentence. */
  line: string;
  /** Set when the read may have stopped short. Drawn under the number at every size. */
  caveat: string | null;
  stats: FaceStat[];
  bars: FaceBars | null;
  /** One plain sentence for each thing the record does not hold. */
  notes: string[];
}

/**
 * The most rows the server returns to one unpaged read (`crmContacts.ts`). The workspace
 * reads its gifts in one read, so a read this long may have left gifts out, and no total
 * drawn from it may be shown as complete.
 */
export const GIFT_ROW_CAP = 1000;

/** What a face says under its number while the read may be short, at every size. */
export const SHORT_READ = 'Some gifts may not have loaded';

/** The dates "this year" covers, as the Reports tab labels them. */
export const THIS_YEAR = 'January 1 through today';

/** January to December, named by any one year. */
const MONTHS = Array.from({ length: 12 }, (_, at) =>
  new Date(2026, at, 1).toLocaleString('en-US', { month: 'long' }),
);

export const plural = (n: number, word: string): string => (n === 1 ? word : `${word}s`);

export function emptyFace(line: string): GivingFace {
  return {
    state: 'empty',
    value: null,
    format: 'count',
    line,
    caveat: null,
    stats: [],
    bars: null,
    notes: [],
  };
}

/** The caveat while the read may be short, and its longer note where the face has room. */
export function shortRead(
  giving: CardGiving,
  roomy: boolean,
): { caveat: string | null; notes: string[] } {
  const rows = giving.set.countedGifts + giving.set.excludedGifts;
  if (rows < GIFT_ROW_CAP) return { caveat: null, notes: [] };
  const note = `The workspace loaded ${rows.toLocaleString('en-US')} gifts, the most one read returns, so these figures may leave some out.`;
  return { caveat: SHORT_READ, notes: roomy ? [note] : [] };
}

/** Tall and large faces have room for the figures and sentences a small face leaves off. */
export const isRoomy = (size: CardSizeClass): boolean => size === 'tall' || size === 'large';

const yearRow = (giving: CardGiving, year: number): RetentionYear | undefined =>
  giving.retention.years.find((row) => row.year === year);

/**
 * January through this month, or through a later month that holds a gift dated ahead,
 * so every gift in the total stands somewhere. Months still to come are not drawn.
 */
export function monthBars(months: readonly number[], month: number): FaceBars {
  const totals = MONTHS.map((_, at) => months[at] ?? 0);
  const lastHeld = totals.reduce((last, value, at) => (value !== 0 ? at : last), -1);
  const shown = totals.slice(0, Math.max(Math.min(11, Math.max(0, month)), lastHeld) + 1);
  const top = Math.max(0, ...shown);
  return {
    label: 'Raised by month',
    kind: 'columns',
    format: 'money',
    items: shown.map((value, at) => ({
      label: MONTHS[at],
      value,
      share: top > 0 ? Math.max(0, value) / top : 0,
    })),
  };
}

/**
 * Giving this year: raised since January 1 (questions.md, Donors 2), with last year whole
 * beside it. No giving goal is recorded anywhere, so the face never shows progress.
 */
export function givingFace(giving: CardGiving, size: CardSizeClass, asOf: Date): GivingFace {
  const { year, thisYear } = giving;
  if (giving.set.countedGifts === 0) {
    return emptyFace('No gifts are recorded yet, so nothing raised can be shown.');
  }
  const now = yearRow(giving, year);
  const last = yearRow(giving, year - 1);
  const roomy = isRoomy(size);
  const read = shortRead(giving, roomy);
  const stats: FaceStat[] = [];
  const notes: string[] = [];
  if (roomy) {
    const donors = now?.donors ?? 0;
    const gifts = now?.gifts ?? 0;
    stats.push({ value: donors, format: 'count', label: plural(donors, 'donor') });
    stats.push({ value: gifts, format: 'count', label: plural(gifts, 'gift') });
  }
  if (size !== '1x1') {
    if (last) stats.push({ value: last.total, format: 'money', label: `in all of ${year - 1}` });
    else notes.push(`Nothing is recorded for ${year - 1} to compare with.`);
  }
  if (roomy) {
    if (thisYear.average !== null) {
      stats.push({ value: thisYear.average, format: 'money', label: 'average gift' });
    }
    if (thisYear.median !== null) {
      stats.push({ value: thisYear.median, format: 'money', label: 'median gift' });
    }
    notes.push(`No giving goal is recorded for ${year}, so progress toward one is not shown.`);
  }
  return {
    state: 'ready',
    // Gifts are on record and none is dated this year: a real zero, not a missing one.
    value: now?.total ?? 0,
    format: 'money',
    line: `raised in ${year}, ${THIS_YEAR}`,
    caveat: read.caveat,
    stats,
    bars: size === 'wide' || size === 'large' ? monthBars(thisYear.months, asOf.getMonth()) : null,
    notes: [...notes, ...read.notes],
  };
}

/**
 * Who came back: the newest finished year with a year before it, as Today and the Reports
 * table define retention. The year in progress is left out, since its rate can only rise.
 */
export function retentionFace(giving: CardGiving, size: CardSizeClass): GivingFace {
  if (giving.set.countedGifts === 0) {
    return emptyFace('No gifts are recorded yet, so nobody can have come back.');
  }
  const row = giving.retention.years.find((y) => y.retentionRate !== null && !y.partialYear);
  if (!row || row.retentionRate === null) {
    return emptyFace(
      'Who came back needs gifts in two full years in a row, and the record does not hold them yet.',
    );
  }
  const stats: FaceStat[] =
    size === '1x1'
      ? []
      : [
          { value: row.retained, format: 'count', label: 'came back' },
          { value: row.priorYearDonors, format: 'count', label: `gave in ${row.year - 1}` },
        ];
  return {
    state: 'ready',
    value: row.retentionRate,
    format: 'percent',
    line: `of ${row.year - 1}'s donors gave again in ${row.year}`,
    caveat: shortRead(giving, false).caveat,
    stats,
    bars: null,
    notes: [],
  };
}

/** Reports: the gift history every report is drawn from, and the years it spans. */
export function reportsFace(giving: CardGiving, size: CardSizeClass): GivingFace {
  const { countedGifts, excludedGifts, donors } = giving.set;
  if (countedGifts === 0) {
    return emptyFace('No gifts are recorded yet, so there is nothing to report on.');
  }
  const years = giving.retention.years.map((row) => row.year);
  const span =
    years.length === 0
      ? 'none of them dated'
      : years.length === 1
        ? `all in ${years[0]}`
        : `${years[years.length - 1]} to ${years[0]}`;
  const stats: FaceStat[] = [];
  if (size !== '1x1') {
    stats.push({ value: donors.length, format: 'count', label: plural(donors.length, 'donor') });
    stats.push({
      value: years.length,
      format: 'count',
      label: `${plural(years.length, 'year')} of giving`,
    });
    if (excludedGifts > 0) {
      stats.push({ value: excludedGifts, format: 'count', label: 'refunded or failed, left out' });
    }
  }
  return {
    state: 'ready',
    value: countedGifts,
    format: 'count',
    line: `${plural(countedGifts, 'gift')} in your reports, ${span}`,
    caveat: shortRead(giving, false).caveat,
    stats,
    bars: null,
    notes: [],
  };
}

/**
 * Year-end statements: one per donor who gave in the newest year with a gift, the year the
 * Statements view opens on, so the face and its pop-up count the same donors.
 */
export function statementsFace(giving: CardGiving): GivingFace {
  if (giving.set.countedGifts === 0) {
    return emptyFace('No gifts are recorded yet, so there are no statements to make.');
  }
  const newest = giving.retention.years[0];
  if (!newest) return emptyFace('No gift carries a date, so no year has a statement.');
  const sofar = newest.year >= giving.year ? ' so far' : '';
  return {
    state: 'ready',
    value: newest.donors,
    format: 'count',
    line: `${newest.donors === 1 ? 'donor has' : 'donors have'} a ${newest.year} statement${sofar}`,
    caveat: shortRead(giving, false).caveat,
    stats: [],
    bars: null,
    notes: [],
  };
}

const MONTH_RE = /^\d{4}-(\d{2})/;

function yearMonthTotals(giving: CardGiving, targetYear: number, count: number): number[] {
  const totals = Array.from({ length: 12 }, () => 0);
  for (const donor of giving.set.donors) {
    for (const gift of donor.gifts) {
      if (gift.year !== targetYear) continue;
      const month = Number(MONTH_RE.exec(gift.date ?? '')?.[1] ?? 0) - 1;
      if (month >= 0 && month < 12) totals[month] += gift.amount;
    }
  }
  return totals.slice(0, count);
}

/** Pure `ChartModel` for Giving this year (`givingCard`). */
export function givingChartModel(giving: CardGiving, asOf: Date): ChartModel {
  const nowRow = yearRow(giving, giving.year);
  const lastRow = yearRow(giving, giving.year - 1);
  const total = nowRow?.total ?? 0;
  const donors = nowRow?.donors ?? 0;
  const gifts = nowRow?.gifts ?? 0;
  const caveat = shortRead(giving, false).caveat;
  const bars = monthBars(giving.thisYear.months, asOf.getMonth()).items;
  const lyMonths = lastRow ? yearMonthTotals(giving, giving.year - 1, bars.length) : [];
  const lyYtd = lyMonths.reduce((sum, val) => sum + val, 0);

  const status = caveat
    ? { label: caveat, tone: 'warn' as const }
    : lastRow && lyYtd > 0 && total >= lyYtd
      ? {
          label: `Up ${Math.round(((total - lyYtd) / lyYtd) * 100)}% vs ${giving.year - 1} YTD`,
          tone: 'ok' as const,
        }
      : lastRow
        ? { label: `${v8Usd(lastRow.total)} in all of ${giving.year - 1}`, tone: 'ok' as const }
        : {
            label: `${gifts.toLocaleString('en-US')} ${plural(gifts, 'gift')} in ${giving.year}`,
            tone: 'ok' as const,
          };

  return {
    headline: { display: v8Usd(total), zero: total === 0 },
    status,
    line:
      donors > 0
        ? `from ${donors.toLocaleString('en-US')} ${plural(donors, 'donor')} in ${giving.year}`
        : `raised in ${giving.year}, ${THIS_YEAR}`,
    plot: {
      variant: 'bars',
      columns: bars.map((bar) => ({ label: bar.label.slice(0, 3), values: [bar.value] })),
      slots: 12,
    },
    plotLabel: `Raised by month in ${giving.year}: ${bars.map((b) => `${b.label}, ${v8Usd(b.value)}`).join('; ')}.`,
    zeroLine: 'No gifts are dated this year yet.',
    action: { label: 'Open giving ledger' },
  };
}
