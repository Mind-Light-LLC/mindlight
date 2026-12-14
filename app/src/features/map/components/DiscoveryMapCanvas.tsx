import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import styles from '../DiscoveryMap.module.css';
import type { DiscoveryDensityTier, DiscoveryNonprofit } from '../types';
import type { NetworkIndex } from '../utils/networkLayer';
import { useMarkerViewportFade } from '../hooks/useMarkerViewportFade';
import { useFollowedMarkerHighlight } from '../hooks/useFollowedMarkerHighlight';
import { useDiscoveryIncrementalMarkers } from '../hooks/useDiscoveryIncrementalMarkers';
import { useDiscoveryClusterMarkers } from '../hooks/useDiscoveryClusterMarkers';
import { useMarkerHoverCard } from '../hooks/useMarkerHoverCard';
import { useDiscoveryMapMarkers } from '../hooks/useDiscoveryMapMarkers';
import type { VisibleSet } from '../visibility/mapVisibility';
import { useDiscoveryMapViewport } from '../hooks/useDiscoveryMapViewport';
import type { DiscoveryGeoContext } from '../utils/discoveryGeographicScope';
import { applyMapboxDarkVectorStyle } from '../utils/mapboxDarkVectorStyle';
import { attachMapContainerResize } from '../utils/mapContainerResize';
import { useDiscoveryMapSpinLoop } from '../hooks/useDiscoveryMapSpinLoop';
import { useMarkerReveal } from '../hooks/useMarkerReveal';
import { DEFAULT_DISCOVERY_CENTER, getNonprofitLatLng } from '../utils';
import {
  useWorldLensLayer,
  type WorldLensClickedPlace,
  type WorldLensLayerInput,
} from '../hooks/useWorldLensLayer';
import type { ViewportBoundsReader } from '../hooks/useSemanticMapSearch';
import { densityTierFromMapZoom } from '../utils/discoveryMapManifest';
interface DiscoveryMapCanvasProps {
  nonprofits: DiscoveryNonprofit[];
  /** Network membership, for the hub badge and the network border. */
  networkIndex?: NetworkIndex;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Hover-card CTA — navigate to the org's full public page (/nonprofit/:id). */
  onOpenFullPage?: (nonprofit: DiscoveryNonprofit) => void;
  blurred?: boolean;
  presentation?: 'hero' | 'interactive';
  gesturesEnabled?: boolean;
  /** Smoothly interpolate map zoom toward this value. */
  targetZoom?: number;
  /** 0 → 1 progress that controls how many markers are revealed (with per-marker stagger). */
  markerProgress?: number;
  /** When true, the globe slowly rotates west-to-east; pauses on user interaction or marker hover. */
  /** Reports the derived visible set upward so chrome can state honest counts. */
  onVisibleSetChange?: (set: VisibleSet) => void;
  spin?: boolean;
  /** Degrees per second for the spin animation. Defaults to a calm 3 °/s (~2 minutes per full rotation). */
  spinSpeed?: number;
  /**
   * Phase 9 — when this changes the map flies to (center, targetZoom). Used by the zoom dial
   * so picking Local/State/National/Global animates the camera in addition to capping markers.
   */
  flyTo?: { center: [number, number]; zoom: number; key: string } | null;
  /** Geographic dial tier — scopes markers and collision spacing. */
  densityTier?: DiscoveryDensityTier;
  geo?: DiscoveryGeoContext;
  /** Workspace mode — dim markers that don't belong to this nonprofit. */
  highlightNonprofitId?: string;
  /** Funder lens: followed org ids get a box-shadow-only ring; absent = identical behavior to today. */
  followedNonprofitIds?: ReadonlySet<string>;
  /** Sync dial tier when user zooms (skipped during flyTo). */
  onDensityTierFromZoom?: (tier: DiscoveryDensityTier) => void;
  /** Passive hero uses true geographic anchors with no collision nudging. */
  markerLayoutMode?: 'collision' | 'fixed-geographic';
  /**
   * Hero-only: keep markers hidden until the globe's `load` event fires, then fade and
   * stagger them in. Lets the globe paint first and the pins arrive after. Standalone
   * /map and other callers omit this and keep their existing reveal behavior.
   */
  revealMarkersOnLoad?: boolean;
  /** Exposes a callback when the underlying Mapbox canvas load event fires. */
  onGlobeReady?: () => void;
  /**
   * A search query is active. Lifts the operating-scale tier gate and the
   * per-tier marker budget so every match is accounted for (placed or
   * clustered) instead of being cut by a density rule nobody asked for.
   */
  searchActive?: boolean;
  /**
   * Hands the parent a reader for the live map window, for the semantic
   * search's viewport scope. A reader rather than a value on purpose: the
   * search needs one bbox at the moment the query settles, and pushing bounds
   * up on every camera frame would re-render the shell at animation rate.
   */
  onRegisterViewportBounds?: (read: ViewportBoundsReader | null) => void;
  /** The World Lens shade; omitted on canvases that carry no lens. */
  worldLens?: WorldLensLayerInput;
  /** How many shown countries carry no reading, for the legend chip. */
  onWorldLensNoDataCount?: (count: number | null) => void;
  /** A click on a shaded country, with the tileset's own id, name and subregion. */
  onWorldLensPlaceClick?: (place: WorldLensClickedPlace) => void;
}

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;

const WORLD_LENS_OFF: WorldLensLayerInput = { option: null, readings: new Map(), shaded: false };

// Hero reveal tuning — see the --marker-reveal opacity curve in DiscoveryMap.module.css.
// -1 fully hides every marker (across all stagger values) before the ramp toward 1 (shown).

function canvasVisualFilter(presentation: 'hero' | 'interactive', blurred: boolean): string {
  if (presentation === 'hero') {
    return 'saturate(1.35) hue-rotate(8deg) brightness(0.96) contrast(0.96)';
  }
  return blurred ? 'blur(7px) saturate(0.9)' : 'none';
}

/** Phase 12 — layer counts exposed as data attributes for smoke tests + dashboards. */
function markerLayerCounts(nonprofits: DiscoveryNonprofit[]): { events: number; hqs: number } {
  return {
    events: nonprofits.filter((n) => n.mapItemType === 'event').length,
    hqs: nonprofits.filter((n) => !n.mapItemType || n.mapItemType === 'nonprofit_hq').length,
  };
}

export function DiscoveryMapCanvas({
  nonprofits,
  networkIndex,
  selectedId,
  onSelect,
  onOpenFullPage,
  blurred = false,
  presentation = 'interactive',
  gesturesEnabled = true,
  targetZoom,
  markerProgress,
  onVisibleSetChange,
  spin = false,
  spinSpeed = 3,
  flyTo,
  densityTier = 'regional', // changed default so local/regional onboarded orgs (like APCC, test demos) are visible by default; switch dial/zoom for others
  geo,
  highlightNonprofitId,
  followedNonprofitIds,
  onDensityTierFromZoom,
  markerLayoutMode = 'collision',
  revealMarkersOnLoad = false,
  onGlobeReady,
  searchActive = false,
  onRegisterViewportBounds,
  worldLens = WORLD_LENS_OFF,
  onWorldLensNoDataCount,
  onWorldLensPlaceClick,
}: DiscoveryMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  // Markers tracked by nonprofit id for incremental updates — when the data set
  // grows (e.g. fastData→fullData), we add only the new markers instead of
  // tearing down and rebuilding everything.
  const markersRef = useRef<Map<string, mapboxgl.Marker>>(new Map());
  const markerElementsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  // Cache marker LngLat so the viewport tracker can re-project each marker on
  // every map move without round-tripping through the mapboxgl.Marker API
  // (cheap projection-only operations).
  const markerCoordsRef = useRef<Map<string, [number, number]>>(new Map());
  // Set to true once the underlying mapboxgl map has finished initializing so
  // the viewport tracker only attaches its listeners after the canvas is real.
  const [mapReady, setMapReady] = useState(false);
  // selectedId syncs mid-flush marker batches so chunked hero mounts paint the
  // correct selected ring if the React state changes between RAF frames.
  const selectedIdRef = useRef<string | null>(selectedId);
  const targetZoomRef = useRef<number | undefined>(targetZoom);
  // Spin pauses while the user is interacting with the map (drag/touch) or hovering a marker.
  const userInteractingRef = useRef(false);
  const hoverPauseRef = useRef(false);
  const spinSpeedRef = useRef(spinSpeed);
  // Phase 9 — while a flyTo is animating, the rAF loop must skip jumpTo so it doesn't cancel
  // the easing. We flip this true around the flyTo call and false on `moveend`.
  const isFlyingRef = useRef(false);
  const lastFlyKeyRef = useRef<string | null>(null);
  // Latched so the one-time map init effect can fire the callback without taking a
  // dependency on it. A parent that defines onGlobeReady inline would otherwise
  // tear down and rebuild the Mapbox instance on every render.
  const onGlobeReadyRef = useRef(onGlobeReady);
  onGlobeReadyRef.current = onGlobeReady;
  const [mapUnavailable, setMapUnavailable] = useState(false);

  useEffect(() => {
    targetZoomRef.current = targetZoom;
  }, [targetZoom]);

  useDiscoveryMapSpinLoop({
    mapRef,
    mapUnavailable,
    spin,
    spinSpeed,
    spinSpeedRef,
    targetZoom,
    targetZoomRef,
    isFlyingRef,
    userInteractingRef,
    hoverPauseRef,
  });

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !flyTo || flyTo.key === lastFlyKeyRef.current) return undefined;
    lastFlyKeyRef.current = flyTo.key;
    isFlyingRef.current = true;
    targetZoomRef.current = flyTo.zoom;
    m.flyTo({ center: flyTo.center, zoom: flyTo.zoom, duration: 1400, essential: true });
    const onMoveEnd = () => {
      isFlyingRef.current = false;
      m.off('moveend', onMoveEnd);
    };
    m.on('moveend', onMoveEnd);
    // Without this, a burst of flyTo calls (each `moveend` is 1.4s away) piles up one
    // live listener per call on the Mapbox emitter until the first moveend drains them.
    return () => {
      m.off('moveend', onMoveEnd);
    };
  }, [flyTo]);

  useMarkerReveal(containerRef, { markerProgress, revealMarkersOnLoad, mapReady });

  useEffect(() => {
    if (!containerRef.current || !MAPBOX_TOKEN || mapRef.current || mapUnavailable)
      return undefined;

    try {
      if (!mapboxgl.supported(/* failIfMajorPerformanceCaveat */ true)) {
        setMapUnavailable(true);
        return undefined;
      }

      mapboxgl.accessToken = MAPBOX_TOKEN;
      mapRef.current = new mapboxgl.Map({
        container: containerRef.current,
        style: 'mapbox://styles/mapbox/satellite-streets-v12',
        center: DEFAULT_DISCOVERY_CENTER,
        zoom: gesturesEnabled ? 2.4 : 1.55,
        pitch: 0,
        projection: 'globe',
        attributionControl: false,
        interactive: gesturesEnabled,
      });

      mapRef.current.on('style.load', () => {
        if (mapRef.current) applyMapboxDarkVectorStyle(mapRef.current);
        setMapReady(true);
      });

      mapRef.current.on('load', () => {
        setMapReady(true);
        onGlobeReadyRef.current?.();
      });

      if (gesturesEnabled) {
        mapRef.current.addControl(
          new mapboxgl.NavigationControl({ showCompass: false }),
          'bottom-right',
        );
      }
    } catch (error) {
      console.warn(
        '[DiscoveryMapCanvas] Mapbox unavailable; falling back to directory mode.',
        error,
      );
      setMapUnavailable(true);
    }

    return () => {
      /* Marker maps are ref-backed singletons — cleanup reads `.current` at unmount. */
      /* eslint-disable react-hooks/exhaustive-deps */
      const markerMap = markersRef.current;
      const elementMap = markerElementsRef.current;
      const coordsMap = markerCoordsRef.current;
      /* eslint-enable react-hooks/exhaustive-deps */
      markerMap.forEach((marker) => marker.remove());
      markerMap.clear();
      elementMap.clear();
      coordsMap.clear();
      mapRef.current?.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [gesturesEnabled, mapUnavailable, presentation]);

  /*
   * Keep the canvas the size of its container. Mapbox only watches
   * `window.resize`, which misses every container-driven resize; see
   * `utils/mapContainerResize.ts` for the measurement that found this.
   */
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return () => {};
    return attachMapContainerResize(container, () => mapRef.current);
  }, [mapReady]);

  // Keep selectedIdRef in sync so chunked RAF marker mounts read the latest selection.
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const { viewportVersion, mapZoom } = useDiscoveryMapViewport({
    mapRef,
    mapReady,
    densityTier,
    isFlyingRef,
    onDensityTierFromZoom,
  });

  const { visibleNonprofits, displayCoords, clusterMarkers } = useDiscoveryMapMarkers({
    nonprofits,
    densityTier,
    geo,
    selectedId,
    mapRef,
    mapReady,
    viewportVersion,
    mapZoom,
    markerLayoutMode,
    onVisibleSetChange,
    searchActive,
  });

  // Publish a bbox reader for the semantic search's viewport scope. Latched to a
  // ref-shaped callback so nothing here re-renders on camera movement; the reader
  // returns null until the canvas is real, which the search treats as "no bbox"
  // and simply searches unscoped.
  const registerBoundsRef = useRef(onRegisterViewportBounds);
  registerBoundsRef.current = onRegisterViewportBounds;
  useEffect(() => {
    const register = registerBoundsRef.current;
    if (!register) return undefined;
    register(() => {
      const map = mapRef.current;
      if (!map || !mapReady) return null;
      const bounds = map.getBounds();
      if (!bounds) return null;
      return {
        minLat: bounds.getSouth(),
        maxLat: bounds.getNorth(),
        minLng: bounds.getWest(),
        maxLng: bounds.getEast(),
      };
    });
    return () => register(null);
  }, [mapReady]);

  // The World Lens shade: Mapbox country polygons under the symbol layers,
  // hidden while the lens is Off, loaded on demand. It replaced the demo
  // global-areas overlay, which drew invented square footprints.
  const worldLensNoData = useWorldLensLayer(mapRef, mapReady, worldLens, onWorldLensPlaceClick);
  useEffect(() => {
    onWorldLensNoDataCount?.(worldLensNoData);
  }, [worldLensNoData, onWorldLensNoDataCount]);

  // Runs before the incremental mount below so the matched-id ref is current
  // when new pins build (the .selectedMarker dual mechanism).
  const followedMarkerIdsRef = useFollowedMarkerHighlight({
    markerElementsRef,
    nonprofits,
    followedNonprofitIds,
    followedClassName: styles.markerFollowed,
  });

  // Singleton hover info card, anchored to the hovered pin. Passive canvases
  // (homepage hero backdrop) keep pins decorative — no card.
  const hoverCard = useMarkerHoverCard({
    mapRef,
    enabled: gesturesEnabled,
    onSelect,
    onOpenFullPage,
  });

  useDiscoveryIncrementalMarkers({
    mapRef,
    nonprofits: visibleNonprofits,
    displayCoords,
    densityTier,
    presentation,
    gesturesEnabled,
    markerLayoutMode,
    hoverPauseRef,
    selectedIdRef,
    markersRef,
    markerElementsRef,
    markerCoordsRef,
    onSelect,
    hoverCard,
    highlightNonprofitId,
    followedMarkerIdsRef,
    networkIndex,
  });

  // Cluster coins mount beside the pins: same host contract, own lifecycle (ids are
  // `cluster:<n>`, disjoint from org ids, so the shared element/coords refs never clash).
  useDiscoveryClusterMarkers({
    mapRef,
    clusters: clusterMarkers,
    gesturesEnabled,
    hoverPauseRef,
    markerElementsRef,
    markerCoordsRef,
    isFlyingRef,
    targetZoomRef,
    // A cluster flight lands wherever its members fit, so the dial follows the
    // landing zoom the way it follows a hand zoom.
    onFlightEnd: (m) => onDensityTierFromZoom?.(densityTierFromMapZoom(m.getZoom())),
  });

  useMarkerViewportFade({
    mapRef,
    containerRef,
    markerElementsRef,
    markerCoordsRef,
    mapReady,
    densityTier,
  });

  // Update selected marker className in-place when selectedId changes — no
  // need to tear down and re-mount markers for a selection update.
  useEffect(() => {
    markerElementsRef.current.forEach((el, id) => {
      if (id === selectedId) {
        el.classList.add(styles.selectedMarker);
      } else {
        el.classList.remove(styles.selectedMarker);
      }
    });
  }, [selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    const selected = nonprofits.find((nonprofit) => nonprofit.id === selectedId);
    const coords = selected ? getNonprofitLatLng(selected) : null;
    if (!map || !coords) return;

    map.flyTo({ center: [coords.lng, coords.lat], zoom: Math.max(map.getZoom(), 7), speed: 0.8 });
  }, [nonprofits, selectedId]);

  const { events: eventMarkerCount, hqs: hqMarkerCount } = markerLayerCounts(nonprofits);

  if (!MAPBOX_TOKEN || mapUnavailable) {
    return (
      <div
        className={styles.fallbackMap}
        data-spinning={spin ? 'true' : 'false'}
        data-presentation={presentation}
        data-marker-count={nonprofits.length}
        data-event-marker-count={eventMarkerCount}
        data-hq-marker-count={hqMarkerCount}
      >
        <div>
          <p className={styles.eyebrow}>Map preview</p>
          <h2 className={styles.title}>
            {MAPBOX_TOKEN
              ? 'Map rendering is unavailable here.'
              : 'Set VITE_MAPBOX_TOKEN to enable the live map.'}
          </h2>
          <p className={styles.copy}>Search and nonprofit cards still work in directory mode.</p>
        </div>
      </div>
    );
  }

  const visualFilter = canvasVisualFilter(presentation, blurred);

  return (
    <div
      ref={containerRef}
      /* Pins the Mapbox canvas to this box; see `.canvasHost` in the stylesheet. */
      className={styles.canvasHost}
      data-spinning={spin ? 'true' : 'false'}
      data-presentation={presentation}
      data-gestures-enabled={String(gesturesEnabled)}
      data-marker-layout={markerLayoutMode}
      data-marker-count={nonprofits.length}
      data-event-marker-count={eventMarkerCount}
      data-hq-marker-count={hqMarkerCount}
      data-cluster-marker-count={clusterMarkers.length}
      style={{
        width: '100%',
        height: '100%',
        filter: visualFilter,
        transform: blurred ? 'scale(1.03)' : 'none',
        transition: 'filter 700ms ease, transform 700ms ease',
        touchAction: gesturesEnabled ? 'auto' : 'pan-y',
      }}
    />
  );
}
