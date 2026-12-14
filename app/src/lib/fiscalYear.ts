/**
 * Fiscal year arithmetic, and the LYBUNT / SYBUNT classification built on it.
 *
 * Every development director arriving from Raiser's Edge asks for these two
 * lists by name. Both are defined against the organization's FISCAL year:
 *
 *   LYBUNT  last year but unfortunately not this
 *   SYBUNT  some year but unfortunately not this
 *
 * Two things are easy to get wrong here, and both are silent:
 *
 * 1. A rolling 365-day window is NOT LYBUNT. It answers "no gift in a year",
 *    which drifts every day and never lines up with the year the board reviews.
 *    On a July-June year, asking in September, LYBUNT means "gave in the year
 *    that ended in June, nothing since" - a rolling window includes gifts from
 *    last October and excludes gifts from last August.
 *
 * 2. SYBUNT INCLUDES the LYBUNT donors. "Some year" means any prior year, so a
 *    donor who gave last year and not this year is in both lists. Treating them
 *    as disjoint buckets is the intuitive implementation and it is wrong: it
 *    silently drops the most recoverable donors out of the SYBUNT appeal.
 *    `classifyGivingRecency` returns exclusive buckets because that is what a
 *    label needs, and `matchesGivingRecency` re-unions them because that is what
 *    a selection needs. The two are deliberately different.
 *
 * All comparisons use UTC calendar parts. Gift dates arrive as `YYYY-MM-DD` or
 * as timestamps; parsing those into local time shifts the day backwards in every
 * negative offset, which moves a 1 July gift into the prior fiscal year for a
 * California org. Month granularity plus UTC parts removes the whole class.
 */

/** Fiscal years are labelled by the calendar year in which they END (US convention). */
export type FiscalYearLabel = number;

/**
 * Exclusive giving buckets. See the header: exclusive is right for a LABEL and
 * wrong for a SELECTION.
 */
export type GivingRecency =
  /** Gave within the fiscal year currently in progress. */
  | 'current'
  /** Gave in the fiscal year that just ended, nothing since. This is LYBUNT. */
  | 'lapsed_last_year'
  /** Last gift is older than that. SYBUNT minus LYBUNT. */
  | 'lapsed_earlier'
  /** No recorded gift at all. Never in either list. */
  | 'never';

/** What a caller can ask for. `null` means no fiscal-year filter. */
export type GivingRecencyFilter = 'lybunt' | 'sybunt' | 'current' | null;

const MIN_MONTH = 1;
const MAX_MONTH = 12;

/** Clamp to a usable start month. Anything unset or out of range is January. */
export function normalizeFiscalStartMonth(month: unknown): number {
  const n = typeof month === 'number' ? Math.trunc(month) : Number.NaN;
  return Number.isFinite(n) && n >= MIN_MONTH && n <= MAX_MONTH ? n : 1;
}

/**
 * The fiscal year a date falls in, labelled by its ending calendar year.
 *
 * January is its own case rather than a formula: a calendar fiscal year starts
 * and ends in the same year, so the generic "started last year, ends this one"
 * shift does not apply and folding it in produces an off-by-one for every
 * calendar-year org, which is most of them.
 */
export function fiscalYearOf(date: Date, startMonth: number): FiscalYearLabel {
  const start = normalizeFiscalStartMonth(startMonth);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1; // getUTCMonth is 0-based
  if (start === 1) return year;
  return month >= start ? year + 1 : year;
}

/** First instant of a fiscal year, as UTC. Useful for range queries. */
export function fiscalYearStart(label: FiscalYearLabel, startMonth: number): Date {
  const start = normalizeFiscalStartMonth(startMonth);
  const beginYear = start === 1 ? label : label - 1;
  return new Date(Date.UTC(beginYear, start - 1, 1, 0, 0, 0, 0));
}

/** Exclusive upper bound: the first instant of the NEXT fiscal year. */
export function fiscalYearEnd(label: FiscalYearLabel, startMonth: number): Date {
  return fiscalYearStart(label + 1, startMonth);
}

/**
 * Human label. A calendar-year org sees "2026"; anyone else sees "FY2026", so
 * the distinction is visible on screen rather than assumed.
 */
export function formatFiscalYear(label: FiscalYearLabel, startMonth: number): string {
  return normalizeFiscalStartMonth(startMonth) === 1 ? String(label) : `FY${label}`;
}

/** Parse a gift date defensively. Returns null for missing or unparseable input. */
export function parseGiftDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Which exclusive bucket a donor's LAST gift puts them in.
 *
 * Last gift alone is sufficient, which is why this is cheap: if the most recent
 * gift landed in the prior fiscal year then by definition nothing landed in the
 * current one, and any earlier giving does not change the answer.
 *
 * A gift dated into a FUTURE fiscal year (a post-dated pledge payment) counts as
 * current. It would otherwise read as lapsed, which is the opposite of the truth.
 */
export function classifyGivingRecency(
  lastGift: string | Date | null | undefined,
  now: Date,
  startMonth: number,
): GivingRecency {
  const gift = parseGiftDate(lastGift);
  if (!gift) return 'never';
  const currentFy = fiscalYearOf(now, startMonth);
  const giftFy = fiscalYearOf(gift, startMonth);
  if (giftFy >= currentFy) return 'current';
  if (giftFy === currentFy - 1) return 'lapsed_last_year';
  return 'lapsed_earlier';
}

/**
 * Selection predicate. `sybunt` re-unions the two lapsed buckets; see the header
 * for why that is not the same shape as the classifier.
 */
export function matchesGivingRecency(bucket: GivingRecency, filter: GivingRecencyFilter): boolean {
  if (!filter) return true;
  if (filter === 'current') return bucket === 'current';
  if (filter === 'lybunt') return bucket === 'lapsed_last_year';
  // sybunt: gave in SOME prior year, not this one. LYBUNT donors qualify.
  return bucket === 'lapsed_last_year' || bucket === 'lapsed_earlier';
}
