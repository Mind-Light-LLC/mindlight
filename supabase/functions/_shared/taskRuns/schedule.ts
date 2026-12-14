/**
 * Which cron an install runs on, and the two enqueue paths (Edge / Deno runtime).
 *
 * SCHEDULE PRECEDENCE: the install's own `schedule` (a person changed it), then
 * the descriptor's `trigger.schedule`, then the template's coarse schedule word
 * (daily, weekly, monthly) mapped to 8 am. Every cron is read on the acting
 * person's wall clock (scheduleTimezone.ts), so 8 am is 8 am where the team is,
 * across DST. Event triggers and `on_request` have no cron: those installs run
 * only from Run now.
 *
 * NO NEW CRON. The scheduler is itself a `task_schedule` job per org on the
 * existing `phil_jobs` queue: each run enqueues the task runs due at its minute,
 * then enqueues the next `task_schedule` at the org's next due minute (or a
 * day later). The existing `phil-job-worker` pg_cron tick drains both, and fires
 * only when a worker job is due, so an org with nothing scheduled costs nothing.
 * The idempotency key `schedule:<minute>` collapses every seed for the same
 * minute into one chain. `seedSchedule` starts or restarts a chain; Run now
 * calls it, so pressing Run now once is what turns an org's schedule on.
 *
 * No `any`, no em dashes.
 */

import { parseWidgetDescriptorV1 } from '../widgets/descriptorV1.ts';
import { floorToMinute } from './cron.ts';
import {
  type EnqueueResult,
  type InstallRow,
  TASK_RUN_KIND,
  TASK_SCHEDULE_KIND,
  type TaskRunStore,
} from './types.ts';

const TEMPLATE_SCHEDULE_CRON: Readonly<Record<string, string>> = {
  daily: '0 8 * * *',
  weekly: '0 8 * * 1',
  monthly: '0 8 1 * *',
};

export function resolveInstallSchedule(
  installSchedule: string | null,
  descriptor: unknown,
  templateSchedule: string,
): string | null {
  if (installSchedule && installSchedule.trim().length > 0) return installSchedule.trim();
  const parsed = descriptor ? parseWidgetDescriptorV1(descriptor).descriptor : null;
  if (parsed?.kind === 'task' && 'schedule' in parsed.trigger) return parsed.trigger.schedule;
  return TEMPLATE_SCHEDULE_CRON[templateSchedule] ?? null;
}

/** The person a run acts for: whoever added the widget, else whoever installed it. */
export function actingUserOf(install: InstallRow): string | null {
  return install.added_by ?? install.installed_by;
}

export function taskRunKey(installId: string, scheduledFor: string): string {
  return `${installId}:${scheduledFor}`;
}

export function enqueueTaskRun(
  store: TaskRunStore,
  install: InstallRow,
  actingUserId: string,
  scheduledFor: Date,
  requestedBy: string | null,
): Promise<EnqueueResult> {
  const minute = floorToMinute(scheduledFor).toISOString();
  return store.enqueue({
    nonprofitId: install.nonprofit_id,
    userId: actingUserId,
    kind: TASK_RUN_KIND,
    payload: {
      installId: install.id,
      scheduledFor: minute,
      ...(requestedBy ? { requestedBy } : {}),
    },
    idempotencyKey: taskRunKey(install.id, minute),
    runAfter: scheduledFor,
  });
}

export function enqueueScheduleTick(
  store: TaskRunStore,
  nonprofitId: string,
  userId: string,
  fireAt: Date,
): Promise<EnqueueResult> {
  const minute = floorToMinute(fireAt);
  const iso = minute.toISOString();
  return store.enqueue({
    nonprofitId,
    userId,
    kind: TASK_SCHEDULE_KIND,
    payload: { fireAt: iso },
    idempotencyKey: `schedule:${iso}`,
    runAfter: minute,
  });
}

/** Start (or restart) an org's schedule chain at the next minute. */
export function seedSchedule(
  store: TaskRunStore,
  nonprofitId: string,
  userId: string,
  now: Date,
): Promise<EnqueueResult> {
  return enqueueScheduleTick(
    store,
    nonprofitId,
    userId,
    new Date(floorToMinute(now).getTime() + 60_000),
  );
}
