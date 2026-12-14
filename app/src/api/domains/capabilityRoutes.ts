import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';

/**
 * The routing table: who owns, approves, escalates, and backs up each kind of
 * work, as three tables the schema has carried since the org chart canvas and
 * that nothing has written since that canvas was deleted.
 *
 *   org_positions            a seat (one per person here; the canvas had many)
 *   org_position_assignments who sits in it
 *   org_capability_routes    per capability_key: owner, approver, escalation,
 *                            backup, each a seat id
 *
 * Reads are team-wide (the "Team can read org ..." policies); writes are held
 * by the "Admins can manage org ..." policies to owner / admin /
 * executive_director on the org's team. This module is thin on purpose: the
 * shape of a seat and a route row is decided in the Routing tab's model, and
 * `resolveApprover` on the Edge side reads the same three tables.
 */

export interface OrgPositionRow {
  id: string;
  nonprofit_id: string;
  canvas_node_id: string;
  title: string;
  function_key: string | null;
  seniority_level: string;
  seat_status: 'filled' | 'vacant' | 'planned' | 'inactive';
  decision_scope: unknown[];
  capability_keys: string[];
  backup_position_id: string | null;
  approver_position_id: string | null;
  visual_metadata: Record<string, unknown>;
  source: Record<string, unknown>;
}

export interface OrgPositionAssignmentRow {
  nonprofit_id: string;
  position_id: string;
  team_member_id: string | null;
  profile_id: string | null;
  is_primary: boolean;
  status: 'active' | 'inactive' | 'acting';
  ended_at?: string | null;
  metadata: Record<string, unknown>;
}

export interface OrgCapabilityRouteRow {
  nonprofit_id: string;
  capability_key: string;
  owner_position_id: string | null;
  approver_position_id: string | null;
  escalation_position_id: string | null;
  backup_position_id: string | null;
  status: 'active' | 'inactive';
  metadata: Record<string, unknown>;
  updated_at?: string;
}

export interface CapabilityRoutingState {
  positions: OrgPositionRow[];
  assignments: OrgPositionAssignmentRow[];
  routes: OrgCapabilityRouteRow[];
}

export interface SaveCapabilityRoutingInput {
  nonprofitId: string;
  positions: OrgPositionRow[];
  assignments: OrgPositionAssignmentRow[];
  routes: OrgCapabilityRouteRow[];
}

const POSITION_COLUMNS =
  'id, nonprofit_id, canvas_node_id, title, function_key, seniority_level, seat_status, decision_scope, capability_keys, backup_position_id, approver_position_id, visual_metadata, source';
const ASSIGNMENT_COLUMNS =
  'nonprofit_id, position_id, team_member_id, profile_id, is_primary, status, ended_at, metadata';
const ROUTE_COLUMNS =
  'nonprofit_id, capability_key, owner_position_id, approver_position_id, escalation_position_id, backup_position_id, status, metadata, updated_at';

/** PostgREST errors are plain objects; the response contract wants an Error. */
const asError = (error: unknown): Error => {
  if (error instanceof Error) return error;
  const message =
    error &&
    typeof error === 'object' &&
    typeof (error as { message?: unknown }).message === 'string'
      ? (error as { message: string }).message
      : 'Database request failed.';
  const wrapped = new Error(message);
  const code = error && typeof error === 'object' ? (error as { code?: unknown }).code : undefined;
  if (typeof code === 'string') (wrapped as Error & { code?: string }).code = code;
  return wrapped;
};

/** The live unique keys the upserts declare. */
const BY_ID = { onConflict: 'id' } as const;
const BY_ROUTE_KEY = { onConflict: 'nonprofit_id,capability_key' } as const;

const refused = (error: unknown): ApiResponse<CapabilityRoutingState> => ({
  data: null,
  error: asError(error),
});

export const capabilityRoutesApi = {
  /** Everything the Routing tab renders, in three reads. */
  load: async (nonprofitId: string): Promise<ApiResponse<CapabilityRoutingState>> => {
    const [positions, assignments, routes] = await Promise.all([
      api.query('org_positions', (q) =>
        q
          .select(POSITION_COLUMNS)
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: true }),
      ) as Promise<ApiResponse<OrgPositionRow[]>>,
      api.query('org_position_assignments', (q) =>
        q
          .select(ASSIGNMENT_COLUMNS)
          .eq('nonprofit_id', nonprofitId)
          .eq('status', 'active')
          .is('ended_at', null),
      ) as Promise<ApiResponse<OrgPositionAssignmentRow[]>>,
      api.query('org_capability_routes', (q) =>
        q.select(ROUTE_COLUMNS).eq('nonprofit_id', nonprofitId).eq('status', 'active'),
      ) as Promise<ApiResponse<OrgCapabilityRouteRow[]>>,
    ]);
    const error = positions.error ?? assignments.error ?? routes.error ?? null;
    if (error) return { data: null, error: asError(error) };
    return {
      data: {
        positions: positions.data ?? [],
        assignments: assignments.data ?? [],
        routes: routes.data ?? [],
      },
      error: null,
    };
  },

  /**
   * Persist the seats the tab manages and every route row. Seats are upserted
   * by id; the org's active assignments are replaced by the given set (the
   * table's partial unique index allows one active assignment per seat); routes
   * are upserted on (nonprofit_id, capability_key). Four statements, in the
   * order the foreign keys want, each refusing on the first error. Writes go to
   * the table builder directly because `api.query` hands out a read builder.
   */
  save: async ({
    nonprofitId,
    positions,
    assignments,
    routes,
  }: SaveCapabilityRoutingInput): Promise<ApiResponse<CapabilityRoutingState>> => {
    const supabase = api.supabase;
    if (positions.length > 0) {
      const seats = await supabase.from('org_positions').upsert(positions, BY_ID);
      if (seats.error) return refused(seats.error);
    }
    const cleared = await supabase
      .from('org_position_assignments')
      .delete()
      .eq('nonprofit_id', nonprofitId);
    if (cleared.error) return refused(cleared.error);
    if (assignments.length > 0) {
      const seated = await supabase.from('org_position_assignments').insert(assignments);
      if (seated.error) return refused(seated.error);
    }
    if (routes.length > 0) {
      const routed = await supabase.from('org_capability_routes').upsert(routes, BY_ROUTE_KEY);
      if (routed.error) return refused(routed.error);
    }
    return { data: { positions, assignments, routes }, error: null };
  },
};
