/**
 * `get_teammate_activity`: what one teammate did over a window (Phil thread 5,
 * "what did Maria do this week"). Read only. Dark behind the org flag
 * `phil.teammate_activity`.
 *
 * WHO MAY REACH IT. Every read here goes through the ASKER'S OWN client (their
 * request JWT, the turn's `readClient`), never the service role:
 *   - the roster through `nonprofit_team_view` (security_invoker, so the
 *     `nonprofit_team` and `profiles` policies apply as the asker);
 *   - the log through `public.trail_list_for_actor`, which reads the caller from
 *     `auth.uid()` and enforces the seat rule itself: your own rows while you
 *     hold a seat, anyone's if you are an organization admin, else 42501. A
 *     service-role call carries no `auth.uid()` and is refused;
 *   - record labels through `grant_application_sections` and
 *     `nonprofit_grant_applications` under their own policies.
 * So `ctx.db` (the service role) is never used, and nothing here decides who
 * may see whom. A refusal becomes one plain sentence (`teammateActivityAccess.ts`).
 *
 * Registering it in packs, the router, the catalog and the generated manifests
 * is the wiring cell's job (T24). Until then nothing calls it, and the static
 * `TEAMMATE_ACTIVITY_CAPABILITIES` entry answers not-enabled without a read.
 * The teammate is not told that someone asked (decision #6, open; default).
 * No `any`. No em dashes.
 */

import {
  classifyTrailError,
  matchTeammate,
  noTeammateMessage,
  parseRosterRows,
  TEAMMATE_ACTIVITY_NEEDS_SIGN_IN,
  TEAMMATE_ACTIVITY_UNAVAILABLE,
  teammateActivityRefusal,
  type TeammateSeat,
  whichTeammateQuestion,
} from './teammateActivityAccess.ts';
import {
  labelIds,
  NO_LABELS,
  parseTrailRows,
  projectTrailRow,
  type TeammateActivityEntry,
  type TeammateActivityLabels,
} from './teammateActivityProjection.ts';
import type { Capability, CapabilityHandler, CapabilityResult } from './types.ts';

export const TEAMMATE_ACTIVITY_TOOL_NAME = 'get_teammate_activity';

/**
 * Most entries one answer carries, newest kept. A `ration` shim sized to
 * today's token cost, not a fact about teammates: T24 records it in
 * `scripts/audit/shim_registry.json` (class `ration`, proof and
 * checked_against null until the thread 5 evals run). Equal to the activity
 * block's own `ACTIVITY_CAPS.maxItems`, which a test pins.
 */
export const TEAMMATE_ACTIVITY_ROW_CAP = 40;

/** Rows asked of the function per call: its own ceiling. Rows that are not work are dropped before the cap. */
export const TEAMMATE_ACTIVITY_FETCH_LIMIT = 200;

/** Seats read to match a name. A roster larger than this is not one team. */
const ROSTER_LIMIT = 500;

const DAY_MS = 86_400_000;

/**
 * Windows, in UTC, the same rule as the digest's `digestWindows` (T15,
 * decision #5 default): today since 00:00 UTC, the last 7 days, the last 30
 * days, each ending now. A test pins the match.
 */
export const TEAMMATE_ACTIVITY_PERIODS = ['today', 'this_week', 'this_month'] as const;
export type TeammateActivityPeriod = (typeof TEAMMATE_ACTIVITY_PERIODS)[number];

export interface TeammateActivityWindow {
  label: string;
  since: string;
  until: string;
}

/** The minimal user-scoped client surface this reads through (the npm client satisfies it). */
export interface TeammateActivityQuery extends PromiseLike<{ data: unknown; error: unknown }> {
  eq(column: string, value: unknown): TeammateActivityQuery;
  in(column: string, values: unknown[]): TeammateActivityQuery;
  limit(count: number): TeammateActivityQuery;
}
export interface TeammateActivityUserClient {
  from(table: string): { select(columns: string): TeammateActivityQuery };
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}

/** The three reads, over the asker's own client. Injected so tests need no database. */
export interface TeammateActivityPort {
  /** Active seats. Throws when the read fails. */
  roster(nonprofitId: string): Promise<TeammateSeat[]>;
  /** The function's rows, or its error untouched (classified by the caller). */
  trail(args: {
    nonprofitId: string;
    actorId: string;
    since: string;
    until: string;
  }): Promise<{ data: unknown; error: unknown }>;
  /** Record labels. Never throws; a failed read just leaves rows unlabelled. */
  labels(nonprofitId: string, ids: ReturnType<typeof labelIds>): Promise<TeammateActivityLabels>;
}

async function rows(
  query: PromiseLike<{ data: unknown; error: unknown }>,
): Promise<Record<string, unknown>[]> {
  const { data, error } = await query;
  if (error) throw new Error('read failed');
  return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
}

const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;

/** The port over the asker's own client. Never pass the service-role client: the log read would be refused. */
export function createTeammateActivityPort(
  client: TeammateActivityUserClient,
): TeammateActivityPort {
  return {
    async roster(nonprofitId) {
      const data = await rows(
        client
          .from('nonprofit_team_view')
          .select('id, profile_id, full_name, role, job_title, status')
          .eq('nonprofit_id', nonprofitId)
          .eq('status', 'active')
          .limit(ROSTER_LIMIT),
      );
      return parseRosterRows(data);
    },
    async trail({ nonprofitId, actorId, since, until }) {
      return await client.rpc('trail_list_for_actor', {
        p_nonprofit_id: nonprofitId,
        p_actor: actorId,
        p_since: since,
        p_until: until,
        p_limit: TEAMMATE_ACTIVITY_FETCH_LIMIT,
      });
    },
    async labels(nonprofitId, { sectionIds, applicationIds }) {
      try {
        const sections = new Map<string, { title: string | null; applicationId: string | null }>();
        if (sectionIds.length > 0) {
          const data = await rows(
            client
              .from('grant_application_sections')
              .select('id, title, application_id')
              .eq('nonprofit_id', nonprofitId)
              .in('id', sectionIds)
              .limit(sectionIds.length),
          );
          for (const r of data) {
            const id = str(r.id);
            if (id) sections.set(id, { title: str(r.title), applicationId: str(r.application_id) });
          }
        }
        const appIds = [
          ...new Set([
            ...applicationIds,
            ...[...sections.values()].flatMap((s) => (s.applicationId ? [s.applicationId] : [])),
          ]),
        ];
        const applications = new Map<string, string>();
        if (appIds.length > 0) {
          const data = await rows(
            client
              .from('nonprofit_grant_applications')
              .select('id, title, grant_name, funder_name')
              .eq('nonprofit_id', nonprofitId)
              .in('id', appIds)
              .limit(appIds.length),
          );
          for (const r of data) {
            const id = str(r.id);
            const label = str(r.title) ?? str(r.grant_name) ?? str(r.funder_name);
            if (id && label) applications.set(id, label);
          }
        }
        return { sections, applications };
      } catch {
        return NO_LABELS;
      }
    },
  };
}

function dayLabel(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** The named window, in UTC, ending at `now`. */
export function periodWindow(period: TeammateActivityPeriod, now: Date): TeammateActivityWindow {
  const until = now.toISOString();
  if (period === 'today') {
    const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    return { label: 'Today', since: midnight.toISOString(), until };
  }
  const days = period === 'this_month' ? 30 : 7;
  return {
    label: `Last ${days} days`,
    since: new Date(now.getTime() - days * DAY_MS).toISOString(),
    until,
  };
}

/**
 * The window to read: explicit `since`/`until` when both parse and make sense
 * (never past now), else the named period, else the last 7 days in UTC.
 */
export function resolveWindow(args: Record<string, unknown>, now: Date): TeammateActivityWindow {
  const period = TEAMMATE_ACTIVITY_PERIODS.find((p) => p === args.period) ?? 'this_week';
  const sinceMs = typeof args.since === 'string' ? Date.parse(args.since) : Number.NaN;
  if (Number.isNaN(sinceMs)) return periodWindow(period, now);
  const untilRaw = typeof args.until === 'string' ? Date.parse(args.until) : Number.NaN;
  const untilMs = Math.min(Number.isNaN(untilRaw) ? now.getTime() : untilRaw, now.getTime());
  if (sinceMs >= untilMs) return periodWindow(period, now);
  const since = new Date(sinceMs);
  const until = new Date(untilMs);
  return {
    label: `${dayLabel(since)} to ${dayLabel(until)}, UTC`,
    since: since.toISOString(),
    until: until.toISOString(),
  };
}

export interface TeammateActivityDeps {
  /** True when the org's `phil.teammate_activity` flag is on (read fail-closed by the turn). */
  enabled: boolean;
  /** The port over the asker's own client, or null when the turn has no user token. */
  port: TeammateActivityPort | null;
  now?: () => Date;
}

const answer = (data: Record<string, unknown>): CapabilityResult => ({ ok: true, data });

function entriesFor(
  parsed: ReturnType<typeof parseTrailRows>,
  labels: TeammateActivityLabels,
  recordId: string | null,
) {
  const all = parsed
    .map((row) => projectTrailRow(row, labels))
    .filter((e): e is TeammateActivityEntry => e !== null)
    .filter((e) => !recordId || e.record?.entityId === recordId);
  // The function returns newest first; keep the newest within the cap.
  return {
    items: all.slice(0, TEAMMATE_ACTIVITY_ROW_CAP),
    truncated: all.length > TEAMMATE_ACTIVITY_ROW_CAP,
  };
}

function handlerFor(deps: TeammateActivityDeps): CapabilityHandler {
  return async (args, ctx) => {
    if (!deps.enabled) return { ok: false, error: 'teammate_activity_not_enabled' };
    const nonprofitId = ctx.nonprofitId;
    const person = str(args.person);
    if (!nonprofitId || !person) return { ok: false, error: 'person_required' };
    if (!deps.port || !ctx.userId)
      return answer({ status: 'unavailable', message: TEAMMATE_ACTIVITY_NEEDS_SIGN_IN });
    const port = deps.port;

    let roster: TeammateSeat[];
    try {
      roster = await port.roster(nonprofitId);
    } catch {
      return answer({ status: 'unavailable', message: TEAMMATE_ACTIVITY_UNAVAILABLE });
    }
    const match = matchTeammate(roster, person, ctx.userId);
    if (match.kind === 'none')
      return answer({ status: 'no_match', message: noTeammateMessage(person) });
    if (match.kind === 'ambiguous') {
      return answer({
        status: 'ambiguous',
        candidates: match.candidates,
        message: whichTeammateQuestion(person, match.candidates),
      });
    }

    const { seat, isSelf } = match;
    const who = { name: seat.name, role: seat.role, profileId: seat.profileId };
    const window = resolveWindow(args, (deps.now ?? (() => new Date()))());
    const result = await port
      .trail({ nonprofitId, actorId: seat.profileId, since: window.since, until: window.until })
      .catch((error: unknown) => ({ data: null, error: error ?? 'failed' }));
    if (result.error) {
      return classifyTrailError(result.error) === 'refused'
        ? answer({ status: 'refused', person: who, message: teammateActivityRefusal(seat, isSelf) })
        : answer({ status: 'unavailable', message: TEAMMATE_ACTIVITY_UNAVAILABLE });
    }

    const parsed = parseTrailRows(result.data);
    const labels = await port.labels(nonprofitId, labelIds(parsed));
    const { items, truncated } = entriesFor(parsed, labels, str(args.record_id));
    return {
      ok: true,
      data: {
        status: 'ok',
        person: who,
        isSelf,
        span: window,
        items,
        truncated,
        ...(items.length === 0
          ? { message: `No recorded changes by ${seat.name} for ${window.label.toLowerCase()}.` }
          : {}),
      },
      provenance: { source: 'audit_logs', asOf: window.until },
    };
  };
}

/** The capability bound to one turn's flag and the asker's own client. */
export function createTeammateActivityCapability(deps: TeammateActivityDeps): Capability {
  return {
    name: TEAMMATE_ACTIVITY_TOOL_NAME,
    description:
      'Use when the user asks what one teammate did, changed or worked on over a time (for example ' +
      '"what did Maria do this week"). Reads the audit log for that person: when, what they did, ' +
      'to which record, and word counts of long edits. Only the person themselves or an ' +
      'organization admin may see it; otherwise it answers with a refusal to pass on plainly. ' +
      'If two teammates match the name it returns candidates to ask "which one?". Times are UTC.',
    access: 'read',
    scope: 'workspace',
    domain: 'team',
    input: {
      type: 'object',
      properties: {
        person: {
          type: 'string',
          description:
            'The teammate as the user named them ("Maria", "Maria Chen", "me"), or a teamMemberId from an earlier "which one?".',
        },
        period: {
          type: 'string',
          enum: [...TEAMMATE_ACTIVITY_PERIODS],
          description:
            'today (since 00:00 UTC), this_week (last 7 days, the default) or this_month (last 30 days).',
        },
        since: { type: 'string', description: 'Optional ISO 8601 start; overrides period.' },
        until: { type: 'string', description: 'Optional ISO 8601 end, at most now.' },
        record_id: {
          type: 'string',
          description: 'Optional record id to keep only changes to that record.',
        },
      },
      required: ['person'],
    },
    output: {
      type: 'object',
      description:
        'status ok | ambiguous | no_match | refused | unavailable, with items or a message to say.',
      fields: {
        status: { type: 'string' },
        person: { type: 'object' },
        span: { type: 'object' },
        items: { type: 'array' },
        candidates: { type: 'array' },
        message: { type: 'string' },
      },
    },
    preconditions: { requiredEntities: ['team'], requiresAuth: true },
    handler: handlerFor(deps),
    tags: ['team', 'activity', 'audit'],
  };
}

/** The static entry: not enabled and no user client, so it answers without a read until T24 binds it per turn. */
export const TEAMMATE_ACTIVITY_CAPABILITIES: Capability[] = [
  createTeammateActivityCapability({ enabled: false, port: null }),
];
