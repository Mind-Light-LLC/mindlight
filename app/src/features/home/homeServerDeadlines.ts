import type { DeadlineItem } from '@lib/needsYou';

/**
 * Pure mappers for the two server-sourced inbox deadline kinds that cannot come
 * from the Trail graph (the graph only carries grant / money-in / program nodes):
 * member tasks assigned to the viewer that have a due date, and the org's upcoming
 * events. The impure, viewer-scoped fetches live in `useHomeInboxSources`; these
 * mappers stay pure and deterministic so they unit-test with an injected clock.
 *
 * "Upcoming" matches `deriveHomeDeadlines`: a due date on or after the start of
 * today (an item due later today still counts; past-due rows are not nagged here).
 * Rows with no usable date are skipped. Closed member tasks are dropped. Results
 * are sorted soonest-due first. Nothing here reads tier, payment, or partnership.
 */

/** Open statuses a member task can carry; closed states are filtered out. */
const OPEN_MEMBER_TASK_STATUSES = new Set(['open', 'in_progress']);

/** Minimal member-task row the inbox needs (subset of `NonprofitMemberTaskRow`). */
export interface MemberTaskDeadlineRow {
  id: string;
  title: string | null;
  status: string | null;
  due_date: string | null;
}

/** Minimal event row the inbox needs (subset of `nonprofit_events`). */
export interface EventDeadlineRow {
  id: string;
  title: string | null;
  event_date: string | null;
  status?: string | null;
}

export interface ServerDeadlineOptions {
  /** Injected clock for deterministic tests; defaults to now. */
  now?: Date;
}

/** Start-of-today epoch ms, so an item due later today still counts. */
function startOfTodayMs(now?: Date): number {
  const nowMs = (now ?? new Date()).getTime();
  return nowMs - (nowMs % 86_400_000);
}

/** Parse an ISO-ish date to epoch ms, or null when unusable. */
function toEpoch(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/** Soonest-due-first comparator over `DeadlineItem.dueAt` (missing dates sort last). */
function byDueAtAscending(a: DeadlineItem, b: DeadlineItem): number {
  const aMs = toEpoch(a.dueAt) ?? Number.MAX_SAFE_INTEGER;
  const bMs = toEpoch(b.dueAt) ?? Number.MAX_SAFE_INTEGER;
  return aMs - bMs || a.id.localeCompare(b.id);
}

/**
 * Member tasks assigned to the viewer with a due date today-or-later, open only,
 * soonest first. The task surface is managed under the Home conversation, so the
 * deadline carries no deep link (`targetTab: null`).
 */
export function deriveMemberTaskDeadlines(
  rows: MemberTaskDeadlineRow[],
  options: ServerDeadlineOptions = {},
): DeadlineItem[] {
  const cutoff = startOfTodayMs(options.now);
  const items: DeadlineItem[] = [];
  for (const row of rows) {
    if (!row.status || !OPEN_MEMBER_TASK_STATUSES.has(row.status)) continue;
    const dueMs = toEpoch(row.due_date);
    if (dueMs === null || dueMs < cutoff) continue;
    items.push({
      id: `member_task:${row.id}`,
      title: row.title?.trim() || 'Assigned task',
      dueAt: row.due_date,
      targetTab: null,
    });
  }
  return items.sort(byDueAtAscending);
}

/**
 * Upcoming events for the org (event_date today-or-later), soonest first. A
 * deadline deep-links to the events surface (`targetTab: 'events'`).
 */
export function deriveEventDeadlines(
  rows: EventDeadlineRow[],
  options: ServerDeadlineOptions = {},
): DeadlineItem[] {
  const cutoff = startOfTodayMs(options.now);
  const items: DeadlineItem[] = [];
  for (const row of rows) {
    if (row.status === 'cancelled') continue;
    const dueMs = toEpoch(row.event_date);
    if (dueMs === null || dueMs < cutoff) continue;
    items.push({
      id: `event:${row.id}`,
      title: row.title?.trim() || 'Upcoming event',
      dueAt: row.event_date,
      targetTab: 'events',
    });
  }
  return items.sort(byDueAtAscending);
}
