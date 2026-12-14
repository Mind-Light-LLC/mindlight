/**
 * Event-triggered task runs: which Trail events start which widget tasks and
 * parameterized monitors (Edge / Deno runtime). Phil always-on program, track A1.
 *
 * Every Trail event lands in `audit.outbox_events` with a per-org clock read via
 * `public.trail_since_clock` (20260911191251). The watcher is a self-renewing
 * `task_event_watch` job per org on `phil_jobs`: it carries its cursor, reads
 * events since, enqueues matching task and monitor runs, and chains the next tick.
 *
 * Refusals first: `PHIL_TASK_EVENTS` on (default off), org `widgets` flag on,
 * event younger than STALE_EVENT_MS, and a live install or active `phil_monitor`
 * listening. Widget events inside COALESCE_WINDOW_MS share one run (`grown` on
 * later ticks). Pure apart from store enqueue helpers. No `any`, no em dashes.
 */

import { buildMonitorRunPayload } from '../monitors/coalesce.ts';
import type { MonitorEventEnvelope, PlannedMonitorRun } from '../monitors/types.ts';
import { parseWidgetDescriptorV1, type WidgetTriggerEvent } from '../widgets/descriptorV1.ts';
import type { EffectiveRunLevelDecision } from './autoCeiling.ts';
import { floorToMinute } from './cron.ts';
import { actingUserOf } from './schedule.ts';
import {
  type EnqueueResult,
  type InstallRow,
  type ScheduledInstall,
  TASK_EVENT_WATCH_KIND,
  TASK_RUN_KIND,
  type TaskEventSource,
  type TaskRunStore,
  type TrailEvent,
} from './types.ts';

export const PHIL_TASK_EVENTS_FLAG = 'PHIL_TASK_EVENTS' as const;

/** How often an org's watcher looks, aligned to even minutes so chains collapse. */
export const WATCH_INTERVAL_MS = 2 * 60_000;
/**
 * Events inside one window for one install share a run. One watcher interval,
 * so a window closes on the tick that reads it and the run is due at once.
 */
export const COALESCE_WINDOW_MS = WATCH_INTERVAL_MS;
/** An event older than this when the watcher reads it starts nothing. */
export const STALE_EVENT_MS = 24 * 60 * 60_000;
/** Trail rows read per tick. A full page chains the next tick at once. */
export const WATCH_PAGE = 200;

const ACTIVE_SEAT = new Set(['active', 'approved']);

/**
 * Triggers a Trail event or the daily date scan can fire. The rest of
 * WIDGET_TRIGGER_EVENTS have no source yet. Exported because the chain reviver
 * (task_chains_ensure, SQL) keeps its own copy of this list to decide whether
 * an org has a listener; a Deno test pins the two equal.
 */
export const SOURCED_TRIGGERS: readonly WidgetTriggerEvent[] = [
  'gift.received',
  'team.member_joined',
  'event.rsvp_received',
  'fund.restriction_expiring',
  'grant.deadline_approaching',
  'grant.report_due',
  'event.ended',
];
const SOURCED: ReadonlySet<string> = new Set<string>(SOURCED_TRIGGERS);

/** Trail event types that carry the trigger's own name. */
const PASSTHROUGH: ReadonlySet<string> = new Set([
  'fund.restriction_expiring',
  'grant.deadline_approaching',
  'grant.report_due',
  'event.ended',
]);

export function isTaskEventsEnabled(
  env: (key: string) => string | undefined = (k) => Deno.env.get(k),
): boolean {
  const raw = env(PHIL_TASK_EVENTS_FLAG)?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'on';
}

function str(payload: Record<string, unknown>, key: string): string | null {
  const v = payload[key];
  return typeof v === 'string' && v.length > 0 ? v : null;
}

/** The widget trigger a Trail event fires, or null when it fires none. */
export function triggerFor(event: TrailEvent): WidgetTriggerEvent | null {
  const p = event.payload;
  switch (event.eventType) {
    case 'donation.created':
      return str(p, 'status') === 'completed' && p.live_arrival === true ? 'gift.received' : null;
    case 'team.member_joined':
      return ACTIVE_SEAT.has(str(p, 'status') ?? '') ? 'team.member_joined' : null;
    case 'event_rsvp.created':
      return 'event.rsvp_received';
    default:
      return PASSTHROUGH.has(event.eventType) ? (event.eventType as WidgetTriggerEvent) : null;
  }
}

/** The trigger an install listens for: its descriptor first, then the template row. */
export function installEventOf(entry: ScheduledInstall): WidgetTriggerEvent | null {
  if (entry.templateKind !== 'task') return null;
  const parsed = entry.descriptor ? parseWidgetDescriptorV1(entry.descriptor).descriptor : null;
  if (parsed?.kind === 'task') {
    return 'event' in parsed.trigger && SOURCED.has(parsed.trigger.event)
      ? parsed.trigger.event
      : null;
  }
  if (entry.templateSchedule !== 'on_event') return null;
  const raw = entry.templateScheduleEvent ?? null;
  return raw && SOURCED.has(raw) ? (raw as WidgetTriggerEvent) : null;
}

/** The end of the coalescing window an instant falls in. */
export function windowEnd(at: Date): Date {
  const t = at.getTime();
  return new Date(Math.floor(t / COALESCE_WINDOW_MS) * COALESCE_WINDOW_MS + COALESCE_WINDOW_MS);
}

export function eventRunKey(installId: string, trigger: string, end: Date): string {
  return `${installId}:event:${trigger}:${end.toISOString()}`;
}

/** The next even-minute boundary strictly after `now`. */
export function nextWatchAt(now: Date): Date {
  const t = floorToMinute(now).getTime();
  return new Date(Math.floor(t / WATCH_INTERVAL_MS) * WATCH_INTERVAL_MS + WATCH_INTERVAL_MS);
}

export interface PlannedEventRun {
  install: InstallRow;
  actingUserId: string;
  trigger: WidgetTriggerEvent;
  windowEnd: Date;
  first: TrailEvent;
  /** The highest clock folded into this run, so a later tick never counts it twice. */
  lastClock: number;
  count: number;
}

export interface EventPlan {
  runs: PlannedEventRun[];
  /** Matched events too old to start anything. */
  stale: number;
  /** Events no live install listens for. */
  unmatched: number;
}

/** Which runs a page of Trail events starts. Pure. */
export function planEventRuns(
  installs: readonly ScheduledInstall[],
  events: readonly TrailEvent[],
  now: Date,
): EventPlan {
  const listeners = new Map<WidgetTriggerEvent, { install: InstallRow; actor: string }[]>();
  for (const entry of installs) {
    const trigger = installEventOf(entry);
    const actor = actingUserOf(entry.install);
    if (!trigger || !actor) continue;
    const list = listeners.get(trigger) ?? [];
    list.push({ install: entry.install, actor });
    listeners.set(trigger, list);
  }
  const byKey = new Map<string, PlannedEventRun>();
  let stale = 0;
  let unmatched = 0;
  for (const event of events) {
    const trigger = triggerFor(event);
    const targets = trigger ? listeners.get(trigger) : undefined;
    if (!trigger || !targets) {
      unmatched += 1;
      continue;
    }
    const at = new Date(event.occurredAt);
    if (Number.isNaN(at.getTime()) || now.getTime() - at.getTime() > STALE_EVENT_MS) {
      stale += 1;
      continue;
    }
    const end = windowEnd(at);
    for (const { install, actor } of targets) {
      const key = eventRunKey(install.id, trigger, end);
      const existing = byKey.get(key);
      if (existing) {
        existing.count += 1;
        existing.lastClock = Math.max(existing.lastClock, event.clock);
      } else {
        byKey.set(key, {
          install,
          actingUserId: actor,
          trigger,
          windowEnd: end,
          first: event,
          lastClock: event.clock,
          count: 1,
        });
      }
    }
  }
  return { runs: [...byKey.values()], stale, unmatched };
}

export function enqueueEventRun(store: TaskRunStore, run: PlannedEventRun): Promise<EnqueueResult> {
  return store.enqueue({
    nonprofitId: run.install.nonprofit_id,
    userId: run.actingUserId,
    kind: TASK_RUN_KIND,
    payload: {
      installId: run.install.id,
      scheduledFor: run.windowEnd.toISOString(),
      trigger: {
        event: run.trigger,
        clock: run.first.clock,
        eventType: run.first.eventType,
        aggregateType: run.first.aggregateType,
        aggregateId: run.first.aggregateId,
        occurredAt: run.first.occurredAt,
        count: run.count,
        lastClock: run.lastClock,
      },
    },
    idempotencyKey: eventRunKey(run.install.id, run.trigger, run.windowEnd),
    runAfter: run.windowEnd,
  });
}

/**
 * Queue an event run, or fold this tick's events into the run an earlier tick
 * queued for the same install, trigger and window. Before RV3 the second case
 * returned `duplicate` and the run's `trigger.count` stayed at the first
 * tick's count. `grown` is reported separately from `queued`.
 */
export async function enqueueOrGrowEventRun(
  store: TaskRunStore & TaskEventSource,
  run: PlannedEventRun,
): Promise<EnqueueResult | { status: 'grown' | 'already_counted' }> {
  const queued = await enqueueEventRun(store, run);
  if (queued.status !== 'duplicate') return queued;
  const grew = await store.growEventRun(
    run.install.nonprofit_id,
    eventRunKey(run.install.id, run.trigger, run.windowEnd),
    { firstClock: run.first.clock, lastClock: run.lastClock, count: run.count },
  );
  return grew === 'grown'
    ? { status: 'grown' }
    : grew === 'already_counted'
      ? { status: 'already_counted' }
      : queued;
}

/** Normalizes one Trail row into a `MonitorEventEnvelope` for `phil_monitors`. */
export function trailEventToMonitorEvent(event: TrailEvent): MonitorEventEnvelope {
  return {
    id: event.id,
    kind: 'trail',
    clock: event.clock,
    occurredAt: event.occurredAt,
    eventType: event.eventType,
    aggregateType: event.aggregateType,
    aggregateId: event.aggregateId,
    payload: event.payload,
  };
}

export function enqueueMonitorRun(
  store: TaskRunStore,
  run: PlannedMonitorRun,
  ceiling?: EffectiveRunLevelDecision,
): Promise<EnqueueResult> {
  return store.enqueue({
    nonprofitId: run.monitor.nonprofitId,
    userId: run.monitor.createdBy,
    kind: TASK_RUN_KIND,
    payload: buildMonitorRunPayload(run, ceiling),
    idempotencyKey: run.idempotencyKey,
    runAfter: run.runAfter,
  });
}

export async function enqueueOrGrowMonitorRun(
  store: TaskRunStore & TaskEventSource,
  run: PlannedMonitorRun,
  ceiling?: EffectiveRunLevelDecision,
): Promise<EnqueueResult | { status: 'grown' | 'already_counted' }> {
  const queued = await enqueueMonitorRun(store, run, ceiling);
  if (
    queued.status !== 'duplicate' ||
    run.monitor.coalesceWindowSeconds === 0 ||
    run.first.clock === undefined ||
    run.lastClock === undefined
  ) {
    return queued;
  }
  const grew = await store.growEventRun(run.monitor.nonprofitId, run.idempotencyKey, {
    firstClock: run.first.clock,
    lastClock: run.lastClock,
    count: run.count,
  });
  return grew === 'grown'
    ? { status: 'grown' }
    : grew === 'already_counted'
      ? { status: 'already_counted' }
      : queued;
}

export function enqueueWatchTick(
  store: TaskRunStore,
  nonprofitId: string,
  userId: string,
  fireAt: Date,
  afterClock: number,
  scanDay?: string,
): Promise<EnqueueResult> {
  const iso = floorToMinute(fireAt).toISOString();
  return store.enqueue({
    nonprofitId,
    userId,
    kind: TASK_EVENT_WATCH_KIND,
    payload: { fireAt: iso, afterClock, ...(scanDay ? { scanDay } : {}) },
    idempotencyKey: `watch:${iso}`,
    runAfter: new Date(iso),
  });
}

/** What a seed did, and why when it did nothing. */
export interface WatchSeed {
  status: 'queued' | 'duplicate' | 'skipped' | 'failed';
  reason?: string;
  afterClock?: number;
}

/**
 * Start (or restart) an org's event watcher. A restart resumes from the cursor
 * the last watcher reached (`lastWatchCursor`), so the events between a chain's
 * death and its restart are still read; `planEventRuns` drops any older than
 * STALE_EVENT_MS, so a chain dead for a week does not replay the week. An org
 * that never had a watcher starts at its current clock (0 when it never
 * ticked), so installing a task never fires on history. Skipped when the flag
 * is off, or when a watcher tick is already queued or running (a second chain
 * at another cursor could win the next minute and skip events between the
 * two). A failed read throws; `trySeedEventWatch` turns it into a logged
 * failure with its reason.
 */
export async function seedEventWatch(
  store: TaskRunStore & TaskEventSource,
  nonprofitId: string,
  userId: string,
  now: Date,
  enabled: boolean = isTaskEventsEnabled(),
): Promise<WatchSeed> {
  if (!enabled) return { status: 'skipped', reason: 'events_off' };
  if (await store.watchPending(nonprofitId))
    return { status: 'skipped', reason: 'already_watching' };
  const resumed = await store.lastWatchCursor(nonprofitId);
  const afterClock = resumed ?? (await store.currentClock(nonprofitId));
  const out = await enqueueWatchTick(store, nonprofitId, userId, nextWatchAt(now), afterClock);
  if (out.status === 'failed') return { status: 'failed', reason: out.reason, afterClock };
  return { status: out.status, afterClock };
}

/** True when a store can also read the Trail, so the watcher can be seeded from it. */
export function hasEventSource(
  store: TaskRunStore & Partial<TaskEventSource>,
): store is TaskRunStore & TaskEventSource {
  return (
    typeof store.currentClock === 'function' &&
    typeof store.readTrail === 'function' &&
    typeof store.watchPending === 'function' &&
    typeof store.lastWatchCursor === 'function' &&
    typeof store.growEventRun === 'function'
  );
}

/** Seed the watcher when the store can. Never throws: a failure is logged with its reason. */
export async function trySeedEventWatch(
  store: TaskRunStore & Partial<TaskEventSource>,
  nonprofitId: string,
  userId: string,
  now: Date,
  enabled: boolean = isTaskEventsEnabled(),
): Promise<WatchSeed> {
  if (!hasEventSource(store)) return { status: 'skipped', reason: 'no_event_source' };
  let seed: WatchSeed;
  try {
    seed = await seedEventWatch(store, nonprofitId, userId, now, enabled);
  } catch (err) {
    seed = { status: 'failed', reason: err instanceof Error ? err.message : String(err) };
  }
  if (seed.status === 'failed') {
    console.error('[task-events] watcher not seeded', { nonprofitId, reason: seed.reason });
  }
  return seed;
}
