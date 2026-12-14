import { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useParams, useNavigate } from 'react-router';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { dashboardApi, grantsApi, campaignsApi } from '@api';
import { queryKeys } from '@lib/queryKeys';
import type { ToolkitData } from '@api/domains';
import {
  clearClaimBootstrapState,
  clearClaimResumeState,
  clearPendingClaim,
  readPendingClaim,
} from '@lib/claimFlow';
import { captureError, trackEvent } from '@lib/monitoring';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { hasPendingClaimInStorage, resolveDashboardAccess } from '@lib/dashboardAccess';
import { readActiveWorkspaceId, writeActiveWorkspaceId } from '@lib/auth/activeWorkspace';
import { isDashboardRoute } from '@lib/auth/authHandoff';
import { useDashboardActiveTab } from '@hooks/useDashboardActiveTab';
import { useWorkspaceBus, useWorkspaceInvalidate } from '@lib/realtime';

const EMPTY_TOOLKIT_DATA: ToolkitData = {
  social: [],
  media: [],
  strategy: [],
  board: [],
  grants: [],
  outputs: [],
  volunteers: [],
};

export type FetchDashboardDataOptions = {
  /** Realtime/workspace-bus refresh: refetch without toggling global dataLoading. */
  background?: boolean;
};

interface UseDashboardDataOptions {
  /** Fires immediately once queryId resolves so active-tab chunks and queries start 1 RTT earlier. */
  onIdentityResolved?: (queryClient: QueryClient, nonprofitId: string, activeTab: string) => void;
  /** Fires after initial nonprofit + module batch settle to schedule idle background warmup. */
  onBootSettled?: (queryClient: QueryClient, nonprofitId: string, activeTab: string) => void;
}

/**
 * useDashboardData
 *
 * Orchestrates all data orchestration for the Nonprofit Dashboard.
 * Handles identity resolution, initial data fetching, and state management.
 */
export function useDashboardData(options?: UseDashboardDataOptions) {
  const { id: urlId } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const { profile, profileLoading } = useProfile();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pendingClaim = readPendingClaim();
  const correlationId = pendingClaim?.correlationId || null;

  // 1. Tab State (Persisted): the URL wins at boot, localStorage is the
  // returning user's default, and every change mirrors back to both.
  const { activeTab, setActiveTab } = useDashboardActiveTab();
  const bootHooksRef = useRef({ options, activeTab });
  bootHooksRef.current = { options, activeTab };
  const locationSuffixRef = useRef(`${location.search}${location.hash}`);
  locationSuffixRef.current = `${location.search}${location.hash}`;

  // 2. Core Dashboard States
  const [nonprofit, setNonprofit] = useState(null);
  const [identityLoading, setIdentityLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  // 3. Module Data States
  const [events, setEvents] = useState([]);
  const [team, setTeam] = useState([]);
  const [teamPeerLinks, setTeamPeerLinks] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [rsvps, setRsvps] = useState([]);
  const [donations, setDonations] = useState([]);
  const [volunteers, setVolunteers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [toolkitData, setToolkitData] = useState<ToolkitData>(EMPTY_TOOLKIT_DATA);

  // Identity Resolution Logic
  const resolveNonprofitId = useCallback(async () => {
    // One door, uuid first, legacy text second: a uuid-shaped :id is swapped
    // for the text id it aliases BEFORE the membership check below, which is
    // unchanged. A uuid nobody carries stays a uuid and is refused by that
    // check exactly like any unknown id.
    const requestedNonprofitId = await dashboardApi.resolveDoorNonprofitId(urlId);
    const access = resolveDashboardAccess({
      user,
      profile,
      requestedNonprofitId,
      hasPendingClaim: hasPendingClaimInStorage(),
      lastActiveNonprofitId: readActiveWorkspaceId(),
    });

    if (access.outcome === 'redirect') {
      trackEvent('dashboard_redirect_blocked', {
        correlationId,
        nonprofit_id: access.canonicalNonprofitId || pendingClaim?.nonprofitId || null,
        reason: access.reason,
        identityType: access.identityType || null,
        route: urlId || '/dashboard',
      });
      const suffix = locationSuffixRef.current;
      const redirectTo =
        isDashboardRoute(access.redirectTo) && !access.redirectTo.includes('?') && suffix
          ? `${access.redirectTo}${suffix}`
          : access.redirectTo;
      navigate(redirectTo, { replace: true });
      return 'REDIRECTING';
    }

    // Whatever workspace we actually opened becomes the sticky default, so a
    // user with two memberships stays where they switched to across reloads
    // and bare `/dashboard` hits.
    const resolvedId = access.canonicalNonprofitId || requestedNonprofitId;
    writeActiveWorkspaceId(resolvedId);
    return resolvedId;
  }, [correlationId, navigate, pendingClaim?.nonprofitId, profile, urlId, user]);

  // Apply fetched module slice + warm shared TanStack Queries
  const applyModuleData = useCallback(
    async (
      result: Awaited<ReturnType<typeof dashboardApi.fetchAllModuleData>>,
      queryId: string,
    ) => {
      setEvents(result.events);
      setTeam(result.team);
      setTeamPeerLinks(result.teamPeerLinks || []);
      setInvitations(result.invitations);
      setDonations(result.donations);
      setVolunteers(result.volunteers);
      setToolkitData({
        ...EMPTY_TOOLKIT_DATA,
        ...(result.toolkitData || {}),
      });
      setTickets(result.tickets);
      setRsvps(result.rsvps);

      // Preload TanStack Queries
      if (queryId) {
        await Promise.allSettled([
          queryClient.prefetchQuery({
            queryKey: queryKeys.dashboard.grantCount(queryId),
            queryFn: async () => {
              const { data: grantData } = await grantsApi.queryOpportunities((q) =>
                q.select('*').order('posted_date', { ascending: false }).limit(10),
              );
              const { data: recentGrants } = await grantsApi.queryNonprofitGrants((q) =>
                q
                  .select('*')
                  .eq('nonprofit_id', queryId)
                  .order('created_at', { ascending: false })
                  .limit(3),
              );
              return { grantData: grantData || [], recentGrants: recentGrants || [] };
            },
          }),
          queryClient.prefetchQuery({
            queryKey: queryKeys.dashboard.campaigns(queryId),
            queryFn: async () => {
              const { data, error } = await campaignsApi.queryCampaigns((q) =>
                q.select('*').eq('nonprofit_id', queryId).order('created_at', { ascending: false }),
              );
              if (error) throw error;
              return data || [];
            },
          }),
          queryClient.prefetchQuery({
            queryKey: queryKeys.campaigns.list(queryId),
            queryFn: async () => {
              const { data } = await campaignsApi.queryCampaigns((q) =>
                q.select('*').eq('nonprofit_id', queryId).order('created_at', { ascending: false }),
              );
              return data || [];
            },
          }),
          queryClient.prefetchQuery({
            queryKey: queryKeys.grants.applications(queryId),
            /*
             * The SAME read the Grants board makes, deliberately. A narrower
             * select poisons the 5-minute cache for Grants cards and portfolio.
             */
            queryFn: async () => {
              const { data } = await grantsApi.listApplicationsEnriched(queryId);
              return data || [];
            },
          }),
        ]);
      }
    },
    [queryClient],
  );

  const fetchDashboardData = useCallback(
    async (opts?: FetchDashboardDataOptions) => {
      if (profileLoading) return;

      /** True only when this invocation turned on the global module-loading flags. */
      let usedBlockingLoaders = false;

      try {
        setBootError(null);

        const queryId = await resolveNonprofitId();
        if (queryId === 'REDIRECTING') return;

        if (!queryId) {
          setIdentityLoading(false);
          setDataLoading(false);
          return;
        }

        // Same-org refresh (e.g. manual retry, workspace refresh): keep the dashboard visible.
        // Only the first load or nonprofit switch should use identityLoading handoff.
        const isSameNonprofitRefresh = nonprofit?.id === queryId;
        const backgroundOnly = opts?.background === true;
        const showBlockingLoaders = !backgroundOnly;

        if (showBlockingLoaders) {
          usedBlockingLoaders = true;
          if (!isSameNonprofitRefresh) {
            setIdentityLoading(true);
          }
          setDataLoading(true);
        }

        if (!backgroundOnly) {
          bootHooksRef.current.options?.onIdentityResolved?.(
            queryClient,
            queryId,
            bootHooksRef.current.activeTab,
          );
        }

        // Start nonprofit identity + module batch concurrently to save 1 serial RTT on reload.
        const nonprofitPromise = dashboardApi.getNonprofit(queryId);
        const modulePromise = dashboardApi.fetchAllModuleData(queryId);
        modulePromise.catch(() => undefined);

        const { data: npData, error: nonprofitError } = await nonprofitPromise;
        if (nonprofitError || !npData) {
          const error =
            nonprofitError || new Error('The nonprofit dashboard record was not found.');
          trackEvent('dashboard_boot_failed', {
            correlationId,
            nonprofit_id: queryId,
            layer: 'nonprofit',
            flowMode: pendingClaim?.flowMode || null,
          });
          captureError(error, {
            scope: 'dashboard_boot_nonprofit',
            correlationId,
            nonprofitId: queryId,
            flowMode: pendingClaim?.flowMode || null,
          });
          throw error;
        }

        setNonprofit(npData);
        if (!isSameNonprofitRefresh) {
          setIdentityLoading(false);
        }

        try {
          const moduleResult = await modulePromise;
          await applyModuleData(moduleResult, queryId);
        } catch (error) {
          trackEvent('dashboard_boot_failed', {
            correlationId,
            nonprofit_id: queryId,
            layer: 'module_batch',
            flowMode: pendingClaim?.flowMode || null,
          });
          captureError(error, {
            scope: 'dashboard_boot_modules',
            correlationId,
            nonprofitId: queryId,
            flowMode: pendingClaim?.flowMode || null,
          });
          throw error;
        }

        if (!backgroundOnly) {
          bootHooksRef.current.options?.onBootSettled?.(
            queryClient,
            queryId,
            bootHooksRef.current.activeTab,
          );
        }

        if (pendingClaim?.nonprofitId === queryId && pendingClaim?.decision === 'approved') {
          clearPendingClaim();
          clearClaimBootstrapState();
          clearClaimResumeState();
        }
      } catch (error) {
        console.error('[DashboardData] Fetch error:', error);
        setBootError('We had trouble loading your dashboard. Please try again.');
        captureError(error, {
          scope: 'dashboard_boot',
          correlationId,
          nonprofitId: urlId || profile?.nonprofit_id || null,
        });
      } finally {
        setIdentityLoading(false);
        if (usedBlockingLoaders) {
          setDataLoading(false);
        }
      }
    },
    [
      applyModuleData,
      correlationId,
      nonprofit?.id,
      pendingClaim?.decision,
      pendingClaim?.flowMode,
      pendingClaim?.nonprofitId,
      profile?.nonprofit_id,
      profileLoading,
      queryClient,
      resolveNonprofitId,
      urlId,
    ],
  );

  // Handle Fetch Refresh logic (once per key combo)
  const lastFetchKeyRef = useRef(null);
  useEffect(() => {
    if (profileLoading) return;

    const fetchKey = [
      urlId || '',
      user?.id || '',
      profile?.user_type || '',
      profile?.nonprofit_id || '',
    ].join('::');
    if (lastFetchKeyRef.current === fetchKey) return;
    lastFetchKeyRef.current = fetchKey;
    fetchDashboardData();
  }, [
    fetchDashboardData,
    profile?.nonprofit_id,
    profile?.user_type,
    profileLoading,
    urlId,
    user?.id,
  ]);

  // Open the single workspace Supabase channel and refresh useState module slices on change.
  useWorkspaceBus(nonprofit?.id);

  const refreshDashboardFromRealtime = useCallback(() => {
    void fetchDashboardData({ background: true });
  }, [fetchDashboardData]);

  useWorkspaceInvalidate(
    [
      'nonprofit_team',
      'nonprofit_team_peer_links',
      'nonprofit_admins',
      'nonprofit_invitations',
      'nonprofit_join_requests',
      'nonprofit_events',
      'event_tickets',
      'event_rsvps',
      'event_revenue',
      'nonprofit_volunteers',
      'donations',
    ],
    refreshDashboardFromRealtime,
    nonprofit?.id,
  );

  return {
    activeTab,
    setActiveTab,
    nonprofit,
    identityLoading,
    dataLoading,
    bootError,
    events,
    team,
    teamPeerLinks,
    tickets,
    rsvps,
    donations,
    volunteers,
    invitations,
    toolkitData,
    fetchDashboardData,
  };
}
