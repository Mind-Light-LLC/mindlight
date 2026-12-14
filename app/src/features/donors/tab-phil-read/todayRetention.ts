/**
 * Today's retention signal, defined the way Reports defines retention.
 *
 * WHY THIS FILE EXISTS. Today used to compute its own retention as
 * `(donors - lapsedCount) / donors`, where `lapsedCount` counted donors whose
 * affinity `riskLevel` was 'lapsed'. That is not retention by any vendor's
 * definition, and it disagreed with the Reports tab sitting two clicks away,
 * which computes the real year-over-year figure. It also produced the specific
 * contradiction this cell exists to remove: on an org with contacts but no
 * imported giving history, every contact scored 'lapsed' (see the header note
 * in `@lib/algorithms/affinityScoring`), so the card printed "0% retention"
 * directly beneath a headline reading "Your donor base is current."
 *
 * Retention is now ONE definition in this repo, `buildRetention`, and Today is
 * a reader of it rather than a second implementation.
 *
 * THE PARTIAL YEAR IS EXCLUDED, deliberately. A year still in progress has a
 * retention rate that can only rise, so it is a floor, not a measurement. The
 * Reports table can render it as a floor because it has the room to label it;
 * a one-word signal on Today does not, and a floor read as a fact is how a
 * fundraiser walks into a board meeting with a number that is wrong by
 * construction. When there is no completed transition to report, this returns
 * null and the caller drops the signal rather than printing a zero.
 */

import { aggregateDonorGiving } from '../donor-reports';
import { buildRetention } from '../donor-reports';

export interface TodayRetention {
  /** Share (0..1) of the prior year's donors who gave again. Null when unprovable. */
  rate: number | null;
  /** The year the rate describes, so the caption can name it. */
  year: number | null;
}

const EMPTY: TodayRetention = { rate: null, year: null };

/**
 * @param donations Raw donation rows, the same set the workspace already holds.
 * @param currentYear Passed in, never read from the clock in here, so tests can
 *   pin the calendar. Same contract as `buildRetention`.
 */
export function computeTodayRetention(
  donations: readonly unknown[] | null | undefined,
  currentYear: number,
): TodayRetention {
  const rows = donations ?? [];
  if (rows.length === 0) return EMPTY;

  const { donors } = aggregateDonorGiving(rows);
  if (donors.length === 0) return EMPTY;

  const report = buildRetention(donors, currentYear);
  // `years` is most-recent-first; take the newest COMPLETED transition.
  const completed = report.years.find((y) => y.retentionRate !== null && !y.partialYear);
  if (!completed) return EMPTY;

  return { rate: completed.retentionRate, year: completed.year };
}

/** The signal value, or '' when there is nothing provable (callers drop empties). */
export function formatRetentionSignal(retention: TodayRetention): string {
  if (retention.rate === null) return '';
  return `${Math.round(retention.rate * 100)}%`;
}
