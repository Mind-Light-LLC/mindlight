/**
 * Agent action attribution: which agent did what, for whom, under what authority.
 *
 * THE GAP THIS CLOSES, and it is not the one it looks like.
 *
 * `phil_audit_logs` already existed with very nearly the right shape
 * (`actor_type`, `actor_id`, `action_type`, `resource_type`, `resource_id`,
 * `nonprofit_id`, `changes`, `reasoning`). It held ZERO rows, and nothing in the
 * codebase read or wrote it: the only mention outside generated types was a stub
 * comment in `philV3/core.ts` saying the real implementation would write here.
 *
 * So this is not a new table and not a new idea. It is the wiring the idea never
 * got, plus the append-only posture the table never had (its RLS permitted
 * UPDATE and DELETE to anyone holding `feature:phil_ai`, which meant the record
 * of what Phil did could be edited by the people it recorded).
 *
 * WHY IT LIVES AT `invoke()`. Same argument as the egress budget beside it: that
 * is the only line every capability passes through. Attribution written per
 * handler is attribution the thirty-fourth handler forgets, and a log with a
 * hole in it is worse than no log, because the hole is invisible and the log is
 * trusted.
 *
 * READ-AFTER, WRITE-BEFORE. The two directions get different treatment and the
 * difference is deliberate:
 *
 *   READS are recorded AFTER they happen. A read that already returned rows
 *   cannot be un-returned by failing to log it, so blocking on the record would
 *   trade a real outage for no security. A failed record is counted and warned,
 *   never silently dropped.
 *
 *   WRITES must be recorded BEFORE they mutate, and a failed record must abort
 *   the mutation. Otherwise the system can perform an action it cannot account
 *   for, which is the exact condition that made 2026-09-04's default-ACL change
 *   unattributable. `recordBeforeMutation` exists for that path and refuses
 *   rather than warning. No write capability reaches a handler today
 *   (`philv3-action-tools-stage-only.test.ts` pins that), so it has no callers
 *   yet; it is here so the first one cannot be written the wrong way.
 *
 * Never throws on the read path. No `any`. No em dashes.
 */

import type { CapabilityContext } from './types.ts';

/** What kind of actor took the action. */
export type ActorType = 'agent' | 'user' | 'system';

/** How the action ended. Refusals are recorded on purpose, see `outcome` below. */
export type ActionOutcome = 'ok' | 'refused' | 'error';

/** One attribution record, before it is shaped for the table. */
export interface ActionRecord {
  /** The capability invoked, e.g. `donor-summary`. */
  readonly action: string;
  /** Agent identifier, e.g. `phil.capability.donor-summary`. */
  readonly actorId: string;
  readonly actorType: ActorType;
  /** The organization acted on. */
  readonly nonprofitId: string;
  /** The human this was done for. Null only for genuinely unattended work. */
  readonly actedForProfileId: string | null;
  /** What permitted it: a role, capability or grant. NEVER model output. */
  readonly authority: string;
  /** Correlates every action in one turn. */
  readonly sessionId: string | null;
  readonly outcome: ActionOutcome;
  /** Rows touched, ids read, and similar. Bounded by the caller. */
  readonly detail?: Record<string, unknown>;
}

/** Counters a turn can surface without another query. */
export interface RecordStats {
  written: number;
  failed: number;
}

/**
 * The table this writes. Named once so a rename is one edit and a typo is a
 * compile error rather than a silently dropped audit trail.
 */
export const ACTION_RECORD_TABLE = 'phil_audit_logs';

/**
 * `resource_type` for a capability invocation. The column is NOT NULL, and
 * "capability" is the honest value: the resource is the verb, because a single
 * capability may touch several tables and naming one of them would be a guess.
 */
const RESOURCE_TYPE = 'capability';

/** Shape a record for the table. Pure, so the mapping is testable without a database. */
export function toRow(record: ActionRecord): Record<string, unknown> {
  return {
    nonprofit_id: record.nonprofitId,
    actor_type: record.actorType,
    actor_id: record.actorId,
    action_type: record.action,
    resource_type: RESOURCE_TYPE,
    resource_id: record.action,
    acted_for_profile_id: record.actedForProfileId,
    authority: record.authority,
    session_id: record.sessionId,
    outcome: record.outcome,
    changes: record.detail ?? null,
  };
}

/**
 * Minimal structural slice of the client used here, so tests can inject a fake
 * without casts. Same pattern as `requireMembership` in `philEnterprise.ts`.
 */
interface InsertableClient {
  from: (table: string) => {
    insert: (rows: Record<string, unknown>) => PromiseLike<{ error: { message?: string } | null }>;
  };
}

/**
 * Record a completed READ. Never throws, never blocks the caller.
 *
 * Returns false when the record could not be written, so a turn can report how
 * much of its own history it failed to capture instead of assuming all of it
 * landed. Silence here is the failure mode being avoided: the previous
 * behaviour of this whole surface was a `console.warn` nobody aggregated.
 */
export async function recordAction(
  client: InsertableClient,
  record: ActionRecord,
  stats?: RecordStats,
): Promise<boolean> {
  try {
    const { error } = await client.from(ACTION_RECORD_TABLE).insert(toRow(record));
    if (error) {
      if (stats) stats.failed += 1;
      console.warn(`[attribution] could not record ${record.action}:`, error.message ?? error);
      return false;
    }
    if (stats) stats.written += 1;
    return true;
  } catch (err) {
    if (stats) stats.failed += 1;
    console.warn(`[attribution] could not record ${record.action}:`, (err as Error).message);
    return false;
  }
}

/**
 * Record an intended MUTATION, before it happens. THROWS when it cannot.
 *
 * The asymmetry with `recordAction` is the whole point. A mutation the system
 * cannot account for is precisely what left 2026-09-04's default-ACL change
 * unattributable, so this refuses rather than warns: no record, no mutation.
 *
 * Call it BEFORE the write, and let it throw. Do not wrap it in a catch that
 * proceeds anyway; that reintroduces the hole with extra steps.
 */
export async function recordBeforeMutation(
  client: InsertableClient,
  record: ActionRecord,
): Promise<void> {
  const ok = await recordAction(client, { ...record, outcome: 'ok' });
  if (!ok) {
    throw new Error(
      `Refusing to perform ${record.action}: its attribution record could not be written, ` +
        'and an action nobody can account for must not happen.',
    );
  }
}

/**
 * Build the record for one capability invocation from the context the registry
 * already holds. Keeps the shape in one place so `invoke()` stays readable.
 *
 * `authority` reports the caller's scope band, which is the thing the registry
 * actually checked. It is deliberately not a description the model supplied.
 */
export function buildCapabilityRecord(
  capabilityName: string,
  ctx: CapabilityContext,
  outcome: ActionOutcome,
  detail?: Record<string, unknown>,
): ActionRecord | null {
  // Public-scope capabilities carry no organization, so there is no tenant to
  // attribute the action to and the NOT NULL column cannot be satisfied. Those
  // are unauthenticated reads of public data; skipping them is correct rather
  // than a gap.
  if (!ctx.nonprofitId) return null;

  return {
    action: capabilityName,
    actorId: ctx.actor?.id ?? `phil.capability.${capabilityName}`,
    actorType: ctx.actor?.type ?? 'agent',
    nonprofitId: ctx.nonprofitId,
    actedForProfileId: ctx.userId,
    authority: `callerScope:${ctx.callerScope}`,
    sessionId: null,
    outcome,
    detail,
  };
}
