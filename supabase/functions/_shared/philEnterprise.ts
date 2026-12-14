import { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { getSupabaseClient } from './domainRouter.ts';
import { createPerceivePort } from './perceivePort.ts';
import { projectCrossPillarFromSnapshot } from './crossPillarSnapshot.ts';
import {
  buildNonprofitTeamRosterMemoryEntries,
  type TeamMemberRow,
} from './philEnterpriseTeamRoster.ts';
import { OPERATOR_ROLE_RANK } from './philOperatorRoleRank.ts';
import { isPhilPhasedOperatorEnabled } from './philOperatorFeatureFlag.ts';
import {
  MEMORY_SELECT_COLUMNS,
  RUN_SELECT_COLUMNS,
  WORK_ITEM_SELECT_COLUMNS,
} from './philEnterprise/contracts.ts';
import {
  getEffectiveOperatorRole,
  hasOperatorRole,
  loadVisibleMemoryEntries,
  MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE,
  requireMembership,
  requireOperatorAccess,
} from './philEnterprise/membership.ts';
import { loadOperationalOrg } from './philEnterprise/operationalOrg.ts';
import {
  listContextAssets,
  loadConversationForRuntime,
  loadPhilMemberContext,
  loadPhilUserProfile,
} from './philEnterprise/runtimeLoaders.ts';
import { resolveCapabilityRoute } from './philEnterprise/capabilityRoute.ts';
import { buildMemoryBundle, isMemoryExpired } from './philEnterprise/memoryRetrieval.ts';
import { buildOrgMemoryEntries } from './philEnterprise/orgMemoryEntries.ts';
import { buildPersonalMemoryEntries } from './philEnterprise/personalMemoryEntries.ts';
import { buildRuntimeVersion } from './philEnterprise/runtimeVersion.ts';

export {
  MEMORY_SELECT_COLUMNS,
  RUN_SELECT_COLUMNS,
  WORK_ITEM_SELECT_COLUMNS,
} from './philEnterprise/contracts.ts';
export {
  getEffectiveOperatorRole,
  hasOperatorRole,
  loadVisibleMemoryEntries,
  MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE,
  requireMembership,
  requireOperatorAccess,
} from './philEnterprise/membership.ts';
export { loadOperationalOrg } from './philEnterprise/operationalOrg.ts';
export { resolveCapabilityRoute } from './philEnterprise/capabilityRoute.ts';
export { buildMemoryBundle } from './philEnterprise/memoryRetrieval.ts';
export { buildRuntimeVersion } from './philEnterprise/runtimeVersion.ts';

export { OPERATOR_ROLE_RANK };

const ADMIN_OPERATOR_ROLES = new Set(['approver', 'admin', 'owner']);

/**
 * Loads the bounded memory bundle, org runtime, conversation row, and task state for one Phil turn.
 * Persistence owners: see `.agent/phil-persistence-matrix.md`.
 */
export const loadAssistantRuntime = async (
  supabase: SupabaseClient,
  {
    nonprofitId,
    profileId,
    assistantKey,
    taskId,
    capabilityKey,
    conversationId,
  }: {
    nonprofitId: string;
    profileId: string;
    assistantKey?: string | null;
    taskId?: string | null;
    capabilityKey?: string | null;
    conversationId?: string | null;
  },
) => {
  const [membership, memoryEntriesRes, orgRes, conversationRes, userProfileRes, memberContextRes] =
    await Promise.all([
      requireMembership(nonprofitId, profileId),
      loadVisibleMemoryEntries(supabase, {
        nonprofitId,
        assistantKey,
        limit: 200,
      }),
      loadOperationalOrg(supabase, nonprofitId),
      loadConversationForRuntime(supabase, {
        nonprofitId,
        profileId,
        assistantKey,
        conversationId,
      }),
      loadPhilUserProfile(supabase, profileId),
      loadPhilMemberContext(supabase, nonprofitId, profileId),
    ]);

  if (memoryEntriesRes.error || orgRes.error) {
    return {
      data: null,
      error: memoryEntriesRes.error || orgRes.error,
    };
  }

  const activeConversation = conversationRes.data || null;
  const resolvedTaskId = taskId || activeConversation?.current_task_id || null;
  const [taskStateRes, contextAssetsRes, perceived] = await Promise.all([
    resolvedTaskId
      ? supabase
          .from('phil_tasks')
          .select(
            'id, nonprofit_id, conversation_id, profile_id, assistant_key, capability_key, title, status, goal, latest_summary, draft_state, created_at, updated_at',
          )
          .eq('id', resolvedTaskId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    listContextAssets(supabase, nonprofitId, assistantKey, resolvedTaskId),
    createPerceivePort(supabase).perceive(nonprofitId),
  ]);

  const crossPillarSnapshot = projectCrossPillarFromSnapshot(perceived.snapshot);

  // WORKING MEMORY, real row preferred over the legacy synthesis.
  //
  // `phil_memory_entries` now carries a genuine `memory_type='working'` row per
  // conversation, written each turn by `philWorkingMemory.ts`. The synthesis
  // below is retained ONLY as the fallback for a conversation that has not taken
  // a turn since the accumulator shipped, so nothing regresses on day one. It is
  // strictly worse than the row and is not a second source of truth: prod
  // introspection on 2026-08-18 found `working_summary.summary` to be a
  // byte-for-byte copy of `lastUserMessage` in 56 of 56 conversations, so what it
  // offers is the last message under a name that promises a distillation.
  //
  // Scoped to the ACTIVE conversation on purpose: working memory is the current
  // task set, so another conversation's row is not context, it is bleed.
  const realWorkingEntry = activeConversation?.id
    ? (memoryEntriesRes.data || []).find(
        (entry: any) =>
          entry.memory_type === 'working' &&
          entry.conversation_id === activeConversation.id &&
          // Expiry is checked HERE as well as in the bundle builder. Without it an
          // expired row would still win the `find`, suppress the legacy fallback,
          // and then be dropped downstream, leaving no working memory at all.
          !isMemoryExpired(entry),
      ) || null
    : null;

  const workingSummary = activeConversation?.working_summary;
  const legacyWorkingEntry =
    !realWorkingEntry &&
    workingSummary &&
    typeof workingSummary === 'object' &&
    Object.keys(workingSummary).length > 0
      ? {
          id: `working:${activeConversation.id}`,
          memory_type: 'working',
          status: 'active',
          assistant_key: assistantKey || null,
          content:
            workingSummary.summary ||
            workingSummary.lastUserMessage ||
            'Active working context available.',
          structured_payload: workingSummary,
          pinned: false,
          confidence: 0.72,
          visibility: 'private',
          entity_version: 1,
        }
      : null;

  const orgEntries = buildOrgMemoryEntries({
    nonprofitId,
    positions: orgRes.data.positions,
    assignments: orgRes.data.assignments,
    capabilityRoutes: orgRes.data.capabilityRoutes,
    reportingLines: orgRes.data.reportingLines,
  });

  const rosterEntries = buildNonprofitTeamRosterMemoryEntries({
    nonprofitId,
    teamMembers: orgRes.data.teamMembers || [],
    peerLinks: orgRes.data.teamPeerLinks || [],
  });

  const personalEntries = buildPersonalMemoryEntries({
    nonprofitId,
    assistantKey,
    userProfile: userProfileRes.data,
    memberContext: memberContextRes.data,
    contextAssets: contextAssetsRes.data || [],
  });

  const bundle = buildMemoryBundle({
    assistantKey,
    taskId: resolvedTaskId,
    entries: [
      ...(memoryEntriesRes.data || []).filter((entry: any) => entry.memory_type !== 'working'),
      ...personalEntries,
      ...orgEntries,
      ...rosterEntries,
      ...(realWorkingEntry ? [realWorkingEntry] : legacyWorkingEntry ? [legacyWorkingEntry] : []),
    ],
  });

  const visibilityContext = {
    profileId,
    teamRole: membership.role,
    operatorRole: getEffectiveOperatorRole(membership),
    canApprove: hasOperatorRole(membership, 'approver'),
    canManageMemory: hasOperatorRole(membership, 'approver'),
    visibilityEnforced: true,
  };
  const features = {
    philPhasedOperatorV1: isPhilPhasedOperatorEnabled(membership.capabilities),
  };

  const runtimeVersion = buildRuntimeVersion({
    memoryEntries: bundle.entries,
    org: orgRes.data,
    conversation: activeConversation,
    taskState: taskStateRes.data,
    userProfile: userProfileRes.data,
    memberContext: memberContextRes.data,
    contextAssets: contextAssetsRes.data || [],
  });

  return {
    data: {
      generatedAt: new Date().toISOString(),
      runtimeVersion,
      memoryBundle: bundle,
      memoryTrace: bundle.trace,
      memoryCounts: {
        total: bundle.entries.length,
        byType: bundle.counts,
      },
      org: orgRes.data,
      conversation: activeConversation,
      userProfile: userProfileRes.data || null,
      memberContext: memberContextRes.data || null,
      taskState: taskStateRes.data || null,
      contextAssets: contextAssetsRes.data || [],
      approvalRoute: resolveCapabilityRoute({
        capabilityKey,
        positions: orgRes.data.positions,
        assignments: orgRes.data.assignments,
        capabilityRoutes: orgRes.data.capabilityRoutes,
      }),
      features,
      visibilityContext,
      crossPillarSnapshot,
      queryCount: crossPillarSnapshot ? 15 : 7,
      bundlePayloadBytes: new TextEncoder().encode(JSON.stringify(bundle)).length,
    },
    error: taskStateRes.error || contextAssetsRes.error || null,
  };
};

export const appendGovernanceEvent = async (
  supabase: SupabaseClient,
  payload: Record<string, any>,
) => {
  const { error } = await supabase.from('phil_governance_events').insert({
    nonprofit_id: payload.nonprofit_id,
    assistant_key: payload.assistant_key || 'phil',
    actor_id: payload.actor_id || null,
    actor_team_member_id: payload.actor_team_member_id || null,
    actor_role: payload.actor_role || null,
    action_name: payload.action_name,
    target_type: payload.target_type,
    target_id: payload.target_id,
    runtime_version: payload.runtime_version || null,
    route_snapshot: payload.route_snapshot || {},
    payload: payload.payload || {},
  });

  return { error };
};
