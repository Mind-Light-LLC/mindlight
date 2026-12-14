/**
 * Shared primitives for deterministic approver resolution (Phase 2, team-aware
 * handoff). Used by both `philApproverResolver.ts` (`resolveApprover`) and its
 * read path (`listApprovers`). Pure helpers plus the single service-role read of
 * the roster + capability-route inputs. Split out of the resolver to keep each
 * module under the modularity target without duplicating the role/route logic.
 *
 * deno check note: imports the rank map from the narrow, check-clean
 * `philOperatorRoleRank.ts` (NOT from `philEnterprise.ts`, which carries two
 * pre-existing type errors). The role + route helpers below are faithful
 * re-implementations of `getEffectiveOperatorRole` / `hasOperatorRole` /
 * `resolveCapabilityRoute`. No `any`. Deno strict.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { OPERATOR_ROLE_RANK } from './philOperatorRoleRank.ts';

/** Minimum operator_role rank that may approve a routed work item. */
export const APPROVER_MIN_RANK = OPERATOR_ROLE_RANK.approver;

/** A `nonprofit_team` row, narrowed to the columns the resolver reads. */
export type TeamMemberRow = {
  id: string;
  profile_id: string | null;
  role: string | null;
  operator_role: string | null;
  status: string | null;
  job_title: string | null;
  full_name: string | null;
  first_name: string | null;
};

/** An `org_position_assignments` row, narrowed to what we read. */
export type AssignmentRow = {
  position_id: string;
  team_member_id: string | null;
  profile_id: string | null;
  status: string | null;
  ended_at: string | null;
};

/** An `org_capability_routes` row, narrowed to what we read. */
export type CapabilityRouteRow = {
  capability_key: string;
  approver_position_id: string | null;
  escalation_position_id: string | null;
  status: string | null;
};

/** One entry in the `list_approvers` read result. */
export type ApproverListEntry = {
  profileId: string;
  teamMemberId: string;
  displayName: string;
  role: string;
  via: 'capability_route' | 'operator_role';
  capabilityKey?: string;
};

export const cleanString = (value: string | null | undefined): string =>
  typeof value === 'string' ? value.trim() : '';

/**
 * Effective operator_role for a member. Mirrors
 * `philEnterprise.mapLegacyRoleToOperatorRole` for the rare row that has no
 * explicit `operator_role`. Keep in lockstep with that mapping.
 */
export const effectiveOperatorRole = (member: TeamMemberRow): string => {
  const explicit = cleanString(member.operator_role);
  if (explicit) return explicit;
  switch (cleanString(member.role).toLowerCase()) {
    case 'owner':
    case 'founder':
      return 'owner';
    case 'admin':
    case 'executive_director':
      return 'admin';
    case 'board_chair':
    case 'board_member':
      return 'approver';
    case 'volunteer':
    case 'guest':
      return 'viewer';
    default:
      return 'operator';
  }
};

export const rankOf = (member: TeamMemberRow): number =>
  OPERATOR_ROLE_RANK[effectiveOperatorRole(member).toLowerCase()] ?? 0;

export const canApprove = (member: TeamMemberRow): boolean => rankOf(member) >= APPROVER_MIN_RANK;

/** Active membership statuses we treat as "on the team right now". */
const ACTIVE_MEMBER_STATUSES: ReadonlySet<string> = new Set(['active']);

export const isActiveMember = (member: TeamMemberRow): boolean =>
  ACTIVE_MEMBER_STATUSES.has(cleanString(member.status).toLowerCase());

/** Active position-assignment predicate (mirrors `resolveCapabilityRoute`). */
const isActiveAssignment = (assignment: AssignmentRow): boolean =>
  assignment.status !== 'inactive' && !assignment.ended_at;

export const displayNameFor = (member: TeamMemberRow): string =>
  cleanString(member.full_name) ||
  cleanString(member.first_name) ||
  cleanString(member.job_title) ||
  'Team member';

/**
 * Load the active roster plus the capability-route inputs in one round trip.
 * Service-role reads, deliberately bypassing RLS so a correct row cannot be
 * hidden by policy quirks (the caller has already enforced membership upstream).
 * Route + assignments are only fetched when a capability key is in play.
 */
export const loadResolutionInputs = async (
  admin: SupabaseClient,
  nonprofitId: string,
  capabilityKey: string | null,
): Promise<{
  members: TeamMemberRow[];
  route: CapabilityRouteRow | null;
  assignments: AssignmentRow[];
}> => {
  const membersPromise = admin
    .from('nonprofit_team')
    .select(
      'id, profile_id, role, operator_role, status, job_title, profiles:profiles_public(full_name, first_name)',
    )
    .eq('nonprofit_id', nonprofitId)
    .eq('status', 'active');

  const routePromise = capabilityKey
    ? admin
        .from('org_capability_routes')
        .select('capability_key, approver_position_id, escalation_position_id, status')
        .eq('nonprofit_id', nonprofitId)
        .eq('capability_key', capabilityKey)
        .neq('status', 'inactive')
        .maybeSingle()
    : Promise.resolve({ data: null, error: null });

  const assignmentsPromise = capabilityKey
    ? admin
        .from('org_position_assignments')
        .select('position_id, team_member_id, profile_id, status, ended_at')
        .eq('nonprofit_id', nonprofitId)
        .is('ended_at', null)
    : Promise.resolve({ data: [], error: null });

  const [membersRes, routeRes, assignmentsRes] = await Promise.all([
    membersPromise,
    routePromise,
    assignmentsPromise,
  ]);

  const members = ((membersRes.data ?? []) as Array<Record<string, unknown>>).map((row) => {
    // profiles_public arrives as an array (PostgREST embed) or a single object;
    // normalize to flat name fields without inventing anything.
    const profileEmbed = row.profiles;
    const profile = Array.isArray(profileEmbed)
      ? (profileEmbed[0] as Record<string, unknown> | undefined)
      : (profileEmbed as Record<string, unknown> | undefined);
    return {
      id: String(row.id ?? ''),
      profile_id: (row.profile_id as string | null) ?? null,
      role: (row.role as string | null) ?? null,
      operator_role: (row.operator_role as string | null) ?? null,
      status: (row.status as string | null) ?? null,
      job_title: (row.job_title as string | null) ?? null,
      full_name: (profile?.full_name as string | null) ?? null,
      first_name: (profile?.first_name as string | null) ?? null,
    } satisfies TeamMemberRow;
  });

  return {
    members,
    route: (routeRes.data as CapabilityRouteRow | null) ?? null,
    assignments: (assignmentsRes.data as AssignmentRow[] | null) ?? [],
  };
};

/**
 * Resolve a member from a capability-route position id: find the active
 * assignment on that position, then the matching active team member. Returns
 * null when the tier is vacant (no active assignment) or the member is gone, so
 * the caller can fall through to the next tier.
 */
export const memberForPosition = (
  positionId: string | null,
  assignments: AssignmentRow[],
  membersById: Map<string, TeamMemberRow>,
  membersByProfileId: Map<string, TeamMemberRow>,
): TeamMemberRow | null => {
  if (!positionId) return null;
  const assignment = assignments.find(
    (candidate) => candidate.position_id === positionId && isActiveAssignment(candidate),
  );
  if (!assignment) return null;
  const byTeamMember = assignment.team_member_id
    ? membersById.get(assignment.team_member_id)
    : undefined;
  const member =
    byTeamMember ??
    (assignment.profile_id ? membersByProfileId.get(assignment.profile_id) : undefined);
  if (!member || !isActiveMember(member)) return null;
  return member;
};

/** Build the by-id / by-profile lookup maps used for route-tier resolution. */
export const buildMemberLookups = (
  activeMembers: TeamMemberRow[],
): { membersById: Map<string, TeamMemberRow>; membersByProfileId: Map<string, TeamMemberRow> } => ({
  membersById: new Map(activeMembers.map((m) => [m.id, m])),
  membersByProfileId: new Map(
    activeMembers
      .filter((m) => cleanString(m.profile_id))
      .map((m) => [cleanString(m.profile_id), m]),
  ),
});
