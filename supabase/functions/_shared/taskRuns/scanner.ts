/**
 * Time-based task triggers: dates coming up, read once a day (Edge / Deno).
 * Phil always-on program, track A2 (2026-10-12).
 *
 * Four widget triggers have no Trail event, because nothing HAPPENS when a
 * deadline gets close; time just passes. So the event watcher (events.ts)
 * scans for them once per UTC day per org, on its first tick of the day:
 *
 *   fund.restriction_expiring   an active restricted fund with money left,
 *                               expiring within FUND_WINDOW_DAYS
 *   grant.deadline_approaching  a grant whose deadline is within
 *                               GRANT_WINDOW_DAYS and is not decided, or an
 *                               application step (milestone) still pending and
 *                               due within MILESTONE_WINDOW_DAYS
 *   grant.report_due            a grant reporting requirement due within
 *                               REPORT_WINDOW_DAYS
 *   event.ended                 an event that ended in the last day
 *
 * One run per install per trigger per day (key `install:scan:trigger:day`),
 * however many records matched, carrying the soonest one and the count, so a
 * busy grant season is one morning run, not twenty. These windows are facts
 * about nonprofit work (how much warning a funder deadline needs), not about
 * the model.
 *
 * Pure: the store reads the rows (store.ts `scanDue`). No `any`, no em dashes.
 */

import { planMonitorRuns } from '../monitors/coalesce.ts';
import type { MonitorEventEnvelope, PhilMonitorRow, PlannedMonitorRun } from '../monitors/types.ts';
import { installEventOf } from './events.ts';
import { actingUserOf } from './schedule.ts';
import {
  type DueItem,
  type EnqueueResult,
  type InstallRow,
  type MonitorDueItem,
  type ScanTrigger,
  type ScheduledInstall,
  TASK_RUN_KIND,
  type TaskRunStore,
} from './types.ts';

export type { DueItem, MonitorDueItem, ScanTrigger };

export const FUND_WINDOW_DAYS = 30;
export const GRANT_WINDOW_DAYS = 14;
export const MILESTONE_WINDOW_DAYS = 7;
export const REPORT_WINDOW_DAYS = 14;
export const ENDED_WINDOW_DAYS = 1;

const DAY_MS = 24 * 60 * 60_000;

const SCAN_TRIGGERS: ReadonlySet<string> = new Set<ScanTrigger>([
  'fund.restriction_expiring',
  'grant.deadline_approaching',
  'grant.report_due',
  'event.ended',
]);

/** The UTC day a scan belongs to, YYYY-MM-DD. */
export function scanDay(at: Date): string {
  return at.toISOString().slice(0, 10);
}

export function scanRunKey(installId: string, trigger: string, day: string): string {
  return `${installId}:scan:${trigger}:${day}`;
}

function defaultWindowDays(trigger: ScanTrigger): number {
  switch (trigger) {
    case 'fund.restriction_expiring':
      return FUND_WINDOW_DAYS;
    case 'grant.deadline_approaching':
      return GRANT_WINDOW_DAYS;
    case 'grant.report_due':
      return REPORT_WINDOW_DAYS;
    case 'event.ended':
      return ENDED_WINDOW_DAYS;
  }
}

/** True when the item's date falls inside its window at `now`. Ended looks back; the rest look ahead. */
export function inWindow(item: DueItem, now: Date): boolean {
  const at = Date.parse(item.dueAt);
  if (Number.isNaN(at)) return false;
  const span = (item.windowDays ?? defaultWindowDays(item.trigger)) * DAY_MS;
  const t = now.getTime();
  return item.trigger === 'event.ended' ? at >= t - span && at <= t : at >= t && at <= t + span;
}

/**
 * Due dates out of a grant's `reporting_requirements` (an array of
 * `{ kind, due, cadence }`, 20260705010036). Anything that is not a parseable
 * date is skipped.
 */
export function reportDueDates(requirements: unknown): string[] {
  if (!Array.isArray(requirements)) return [];
  const out: string[] = [];
  for (const entry of requirements) {
    if (!entry || typeof entry !== 'object') continue;
    const due = (entry as { due?: unknown }).due;
    if (typeof due === 'string' && !Number.isNaN(Date.parse(due))) out.push(due);
  }
  return out;
}

export interface PlannedScanRun {
  install: InstallRow;
  actingUserId: string;
  trigger: ScanTrigger;
  day: string;
  soonest: DueItem;
  count: number;
}

/** Which runs today's due items start, one per install per trigger. Pure. */
export function planScanRuns(
  installs: readonly ScheduledInstall[],
  items: readonly DueItem[],
  now: Date,
): PlannedScanRun[] {
  const day = scanDay(now);
  const byTrigger = new Map<ScanTrigger, DueItem[]>();
  for (const item of items) {
    if (!inWindow(item, now)) continue;
    const list = byTrigger.get(item.trigger) ?? [];
    list.push(item);
    byTrigger.set(item.trigger, list);
  }
  const runs: PlannedScanRun[] = [];
  for (const entry of installs) {
    const listens = installEventOf(entry);
    const actor = actingUserOf(entry.install);
    if (!listens || !actor || !SCAN_TRIGGERS.has(listens)) continue;
    const trigger = listens as ScanTrigger;
    const due = byTrigger.get(trigger);
    if (!due || due.length === 0) continue;
    const soonest = [...due].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))[0];
    runs.push({
      install: entry.install,
      actingUserId: actor,
      trigger,
      day,
      soonest,
      count: due.length,
    });
  }
  return runs;
}

/** True when any listening install wants a scan trigger, so a scan is worth its reads. */
export function anyScanListener(installs: readonly ScheduledInstall[]): boolean {
  return installs.some((entry) => {
    const listens = installEventOf(entry);
    return listens !== null && SCAN_TRIGGERS.has(listens);
  });
}

/** True when any active `phil_monitor` watches a date-scan stream (`case_verification`, `schedule`). */
export function anyMonitorScanListener(monitors: readonly PhilMonitorRow[]): boolean {
  return monitors.some(
    (m) => m.sourceStream === 'case_verification' || m.sourceStream === 'schedule',
  );
}

/** Converts a `DueItem` or `MonitorDueItem` into a `MonitorEventEnvelope` for date evaluation. */
export function dueItemToMonitorEvent(
  item: DueItem | MonitorDueItem,
  now: Date,
): MonitorEventEnvelope {
  const day = scanDay(now);
  if ('trigger' in item) {
    const sourceStream =
      item.aggregateType === 'case_verification' ? 'case_verification' : 'schedule';
    return {
      id: `scan:${item.trigger}:${item.aggregateType}:${item.aggregateId}:${day}`,
      kind: 'scan',
      sourceStream,
      occurredAt: now.toISOString(),
      dueAt: item.dueAt,
      eventType: item.trigger,
      aggregateType: item.aggregateType,
      aggregateId: item.aggregateId,
      payload: {
        ...(item.payload ?? {}),
        trigger: item.trigger,
        due_at: item.dueAt,
      },
    };
  }
  const sourceStream =
    item.sourceStream ??
    (item.aggregateType === 'case_verification' ? 'case_verification' : 'schedule');
  const eventType = item.eventType ?? `${item.aggregateType}.due`;
  return {
    id: item.id ?? `scan:${sourceStream}:${item.aggregateType}:${item.aggregateId}:${day}`,
    kind: 'scan',
    sourceStream,
    occurredAt: now.toISOString(),
    dueAt: item.dueAt,
    eventType,
    aggregateType: item.aggregateType,
    aggregateId: item.aggregateId,
    payload: {
      ...(item.payload ?? {}),
      due_at: item.dueAt,
      expires_at: item.payload?.expires_at ?? item.dueAt,
    },
  };
}

/** Evaluates date-scan `DueItem` / `MonitorDueItem` records against active scan monitors. Pure. */
export function planMonitorScanRuns(
  monitors: readonly PhilMonitorRow[],
  items: readonly (DueItem | MonitorDueItem)[],
  now: Date,
): PlannedMonitorRun[] {
  const scanMonitors = monitors.filter(
    (m) => m.sourceStream === 'case_verification' || m.sourceStream === 'schedule',
  );
  if (scanMonitors.length === 0 || items.length === 0) return [];
  const envelopes = items.map((item) => dueItemToMonitorEvent(item, now));
  return planMonitorRuns(scanMonitors, envelopes, now).runs;
}

export function enqueueScanRun(
  store: TaskRunStore,
  run: PlannedScanRun,
  now: Date,
): Promise<EnqueueResult> {
  return store.enqueue({
    nonprofitId: run.install.nonprofit_id,
    userId: run.actingUserId,
    kind: TASK_RUN_KIND,
    payload: {
      installId: run.install.id,
      scheduledFor: new Date(Math.floor(now.getTime() / 60_000) * 60_000).toISOString(),
      trigger: {
        event: run.trigger,
        aggregateType: run.soonest.aggregateType,
        aggregateId: run.soonest.aggregateId,
        dueAt: run.soonest.dueAt,
        count: run.count,
      },
    },
    idempotencyKey: scanRunKey(run.install.id, run.trigger, run.day),
    runAfter: now,
  });
}
