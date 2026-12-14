/**
 * The Finances page's time period: the switch at the top of the page (This month, This
 * quarter, This year) and the date arithmetic the cards share, so every card that counts
 * over time counts the same days. Days are compared as `YYYY-MM-DD` text in local time,
 * the way the faces already read a gift's `received_date` or a charge's `transaction_date`.
 * A record with no date cannot be placed in a period; a face says how many it leaves out.
 */

export type FinancePeriod = 'month' | 'quarter' | 'year';

export const FINANCE_PERIODS: readonly (readonly [FinancePeriod, string])[] = [
  ['month', 'This month'],
  ['quarter', 'This quarter'],
  ['year', 'This year'],
];

/** The period in a sentence: "No gifts are recorded this quarter yet." */
export const PERIOD_WORDS: Record<FinancePeriod, string> = {
  month: 'this month',
  quarter: 'this quarter',
  year: 'this year',
};

/** The period as a noun, for a label such as "Quarter pace". */
export const PERIOD_NOUN: Record<FinancePeriod, string> = {
  month: 'Month',
  quarter: 'Quarter',
  year: 'Year',
};

/** The first day of the period holding `asOf` and the first day after it, both `YYYY-MM-DD`. */
export interface PeriodBounds {
  start: string;
  end: string;
}

/** One bar of a chart over the period: a month in a quarter or year, a week in a month. */
export interface PeriodBucket {
  key: string;
  label: string;
  /** The bucket's first day, `YYYY-MM-DD`. */
  first: string;
  /** Still to come: it starts after `asOf`. */
  future: boolean;
}

const INITIALS = 'JFMAMJJASOND';
const MONTHS: Record<FinancePeriod, number> = { month: 1, quarter: 3, year: 12 };
const pad = (n: number): string => String(n).padStart(2, '0');
const ymd = (year: number, month: number, day: number): string =>
  `${year}-${pad(month + 1)}-${pad(day)}`;

/** The month index (0 to 11) the period holding `asOf` starts in. */
function firstMonth(period: FinancePeriod, asOf: Date): number {
  const month = asOf.getMonth();
  if (period === 'year') return 0;
  return period === 'quarter' ? month - (month % 3) : month;
}

/** `YYYY-MM-DD` of a stored date or timestamp, or '' when there is none. */
export function dayOf(value: string | null | undefined): string {
  return typeof value === 'string' ? value.slice(0, 10) : '';
}

export function periodBounds(period: FinancePeriod, asOf: Date): PeriodBounds {
  const year = asOf.getFullYear();
  const first = firstMonth(period, asOf);
  const after = new Date(year, first + MONTHS[period], 1);
  return { start: ymd(year, first, 1), end: ymd(after.getFullYear(), after.getMonth(), 1) };
}

/** True when `day` (`YYYY-MM-DD`) falls inside the bounds. An empty day never does. */
export function inPeriod(day: string, bounds: PeriodBounds): boolean {
  return day.length === 10 && day >= bounds.start && day < bounds.end;
}

/** How far through the period `asOf` is, counting today, from 0 to 1. */
export function periodPace(period: FinancePeriod, asOf: Date): number {
  const year = asOf.getFullYear();
  const first = firstMonth(period, asOf);
  const start = Date.UTC(year, first, 1);
  const end = Date.UTC(year, first + MONTHS[period], 1);
  const today = Date.UTC(year, asOf.getMonth(), asOf.getDate() + 1);
  return Math.max(0, Math.min(1, (today - start) / (end - start)));
}

/**
 * The bars a chart over the period draws: twelve months for a year, three for a quarter,
 * and weeks starting on the 1st, 8th, 15th, 22nd and 29th for a month.
 */
export function periodBuckets(period: FinancePeriod, asOf: Date): PeriodBucket[] {
  const year = asOf.getFullYear();
  const today = ymd(year, asOf.getMonth(), asOf.getDate());
  if (period === 'month') {
    const month = asOf.getMonth();
    const days = new Date(year, month + 1, 0).getDate();
    return [1, 8, 15, 22, 29]
      .filter((day) => day <= days)
      .map((day) => {
        const first = ymd(year, month, day);
        return { key: first, label: String(day), first, future: first > today };
      });
  }
  const start = firstMonth(period, asOf);
  return Array.from({ length: MONTHS[period] }, (_, index) => {
    const month = start + index;
    const first = ymd(year, month, 1);
    const label = INITIALS[month] ?? '';
    return { key: first.slice(0, 7), label, first, future: month > asOf.getMonth() };
  });
}

/** The index of the bucket holding `day`, or -1 when the day is before the first bucket. */
export function bucketIndex(day: string, buckets: readonly PeriodBucket[]): number {
  for (let index = buckets.length - 1; index >= 0; index -= 1) {
    if (day >= (buckets[index]?.first ?? '')) return index;
  }
  return -1;
}
