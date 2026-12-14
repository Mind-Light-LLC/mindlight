import type { DonorTaskRow } from '@api';
import { daysBetween, dueLabel, isOverdue } from './donorActivityModel';

/**
 * Follow-up derivations, pure and React-free.
 *
 * Two consumers with two different questions. The donor record asks "what is
 * still open for THIS person"; the Today strip asks "what is due across the
 * whole org, right now". Both answers are derived here so neither component
 * carries date arithmetic.
 *
 * WHAT "DUE" MEANS, stated because the strip's heading says it. A follow-up is
 * due when it is open, carries a deadline, and that deadline has passed or falls
 * within the next week. An open follow-up with no deadline is not due (nothing
 * was promised for a date), and it is not counted in the "+N more" line either,
 * because a count you cannot act on is noise. Every row states its own exact
 * distance ("Overdue by 3 days", "Due today", "Due in 2 days") rather than a
 * vague "soon".
 */

/** How far ahead the Today strip looks. A week is one working horizon. */
export const DUE_WINDOW_DAYS = 7;

/** The Today strip shows at most this many rows before collapsing to "+N more". */
export const TODAY_ROW_LIMIT = 5;

const OPEN_STATUSES = new Set(['open', 'in_progress']);

export interface FollowUpRow {
  id: string;
  donorKey: string;
  /** Donor name as captured when the follow-up was made. */
  donorLabel: string;
  title: string;
  /** Exact deadline wording, e.g. "Overdue by 3 days". */
  due: string;
  overdue: boolean;
}

export interface DueFollowUps {
  rows: FollowUpRow[];
  /** Due follow-ups beyond the row limit. Zero when everything fits. */
  moreCount: number;
  /** Every due follow-up, before the limit. */
  total: number;
}

/** Open means not yet resolved. Mirrors `isOpenMemberTask` in the API layer. */
export function isOpenFollowUp(task: DonorTaskRow): boolean {
  return !task.completed_at && OPEN_STATUSES.has(task.status);
}

/** Sort key: overdue first (most overdue leading), then soonest, undated last. */
function byUrgency(a: DonorTaskRow, b: DonorTaskRow, now: number): number {
  const da = daysBetween(a.due_date, now);
  const db = daysBetween(b.due_date, now);
  if (da == null && db == null) return 0;
  if (da == null) return 1;
  if (db == null) return -1;
  return db - da;
}

/** Open follow-ups for one donor, most urgent first. Undated ones sort last. */
export function donorFollowUps(
  tasks: DonorTaskRow[],
  donorKey: string,
  now: number = Date.now(),
): DonorTaskRow[] {
  if (!donorKey) return [];
  return tasks
    .filter((t) => t.donor_key === donorKey && isOpenFollowUp(t))
    .sort((a, b) => byUrgency(a, b, now));
}

/**
 * The Today strip's rows. Returns an empty `rows` array and a zero `total` when
 * nothing is due, which is the signal the strip uses to render nothing at all
 * rather than an empty box on an already busy surface.
 */
export function buildDueFollowUps(
  tasks: DonorTaskRow[],
  now: number = Date.now(),
  limit: number = TODAY_ROW_LIMIT,
): DueFollowUps {
  const due = tasks
    .filter((t) => {
      if (!isOpenFollowUp(t) || !t.donor_key) return false;
      const days = daysBetween(t.due_date, now);
      return days != null && days >= -DUE_WINDOW_DAYS;
    })
    .sort((a, b) => byUrgency(a, b, now));

  const rows: FollowUpRow[] = due.slice(0, limit).map((t) => ({
    id: t.id,
    donorKey: t.donor_key ?? '',
    donorLabel: (t.donor_label ?? '').trim() || 'Anonymous',
    title: t.title,
    due: dueLabel(t.due_date, now),
    overdue: isOverdue(t.due_date, now),
  }));

  return { rows, moreCount: Math.max(0, due.length - rows.length), total: due.length };
}
