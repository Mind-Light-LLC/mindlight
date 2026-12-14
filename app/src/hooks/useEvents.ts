/**
 * useAllEvents Hook (TanStack Query)
 *
 * Fetches all nonprofit events globally (for map view).
 * Migrated from raw useState/useEffect for automatic caching.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { eventsApi } from '@api';
import { queryKeys } from '@lib/queryKeys';
import { DASHBOARD_ENTITY_CREATED_EVENT } from '@api/domains/entityCreation';
import { getEventThemeLabel, normalizeEventThemeId } from '@constants/atlasDiscovery';

// ── Fetch Function ───────────────────────────────────────────────────────────

const fetchAllEvents = async () => {
  const { data, error } = await eventsApi.listGlobal();

  if (error) throw error;

  // Map to a consistent format for the map
  return (data || []).map((e) => ({
    ...e,
    is_event: true,
    latitude: e.latitude || e.nonprofits?.location?.lat,
    longitude: e.longitude || e.nonprofits?.location?.lng,
    name: e.title,
    logo_url: e.image_url || e.nonprofits?.logo_url,
    category: e.category || e.nonprofits?.category,
    host_name: e.nonprofits?.name || '',
    host_category: e.nonprofits?.category || '',
    event_theme: normalizeEventThemeId(e.event_metadata?.event_theme) || null,
    event_theme_label: getEventThemeLabel(e.event_metadata?.event_theme),
    location_label: e.is_virtual ? 'Virtual' : e.location || 'Location announced soon',
  }));
};

// ── Hook ─────────────────────────────────────────────────────────────────────

export const useAllEvents = () => {
  const queryClient = useQueryClient();
  const {
    data: events = [],
    isLoading: loading,
    error,
  } = useQuery({
    queryKey: queryKeys.events.global(),
    queryFn: fetchAllEvents,
    staleTime: 10 * 60 * 1000, // Events don't change often — 10 min stale
    gcTime: 30 * 60 * 1000,
  });

  useEffect(() => {
    const handleEntityCreated = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.entityType !== 'event') return;

      queryClient.invalidateQueries({ queryKey: queryKeys.events.global() });
    };

    window.addEventListener(DASHBOARD_ENTITY_CREATED_EVENT, handleEntityCreated);
    return () => window.removeEventListener(DASHBOARD_ENTITY_CREATED_EVENT, handleEntityCreated);
  }, [queryClient]);

  return { events, loading, error: error?.message || null };
};
