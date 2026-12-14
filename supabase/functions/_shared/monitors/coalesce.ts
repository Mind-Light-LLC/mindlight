/**
 * Burst coalescing and immediate dispatch planner for `phil_monitors` (Edge / Deno).
 *
 * When `coalesceWindowSeconds === 0`, each matching event dispatches immediately
 * (`runAfter = now`) for time-sensitive watches (e.g. urgent emails from a funder
 * or partner domain). When `coalesceWindowSeconds > 0`, matching bursts inside
 * `[windowStart, windowEnd)` fold into a single `PlannedMonitorRun` keyed by
 * `monitor:<monitorId>:<windowStartIso>`.
 *
 * Pure module. Zero `any`, zero dashes.
 */

import type { EffectiveRunLevelDecision } from '../taskRuns/autoCeiling.ts';
import { evaluateMonitor } from './evaluator.ts';
import {
  isMonitorActiveAt,
  MAX_MONITOR_COALESCE_WINDOW_SECONDS,
  MIN_MONITOR_COALESCE_WINDOW_SECONDS,
} from './schema.ts';
import type { MonitorEventEnvelope, PhilMonitorRow, PlannedMonitorRun } from './types.ts';

export const DEFAULT_MONITOR_STALE_EVENT_MS = 24 * 60 * 60_000;
const MAX_RECORDED_EVENT_IDS = 50;

export interface MonitorWindowBounds {
  readonly windowStart: Date;
  readonly windowEnd: Date;
}

export function monitorWindowBounds(at: Date, coalesceWindowSeconds: number): MonitorWindowBounds {
  const windowMs = coalesceWindowSeconds * 1000;
  const startMs = Math.floor(at.getTime() / windowMs) * windowMs;
  return {
    windowStart: new Date(startMs),
    windowEnd: new Date(startMs + windowMs),
  };
}

export function monitorWindowKey(monitorId: string, windowStart: Date): string {
  return `monitor:${monitorId}:${windowStart.toISOString()}`;
}

export function monitorImmediateKey(monitorId: string, eventId: string): string {
  return `monitor:${monitorId}:immediate:${eventId}`;
}

export interface MonitorRunPlan {
  readonly runs: PlannedMonitorRun[];
  readonly stale: number;
  readonly unmatched: number;
}

export interface PlanMonitorRunsOptions {
  readonly staleMs?: number;
}

interface MutablePlannedRun {
  monitor: PhilMonitorRow;
  idempotencyKey: string;
  windowStart: Date | null;
  windowEnd: Date | null;
  scheduledFor: Date;
  runAfter: Date;
  first: MonitorEventEnvelope;
  lastClock?: number;
  count: number;
  matchedEventIds: string[];
}

function hasValidCoalesceWindow(seconds: number): boolean {
  return (
    typeof seconds === 'number' &&
    Number.isInteger(seconds) &&
    seconds >= MIN_MONITOR_COALESCE_WINDOW_SECONDS &&
    seconds <= MAX_MONITOR_COALESCE_WINDOW_SECONDS
  );
}

/** Plans monitor-triggered `task_run` jobs from a batch of normalized events. Pure. */
export function planMonitorRuns(
  monitors: readonly PhilMonitorRow[],
  events: readonly MonitorEventEnvelope[],
  now: Date,
  options?: PlanMonitorRunsOptions,
): MonitorRunPlan {
  const staleMs = options?.staleMs ?? DEFAULT_MONITOR_STALE_EVENT_MS;
  const liveMonitors = monitors.filter(
    (m) =>
      m.createdBy.trim().length > 0 &&
      hasValidCoalesceWindow(m.coalesceWindowSeconds) &&
      isMonitorActiveAt(m, now),
  );

  const byKey = new Map<string, MutablePlannedRun>();
  let stale = 0;
  let unmatched = 0;

  for (const event of events) {
    const at = new Date(event.occurredAt);
    if (
      Number.isNaN(at.getTime()) ||
      (event.kind === 'trail' && now.getTime() - at.getTime() > staleMs)
    ) {
      stale += 1;
      continue;
    }

    let anyMatched = false;
    for (const monitor of liveMonitors) {
      if (!evaluateMonitor(monitor, event, now)) continue;
      anyMatched = true;

      if (monitor.coalesceWindowSeconds === 0) {
        const key = monitorImmediateKey(monitor.id, event.id);
        if (!byKey.has(key)) {
          byKey.set(key, {
            monitor,
            idempotencyKey: key,
            windowStart: null,
            windowEnd: null,
            scheduledFor: at,
            runAfter: now,
            first: event,
            ...(event.clock !== undefined ? { lastClock: event.clock } : {}),
            count: 1,
            matchedEventIds: [event.id],
          });
        }
        continue;
      }

      const { windowStart, windowEnd } = monitorWindowBounds(at, monitor.coalesceWindowSeconds);
      const key = monitorWindowKey(monitor.id, windowStart);
      const existing = byKey.get(key);
      if (existing) {
        existing.count += 1;
        if (event.clock !== undefined) {
          existing.lastClock =
            existing.lastClock === undefined
              ? event.clock
              : Math.max(existing.lastClock, event.clock);
        }
        if (existing.matchedEventIds.length < MAX_RECORDED_EVENT_IDS) {
          existing.matchedEventIds.push(event.id);
        }
      } else {
        byKey.set(key, {
          monitor,
          idempotencyKey: key,
          windowStart,
          windowEnd,
          scheduledFor: windowEnd,
          runAfter: event.kind === 'scan' ? now : windowEnd,
          first: event,
          ...(event.clock !== undefined ? { lastClock: event.clock } : {}),
          count: 1,
          matchedEventIds: [event.id],
        });
      }
    }

    if (!anyMatched) {
      unmatched += 1;
    }
  }

  return {
    runs: [...byKey.values()],
    stale,
    unmatched,
  };
}

/** Builds the deterministic `task_run` job payload with full monitor provenance. */
export function buildMonitorRunPayload(
  run: PlannedMonitorRun,
  ceiling?: EffectiveRunLevelDecision,
): Record<string, unknown> {
  const m = run.monitor;
  const effectiveLevel =
    ceiling && ceiling.effectiveLevel !== 'blocked_paused' ? ceiling.effectiveLevel : m.level;
  return {
    ...(m.installId ? { installId: m.installId } : {}),
    monitorId: m.id,
    scheduledFor: run.scheduledFor.toISOString(),
    monitor: {
      id: m.id,
      title: m.title,
      sourceStream: m.sourceStream,
      requestedLevel: m.level,
      effectiveLevel,
      ...(ceiling?.downgradeReason ? { downgradeReason: ceiling.downgradeReason } : {}),
      coalesceWindowSeconds: m.coalesceWindowSeconds,
      expiresAt: m.expiresAt,
      instructions: m.instructions,
      ...(m.allowedActions ? { allowedActions: [...m.allowedActions] } : {}),
    },
    trigger: {
      kind: 'monitor',
      monitorId: m.id,
      sourceStream: m.sourceStream,
      event: m.sourceStream,
      eventType: run.first.eventType,
      aggregateType: run.first.aggregateType,
      aggregateId: run.first.aggregateId,
      occurredAt: run.first.occurredAt,
      ...(run.first.clock !== undefined ? { clock: run.first.clock } : {}),
      ...(run.first.dueAt !== undefined ? { dueAt: run.first.dueAt } : {}),
      count: run.count,
      ...(run.lastClock !== undefined ? { lastClock: run.lastClock } : {}),
      matchedEventIds: [...run.matchedEventIds],
    },
  };
}
