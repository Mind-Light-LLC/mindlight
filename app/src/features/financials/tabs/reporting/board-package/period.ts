import { utcDateOnly } from '@lib/orgLocalDate';

/**
 * Reporting months for the board package. A board package covers one whole
 * month, so the choices are the last completed months, newest first; the
 * default is the most recent one. Dates are calendar days (YYYY-MM-DD) in
 * UTC, the same bounds the report scope records.
 */
export interface ReportingMonth {
  /** YYYY-MM, the select value. */
  key: string;
  label: string;
  periodStart: string;
  periodEnd: string;
}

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
  return utcDateOnly(date);
}

export function reportingMonth(year: number, monthIndex: number): ReportingMonth {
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
export function completedMonths(asOf: Date = new Date(), count = 6): ReportingMonth[] {
  const months: ReportingMonth[] = [];
  let year = asOf.getUTCFullYear();
  let month = asOf.getUTCMonth() - 1;
  for (let i = 0; i < count; i += 1) {
    if (month < 0) {
      month += 12;
      year -= 1;
    }
    months.push(reportingMonth(year, month));
    month -= 1;
  }
  return months;
}

/** Inclusive ISO bounds for the pack builder, which compares instants. */
export function periodInstants(month: ReportingMonth): { start: string; end: string } {
  return { start: `${month.periodStart}T00:00:00.000Z`, end: `${month.periodEnd}T23:59:59.999Z` };
}
