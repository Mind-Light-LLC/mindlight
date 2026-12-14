/**
 * Deadline semantics for the Portfolio.
 *
 * Why this exists: an application row carries two different dates and they mean
 * different things. `nonprofit_grant_applications.reminder_date` is a date the
 * org set for itself. `grant_opportunities.deadline` is the funder's submission
 * window. The cards fell back from the first to the second and then painted any
 * past date in the urgent red as "N days overdue" - so three All Peoples rows
 * that were only ever SAVED (status 'saved', no draft, zero sections, nobody
 * started) read as 96 to 126 days overdue. Nothing was late. The funder's window
 * simply closed while the opportunity sat in Researching.
 *
 * The rule this module encodes: you can only be late on work you started. A
 * passed date on an application nobody began is a CLOSED WINDOW, stated plainly
 * and styled quietly. A passed date on an application in Write or Green light is
 * genuinely LATE and keeps the red. A passed date on something already submitted
 * or decided is history, not an alarm.
 *
 * `late` is the only signal a caller should colour urgently. `overdue` is kept
 * as the literal fact that the date is behind us, because the Timeline board
 * still needs to order lanes on it.
 *
 * The four-value stat-strip rollup that used to live here was removed on
 * 2026-07-30 with `PortfolioStatStrip`: the Timeline board states the same facts
 * positionally, on the axis, instead of as a summary line above the work.
 */

import { deadlineCountdown, type DeadlineCountdown } from './statusModel';
import { trailStageIndex, type TrailStageInput } from './trailStage';

/** Which date the countdown came from. */
export type DeadlineSource = 'own' | 'opportunity' | 'none';

export interface ResolvedDeadline extends DeadlineCountdown {
  source: DeadlineSource;
  /** The funder's window closed on work the org never started, or already finished. */
  windowClosed: boolean;
  /** The org is late on work it actually started and has not concluded. The only red. */
  late: boolean;
}

/** The subset of an application row deadline resolution reads. */
export interface DeadlineInput extends TrailStageInput {
  reminder_date?: string | null;
  grant_opportunity?: { deadline?: string | null } | null;
}

export const NO_DEADLINE: ResolvedDeadline = {
  none: true,
  days: null,
  overdue: false,
  label: 'No deadline',
  source: 'none',
  windowClosed: false,
  late: false,
};

function trimmed(value: string | null | undefined): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/**
 * Resolve the one date that should appear on an application, and say honestly
 * what a passed date means for THIS application. `now` is injectable so the
 * tests stay deterministic.
 */
export function resolveApplicationDeadline(
  application: DeadlineInput,
  now: Date = new Date(),
): ResolvedDeadline {
  const own = trimmed(application.reminder_date);
  const opportunity = trimmed(application.grant_opportunity?.deadline);
  const chosen = own ?? opportunity;
  const source: DeadlineSource = own ? 'own' : opportunity ? 'opportunity' : 'none';

  if (chosen === null) return NO_DEADLINE;

  const countdown = deadlineCountdown(chosen, now);
  if (countdown.none || !countdown.overdue) {
    return { ...countdown, source, windowClosed: false, late: false };
  }

  const stage = trailStageIndex(application);
  const started = stage >= 1;
  const concluded = stage === 4;
  const late = started && !concluded;
  if (late) return { ...countdown, source, windowClosed: false, late: true };

  const days = Math.abs(countdown.days ?? 0);
  return {
    ...countdown,
    label: `Closed ${days} day${days === 1 ? '' : 's'} ago`,
    source,
    windowClosed: true,
    late: false,
  };
}
