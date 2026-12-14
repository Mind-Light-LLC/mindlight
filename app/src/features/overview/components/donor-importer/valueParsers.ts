import { utcDateOnly } from '@lib/orgLocalDate';

/**
 * Reading the two values a donor export gets wrong most often: money and dates.
 *
 * Each reader answers the value, "empty" or "unreadable", and never guesses.
 * The reader this replaced turned `(25.00)` into a 25 dollar gift, read
 * `13/02/2024` as month 13, and read "Mar 5, 2024" through the browser clock,
 * a day early for anyone east of UTC.
 *
 * Pure. No network, and no clock: the current year is passed in.
 */

export type MoneyReading =
  { kind: 'ok'; value: number } | { kind: 'missing' } | { kind: 'unreadable'; raw: string };

export type DateReading =
  { kind: 'ok'; value: string } | { kind: 'missing' } | { kind: 'unreadable'; raw: string };

export type DateOrder = 'mdy' | 'dmy';

/** What a whole column says about the order of its slashed dates. */
export interface DateOrderEvidence {
  order: DateOrder;
  /** A value in the column proved the order (a part over 12). */
  certain: boolean;
  /** The column holds proof of BOTH orders, so an ambiguous value cannot be read. */
  conflicting: boolean;
  /** The column holds at least one slashed date, so its order matters at all. */
  slashed: boolean;
}

const CURRENCY_MARKS = /usd|us\$|[$£€¥]/gi;
const GROUPED = /^\d{1,3}(,\d{3})+(\.\d+)?$/;
const PLAIN = /^\d+(\.\d+)?$/;

/**
 * Money as US exports write it. Parentheses and a trailing minus are accounting
 * negatives. A comma followed by one or two digits is a decimal comma, which a
 * US org's export does not use, so it is unreadable rather than silently read
 * as thousands.
 */
export function readMoney(raw: string | null | undefined): MoneyReading {
  const text = (raw ?? '').trim();
  if (!text) return { kind: 'missing' };

  let body = text.replace(CURRENCY_MARKS, '').replace(/\s+/g, '');
  let negative = false;
  if (body.startsWith('(') && body.endsWith(')')) {
    negative = true;
    body = body.slice(1, -1);
  }
  if (body.startsWith('-') || body.endsWith('-')) {
    negative = true;
    body = body.startsWith('-') ? body.slice(1) : body.slice(0, -1);
  } else if (body.startsWith('+')) {
    body = body.slice(1);
  }
  // A currency mark can sit inside the sign: "-$50" or "($50)".
  body = body.replace(CURRENCY_MARKS, '');

  if (!GROUPED.test(body) && !PLAIN.test(body)) return { kind: 'unreadable', raw: text };
  const value = Number(body.replace(/,/g, ''));
  if (!Number.isFinite(value)) return { kind: 'unreadable', raw: text };
  return { kind: 'ok', value: negative ? -value : value };
}

const SLASHED = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/;
const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/;
const YEAR_FIRST = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/;
const EXCEL_SERIAL = /^(\d{5})(?:\.\d+)?$/;
const MONTH_FIRST = /^([a-z]{3,9})\.?[\s-]+(\d{1,2})(?:st|nd|rd|th)?,?[\s-]+(\d{2}|\d{4})$/i;
const DAY_FIRST = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})\.?,?[\s-]+(\d{2}|\d{4})$/i;

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

/** Excel counts days from 1899-12-30 (the 1900 leap-year bug folded in). */
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const DAY_MS = 86_400_000;

/**
 * Decides the order of a column's slashed dates from the column, not the cell.
 * `05/03/2024` alone cannot say whether it is May 3 or March 5; the same column
 * holding `25/03/2024` can. Neither kind of proof means month first, the US
 * convention, and the review says so.
 */
export function detectDateOrder(values: readonly unknown[]): DateOrderEvidence {
  let dayFirst = false;
  let monthFirst = false;
  let slashed = false;
  for (const value of values) {
    const match = SLASHED.exec(String(value ?? '').trim());
    if (!match) continue;
    slashed = true;
    const first = Number(match[1]);
    const second = Number(match[2]);
    if (first > 12 && first <= 31 && second <= 12) dayFirst = true;
    if (second > 12 && second <= 31 && first <= 12) monthFirst = true;
  }
  if (dayFirst && monthFirst) return { order: 'mdy', certain: false, conflicting: true, slashed };
  if (dayFirst) return { order: 'dmy', certain: true, conflicting: false, slashed };
  return { order: 'mdy', certain: monthFirst, conflicting: false, slashed };
}

/** Two-digit years: this century, unless that would be in the future. */
function expandYear(year: string, currentYear: number): number {
  if (year.length === 4) return Number(year);
  const inCentury = 2000 + Number(year);
  return inCentury > currentYear ? inCentury - 100 : inCentury;
}

function monthFromName(name: string): number | null {
  const lowered = name.toLowerCase();
  const index = MONTHS.findIndex((month) => month.startsWith(lowered) && lowered.length >= 3);
  return index === -1 ? null : index + 1;
}

/** A calendar day that exists, in a year a gift can have been given. */
function calendarDay(year: number, month: number, day: number, currentYear: number) {
  if (year < 1900 || year > currentYear + 1) return null;
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return utcDateOnly(date);
}

function slashedParts(
  match: RegExpExecArray,
  evidence: DateOrderEvidence,
): { month: number; day: number } | null {
  const first = Number(match[1]);
  const second = Number(match[2]);
  if (evidence.conflicting) {
    // Only a value that proves its own order can be read in a mixed column.
    if (first > 12) return { month: second, day: first };
    if (second > 12) return { month: first, day: second };
    return null;
  }
  return evidence.order === 'dmy' ? { month: second, day: first } : { month: first, day: second };
}

function readYearMonthDay(text: string, evidence: DateOrderEvidence, currentYear: number) {
  const iso = ISO.exec(text) ?? YEAR_FIRST.exec(text);
  if (iso) return calendarDay(Number(iso[1]), Number(iso[2]), Number(iso[3]), currentYear);

  const slashed = SLASHED.exec(text);
  if (slashed) {
    const parts = slashedParts(slashed, evidence);
    if (!parts) return null;
    return calendarDay(expandYear(slashed[3], currentYear), parts.month, parts.day, currentYear);
  }

  const serial = EXCEL_SERIAL.exec(text);
  if (serial) {
    const days = Number(serial[1]);
    if (days < 20000 || days > 80000) return null;
    return utcDateOnly(new Date(EXCEL_EPOCH_MS + days * DAY_MS));
  }

  const monthFirst = MONTH_FIRST.exec(text);
  if (monthFirst) {
    const month = monthFromName(monthFirst[1]);
    if (!month) return null;
    const year = expandYear(monthFirst[3], currentYear);
    return calendarDay(year, month, Number(monthFirst[2]), currentYear);
  }

  const dayFirst = DAY_FIRST.exec(text);
  if (dayFirst) {
    const month = monthFromName(dayFirst[2]);
    if (!month) return null;
    const year = expandYear(dayFirst[3], currentYear);
    return calendarDay(year, month, Number(dayFirst[1]), currentYear);
  }
  return null;
}

/**
 * A gift date as the calendar day the export wrote. A timestamp keeps the date
 * as written; nothing is converted through a time zone.
 */
export function readDate(
  raw: string | null | undefined,
  evidence: DateOrderEvidence,
  currentYear: number,
): DateReading {
  const text = (raw ?? '').trim();
  if (!text) return { kind: 'missing' };
  const value = readYearMonthDay(text, evidence, currentYear);
  return value ? { kind: 'ok', value } : { kind: 'unreadable', raw: text };
}
