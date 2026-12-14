/**
 * Org-wide activity feed for the Knowledge Hub audit tab: a unified, paginated
 * read model over `phil_governance_events` and `public.audit_logs`, hosted by
 * `phil-ops` as `org-activity-list` / `org-activity-detail`.
 *
 * Tenant isolation: every query is filtered `.eq('nonprofit_id', nonprofitId)`
 * behind the membership-verified actor (`getAuthenticatedActor(req, id,
 * 'viewer')`); the detail handler re-verifies row tenancy before returning.
 *
 * Reasoning exclusion (hard requirement): `projectWorkItemOutput` is an
 * ALLOWLIST that returns `trace.executedResult` and nothing else, so
 * `trace.steps` / `thinking` / `plan` / `messages` and any future key never
 * cross the wire. Audit rows return `original_data` / `proposed_data` /
 * `audit_decision`; `metadata` is excluded entirely. List rows never include
 * `trace`, `payload`, `metadata`, `draft_action`, or `route_snapshot`.
 */
import { getAuthenticatedActor } from './philApiSession.ts';
import { mapTrailRow, trailActorId, type TrailRowRaw } from './philTrailSource.ts';

import {
  actorFromTeamRow,
  mapAuditRow,
  mapGovernanceRow,
  mergeActivityPages,
} from './philOrgActivityMerge.ts';
export { mapAuditRow, mapGovernanceRow, mergeActivityPages };
export type { MergeInput } from './philOrgActivityMerge.ts';

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export type OrgActivityCursor = {
  g: string | null;
  a: string | null;
  /**
   * Trail keyset. OPTIONAL: a client that predates the Trail source sends
   * `{g, a}` and must keep working, so an absent `o` means "start of the Trail"
   * rather than an error.
   */
  o?: string | null;
};

export interface OrgActivityListBody {
  nonprofitId?: string;
  limit?: number;
  cursor?: OrgActivityCursor | null;
  scope?: 'all' | 'mine';
  pendingOnly?: boolean;
}

export interface OrgActivityActor {
  profileId: string | null;
  teamMemberId: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  role: string | null;
}

export interface OrgActivityRow {
  id: string;
  source: 'governance' | 'audit' | 'trail';
  occurredAt: string;
  actionName: string;
  targetType: string | null;
  targetId: string | null;
  status: string | null;
  capabilityKey: string | null;
  actor: OrgActivityActor | null;
  isAgent: boolean;
  /**
   * How the row says WHO when `actor` cannot: 'human', 'system:scout',
   * 'system:stripe_webhook', 'system:phil', 'system:cron',
   * 'system:unidentified', 'unknown_legacy'. Null on sources that predate it.
   */
  actorKind?: string | null;
  /**
   * Trail rows only: the ALLOWLISTED payload subset. Never a raw payload.
   * See `philTrailSource.ts`; the allowlist is the security boundary.
   */
  details?: Record<string, Json>;
}

export interface OrgActivityListResult {
  rows: OrgActivityRow[];
  nextCursor: OrgActivityCursor | null;
}

export interface OrgActivityDetailBody {
  nonprofitId?: string;
  source?: 'governance' | 'audit' | 'trail';
  id?: string;
}

export type OrgActivityOutput =
  | {
      kind: 'work_item';
      title: string;
      status: string;
      resolutionNote: string | null;
      executedResult: Json | null;
      approvedBy: string | null;
      executedAt: string | null;
      description: string | null;
    }
  | {
      kind: 'audit_diff';
      originalData: Json | null;
      proposedData: Json | null;
      auditDecision: string | null;
    }
  | { kind: 'none' };

export interface OrgActivityDetailResult {
  row: OrgActivityRow;
  output: OrgActivityOutput;
}

/** Minimal PostgREST-ish client surface (tests inject a fake). */
// deno-lint-ignore no-explicit-any
export interface OrgActivitySupabase {
  from(table: string): any;
  /**
   * Added for the Trail: audit.outbox_events is not exposed to PostgREST, so it
   * is read through public.trail_list_for_org. Optional so every existing test
   * double that only implements `from` still satisfies the interface.
   */
  // `any` mirrors `from` above: the real client returns a thenable builder,
  // not a Promise, and narrowing it here only fights the SDK's types.
  // deno-lint-ignore no-explicit-any
  rpc?(fn: string, args: Record<string, unknown>): any;
}

export type OrgActivityAuthenticate = (
  req: Request,
  nonprofitId: string,
) => Promise<{ supabase: OrgActivitySupabase; userId: string }>;

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 50;

const GOV_SELECT =
  'id, created_at, action_name, actor_id, actor_team_member_id, target_type, target_id';
const AUDIT_SELECT = 'id, created_at, action, status, user_id';
const WORK_ITEM_JOIN_SELECT = 'id, nonprofit_id, status, capability_key';
const TEAM_VIEW_SELECT = 'id, profile_id, full_name, avatar_url, role';

export interface GovRowRaw {
  id: string;
  created_at: string;
  action_name: string;
  actor_id: string | null;
  actor_team_member_id: string | null;
  target_type: string | null;
  target_id: string | null;
}

export interface AuditRowRaw {
  id: string;
  created_at: string;
  action: string;
  status: string | null;
  user_id: string | null;
}

export interface TeamViewRow {
  id: string | null;
  profile_id: string | null;
  full_name: string | null;
  avatar_url: string | null;
  role: string | null;
}

export interface WorkItemJoinRow {
  id: string;
  nonprofit_id: string;
  status: string | null;
  capability_key: string | null;
}

/**
 * ALLOWLIST projection over `phil_work_items.trace`: returns `executedResult`
 * and nothing else. Unknown and future keys (steps, thinking, plan, messages,
 * origin, quotas, runtime versions, ...) are excluded by construction.
 */
export function projectWorkItemOutput(trace: unknown): Json | null {
  if (!trace || typeof trace !== 'object' || Array.isArray(trace)) return null;
  const executedResult = (trace as Record<string, unknown>).executedResult;
  return executedResult === undefined ? null : (executedResult as Json);
}

export interface ActorMaps {
  byTeamMemberId: Map<string, TeamViewRow>;
  byProfileId: Map<string, TeamViewRow>;
}

function buildActorMaps(teamRows: TeamViewRow[]): ActorMaps {
  const byTeamMemberId = new Map<string, TeamViewRow>();
  const byProfileId = new Map<string, TeamViewRow>();
  for (const row of teamRows) {
    if (row.id) byTeamMemberId.set(row.id, row);
    if (row.profile_id) byProfileId.set(row.profile_id, row);
  }
  return { byTeamMemberId, byProfileId };
}

async function loadTeamRows(
  supabase: OrgActivitySupabase,
  nonprofitId: string,
): Promise<TeamViewRow[]> {
  const { data, error } = await supabase
    .from('nonprofit_team_view')
    .select(TEAM_VIEW_SELECT)
    .eq('nonprofit_id', nonprofitId);
  if (error) throw error;
  return (data ?? []) as TeamViewRow[];
}

async function loadLinkedWorkItems(
  supabase: OrgActivitySupabase,
  nonprofitId: string,
  govRows: GovRowRaw[],
): Promise<Map<string, WorkItemJoinRow>> {
  const ids = [
    ...new Set(
      govRows
        .filter((row) => row.target_type === 'phil_work_items' && row.target_id)
        .map((row) => row.target_id as string),
    ),
  ];
  const map = new Map<string, WorkItemJoinRow>();
  if (ids.length === 0) return map;
  const { data, error } = await supabase
    .from('phil_work_items')
    .select(WORK_ITEM_JOIN_SELECT)
    .eq('nonprofit_id', nonprofitId)
    .in('id', ids);
  if (error) throw error;
  for (const row of (data ?? []) as WorkItemJoinRow[]) map.set(row.id, row);
  return map;
}

export function createOrgActivityActions(authenticate: OrgActivityAuthenticate) {
  return {
    'org-activity-list': async (
      body: OrgActivityListBody,
      req: Request,
    ): Promise<OrgActivityListResult> => {
      const nonprofitId = body.nonprofitId;
      if (!nonprofitId) throw new Error('nonprofitId is required');
      const { supabase, userId } = await authenticate(req, nonprofitId);

      const limit = Math.min(MAX_LIMIT, Math.max(1, Number(body.limit) || DEFAULT_LIMIT));
      const cursor = body.cursor ?? null;
      const mine = body.scope === 'mine';
      const pendingOnly = body.pendingOnly === true;

      let govQuery = supabase
        .from('phil_governance_events')
        .select(GOV_SELECT)
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(limit);
      if (mine) govQuery = govQuery.eq('actor_id', userId);
      if (pendingOnly) govQuery = govQuery.eq('target_type', 'phil_work_items');
      if (cursor?.g) govQuery = govQuery.lt('created_at', cursor.g);

      const auditFetchLimit = pendingOnly ? 0 : limit;
      let auditRowsRaw: AuditRowRaw[] = [];
      if (!pendingOnly) {
        let auditQuery = supabase
          .from('audit_logs')
          .select(AUDIT_SELECT)
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(limit);
        if (mine) auditQuery = auditQuery.eq('user_id', userId);
        if (cursor?.a) auditQuery = auditQuery.lt('created_at', cursor.a);
        const auditRes = await auditQuery;
        if (auditRes.error) throw auditRes.error;
        auditRowsRaw = (auditRes.data ?? []) as AuditRowRaw[];
      }

      const govRes = await govQuery;
      if (govRes.error) throw govRes.error;
      const govRowsRaw = (govRes.data ?? []) as GovRowRaw[];

      // The Trail. Read through an RPC because audit.outbox_events lives in the
      // `audit` schema and PostgREST exposes only `public`. `mine` and
      // `pendingOnly` both suppress it: the Trail records events, not approvals,
      // and it has no per-user scope beyond the actor already on the row.
      let trailRowsRaw: TrailRowRaw[] = [];
      const trailFetchLimit = pendingOnly || mine ? 0 : limit;
      if (trailFetchLimit > 0 && typeof supabase.rpc === 'function') {
        const trailRes = await supabase.rpc('trail_list_for_org', {
          p_nonprofit_id: nonprofitId,
          p_before: cursor?.o ?? null,
          p_limit: limit,
        });
        if (trailRes.error) throw trailRes.error;
        trailRowsRaw = (trailRes.data ?? []) as TrailRowRaw[];
      }

      const [teamRows, workItems] = await Promise.all([
        loadTeamRows(supabase, nonprofitId),
        loadLinkedWorkItems(supabase, nonprofitId, govRowsRaw),
      ]);
      const actors = buildActorMaps(teamRows);

      const governance = govRowsRaw.map((raw) => {
        const row = mapGovernanceRow(raw, actors, workItems);
        const includable = pendingOnly ? row.status === 'pending_approval' : true;
        return { row, includable };
      });
      const audit = auditRowsRaw.map((raw) => mapAuditRow(raw, actors));

      const trail: OrgActivityRow[] = trailRowsRaw.map((raw) => {
        const mapped = mapTrailRow(raw);
        const actorProfileId = trailActorId(raw);
        return {
          id: mapped.id,
          source: 'trail',
          occurredAt: mapped.occurredAt,
          actionName: mapped.actionName,
          targetType: mapped.targetType,
          targetId: mapped.targetId,
          status: mapped.status,
          capabilityKey: mapped.capabilityKey,
          actor: actorFromTeamRow(
            actorProfileId ? actors.byProfileId.get(actorProfileId) : undefined,
            actorProfileId,
          ),
          // A machine actor is not an agent decision: isAgent means Phil acted,
          // and only system:phil qualifies.
          isAgent: mapped.actorKind === 'system:phil',
          actorKind: mapped.actorKind,
          details: mapped.details,
        };
      });

      return mergeActivityPages({
        governance,
        audit,
        trail,
        limit,
        previousCursor: cursor,
        governanceFetchLimit: limit,
        auditFetchLimit,
        trailFetchLimit,
      });
    },

    'org-activity-detail': async (
      body: OrgActivityDetailBody,
      req: Request,
    ): Promise<OrgActivityDetailResult> => {
      const nonprofitId = body.nonprofitId;
      const source = body.source;
      const id = body.id;
      if (!nonprofitId) throw new Error('nonprofitId is required');
      if (!id || (source !== 'governance' && source !== 'audit')) {
        throw new Error('source and id are required');
      }
      const { supabase } = await authenticate(req, nonprofitId);
      const teamRows = await loadTeamRows(supabase, nonprofitId);
      const actors = buildActorMaps(teamRows);

      if (source === 'governance') {
        const { data, error } = await supabase
          .from('phil_governance_events')
          .select(`${GOV_SELECT}, nonprofit_id`)
          .eq('id', id)
          .maybeSingle();
        if (error) throw error;
        const raw = data as (GovRowRaw & { nonprofit_id: string }) | null;
        // Tenant isolation on the row itself, not just the query.
        if (!raw || raw.nonprofit_id !== nonprofitId) throw new Error('Activity row not found.');

        let output: OrgActivityOutput = { kind: 'none' };
        const workItems = new Map<string, WorkItemJoinRow>();
        if (raw.target_type === 'phil_work_items' && raw.target_id) {
          const wiRes = await supabase
            .from('phil_work_items')
            .select(
              'id, nonprofit_id, title, status, capability_key, description, resolution_note, trace, approved_by, executed_at',
            )
            .eq('id', raw.target_id)
            .maybeSingle();
          if (wiRes.error) throw wiRes.error;
          const wi = wiRes.data as {
            id: string;
            nonprofit_id: string;
            title: string | null;
            status: string | null;
            capability_key: string | null;
            description: string | null;
            resolution_note: string | null;
            trace: unknown;
            approved_by: string | null;
            executed_at: string | null;
          } | null;
          // Deleted or cross-tenant work item: honest 'none', never the other row.
          if (wi && wi.nonprofit_id === nonprofitId) {
            workItems.set(wi.id, {
              id: wi.id,
              nonprofit_id: wi.nonprofit_id,
              status: wi.status,
              capability_key: wi.capability_key,
            });
            const approver = wi.approved_by ? actors.byProfileId.get(wi.approved_by) : undefined;
            output = {
              kind: 'work_item',
              title: wi.title ?? 'Work item',
              status: wi.status ?? 'unknown',
              resolutionNote: wi.resolution_note ?? null,
              executedResult: projectWorkItemOutput(wi.trace),
              approvedBy: approver?.full_name ?? null,
              executedAt: wi.executed_at ?? null,
              description: wi.description ?? null,
            };
          }
        }
        return { row: mapGovernanceRow(raw, actors, workItems), output };
      }

      const { data, error } = await supabase
        .from('audit_logs')
        .select(`${AUDIT_SELECT}, nonprofit_id, original_data, proposed_data, audit_decision`)
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      const raw = data as
        | (AuditRowRaw & {
            nonprofit_id: string | null;
            original_data: Json | null;
            proposed_data: Json | null;
            audit_decision: string | null;
          })
        | null;
      if (!raw || raw.nonprofit_id !== nonprofitId) throw new Error('Activity row not found.');
      return {
        row: mapAuditRow(raw, actors),
        output: {
          kind: 'audit_diff',
          originalData: raw.original_data ?? null,
          proposedData: raw.proposed_data ?? null,
          auditDecision: raw.audit_decision ?? null,
        },
      };
    },
  };
}

/** Production wiring: membership-verified viewer, service-role reads. */
export const philOrgActivityActions = createOrgActivityActions(async (req, nonprofitId) => {
  const actor = await getAuthenticatedActor(req, nonprofitId, 'viewer');
  return { supabase: actor.serviceSupabase as OrgActivitySupabase, userId: actor.user.id };
});
