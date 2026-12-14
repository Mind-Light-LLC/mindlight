// Compliance spine — S0 date arithmetic.
//
// All maths is in UTC. A local-time Date would shift the deadline by a day for
// anyone west of Greenwich, which is exactly the class of bug that makes a
// compliance product dangerous rather than merely wrong.

/** ISO `YYYY-MM-DD` from UTC parts. */
function iso(year: number, month1: number, day: number): string {
  const mm = String(month1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

/** Last calendar day of a 1-indexed month, leap years included. */
export function lastDayOfMonth(year: number, month1: number): number {
  // Day 0 of the next month is the last day of this one.
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

/** Parses a BMF ACCT_PD ('01'..'12') into a 1-indexed month, or null. */
export function parseAcctPd(acctPd: string): number | null {
  if (!/^\d{1,2}$/.test(acctPd.trim())) return null;
  const m = Number(acctPd.trim());
  return m >= 1 && m <= 12 ? m : null;
}

export interface FederalReturnDates {
  /** ISO date, last day of the fiscal year. */
  fiscalYearEnd: string;
  /** ISO date, 15th day of the 5th month after the fiscal year ends. */
  statutoryDueDate: string;
  /** ISO date, six months past the statutory deadline. */
  extendedDueDate: string;
}

/**
 * The federal return deadline for a fiscal year ending in `fyEndMonth` of
 * `fyEndYear`: the 15th day of the 5th month after the accounting period ends.
 *
 * December year-end lands on 15 May; a 30 June year-end lands on 15 November.
 *
 * NOT adjusted for weekends or federal holidays. IRC §7503 can push the real
 * deadline to the next business day, so the true deadline is this date or
 * later, never earlier. Showing the statutory date is the safe direction:
 * a user who files early is fine, a user who files late is not.
 */
export function federalReturnDates(fyEndMonth: number, fyEndYear: number): FederalReturnDates {
  const fyEnd = iso(fyEndYear, fyEndMonth, lastDayOfMonth(fyEndYear, fyEndMonth));

  // Fifth month after the period ends. December (12) + 5 = 17 → May of next year.
  const rawMonth = fyEndMonth + 5;
  const dueYear = rawMonth > 12 ? fyEndYear + 1 : fyEndYear;
  const dueMonth = rawMonth > 12 ? rawMonth - 12 : rawMonth;

  // Six-month extension. The day is always the 15th, so no end-of-month clamping.
  const extRaw = dueMonth + 6;
  const extYear = extRaw > 12 ? dueYear + 1 : dueYear;
  const extMonth = extRaw > 12 ? extRaw - 12 : extRaw;

  return {
    fiscalYearEnd: fyEnd,
    statutoryDueDate: iso(dueYear, dueMonth, 15),
    extendedDueDate: iso(extYear, extMonth, 15),
  };
}

/**
 * The next federal return deadline falling on or after `asOf`, for an org whose
 * fiscal year ends in `fyEndMonth`.
 *
 * Candidate fiscal years bracket `asOf` because a December year-end is not due
 * until the following May: on 1 Feb 2027 the next deadline still belongs to the
 * fiscal year that ended 31 Dec 2026.
 */
export function nextFederalReturnDates(fyEndMonth: number, asOf: Date): FederalReturnDates {
  const asOfIso = asOf.toISOString().slice(0, 10);
  const y = asOf.getUTCFullYear();
  for (const fyEndYear of [y - 2, y - 1, y, y + 1]) {
    const dates = federalReturnDates(fyEndMonth, fyEndYear);
    if (dates.statutoryDueDate >= asOfIso) return dates;
  }
  // Unreachable for any real date: y+1's deadline is always in the future.
  return federalReturnDates(fyEndMonth, y + 1);
}
