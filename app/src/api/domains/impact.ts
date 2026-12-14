import api from '@api/client';
import { supabase } from '@lib/supabaseClient';
import { groupTicketSeatsIntoOrders } from '@/lib/ticketing';
import { fetchOrgUnderstanding, requestBlueprintDraft } from './blueprintDraft';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * IMPACT DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Covers: donor impact portfolio, donation pipeline tracking, badges,
 *         saved nonprofits, social sharing, and campaign needs.
 *
 * This is the core product API — Individual Impact Measurement.
 */

export const impactApi = {
  // ── Donor Impact Portfolio ────────────────────────────────────────

  /** Get the computed impact score for a user */
  getImpactScore: (profileId: string) =>
    api.rpc('get_impact_score', { target_profile_id: profileId }),

  /** Get all donations for a donor with nonprofit details */
  getDonorDonations: (profileId: string) =>
    api.list(
      'donations',
      { profile_id: profileId },
      {
        select:
          '*, nonprofits:nonprofits_public(name, logo_url, impact_item_name, impact_item_cost, category)',
        orderBy: 'created_at',
      },
    ),

  /** Get alternative: donations linked via donor_id */
  getDonorDonationsByDonorId: (donorId) =>
    api.list(
      'donations',
      { donor_id: donorId },
      {
        select:
          '*, nonprofits:nonprofits_public(name, logo_url, impact_item_name, impact_item_cost, category)',
        orderBy: 'created_at',
      },
    ),

  // ── Donation Pipeline Tracking ───────────────────────────────────

  /** Get all pipeline tracking entries for a donor */
  getDonorPipeline: (profileId: string) =>
    api.list(
      'donation_impact_tracking',
      { donor_profile_id: profileId },
      {
        select:
          '*, campaign_needs(item_name, item_unit_cost, quantity_needed, quantity_funded, description, cover_image_url), campaigns(name, status, goal, raised), nonprofits:nonprofits_public(name, logo_url)',
        orderBy: 'created_at',
      },
    ),

  /** Get pipeline tracking for a specific donation */
  getDonationPipeline: (donationId) =>
    api.list(
      'donation_impact_tracking',
      { donation_id: donationId },
      {
        select:
          '*, campaign_needs(item_name, item_unit_cost, quantity_needed, quantity_funded, description, cover_image_url), campaigns(name, status, goal, raised), nonprofits:nonprofits_public(name, logo_url)',
      },
    ),

  /** Get a single tracking record */
  getTrackingRecord: (trackingId) =>
    api.get('donation_impact_tracking', trackingId, {
      select:
        '*, campaign_needs(*), campaigns(name, status), nonprofits:nonprofits_public(name, logo_url)',
    }),

  /** Create a tracking record after a donation */
  createTracking: (trackingData) => api.insert('donation_impact_tracking', trackingData),

  /** Update tracking status (nonprofit side) */
  updateTrackingStatus: (trackingId, updates) =>
    api.update('donation_impact_tracking', trackingId, updates),

  /** Add an update message to a tracking record */
  addTrackingUpdate: async (trackingId, update) => {
    // Fetch current updates first
    const { data: current } = await api.get('donation_impact_tracking', trackingId);
    if (!current) return { error: new Error('Tracking record not found') };

    const existingUpdates = current.updates || [];
    const newUpdate = {
      timestamp: new Date().toISOString(),
      ...update,
    };

    return api.update('donation_impact_tracking', trackingId, {
      updates: [...existingUpdates, newUpdate],
    });
  },

  // ── Campaign Needs (Nonprofit Side) ─────────────────────────────

  /** List all needs for a campaign */
  listCampaignNeeds: (campaignId) =>
    api.list(
      'campaign_needs',
      { campaign_id: campaignId },
      {
        orderBy: 'sort_order',
        ascending: true,
      },
    ),

  /** List all needs for a nonprofit across campaigns */
  listNonprofitNeeds: (nonprofitId: string) =>
    api.list(
      'campaign_needs',
      { nonprofit_id: nonprofitId },
      {
        select: '*, campaigns(name, status)',
        orderBy: 'created_at',
      },
    ),

  /** Create a new campaign need */
  createCampaignNeed: (need) => api.insert('campaign_needs', need),

  /** Update a campaign need */
  updateCampaignNeed: (needId, updates) => api.update('campaign_needs', needId, updates),

  /** Delete a campaign need */
  deleteCampaignNeed: (needId) => api.delete('campaign_needs', needId),

  // ── Impact Badges ────────────────────────────────────────────────

  /** Get all badges for a user */
  getDonorBadges: (profileId: string) =>
    api.list(
      'impact_badges',
      { profile_id: profileId },
      {
        orderBy: 'earned_at',
      },
    ),

  /** Award a badge to a user (idempotent due to UNIQUE constraint) */
  awardBadge: (badgeData) => api.insert('impact_badges', badgeData),

  // ── Social Sharing ───────────────────────────────────────────────

  /** Record that a user shared something */
  recordShare: (shareData) => api.insert('impact_shares', shareData),

  /** Get all shares by a user */
  getDonorShares: (profileId: string) =>
    api.list(
      'impact_shares',
      { profile_id: profileId },
      {
        orderBy: 'shared_at',
      },
    ),

  // ── Saved Nonprofits ─────────────────────────────────────────────

  /** Get all saved nonprofits for a user */
  getSavedNonprofits: (profileId: string) =>
    api.list(
      'saved_nonprofits',
      { profile_id: profileId },
      {
        select:
          '*, nonprofits:nonprofits_public(name, logo_url, category, city, state, verification_status, impact_item_name)',
        orderBy: 'saved_at',
      },
    ),

  /** Save a nonprofit */
  saveNonprofit: (profileId, nonprofitId, notes = null) =>
    api.insert('saved_nonprofits', {
      profile_id: profileId,
      nonprofit_id: nonprofitId,
      notes,
    }),

  /** Unsave a nonprofit */
  unsaveNonprofit: async (profileId, nonprofitId) => {
    // We need to find-and-delete by composite key
    const { data } = await api.list('saved_nonprofits', {
      profile_id: profileId,
      nonprofit_id: nonprofitId,
    });
    if (data && data.length > 0) {
      return api.delete('saved_nonprofits', data[0].id);
    }
    return { data: null, error: null };
  },

  // ── Events Attended ──────────────────────────────────────────────

  /** Get events a user has RSVPed to */
  getDonorEvents: (profileId: string) =>
    api.list(
      'event_rsvps',
      { profile_id: profileId },
      {
        select:
          '*, nonprofit_events(title, event_date, image_url, venue, nonprofits:nonprofits_public!nonprofit_id(name))',
        orderBy: 'created_at',
      },
    ),

  /** Get tickets purchased by user */
  getDonorTickets: async (profileId: string) => {
    const [ordersRes, ticketsRes] = await Promise.all([
      api.query('event_ticket_orders', (q: any) =>
        q
          .select('*, nonprofit_events(title, event_date, image_url, location)')
          .eq('buyer_id', profileId)
          .order('created_at', { ascending: false }),
      ),
      api.query('event_tickets', (q: any) =>
        q
          .select('*, nonprofit_events(title, event_date, image_url, location)')
          .eq('buyer_id', profileId)
          .order('created_at', { ascending: false }),
      ),
    ]);

    return {
      data: groupTicketSeatsIntoOrders(ticketsRes.data || [], ordersRes.data || []),
      error: ordersRes.error || ticketsRes.error || null,
    };
  },

  // ── Nonprofit Pipeline Management ────────────────────────────────

  /** Get all tracking records for a nonprofit (for management) */
  getNonprofitTracking: (nonprofitId: string) =>
    api.list(
      'donation_impact_tracking',
      { nonprofit_id: nonprofitId },
      {
        select: '*, campaign_needs(item_name), campaigns(name), profiles(first_name, last_name)',
        orderBy: 'created_at',
      },
    ),

  /** Batch update tracking status (e.g., mark all as "delivered") */
  batchUpdateStatus: async (trackingIds, status) => {
    const promises = trackingIds.map((id) =>
      api.update('donation_impact_tracking', id, { status }),
    );
    return Promise.allSettled(promises);
  },

  fetchOrgUnderstanding,
  requestBlueprintDraft,

  /** Ingest meeting minutes / AI notes (Google Meet, Granola, Wispr, etc.) into Phil context */
  ingestMeetingNotes: async (payload: {
    nonprofitId: string;
    title: string;
    sourceTool:
      'google_meet' | 'granola' | 'wispr' | 'otter' | 'fathom' | 'fireflies' | 'zoom_ai' | 'manual';
    content: string;
    meetingDate?: string | null;
  }): Promise<{
    data: {
      ok: boolean;
      saved?: {
        workspaceFileId: string;
        title: string;
        sourceTool: string;
        sourceLabel: string;
        decisions: string[];
        excerpt: string;
      };
    } | null;
    error: { message: string } | null;
  }> => {
    if (!supabase) return { data: null, error: { message: 'Supabase client unavailable' } };
    const { data, error } = await supabase.functions.invoke('blueprint-draft', {
      body: {
        action: 'ingest-meeting-notes',
        ...payload,
      },
    });
    if (error) return { data: null, error: { message: error.message } };
    return {
      data: (data ?? null) as {
        ok: boolean;
        saved?: {
          workspaceFileId: string;
          title: string;
          sourceTool: string;
          sourceLabel: string;
          decisions: string[];
          excerpt: string;
        };
      } | null,
      error: null,
    };
  },

  /** Trigger a Google Workspace sync to pull recent Google Meet Gemini notes and Gmail recaps */
  syncGoogleMeetNotes: async (
    nonprofitId: string,
  ): Promise<{
    data: { ok: boolean; docsSynced?: number; emailsSynced?: number } | null;
    error: { message: string } | null;
  }> => {
    if (!supabase) return { data: null, error: { message: 'Supabase client unavailable' } };
    const { data, error } = await supabase.functions.invoke('google-api', {
      body: {
        action: 'sync-workspace',
        nonprofit_id: nonprofitId,
      },
    });
    if (error) return { data: null, error: { message: error.message } };
    return {
      data: (data ?? null) as { ok: boolean; docsSynced?: number; emailsSynced?: number } | null,
      error: null,
    };
  },
};

export default impactApi;
