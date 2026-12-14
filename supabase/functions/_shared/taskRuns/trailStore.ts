/**
 * The event watcher's reads and writes over a SERVICE-ROLE client (Edge / Deno
 * runtime): the org clock, the Trail, where the last watcher stopped, and the
 * count on a queued event run. Split from store.ts (RV3, 2026-10-19).
 *
 * EVERY READ THROWS ON FAILURE. Until RV3, `currentClock` and `watchPending`
 * returned null for a failed read AND for a perfectly good answer (an org that
 * never ticked has no `audit.org_clocks` row, so `org_clock_current` returns
 * NULL), and the seed gave up silently on both. A brand-new org could never get
 * a watcher, and nothing said why. Now "never ticked" is clock 0 and a failed
 * read is an error with its reason, which the seed logs.
 *
 * Objects: `org_clock_current` and `trail_since_clock` (20260911191251,
 * service_role only), `phil_jobs` (20261007040427).
 * No `any`, no em dashes.
 */

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import {
  type EventRunGrowth,
  type GrowOutcome,
  TASK_EVENT_WATCH_KIND,
  TASK_RUN_KIND,
  type TaskEventSource,
  type TrailEvent,
} from './types.ts';

/** How many recent watcher ticks the resume cursor is read from. */
const RESUME_LOOKBACK = 10;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function clockOf(value: unknown): number | null {
  if (typeof value === 'number')
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
  if (typeof value === 'string' && /^\d{1,15}$/.test(value)) return Number(value);
  return null;
}

function toTrailEvent(raw: unknown): TrailEvent | null {
  const r = record(raw);
  const id = str(r.id);
  const clock = clockOf(r.clock);
  const eventType = str(r.event_type);
  if (!id || clock === null || !eventType) return null;
  return {
    id,
    clock,
    occurredAt: String(r.occurred_at ?? ''),
    eventType,
    aggregateType: String(r.aggregate_type ?? ''),
    aggregateId: String(r.aggregate_id ?? ''),
    payload: record(r.payload),
  };
}

/** The cursor one watcher job row reached: its result's cursor, else the one it was given. */
export function cursorOfWatchRow(raw: unknown): number | null {
  const r = record(raw);
  return clockOf(record(r.result).cursor) ?? clockOf(record(r.payload).afterClock);
}

/** The payload a queued run takes after growing, or null when these events were counted. Pure. */
export function grownPayload(
  payload: Record<string, unknown>,
  growth: EventRunGrowth,
): Record<string, unknown> | null {
  const trigger = record(payload.trigger);
  const counted = clockOf(trigger.lastClock) ?? clockOf(trigger.clock) ?? 0;
  if (growth.firstClock <= counted) return null;
  const count = (clockOf(trigger.count) ?? 0) + growth.count;
  return { ...payload, trigger: { ...trigger, count, lastClock: growth.lastClock } };
}

export function createTrailSource(db: SupabaseClient): TaskEventSource {
  return {
    async currentClock(nonprofitId) {
      const { data, error } = await db.rpc('org_clock_current', { p_nonprofit_id: nonprofitId });
      if (error) throw new Error(`org_clock_current failed: ${error.message}`);
      // NULL is an org with no clock row yet: it has never ticked.
      return data === null ? 0 : (clockOf(data) ?? 0);
    },

    async readTrail(nonprofitId, afterClock, limit) {
      const { data, error } = await db.rpc('trail_since_clock', {
        p_nonprofit_id: nonprofitId,
        p_after_clock: afterClock,
        p_limit: limit,
      });
      if (error) throw new Error(`trail_since_clock failed: ${error.message}`);
      return (Array.isArray(data) ? data : [])
        .map(toTrailEvent)
        .filter((e): e is TrailEvent => e !== null)
        .sort((a, b) => a.clock - b.clock);
    },

    async watchPending(nonprofitId) {
      const { data, error } = await db
        .from('phil_jobs')
        .select('id')
        .eq('nonprofit_id', nonprofitId)
        .eq('job_type', TASK_EVENT_WATCH_KIND)
        .in('status', ['pending', 'processing'])
        .limit(1);
      if (error) throw new Error(`watcher lookup failed: ${error.message}`);
      return Array.isArray(data) && data.length > 0;
    },

    async lastWatchCursor(nonprofitId) {
      const { data, error } = await db
        .from('phil_jobs')
        .select('payload, result')
        .eq('nonprofit_id', nonprofitId)
        .eq('job_type', TASK_EVENT_WATCH_KIND)
        .order('run_after', { ascending: false })
        .limit(RESUME_LOOKBACK);
      if (error) throw new Error(`watcher cursor lookup failed: ${error.message}`);
      // The cursor only moves forward, so the furthest of the recent ticks is
      // where the chain stopped, whichever of two meeting chains ran last.
      let best: number | null = null;
      for (const row of Array.isArray(data) ? data : []) {
        const cursor = cursorOfWatchRow(row);
        if (cursor !== null && (best === null || cursor > best)) best = cursor;
      }
      return best;
    },

    async growEventRun(nonprofitId, idempotencyKey, growth): Promise<GrowOutcome> {
      const { data, error } = await db
        .from('phil_jobs')
        .select('id, payload')
        .eq('nonprofit_id', nonprofitId)
        .eq('job_type', TASK_RUN_KIND)
        .eq('idempotency_key', idempotencyKey)
        .eq('status', 'pending')
        .maybeSingle();
      if (error) throw new Error(`event run lookup failed: ${error.message}`);
      if (!data) return 'not_pending';
      const row = record(data);
      const next = grownPayload(record(row.payload), growth);
      if (!next) return 'already_counted';
      // Only a run that has not started takes the new count; one org has one
      // watcher chain, so nothing else writes this payload meanwhile.
      const updated = await db
        .from('phil_jobs')
        .update({ payload: next })
        .eq('id', String(row.id))
        .eq('status', 'pending')
        .select('id');
      if (updated.error) throw new Error(`event run count failed: ${updated.error.message}`);
      return Array.isArray(updated.data) && updated.data.length > 0 ? 'grown' : 'not_pending';
    },
  };
}
