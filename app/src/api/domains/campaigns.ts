import api from '@api/client';
import { broadcastDashboardEntityCreated, withCurrentUserAsCreator } from './entityCreation';
import { APPLICATIONS_ENRICHED_SELECT } from './grants/grantsApi';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CAMPAIGNS DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 */

/** PostgREST embed: use the FK that exists on `campaigns` (linked_program_id → nonprofit_programs). */
const CAMPAIGN_SELECT = '*, program:nonprofit_programs!campaigns_linked_program_id_fkey(id, name)';

export const campaignsApi = {
  campaignSelect: CAMPAIGN_SELECT,

  /**
   * Campaign money DERIVED FROM GIFTS, via the `campaign_totals` view.
   *
   * Read this, never `campaigns.raised`. That column is stored and nothing
   * recomputes it: on 2026-08-04 all three live campaigns displayed a total with
   * ZERO gifts behind it, while $120,100 of real gifts sat attributed to campaign
   * names that had no row. The view joins on `donations.campaign_id`, so its
   * answer is the gifts or it is nothing.
   *
   * A campaign with no attributed gifts returns `raised_derived: 0` and
   * `gifts_count: 0`. That is a true zero, and callers must present it as
   * "nothing attributed yet" rather than as a fundraising result. Use
   * `unattributedGiftLabels` to explain WHY it is zero.
   */
  derivedTotals: (nonprofitId: string) =>
    api.query('campaign_totals', (q) =>
      q
        .select(
          'campaign_id, raised_derived, gifts_count, donor_count_derived, average_gift, first_gift_at, last_gift_at',
        )
        .eq('nonprofit_id', nonprofitId),
    ),

  /**
   * Gift labels that name no campaign, grouped with their money.
   *
   * This is the other half of the story and the reason a derived total can read
   * zero while the organisation has clearly raised money. `donations.campaign` is
   * legacy free text; where it names a campaign that has no row, the gift cannot
   * be attributed and the campaign cannot report it.
   *
   * Returns raw rows for the caller to group, because grouping is presentation
   * and PostgREST cannot aggregate here without an RPC. The row count is bounded
   * by the gift count, which is why the caller passes a limit.
   */
  unattributedGiftLabels: (nonprofitId: string, limit = 2000) =>
    api.query('donations', (q) =>
      q
        .select('campaign, amount')
        .eq('nonprofit_id', nonprofitId)
        .is('campaign_id', null)
        .not('campaign', 'is', null)
        .limit(limit),
    ),

  list: (nonprofitId: string) =>
    api.list(
      'campaigns',
      { nonprofit_id: nonprofitId },
      {
        select: CAMPAIGN_SELECT,
        orderBy: 'created_at',
      },
    ),

  /**
   * List campaigns ordered descending (newest first).
   */
  listOrdered: async (nonprofitId: string) => {
    const primary = await api.query('campaigns', (q: any) =>
      q
        .select(CAMPAIGN_SELECT)
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false }),
    );
    if (!primary.error) {
      return primary;
    }
    const msg = String((primary.error as Error)?.message || '');
    if (
      msg.includes('Could not find a relationship') ||
      msg.includes('schema cache') ||
      msg.includes('PGRST')
    ) {
      return api.query('campaigns', (q: any) =>
        q.select('*').eq('nonprofit_id', nonprofitId).order('created_at', { ascending: false }),
      );
    }
    return primary;
  },

  /**
   * Fetch completed donations for a nonprofit.
   */
  fetchDonations: (nonprofitId: string) =>
    api.query('donations', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId).eq('status', 'completed'),
    ),

  /**
   * Fetch grant applications for a nonprofit.
   *
   * Uses `APPLICATIONS_ENRICHED_SELECT` because this write lands on
   * `queryKeys.grants.applications`, which the Grants board also reads. See the
   * constant for what a narrower select here did to that board.
   */
  fetchGrantApplications: (nonprofitId: string) =>
    api.query('nonprofit_grant_applications', (q: any) =>
      q.select(APPLICATIONS_ENRICHED_SELECT).eq('nonprofit_id', nonprofitId),
    ),

  update: (id: string | number, data: Record<string, unknown>) => api.update('campaigns', id, data),

  create: async (data: Record<string, unknown>) => {
    const payload = await withCurrentUserAsCreator(data);
    const result = await api.create('campaigns', payload);

    if (result?.data) {
      broadcastDashboardEntityCreated({
        entityType: 'campaign',
        nonprofitId: result.data.nonprofit_id || payload.nonprofit_id,
        record: result.data,
      });
    }

    return result;
  },

  delete: (id: string | number) => api.delete('campaigns', id),

  /**
   * Relationship-first links from a fundraiser to other workspace records
   * (`campaign_entities`: program | event | grant | custom).
   */
  listCampaignEntities: (campaignId: string) =>
    api.list(
      'campaign_entities',
      { campaign_id: campaignId },
      { orderBy: 'created_at', ascending: true },
    ),

  createCampaignEntity: (payload: {
    campaign_id: string;
    entity_type: 'program' | 'event' | 'grant' | 'custom';
    entity_id: string;
  }) => api.create('campaign_entities', payload),

  deleteCampaignEntity: (linkId: string) => api.delete('campaign_entities', linkId),

  /** Query campaigns with custom builder. */
  queryCampaigns: (builder: (q: any) => any) => api.query('campaigns', builder),
};
