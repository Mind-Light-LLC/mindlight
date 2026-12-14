/**
 * The runtime and memory reads of `philGovernanceActions` (`runtime`, `memory-list`,
 * `memory-quota-status`), moved out of philGovernanceActionHandlers.ts to shrink it
 * toward the modularity cap. That file spreads this map back in at the same
 * position, so the key order and every entry are unchanged.
 */
import { loadAssistantRuntime, loadVisibleMemoryEntries } from '../philEnterprise.ts';
import { getAuthenticatedActor, getAuthenticatedUserOnly } from '../philApiSession.ts';

export const runtimeAndMemoryReadActions = {
  runtime: async (body: Record<string, any>, req: Request) => {
    if (!body.nonprofitId) throw new Error('nonprofitId is required');

    const { requestSupabase, user } = await getAuthenticatedUserOnly(req);
    const runtimeResult = await loadAssistantRuntime(requestSupabase, {
      nonprofitId: body.nonprofitId,
      profileId: user.id,
      assistantKey: body.assistantKey || 'phil',
      taskId: body.taskId || null,
      capabilityKey: body.capabilityKey || null,
      conversationId: body.conversationId ?? null,
    });

    if (runtimeResult.error || !runtimeResult.data) {
      throw runtimeResult.error || new Error('Unable to load Phil runtime.');
    }

    return runtimeResult.data;
  },

  'memory-list': async (body: Record<string, any>, req: Request) => {
    if (!body.nonprofitId) throw new Error('nonprofitId is required');

    const { requestSupabase } = await getAuthenticatedActor(req, body.nonprofitId, 'viewer');
    const f = body.filters || {};
    const result = await loadVisibleMemoryEntries(requestSupabase, {
      nonprofitId: body.nonprofitId,
      assistantKey: (f.assistantKey as string | null | undefined) || body.assistantKey || null,
      memoryType: (f.memoryType as string | null | undefined) || null,
      status: (f.status as string | null | undefined) || null,
      taskId: (f.taskId as string | null | undefined) || body.taskId || null,
      limit: (f.limit as number | undefined) || 50,
      cursor: (f.cursor as string | null | undefined) || null,
    });

    if (result.error) throw result.error;
    return {
      entries: result.data || [],
      nextCursor: result.nextCursor || null,
    };
  },

  'memory-quota-status': async (body: Record<string, any>, req: Request) => {
    const nonprofitId = body.nonprofitId as string | undefined;
    if (!nonprofitId) throw new Error('nonprofitId is required');

    const { serviceSupabase } = await getAuthenticatedActor(req, nonprofitId, 'viewer');

    const { data, error } = await serviceSupabase.rpc('phil_memory_quota_status', {
      p_nonprofit_id: nonprofitId,
    });
    if (error) throw error;
    const row = data as Record<string, unknown> | null;
    if (!row || typeof row !== 'object') {
      throw new Error('Unable to load memory quota status.');
    }
    return row;
  },
};
