import api from '@api/client';
import { normalizeTicketSeat } from '@/lib/ticketing';
import { toolkitApi } from './toolkit';
import {
  getNonprofit,
  resolveNonprofitId,
  updateNonprofit,
  queryNonprofits,
  queryTeam,
} from './nonprofits';
import { getNonprofitByPublicId, resolveDoorNonprofitId } from './nonprofitsPublicId';
import { profileApi } from './profile';
import { intelligenceApi } from './intelligence';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DASHBOARD DOMAIN API — PURE ORCHESTRATION
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * High-level data fetching for the nonprofit dashboard.
 * Coordinates multiple domain APIs into batch operations.
 *
 * All CRUD is delegated to domain modules:
 *   - Nonprofit CRUD   → nonprofits.js
 *   - Profile CRUD     → profile.js
 *
 * This module provides backward-compatible re-exports so existing
 * `dashboardApi.updateNonprofit(...)` calls continue to work during
 * the migration period.
 */

export const dashboardApi = {
  // ── Orchestration (this module's REAL job) ─────────────────────────

  /**
   * Fetch the full context for an organization: nonprofit info, team, and AI usage.
   */
  getOrganizationContext: async (nonprofitId: string) => {
    const [orgRes, teamRes, usageRes] = await Promise.all([
      getNonprofit(nonprofitId),
      api.supabase
        .from('nonprofit_team')
        .select('*, profiles:profiles_public(*)')
        .eq('nonprofit_id', nonprofitId),
      intelligenceApi.getUsageMetrics(nonprofitId).catch(() => ({ data: null })),
    ]);

    return {
      org: orgRes.data || null,
      team: teamRes.data || [],
      usage: usageRes?.data || null,
      error: orgRes.error || teamRes.error,
    };
  },

  /**
   * Org + workspace roster for users with pending_member access (billing / support UI).
   * Uses nonprofit-api (server-verified pending state + service reads) so admins-only rows
   * (nonprofit_admins) appear alongside nonprofit_team. Public profile fields only.
   */
  fetchPendingMemberOrgBillingSummary: async (nonprofitId: string) => {
    const result = await api.invoke('nonprofit-api', {
      action: 'pending-workspace-billing-preview',
      nonprofitId,
    });

    if (result.error || !result.data) {
      return { data: null, error: result.error };
    }

    const payload = result.data as {
      org: {
        id: string;
        name: string | null;
        logo_url: string | null;
        plan_type: string | null;
        contact_email: string | null;
        trial_ends_at?: string | null;
      };
      roster: Array<{
        userId: string;
        fullName: string;
        avatarUrl: string | null;
        isWorkspaceAdmin: boolean;
        roles: string[];
        jobTitle: string | null;
        department: string | null;
      }>;
      usage?: {
        daily_requests_count: number | null;
        grant_writes_monthly: number | null;
        grant_writes_reset_date?: string | null;
        pdf_exports_monthly: number | null;
        pdf_exports_reset_date?: string | null;
        file_uploads_count: number | null;
        storage_bytes: number | null;
        total_requests_all_time: number | null;
        last_request_date?: string | null;
      };
      personalUsage?: {
        philAssistantRuns30d: number;
      };
      aiLimits?: Record<string, unknown> | null;
    };

    const roster = Array.isArray(payload.roster) ? payload.roster : [];
    const top = roster[0];

    return {
      data: {
        org: payload.org,
        roster,
        usage: payload.usage ?? null,
        aiLimits: payload.aiLimits ?? null,
        personalUsage: payload.personalUsage ?? { philAssistantRuns30d: 0 },
        primaryContact: top
          ? {
              fullName: top.fullName,
              role: top.roles[0] || (top.isWorkspaceAdmin ? 'admin' : 'member'),
              jobTitle: top.jobTitle,
              avatarUrl: top.avatarUrl,
            }
          : null,
      },
      error: null,
    };
  },

  fetchWorkspaceBillingSummary: async (nonprofitId: string) => {
    const result = await api.invoke('nonprofit-api', {
      action: 'workspace-billing-summary',
      nonprofitId,
    });

    if (result.error || !result.data) {
      return { data: null, error: result.error };
    }

    const payload = result.data as {
      org: {
        id: string;
        name: string | null;
        logo_url: string | null;
        plan_type: string | null;
        contact_email: string | null;
        trial_ends_at?: string | null;
      };
      usage?: {
        daily_requests_count: number | null;
        grant_writes_monthly: number | null;
        grant_writes_reset_date?: string | null;
        pdf_exports_monthly: number | null;
        pdf_exports_reset_date?: string | null;
        file_uploads_count: number | null;
        storage_bytes: number | null;
        total_requests_all_time: number | null;
        last_request_date?: string | null;
      } | null;
      aiLimits?: Record<string, unknown> | null;
      counts?: {
        active_team_members?: number | null;
        events?: number | null;
        campaigns?: number | null;
        programs?: number | null;
      } | null;
    };

    return {
      data: {
        org: payload.org,
        usage: payload.usage ?? null,
        aiLimits: payload.aiLimits ?? null,
        counts: {
          activeTeamMembers: Number(payload.counts?.active_team_members) || 0,
          events: Number(payload.counts?.events) || 0,
          campaigns: Number(payload.counts?.campaigns) || 0,
          programs: Number(payload.counts?.programs) || 0,
        },
      },
      error: null,
    };
  },

  /**
   * Resolve the nonprofit ID for a given user.
   * Delegates to nonprofits domain.
   */
  resolveNonprofitId,

  /**
   * Return the authenticated user's current workspace access snapshot.
   * This is the single routing-oriented view of membership state:
   * active_admin, active_member, pending_member, no_org_match, platform_admin.
   */
  getMyWorkspaceAccess: async () => {
    const result = await api.invoke('nonprofit-api', { action: 'get-my-workspace-access' });
    return result as { data: Record<string, unknown> | null; error: Error | null };
  },

  /**
   * Fetch ALL dashboard module data in ONE parallel batch.
   * Returns { events, team, invitations, donations, toolkitData, tickets, rsvps }.
   */
  fetchAllModuleData: async (nonprofitId: string) => {
    const [eventsRes, teamRes, invitesRes, donationsRes, volunteersRes, peerLinksRes] =
      await api.batch([
        api.supabase
          .from('nonprofit_events')
          .select('*')
          .eq('nonprofit_id', nonprofitId)
          .order('event_date', { ascending: false }),
        api.supabase
          .from('nonprofit_team')
          .select('*, profiles:profiles_public(*)')
          .eq('nonprofit_id', nonprofitId),
        api.supabase
          .from('nonprofit_invitations')
          .select('*')
          .eq('nonprofit_id', nonprofitId)
          .eq('status', 'pending'),
        api.supabase
          .from('donations')
          .select('*')
          .eq('nonprofit_id', nonprofitId)
          .eq('status', 'completed'),
        api.supabase
          .from('nonprofit_volunteers')
          .select('*')
          .eq('nonprofit_id', nonprofitId)
          .eq('status', 'active'),
        api.supabase.from('nonprofit_team_peer_links').select('*').eq('nonprofit_id', nonprofitId),
      ]);

    const toolkitData = await toolkitApi.fetchAll(nonprofitId);

    const events = eventsRes.data || [];
    let tickets = [];
    let rsvps = [];

    if (events.length > 0) {
      const eventIds = events.map((e) => e.id);
      const [ticketRes, rsvpRes] = await api.batch([
        api.supabase.from('event_tickets').select('*').in('event_id', eventIds),
        api.supabase
          .from('event_rsvps')
          .select('*, profiles:profiles_public(*)')
          .in('event_id', eventIds),
      ]);
      tickets = (ticketRes.data || []).map(normalizeTicketSeat);
      rsvps = rsvpRes.data || [];
    }

    return {
      events,
      team: teamRes.data || [],
      teamPeerLinks: peerLinksRes.data || [],
      invitations: invitesRes.data || [],
      donations: donationsRes.data || [],
      volunteers: volunteersRes.data || [],
      toolkitData,
      tickets,
      rsvps,
    };
  },

  // ── Backward-compatible re-exports ────────────────────────────────
  // These delegate to the proper domain modules.
  // Note: Consumers should be migrated to import from the domain directly.

  // Nonprofit CRUD → nonprofits.js
  getNonprofit,
  updateNonprofit,
  queryNonprofits,
  queryTeam,

  // The one dashboard door: uuid alias first, legacy text id second
  // (nonprofitsPublicId.ts). The hook and DashboardRedirect call these before
  // the unchanged membership check in @lib/dashboardAccess.
  getNonprofitByPublicId,
  resolveDoorNonprofitId,

  // Profile CRUD → profile.js
  getProfile: profileApi.getProfile,
  queryProfiles: profileApi.queryProfiles,
  listProfiles: profileApi.listProfiles,
};

export default dashboardApi;
