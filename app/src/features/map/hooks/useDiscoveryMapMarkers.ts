import { useEffect, useMemo, type RefObject } from 'react';
import type mapboxgl from 'mapbox-gl';
import type { DiscoveryDensityTier, DiscoveryNonprofit } from '../types';
import type { DiscoveryGeoContext } from '../utils/discoveryGeographicScope';
import {
  layoutMarkerDisplayCoords,
  layoutMarkerDisplayCoordsGeographic,
  selectHeroFixedMarkers,
  type DiscoveryMarkerDisplayCoord,
} from '../utils/discoveryMapMarkers';
import { selectFromMapWindow, unboundedWindow } from '../visibility/selectFromMapWindow';
import { resolveVisibleSet, type VisibleSet } from '../visibility/mapVisibility';
import { resolveMapOperatingScale } from '../utils/discoveryGeographicScope';
import { calculateMLII } from '@utils/ranking';
import { buildDiscoveryClusterIndex } from '../utils/discoveryClustering';
import {
  layoutClusteredDisplayCoords,
  type DiscoveryClusterMarker,
} from '../utils/discoveryClusterLayout';
import { DISCOVERY_CLUSTERING_ENABLED } from '../utils/discoveryMapManifest';

export type DiscoveryMarkerLayoutMode = 'collision' | 'fixed-geographic';

export type UseDiscoveryMapMarkersParams = {
  nonprofits: DiscoveryNonprofit[];
  densityTier: DiscoveryDensityTier;
  geo?: DiscoveryGeoContext;
  selectedId: string | null;
  mapRef: RefObject<mapboxgl.Map | null>;
  mapReady: boolean;
  viewportVersion: number;
  mapZoom?: number;
  markerLayoutMode?: DiscoveryMarkerLayoutMode;
  /**
   * VESTIGIAL, and kept only so callers do not have to change in this cell.
   *
   * It existed to lift the categorical scale gate and the per-tier numeric cap when a
   * search was active, because the gate would otherwise drop an organization the person
   * had just searched for by name (the "5 matches, 1 pin" defect). Neither thing exists
   * any more: there is no scale gate to lift, and the budget is a single generous
   * performance ceiling. Selection no longer reads this flag. Remove it once the last
   * caller stops passing it.
   */
  searchActive?: boolean;
  /** Reports the derived set upward so chrome can state honest counts. */
  onVisibleSetChange?: (set: VisibleSet) => void;
};

export function useDiscoveryMapMarkers({
  nonprofits,
  densityTier,
  geo,
  selectedId,
  mapRef,
  mapReady,
  viewportVersion,
  mapZoom,
  markerLayoutMode = 'collision',
  searchActive: _searchActive = false,
  onVisibleSetChange,
}: UseDiscoveryMapMarkersParams): {
  visibleNonprofits: DiscoveryNonprofit[];
  displayCoords: Map<string, DiscoveryMarkerDisplayCoord>;
  clusterMarkers: DiscoveryClusterMarker[];
  /** The honest counts, straight off the one derivation. */
  visibleSet: VisibleSet;
} {
  const isFixedGeographic = markerLayoutMode === 'fixed-geographic';
  // Passive hero canvases keep true-anchor pins; interactive canvases cluster.
  const clusteringActive = DISCOVERY_CLUSTERING_ENABLED && !isFixedGeographic;

  const visibleSet = useMemo(() => {
    if (isFixedGeographic) {
      const hero = selectHeroFixedMarkers(nonprofits);
      return {
        eligibleCount: nonprofits.length,
        inWindowCount: hero.length,
        shown: hero,
        overflowCount: 0,
        budget: hero.length,
      };
    }

    const _viewport = viewportVersion;
    void _viewport;

    const map = mapRef.current;

    /*
     * ONE derivation. The scale gate, the tier radius, the per-tier numeric budgets and
     * the nearest-fill padding all collapsed into this: the viewport is the only
     * geographic gate and operating_scale is a ranking weight. `densityTier` no longer
     * takes part; it is a camera preset now, and the camera is already in the window.
     *
     * Before the style has loaded there is no trustworthy camera to window against.
     * "We do not know the window yet" must mean DO NOT FILTER BY WINDOW, never "show
     * nothing" — an early return of the empty set left the globe bare on a slow style
     * load, which is what the old global-tier branch avoided by skipping viewport
     * selection entirely below zoom 4. Ranking and the budget still apply.
     */
    if (!map || !mapReady) {
      return resolveVisibleSet({
        eligible: nonprofits,
        window: unboundedWindow(mapZoom ?? 2),
        pinnedIds: selectedId ? [selectedId] : undefined,
        scaleOf: (np) => resolveMapOperatingScale(np),
        signalOf: (np) => calculateMLII(np, Date.now()) / 100,
      });
    }

    return selectFromMapWindow({ eligible: nonprofits, map, selectedId });
  }, [isFixedGeographic, mapReady, mapRef, mapZoom, nonprofits, selectedId, viewportVersion]);

  const visibleNonprofits = visibleSet.shown;

  // The derivation lives here, so reporting it lives here too rather than in the canvas.
  useEffect(() => {
    onVisibleSetChange?.(visibleSet);
  }, [onVisibleSetChange, visibleSet]);

  // The selected org never joins a cluster: it stays its own pin at its true anchor so
  // the gold ring, hover card, and flyTo target survive relayouts while a panel is open.
  const clusterIndex = useMemo(() => {
    if (!clusteringActive) return null;
    const clusterable = selectedId
      ? visibleNonprofits.filter((np) => np.id !== selectedId)
      : visibleNonprofits;
    return buildDiscoveryClusterIndex(clusterable);
  }, [clusteringActive, selectedId, visibleNonprofits]);

  const layout = useMemo(() => {
    if (isFixedGeographic) {
      const points = layoutMarkerDisplayCoordsGeographic(visibleNonprofits, densityTier, geo, {
        skipScopeFilter: true,
      });
      return { points, clusters: [] as DiscoveryClusterMarker[] };
    }

    // Same cache-buster as visibleNonprofits above: the layout reads live camera
    // state off mapRef.current, which is not reactive, so the memo has to be
    // invalidated by the viewport counter rather than by a value it reads.
    const _viewport = viewportVersion;
    void _viewport;

    const map = mapRef.current;
    if (map && mapReady && clusterIndex) {
      const selected = selectedId
        ? visibleNonprofits.find((np) => np.id === selectedId)
        : undefined;
      return layoutClusteredDisplayCoords(map, clusterIndex, densityTier, {
        pinnedPoints: selected ? [selected] : [],
      });
    }
    if (map && mapReady) {
      const points = layoutMarkerDisplayCoords(map, visibleNonprofits, densityTier, geo, {
        skipScopeFilter: true,
        selectedId,
      });
      return { points, clusters: [] as DiscoveryClusterMarker[] };
    }
    const points = layoutMarkerDisplayCoordsGeographic(visibleNonprofits, densityTier, geo, {
      skipScopeFilter: true,
    });
    return { points, clusters: [] as DiscoveryClusterMarker[] };
  }, [
    clusterIndex,
    densityTier,
    geo,
    isFixedGeographic,
    mapReady,
    mapRef,
    selectedId,
    visibleNonprofits,
    viewportVersion,
  ]);

  return {
    visibleNonprofits,
    displayCoords: layout.points,
    clusterMarkers: layout.clusters,
    visibleSet,
  };
}
