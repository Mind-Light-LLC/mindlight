import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DATA CENSUS API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Checks what data is actually populated in a nonprofit's database
 * across all domains. This provides AI assistants with concrete awareness
 * of data availability before they respond.
 */

export const getDataCensus = async (nonprofitId: string) => {
  if (!nonprofitId) return null;

  try {
    // Run all count queries in parallel for speed
    const [
      eventsResult,
      donorsResult,
      financialsResult,
      grantsResult,
      teamResult,
      campaignsResult,
      programsResult,
    ] = await Promise.all([
      api.query('nonprofit_events', (q: any) =>
        q.select('*', { count: 'exact', head: true }).eq('nonprofit_id', nonprofitId),
      ),
      api.query('donations', (q: any) =>
        q.select('*', { count: 'exact', head: true }).eq('nonprofit_id', nonprofitId),
      ),
      api.query('financial_transactions', (q: any) =>
        q.select('*', { count: 'exact', head: true }).eq('nonprofit_id', nonprofitId),
      ),
      api.query('nonprofit_grant_applications', (q: any) =>
        q.select('*', { count: 'exact', head: true }).eq('nonprofit_id', nonprofitId),
      ),
      api.query('nonprofit_team', (q: any) =>
        q.select('*', { count: 'exact', head: true }).eq('nonprofit_id', nonprofitId),
      ),
      api.query('campaigns', (q: any) =>
        q.select('*', { count: 'exact', head: true }).eq('nonprofit_id', nonprofitId),
      ),
      api.query('nonprofit_programs', (q: any) =>
        q.select('*', { count: 'exact', head: true }).eq('nonprofit_id', nonprofitId),
      ),
    ]);

    const census = {
      events: { count: eventsResult.count || 0, hasData: (eventsResult.count || 0) > 0 },
      donors: { count: donorsResult.count || 0, hasData: (donorsResult.count || 0) > 0 },
      financials: {
        count: financialsResult.count || 0,
        hasData: (financialsResult.count || 0) > 0,
      },
      grants: { count: grantsResult.count || 0, hasData: (grantsResult.count || 0) > 0 },
      team: { count: teamResult.count || 0, hasData: (teamResult.count || 0) > 0 },
      campaigns: { count: campaignsResult.count || 0, hasData: (campaignsResult.count || 0) > 0 },
      programs: { count: programsResult.count || 0, hasData: (programsResult.count || 0) > 0 },
      timestamp: new Date().toISOString(),
    };

    return census;
  } catch (error) {
    console.error('[DataCensus] Error fetching census:', error);
    return null;
  }
};
