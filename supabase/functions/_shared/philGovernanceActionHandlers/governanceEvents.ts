/**
 * The governance event log read of `philGovernanceActions` (`governance-events-list`),
 * moved out of philGovernanceActionHandlers.ts to shrink it toward the modularity cap.
 * That file spreads this map back in at the same position, so the key order and the
 * entry are unchanged.
 */
import { getAuthenticatedActor } from '../philApiSession.ts';

export const governanceEventActions = {
  'governance-events-list': async (body: Record<string, any>, req: Request) => {
    if (!body.nonprofitId) throw new Error('nonprofitId is required');
    const limit = Math.min(80, Math.max(5, Number(body.limit) || 40));
    const memoryWorkflowOnly = body.memoryWorkflowOnly === true;
    const { requestSupabase } = await getAuthenticatedActor(req, body.nonprofitId, 'viewer');
    let query = requestSupabase
      .from('phil_governance_events')
      .select('id, created_at, action_name, actor_id, target_type, target_id, payload')
      .eq('nonprofit_id', body.nonprofitId);
    if (memoryWorkflowOnly) {
      query = query.eq('target_type', 'phil_memory_entries');
    }
    const { data, error } = await query.order('created_at', { ascending: false }).limit(limit);
    if (error) throw error;
    return { events: data || [] };
  },
};
