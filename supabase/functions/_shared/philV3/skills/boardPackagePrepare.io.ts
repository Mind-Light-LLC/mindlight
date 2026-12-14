/**
 * Board package card: which reporting month a request names (Edge / Deno).
 *
 * The Report Studio board package (Finance > Reporting) covers ONE completed
 * calendar month, chosen from the last six completed months, newest first. This
 * module mirrors that month shape (src/features/financials/tabs/reporting/
 * board-package/period.ts; duplicated on purpose, no cross-runtime import) and
 * resolves the month a chat request names. A domain fact, not a model fact: no
 * provider call, nothing inferred beyond the words the person wrote.
 *
 * Resolution, in order:
 *   1. an ISO month (`2026-08`);
 *   2. a month name, with or without a year (`August`, `Aug 2026`); without a
 *      year it is the most recent completed occurrence;
 *   3. `last month` / `previous month`;
 *   4. nothing named: the most recent completed month (the Studio default).
 * A named month that is not complete yet, or older than the Studio offers, is
 * refused with a plain reason rather than moved to a different month.
 *
 * Pure. No I/O, no `any`, no em dashes.
 */

export interface BoardPackageMonth {
  /** YYYY-MM. */
  key: string;
  label: string;
  periodStart: string;
  periodEnd: string;
}

/** How many completed months the Studio offers. Kept equal to period.ts. */
export const BOARD_PACKAGE_MONTH_WINDOW = 6;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function day(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function boardPackageMonth(year: number, monthIndex: number): BoardPackageMonth {
  const start = new Date(Date.UTC(year, monthIndex, 1));
  const end = new Date(Date.UTC(year, monthIndex + 1, 0));
  return {
    key: `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
    label: `${MONTHS[monthIndex]} ${year}`,
    periodStart: day(start),
    periodEnd: day(end),
  };
}

/** The last `count` completed months before `asOf`, newest first. */
export function completedBoardMonths(
  asOf: Date,
  count = BOARD_PACKAGE_MONTH_WINDOW,
): BoardPackageMonth[] {
  const out: BoardPackageMonth[] = [];
  let year = asOf.getUTCFullYear();
  let month = asOf.getUTCMonth() - 1;
  for (let i = 0; i < count; i += 1) {
    if (month < 0) {
      month += 12;
      year -= 1;
    }
    out.push(boardPackageMonth(year, month));
    month -= 1;
  }
  return out;
}

export type MonthResolution =
  { ok: true; month: BoardPackageMonth; named: boolean } | { ok: false; reason: string };

const ISO_MONTH = /\b(20\d{2})-(0[1-9]|1[0-2])\b/;
const LAST_MONTH = /\b(last|previous|prior)\s+month\b/i;

function namedMonth(text: string): { index: number; year: number | null } | null {
  const lower = text.toLowerCase();
  for (let i = 0; i < MONTHS.length; i += 1) {
    const full = MONTHS[i].toLowerCase();
    const short = full.slice(0, 3);
    // `may` is also a verb; accept it only when a year follows.
    const pattern =
      i === 4
        ? new RegExp(`\\bmay\\s+(20\\d{2})\\b`)
        : new RegExp(`\\b(?:${full}|${short})\\.?(?:\\s+(20\\d{2}))?\\b`);
    const hit = lower.match(pattern);
    if (hit) return { index: i, year: hit[1] ? Number(hit[1]) : null };
  }
  return null;
}

function refuseOutOfWindow(month: BoardPackageMonth, window: BoardPackageMonth[]): MonthResolution {
  const newest = window[0];
  if (month.key > newest.key) {
    return {
      ok: false,
      reason: `A board package covers a completed month, and ${month.label} is not complete yet. The most recent completed month is ${newest.label}.`,
    };
  }
  const oldest = window[window.length - 1];
  return {
    ok: false,
    reason: `The board package offers the last ${window.length} completed months, back to ${oldest.label}. ${month.label} is older than that.`,
  };
}

/** Resolve the month a request names against the Studio's completed-month window. */
export function resolveBoardPackageMonth(text: string, asOf: Date): MonthResolution {
  const window = completedBoardMonths(asOf);
  const pick = (month: BoardPackageMonth): MonthResolution =>
    window.some((m) => m.key === month.key)
      ? { ok: true, month, named: true }
      : refuseOutOfWindow(month, window);

  const iso = text.match(ISO_MONTH);
  if (iso) return pick(boardPackageMonth(Number(iso[1]), Number(iso[2]) - 1));

  const named = namedMonth(text);
  if (named) {
    if (named.year !== null) return pick(boardPackageMonth(named.year, named.index));
    const recent = window.find((m) => Number(m.key.slice(5, 7)) - 1 === named.index);
    if (recent) return { ok: true, month: recent, named: true };
    return pick(boardPackageMonth(asOf.getUTCFullYear(), named.index));
  }

  if (LAST_MONTH.test(text)) return { ok: true, month: window[0], named: true };
  return { ok: true, month: window[0], named: false };
}
