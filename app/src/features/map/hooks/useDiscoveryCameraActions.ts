/**
 * The camera actions the chrome triggers: fly to the search results, pull back to the
 * globe, and follow the zoom dial.
 *
 * These belong together because they are the same idea. Since the visible set became a
 * function of the window (`visibility/mapVisibility.ts`), moving the camera IS the way
 * to change what is shown, and `densityTier` is a camera preset rather than a filter.
 * Grouping them here keeps that one concept in one place and keeps the shell readable.
 */
import { useCallback } from 'react';
import type { DiscoveryDensityTier, DiscoveryNonprofit } from '../types';
import { densityTierFromMapZoom, ZOOM_FOR_TIER } from '../utils/discoveryMapManifest';
import { getDiscoverySearchFocus } from '../utils/discoverySearchFocus';

export type DiscoveryCameraModel = {
  filteredNonprofits: DiscoveryNonprofit[];
  setDensityTier: (tier: DiscoveryDensityTier) => void;
  flyToCoords: (center: [number, number], zoom: number) => void;
};

export function useDiscoveryCameraActions(
  model: DiscoveryCameraModel,
  globeCenter: [number, number],
): {
  focusSearchResults: () => void;
  broadenGeography: () => void;
  densityTierFromZoom: (next: DiscoveryDensityTier) => void;
} {
  const focusSearchResults = useCallback(() => {
    const focus = getDiscoverySearchFocus(model.filteredNonprofits);
    if (!focus) return;
    // Set the tier alongside the camera, the way the zoom dial does. The canvas
    // suppresses its zoom-to-tier sync while a flyTo is animating, so a fly that
    // does not set the tier itself lands at street level with the dial still
    // reading GLOBAL.
    model.setDensityTier(densityTierFromMapZoom(focus.zoom));
    model.flyToCoords(focus.center, focus.zoom);
  }, [model]);

  const broadenGeography = useCallback(() => {
    model.setDensityTier('global');
    model.flyToCoords(globeCenter, ZOOM_FOR_TIER.global);
  }, [globeCenter, model]);

  const densityTierFromZoom = useCallback(
    (next: DiscoveryDensityTier) => {
      model.setDensityTier(next);
    },
    [model],
  );

  return { focusSearchResults, broadenGeography, densityTierFromZoom };
}
