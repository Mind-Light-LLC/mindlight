/**
 * What changed on an organization after a point in its history (Edge / Deno).
 * The org clock, cell 3 of 5: docs/engineering/ADR_ORG_CLOCK.md, section 4.1
 * step 4 ("Decide").
 *
 * A proposal carries `observed_clock`, the organization's clock when the Phil
 * turn that staged it started reading. Everything with a greater clock landed
 * AFTER Phil looked. This module turns that into the list an approver sees:
 * "3 changes since Phil proposed this", with each change named by its Trail
 * event, in clock order.
 *
 * It reads `public.trail_since_clock` (20260911191251, service_role only) and
 * projects every payload through `projectTrailPayload`, the ONE allowlist that
 * decides what Trail data reaches a browser. Nothing here widens that boundary.
 *
 * FAIL-SOFT. A read that errors yields `null` ("unknown"), never a throw and
 * never an empty list dressed as "nothing changed": an approver who is told
 * nothing changed when the read failed is worse off than one told the check
 * could not run. Pure apart from the single RPC. No `any`. No em dashes.
 */

import { projectTrailPayload, type Json } from './philTrailSource.ts';
import { parseOrgClock } from './philV3/orgClock.io.ts';

/** The one call this module makes. A service-role SupabaseClient satisfies it. */
export interface TrailSinceClockClient {
  rpc(
    fn: 'trail_since_clock',
    args: { p_nonprofit_id: string; p_after_clock: number; p_limit: number },
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

/** One change, projected for a browser: identity, what, when, and the allowlisted details. */
export interface WorkItemChange {
  clock: number;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  occurredAt: string;
  actorKind: string | null;
  details: Record<string, Json>;
}

/** The answer to "what changed since clock N", or null when the check could not run. */
export interface WorkItemChangesSince {
  /** The clock the list is relative to (exclusive). */
  sinceClock: number;
  /** How many changes were read; `truncated` says whether more exist past the cap. */
  count: number;
  truncated: boolean;
  events: WorkItemChange[];
}

/** Bounded on purpose: a card lists the changes, it does not page a history. */
export const CHANGES_SINCE_CAP = 25 as const;

function readString(row: Record<string, unknown>, key: string): string {
  const v = row[key];
  return typeof v === 'string' ? v : '';
}

/**
 * Shape one raw `trail_since_clock` row into a projected change. Rows without a
 * clock or an event type are skipped: they cannot be placed or named. Pure.
 */
export function toWorkItemChange(raw: unknown): WorkItemChange | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const clock = parseOrgClock(row.clock);
  const eventType = readString(row, 'event_type');
  if (clock === null || eventType.length === 0) return null;
  const actor = row.actor_kind;
  return {
    clock,
    eventType,
    aggregateType: readString(row, 'aggregate_type'),
    aggregateId: readString(row, 'aggregate_id'),
    occurredAt: readString(row, 'occurred_at'),
    actorKind: typeof actor === 'string' ? actor : null,
    details: projectTrailPayload(eventType, row.payload),
  };
}

/**
 * Every change on the organization with clock > `sinceClock`, in clock order,
 * capped at `CHANGES_SINCE_CAP` (the RPC is asked for one more so `truncated`
 * is a fact, not a guess). `null` when `sinceClock` is unknown or the read
 * failed. Never throws.
 */
export async function changesSinceClock(
  client: TrailSinceClockClient,
  nonprofitId: string,
  sinceClock: number | null | undefined,
): Promise<WorkItemChangesSince | null> {
  const since = parseOrgClock(sinceClock);
  const id = nonprofitId.trim();
  if (since === null || id.length === 0) return null;
  try {
    const res = await client.rpc('trail_since_clock', {
      p_nonprofit_id: id,
      p_after_clock: since,
      p_limit: CHANGES_SINCE_CAP + 1,
    });
    if (res.error || !Array.isArray(res.data)) return null;
    const events = res.data
      .map(toWorkItemChange)
      .filter((c): c is WorkItemChange => c !== null)
      .sort((a, b) => a.clock - b.clock);
    const truncated = events.length > CHANGES_SINCE_CAP;
    const bounded = truncated ? events.slice(0, CHANGES_SINCE_CAP) : events;
    return { sinceClock: since, count: bounded.length, truncated, events: bounded };
  } catch {
    return null;
  }
}

/**
 * The card's number: how many events the organization recorded after the
 * proposal's clock, without reading the Trail. Clocks are one per event, so the
 * difference IS the count (aborted transactions leave rare gaps, which only ever
 * make this an over-count by one, the honest direction). Null when either side
 * is unknown; never negative. Pure.
 */
export function changesSinceCount(orgClock: unknown, observedClock: unknown): number | null {
  const now = parseOrgClock(orgClock);
  const seen = parseOrgClock(observedClock);
  if (now === null || seen === null) return null;
  return Math.max(0, now - seen);
}
