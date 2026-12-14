import { useCallback, useEffect, useRef } from 'react';
import type { NavigateFunction } from 'react-router';
import type { SetURLSearchParams } from 'react-router';
import { DISCOVERY_PROFILE_QUERY_KEY } from '@features/discovery-public';
import { analyticsApi } from '@/api';
import type { DiscoveryMapModel } from './useDiscoveryMapModel';
import type { DiscoveryNonprofit } from '../types';
import { getDiscoveryProfileRouteId, getNonprofitLatLng } from '../utils';
import { getCategoryEntry } from '../utils/categoryCatalog';
import { ZOOM_FOR_TIER } from '../utils/discoveryMapManifest';
import { useLocalAffinity } from './useLocalAffinity';

export const DISCOVERY_EVENT_QUERY_KEY = 'event';

interface UseDiscoveryMapRouteSheetsParams {
  model: DiscoveryMapModel;
  internalData: DiscoveryNonprofit[];
  isHomepageMode: boolean;
  isWorkspaceMode: boolean;
  searchParams: URLSearchParams;
  setSearchParams: SetURLSearchParams;
  navigate: NavigateFunction;
  requestSignIn: () => void;
}

export function useDiscoveryMapRouteSheets({
  model,
  internalData,
  isHomepageMode,
  isWorkspaceMode,
  searchParams,
  setSearchParams,
  navigate,
  requestSignIn,
}: UseDiscoveryMapRouteSheetsParams) {
  const profileRouteId = searchParams.get(DISCOVERY_PROFILE_QUERY_KEY);
  const eventRouteId = searchParams.get(DISCOVERY_EVENT_QUERY_KEY);
  const affinity = useLocalAffinity();

  const { setSelectedId: setModelSelectedId, flyToCoords: modelFlyToCoords } = model;

  const selectNonprofit = useCallback(
    (id: string) => {
      model.setSelectedId(id);
      const np = model.mapNonprofits.find((entry) => entry.id === id);
      if (np?.category) {
        const entry = getCategoryEntry(np.category);
        if (entry) affinity.recordCategoryEngagement(entry.id);
      }
      analyticsApi.track('map_pin_click', {
        nonprofit_id: id,
        item_type: np?.mapItemType || 'nonprofit_hq',
      });
    },
    [affinity, model],
  );

  const openEventDrawer = useCallback(
    (item: DiscoveryNonprofit) => {
      model.setSelectedId(item.id);
      const targetEventId = item.sourceId || item.id;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete(DISCOVERY_PROFILE_QUERY_KEY);
          next.set(DISCOVERY_EVENT_QUERY_KEY, targetEventId);
          return next;
        },
        { replace: false },
      );
      const coords = getNonprofitLatLng(item);
      if (coords) {
        model.flyToCoords([coords.lng, coords.lat], ZOOM_FOR_TIER.local);
      }
    },
    [model, setSearchParams],
  );

  const closeEventDrawer = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(DISCOVERY_EVENT_QUERY_KEY);
        return next;
      },
      { replace: true },
    );
    model.setSelectedId(null);
  }, [model, setSearchParams]);

  const openProfileFor = useCallback(
    (nonprofit: DiscoveryNonprofit) => {
      if (nonprofit.mapItemType === 'event') {
        openEventDrawer(nonprofit);
        return;
      }
      model.setSelectedId(nonprofit.id);
      const routeId = getDiscoveryProfileRouteId(nonprofit);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete(DISCOVERY_EVENT_QUERY_KEY);
          next.set(DISCOVERY_PROFILE_QUERY_KEY, routeId);
          return next;
        },
        { replace: false },
      );
      const coords = getNonprofitLatLng(nonprofit);
      if (coords) {
        model.flyToCoords([coords.lng, coords.lat], ZOOM_FOR_TIER.local);
      }
    },
    [model, openEventDrawer, setSearchParams],
  );

  const openProfileById = useCallback(
    (nonprofitId: string) => {
      const known = model.filteredNonprofits.find((n) => n.id === nonprofitId);
      if (known) {
        openProfileFor(known);
        return;
      }
      model.setSelectedId(nonprofitId);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set(DISCOVERY_PROFILE_QUERY_KEY, nonprofitId);
          return next;
        },
        { replace: false },
      );
    },
    [model, openProfileFor, setSearchParams],
  );

  const handleOpenFullPage = useCallback(
    (nonprofit: DiscoveryNonprofit) => {
      navigate(`/nonprofit/${getDiscoveryProfileRouteId(nonprofit)}`);
    },
    [navigate],
  );

  const handleMapPinSelect = useCallback(
    (id: string) => {
      selectNonprofit(id);
      if (isWorkspaceMode) return;
      const np = model.mapNonprofits.find((entry) => entry.id === id);
      if (np) {
        if (np.mapItemType === 'event') {
          openEventDrawer(np);
        } else {
          openProfileFor(np);
        }
      }
    },
    [isWorkspaceMode, model, openEventDrawer, openProfileFor, selectNonprofit],
  );

  const closeProfileSheet = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(DISCOVERY_PROFILE_QUERY_KEY);
        return next;
      },
      { replace: true },
    );
    model.setSelectedId(null);
  }, [model, setSearchParams]);

  // Auth deep link handler
  useEffect(() => {
    if (searchParams.get('auth') === 'open') {
      requestSignIn();
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('auth');
          return next;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams, requestSignIn]);

  const honouredRouteRef = useRef<string | null>(null);
  useEffect(() => {
    if (isHomepageMode || isWorkspaceMode) {
      honouredRouteRef.current = null;
      return;
    }
    const targetId = eventRouteId || profileRouteId;
    if (!targetId || honouredRouteRef.current === targetId) return;
    const match = internalData.find(
      (entry) =>
        entry.id === targetId ||
        entry.sourceId === targetId ||
        getDiscoveryProfileRouteId(entry) === targetId ||
        entry.profileRouteNonprofitId === targetId,
    );
    if (!match?.id) return;
    honouredRouteRef.current = targetId;
    setModelSelectedId(match.id);
    const coords = getNonprofitLatLng(match);
    if (coords) modelFlyToCoords([coords.lng, coords.lat], ZOOM_FOR_TIER.local);
  }, [
    eventRouteId,
    profileRouteId,
    internalData,
    isHomepageMode,
    isWorkspaceMode,
    modelFlyToCoords,
    setModelSelectedId,
  ]);

  return {
    profileRouteId,
    eventRouteId,
    openProfileFor,
    openProfileById,
    openEventDrawer,
    closeProfileSheet,
    closeEventDrawer,
    handleMapPinSelect,
    handleOpenFullPage,
  };
}
