/**
 * The run list and the insights summary of `philGovernanceActions` (`run-list`,
 * `insights`), moved out of philGovernanceActionHandlers.ts to shrink it toward the
 * modularity cap. That file spreads this map back in at the same position, so the key
 * order and every entry are unchanged.
 */
import { RUN_SELECT_COLUMNS } from '../philEnterprise.ts';
import { getAuthenticatedActor } from '../philApiSession.ts';

export const runAndInsightActions = {
  'run-list': async (body: Record<string, any>, req: Request) => {
    if (!body.nonprofitId) throw new Error('nonprofitId is required');
    const filters = body.filters || {};
    const limit = Math.min(Math.max((filters.limit as number) || 50, 1), 100);
    const cursor = (filters.cursor as string | null | undefined) || null;

    const { requestSupabase } = await getAuthenticatedActor(req, body.nonprofitId, 'viewer');
    let query = requestSupabase
      .from('phil_assistant_runs')
      .select(RUN_SELECT_COLUMNS)
      .eq('nonprofit_id', body.nonprofitId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit);

    if (filters.assistantKey) query = query.eq('assistant_key', filters.assistantKey as string);
    if (filters.conversationId)
      query = query.eq('conversation_id', filters.conversationId as string);
    if (filters.status) query = query.eq('run_status', filters.status as string);
    if (cursor) query = query.lt('created_at', cursor);

    const { data, error } = await query;
    if (error) throw error;

    return {
      runs: data || [],
      nextCursor:
        data && data.length === limit
          ? (data[data.length - 1] as { created_at: string })?.created_at || null
          : null,
    };
  },

  insights: async (body: Record<string, any>, req: Request) => {
    const { nonprofitId } = body;
    if (!nonprofitId) throw new Error('nonprofitId is required');

    const { serviceSupabase } = await getAuthenticatedActor(req, nonprofitId, 'viewer');
    const [totalDonations, grantApplications] = await Promise.all([
      serviceSupabase.from('donations').select('amount').eq('nonprofit_id', nonprofitId),
      serviceSupabase
        .from('nonprofit_grant_applications')
        .select('status')
        .eq('nonprofit_id', nonprofitId),
    ]);
    if (totalDonations.error) throw totalDonations.error;
    if (grantApplications.error) throw grantApplications.error;

    const totalAmount = ((totalDonations.data as { amount?: number }[]) || []).reduce(
      (sum, donation) => sum + (donation.amount || 0),
      0,
    );

    const grantsByStatus = ((grantApplications.data as { status?: string }[]) || []).reduce(
      (acc: Record<string, number>, grant) => {
        const status = grant.status || 'unknown';
        acc[status] = (acc[status] || 0) + 1;
        return acc;
      },
      {},
    );

    const activeGrants = ((grantApplications.data as { status?: string }[]) || []).filter(
      (grant) => !['declined', 'dismissed', 'archived'].includes(grant.status || ''),
    ).length;

    return {
      financials: {
        totalDonations: totalAmount,
        activeGrants,
        grantsByStatus,
      },
    };
  },
};
