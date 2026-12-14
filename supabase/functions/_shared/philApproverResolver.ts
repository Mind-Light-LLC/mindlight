/**
 * Deterministic, server-only approver resolution for Phil-drafted work items
 * (Phase 2, team-aware task handoff).
 *
 * Given a nonprofit, an optional capability key, the proposer, and an optional
 * model-named target, this resolves WHO should sign off a drafted work item,
 * grounded strictly in `nonprofit_team`, `org_capability_routes`,
 * `org_positions`, and `org_position_assignments`. It NEVER trusts a raw
 * approver id from the model: a model-named target is only ever VALIDATED
 * against active membership and sufficient operator_role; on mismatch we reject
 * it and the caller falls back to deterministic resolution.
 *
 * Resolution order (decisions.md #1: operator_role core, capability route as a
 * clean first tier):
 *   1. capability_route: route -> approver/escalation position -> active
 *      assignment -> member.
 *   2. operator_role fallback: the lowest-ranked active member whose
 *      operator_role >= approver, excluding the proposer.
 * If neither yields an approver other than the proposer, we return a typed
 * `none` so the caller can apply the no-approver fallback policy
 * (decisions.md #4: solo/owner self-approves; multi-member-no-approver blocks).
 *
 * Pure helpers + the roster/route read live in `philApproverResolverShared.ts`
 * (kept separate so each module stays under the modularity target). That module
 * is `deno check`-clean and imports the rank map from the narrow
 * `philOperatorRoleRank.ts`, never from `philEnterprise.ts` (which carries two
 * pre-existing type errors). No `any`. Deno strict.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  buildMemberLookups,
  canApprove,
  cleanString,
  displayNameFor,
  effectiveOperatorRole,
  isActiveMember,
  loadResolutionInputs,
  memberForPosition,
  rankOf,
  type ApproverListEntry,
  type TeamMemberRow,
} from './philApproverResolverShared.ts';

export type { ApproverListEntry, TeamMemberRow } from './philApproverResolverShared.ts';

/** Where Phil thinks an approver should come from (model-named target). */
export type ModelNamedTarget = {
  /** A profile id the model surfaced from chat. NEVER trusted as-is. */
  modelNamedTargetProfileId?: string | null;
  /** A free-text name the model surfaced from chat. Matched by display name. */
  modelNamedTargetName?: string | null;
};

export type ResolveApproverInput = ModelNamedTarget & {
  nonprofitId: string;
  capabilityKey?: string | null;
  /** Proposer's profile id; excluded from auto-resolution unless sole approver. */
  requestedByProfileId: string;
};

/** A resolved approver and how we got there. */
export type ResolvedApprover = {
  kind: 'resolved';
  approverProfileId: string;
  approverTeamMemberId: string;
  approverRole: string;
  via: 'capability_route' | 'operator_role';
  /** Compact, auditable snapshot of the resolution path. */
  routeSnapshot: Record<string, unknown>;
};

/** No approver could be resolved; the reason tells the caller what to do. */
export type NoApprover = {
  kind: 'none';
  reason: 'solo_org' | 'no_approver_role' | 'self_only';
};

/** The model named a target we could not validate; deterministic fallback ran. */
export type RejectedModelTarget = {
  kind: 'rejected_model_target';
  reason: string;
};

export type ApproverResolution = ResolvedApprover | NoApprover | RejectedModelTarget;

const buildResolved = (
  member: TeamMemberRow,
  via: ResolvedApprover['via'],
  routeSnapshot: Record<string, unknown>,
): ResolvedApprover => ({
  kind: 'resolved',
  approverProfileId: cleanString(member.profile_id),
  approverTeamMemberId: member.id,
  approverRole: effectiveOperatorRole(member),
  via,
  routeSnapshot,
});

/**
 * Validate a model-named target against the active roster. The model is allowed
 * to *suggest* a person, never to assert one: we only accept the target if it
 * resolves to an active member who can approve. Returns the validated member,
 * or a `RejectedModelTarget` describing why we did not trust it.
 */
const validateModelNamedTarget = (
  target: ModelNamedTarget,
  members: TeamMemberRow[],
  requestedByProfileId: string,
): { member: TeamMemberRow } | RejectedModelTarget | null => {
  const profileId = cleanString(target.modelNamedTargetProfileId);
  const name = cleanString(target.modelNamedTargetName).toLowerCase();
  if (!profileId && !name) return null; // no target supplied

  let candidate: TeamMemberRow | undefined;
  if (profileId) {
    candidate = members.find((m) => cleanString(m.profile_id) === profileId);
  }
  if (!candidate && name) {
    const matches = members.filter(
      (m) =>
        cleanString(m.full_name).toLowerCase() === name ||
        cleanString(m.first_name).toLowerCase() === name,
    );
    // Only accept an unambiguous single match by name; never guess between two.
    if (matches.length === 1) candidate = matches[0];
    else if (matches.length > 1) {
      return {
        kind: 'rejected_model_target',
        reason:
          'Named approver is ambiguous (more than one active member matches); resolved deterministically instead.',
      };
    }
  }

  if (!candidate) {
    return {
      kind: 'rejected_model_target',
      reason:
        'Named approver is not an active member of this nonprofit; resolved deterministically instead.',
    };
  }
  if (!isActiveMember(candidate)) {
    return {
      kind: 'rejected_model_target',
      reason: 'Named approver is not active on this nonprofit; resolved deterministically instead.',
    };
  }
  if (!canApprove(candidate)) {
    return {
      kind: 'rejected_model_target',
      reason:
        'Named approver does not hold an approver-tier role; resolved deterministically instead.',
    };
  }
  if (cleanString(candidate.profile_id) === requestedByProfileId) {
    return {
      kind: 'rejected_model_target',
      reason:
        'Named approver is the proposer; a separate approver is required, resolved deterministically instead.',
    };
  }
  return { member: candidate };
};

/** Walk the capability route's approver then escalation tier for an approver. */
const resolveViaCapabilityRoute = (
  route: { approver_position_id: string | null; escalation_position_id: string | null },
  assignments: Parameters<typeof memberForPosition>[1],
  activeMembers: TeamMemberRow[],
  capabilityKey: string,
  requestedByProfileId: string,
): ResolvedApprover | null => {
  const { membersById, membersByProfileId } = buildMemberLookups(activeMembers);
  const tiers: Array<{ tier: string; positionId: string | null }> = [
    { tier: 'approver_position', positionId: route.approver_position_id },
    { tier: 'escalation_position', positionId: route.escalation_position_id },
  ];
  for (const { tier, positionId } of tiers) {
    const member = memberForPosition(positionId, assignments, membersById, membersByProfileId);
    if (member && canApprove(member) && cleanString(member.profile_id) !== requestedByProfileId) {
      return buildResolved(member, 'capability_route', {
        tier,
        capabilityKey,
        positionId,
        approverTeamMemberId: member.id,
      });
    }
  }
  return null;
};

/**
 * Resolve the approver for a drafted work item. Deterministic and server-only.
 *
 * Contract: see module header. The model never supplies a raw approver id that
 * reaches the work item; at most it supplies a target that is validated here.
 */
export const resolveApprover = async (
  admin: SupabaseClient,
  input: ResolveApproverInput,
): Promise<ApproverResolution> => {
  const capabilityKey = cleanString(input.capabilityKey) || null;
  const requestedByProfileId = cleanString(input.requestedByProfileId);

  const { members, route, assignments } = await loadResolutionInputs(
    admin,
    input.nonprofitId,
    capabilityKey,
  );
  const activeMembers = members.filter(isActiveMember);

  // Solo org: only the proposer (or nobody) is on file -> no separate approver.
  const othersOnTeam = activeMembers.filter(
    (m) => cleanString(m.profile_id) !== requestedByProfileId,
  );
  if (othersOnTeam.length === 0) {
    return { kind: 'none', reason: 'solo_org' };
  }

  // 0. Model-named target: validate (never trust raw). A VALID target
  //    short-circuits; a rejection is recorded and we fall through to
  //    deterministic tiers.
  let rejection: RejectedModelTarget | null = null;
  const validated = validateModelNamedTarget(input, activeMembers, requestedByProfileId);
  if (validated && 'member' in validated) {
    return buildResolved(validated.member, 'operator_role', {
      tier: 'model_named_target_validated',
      capabilityKey,
      approverTeamMemberId: validated.member.id,
    });
  }
  if (validated && validated.kind === 'rejected_model_target') {
    rejection = validated;
  }

  // 1. Capability route: approver position, then escalation position.
  if (capabilityKey && route) {
    const routed = resolveViaCapabilityRoute(
      route,
      assignments,
      activeMembers,
      capabilityKey,
      requestedByProfileId,
    );
    if (routed) return routed;
  }

  // 2. operator_role fallback: lowest-ranked active approver-tier member that is
  //    not the proposer. "Lowest-ranked" routes to the least-senior sufficient
  //    approver (an approver before an owner) and keeps escalation for explicit
  //    routes. Deterministic tie-break by team member id.
  const eligibleApprovers = othersOnTeam.filter(canApprove);
  if (eligibleApprovers.length > 0) {
    const chosen = [...eligibleApprovers].sort((a, b) => {
      const byRank = rankOf(a) - rankOf(b);
      if (byRank !== 0) return byRank;
      return a.id.localeCompare(b.id);
    })[0];
    return buildResolved(chosen, 'operator_role', {
      tier: 'operator_role_fallback',
      capabilityKey,
      approverTeamMemberId: chosen.id,
    });
  }

  // No other member can approve. If the proposer can, they are the sole
  // approver (self_only); otherwise the org has members but no approver role.
  if (rejection) return rejection;
  const proposer = activeMembers.find((m) => cleanString(m.profile_id) === requestedByProfileId);
  if (proposer && canApprove(proposer)) {
    return { kind: 'none', reason: 'self_only' };
  }
  return { kind: 'none', reason: 'no_approver_role' };
};

/**
 * Read path for the `list_approvers` tool and any honest "who approves this"
 * statement. Returns the real approver-tier members for the org, surfacing a
 * capability route's resolved approver/escalation first when a capability key is
 * given. Grounded in membership; empty array when none.
 */
export const listApprovers = async (
  admin: SupabaseClient,
  input: { nonprofitId: string; capabilityKey?: string | null },
): Promise<ApproverListEntry[]> => {
  const capabilityKey = cleanString(input.capabilityKey) || null;
  const { members, route, assignments } = await loadResolutionInputs(
    admin,
    input.nonprofitId,
    capabilityKey,
  );
  const activeMembers = members.filter(isActiveMember);

  const entries: ApproverListEntry[] = [];
  const seen = new Set<string>();

  const pushEntry = (member: TeamMemberRow, via: ApproverListEntry['via']): void => {
    if (seen.has(member.id)) return;
    seen.add(member.id);
    entries.push({
      profileId: cleanString(member.profile_id),
      teamMemberId: member.id,
      displayName: displayNameFor(member),
      role: effectiveOperatorRole(member),
      via,
      ...(capabilityKey ? { capabilityKey } : {}),
    });
  };

  // Route-specific approver(s) first.
  if (capabilityKey && route) {
    const { membersById, membersByProfileId } = buildMemberLookups(activeMembers);
    for (const positionId of [route.approver_position_id, route.escalation_position_id]) {
      const member = memberForPosition(positionId, assignments, membersById, membersByProfileId);
      if (member && canApprove(member)) pushEntry(member, 'capability_route');
    }
  }

  // Then every other approver-tier member (operator_role source of truth), most
  // senior first for a readable list.
  const fallbackApprovers = activeMembers
    .filter((m) => canApprove(m) && !seen.has(m.id))
    .sort((a, b) => rankOf(b) - rankOf(a) || a.id.localeCompare(b.id));
  for (const member of fallbackApprovers) pushEntry(member, 'operator_role');

  return entries;
};
