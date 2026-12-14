import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyNetworkLayer, type NetworkEdge } from '../utils/networkLayer';
import { useNetworkLayer } from './useNetworkLayer';
import type {
  DiscoveryDensityTier,
  DiscoveryMapFilters,
  DiscoveryMapMode2,
  DiscoveryNonprofit,
} from '../types';
import type { DiscoveryPersonaLens } from '../utils/discoveryPersonaLens';
import {
  compareDiscoveryMarkerPriority,
  getDiscoverySearchText,
  getNonprofitLatLng,
  isVerifiedPartner,
  isVideoPartner,
  selectVideoPartners,
} from '../utils';
import {
  getDiscoveryCategoryIdsForOrg,
  matchesDiscoveryCategoryFilter,
  matchesDiscoveryTypeFilter,
} from '../utils/discoveryFilters';
import { matchesDiscoveryOrgSizeFilter } from '../utils/discoveryOrgSize';
import type { DiscoveryGeoContext } from '../utils/discoveryGeographicScope';
import { geocodePlace, type GeocodeResult } from '../utils/geocoding';
import { extractQueryPlace, QUERY_FLYOVER_DEBOUNCE_MS } from '../utils/queryPlaceIntent';
import { isSemanticStateUsable, semanticScoreFor } from '../utils/semanticMapSearch';
import { useSemanticMapSearch, type ViewportBoundsReader } from './useSemanticMapSearch';

const DEFAULT_FILTERS: DiscoveryMapFilters = {
  query: '',
  category: 'all',
  type: 'all',
  orgSize: 'all',
  partnerOnly: false,
  videoOnly: false,
  verifiedOnly: false,
  showNonprofitHq: true,
  // Phase 12 — events are opt-in (per user spec). They render only when the bottom
  // mode toggle is set to Events. Discover keeps them off so the map stays readable.
  showEvents: false,
  showCampaigns: true,
};

const MAX_RESULTS = 80;

/** Shared empty map so an unusable semantic state never mints a new memo key. */
const EMPTY_SEMANTIC_MATCHES: ReadonlyMap<string, number> = new Map<string, number>();

/**
 * Does this org answer the active query?
 *
 * Union, not replacement: an org matches if the intent search returned it OR if
 * the old substring pass hits. Semantic recall is what makes "who feeds kids"
 * work; the substring half is what keeps "ASPCA" working, and it is also the
 * whole fallback story. When `matches` is empty (search failed, key missing,
 * query too short, no vectors) this collapses to exactly the pre-existing
 * behavior with nothing else to switch off.
 */
function matchesDiscoveryQuery(
  nonprofit: DiscoveryNonprofit,
  loweredQuery: string,
  matches: ReadonlyMap<string, number>,
): boolean {
  if (!loweredQuery) return true;
  if (semanticScoreFor(matches, nonprofit) !== null) return true;
  return getDiscoverySearchText(nonprofit).includes(loweredQuery);
}

/** Intent matches lead, strongest first; everything else keeps its existing order. */
function compareSemanticRank(
  a: DiscoveryNonprofit,
  b: DiscoveryNonprofit,
  matches: ReadonlyMap<string, number>,
): number {
  const scoreA = semanticScoreFor(matches, a);
  const scoreB = semanticScoreFor(matches, b);
  if (scoreA === null && scoreB === null) return 0;
  if (scoreA === null) return 1;
  if (scoreB === null) return -1;
  return scoreB - scoreA;
}

/**
 * Lens-aware filter defaults. The ONLY field a persona lens may ever influence
 * is `verifiedOnly` (the funder lens defaults the existing Verified Only
 * filter to ON, fully user-toggleable). Everything else in DEFAULT_FILTERS is
 * shared across personas, and the filter pipeline, priority sort, and scoring
 * never read the lens (score integrity: persona is never a ranking input).
 */
export function getDefaultDiscoveryFilters(
  lens: DiscoveryPersonaLens | null | undefined,
): DiscoveryMapFilters {
  return { ...DEFAULT_FILTERS, verifiedOnly: lens === 'funder' };
}

/** Camera target consumed by DiscoveryMapCanvas; a new `key` triggers a flyTo. */
export type DiscoveryFlyTo = {
  center: [number, number];
  zoom: number;
  key: string;
};

export type DiscoveryMapModel = ReturnType<typeof useDiscoveryMapModel>;

export type UseDiscoveryMapModelOptions = {
  geo?: DiscoveryGeoContext;
  /** Viewer persona lens. Influences the verifiedOnly DEFAULT only; never data or order. */
  personaLens?: DiscoveryPersonaLens | null;
  /**
   * Starting filter overrides for a surface whose feed is not the donor
   * universe. The workspace own-org map uses this to keep the event layer on,
   * because there the events belong to the org looking at the map rather than
   * competing for room with thousands of other pins. Donor surfaces omit it and
   * keep the documented Discover defaults.
   */
  initialFilters?: Partial<DiscoveryMapFilters>;
  /**
   * Reader for the live map window, published by DiscoveryMapCanvas. Scopes
   * intent search to what the donor is looking at. Absent, search runs unscoped.
   */
  viewportBoundsRef?: { current: ViewportBoundsReader | null };
  /**
   * Turn the intent layer off entirely. Search then behaves exactly as it did
   * before this shipped (substring over `getDiscoverySearchText`), which is the
   * same path every semantic failure falls back to.
   */
  semanticSearchEnabled?: boolean;
  /**
   * Parent/child edges, so a multi-chapter organisation renders as ONE pin until
   * its network is opened. Omitted, no suppression happens and the map behaves
   * exactly as it did before networks existed.
   */
  networkEdges?: readonly NetworkEdge[];
};

export function useDiscoveryMapModel(
  nonprofits: DiscoveryNonprofit[],
  options: UseDiscoveryMapModelOptions = {},
) {
  const personaLens = options.personaLens ?? null;
  const initialFiltersRef = useRef(options.initialFilters);
  const [filters, setFilters] = useState<DiscoveryMapFilters>(() => ({
    ...getDefaultDiscoveryFilters(personaLens),
    ...initialFiltersRef.current,
  }));
  // Lens defaults must never override an explicit user choice; updateFilter
  // records which keys the user touched so the late-lens effect can yield.
  const userTouchedFilterKeysRef = useRef<Set<keyof DiscoveryMapFilters>>(new Set());
  const appliedFunderDefaultRef = useRef(personaLens === 'funder');

  // Profiles load async, so the lens can resolve after mount. Apply the funder
  // verifiedOnly default exactly once when that happens, and skip it entirely
  // when the user already toggled verifiedOnly (user touch wins).
  useEffect(() => {
    if (personaLens !== 'funder' || appliedFunderDefaultRef.current) return;
    appliedFunderDefaultRef.current = true;
    if (userTouchedFilterKeysRef.current.has('verifiedOnly')) return;
    setFilters((current) => (current.verifiedOnly ? current : { ...current, verifiedOnly: true }));
  }, [personaLens]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  // Top-level discovery mode. Discover = default browse, Events = event-shaped markers.
  // Watch was removed 2026-07-30; videoOnly is now purely a sidebar preference and is no
  // longer driven by the mode.
  const [discoveryMode, setDiscoveryModeRaw] = useState<DiscoveryMapMode2>('discover');
  // Phase 8: density tier — Phase 9's dial flips this; Phase 8 just respects it.
  const [densityTier, setDensityTier] = useState<DiscoveryDensityTier>('local'); // default to local to surface the pipeline-onboarded test orgs (mostly local/regional) immediately; use dial to change

  // Camera control. Lifted here (from DiscoveryMapShell private state) so external
  // drivers — the voice agent via the map UI action bus — can move the globe.
  // See docs/engineering/VOICE_INTEGRATION_PLAN.md sec 5.2.
  const [flyTo, setFlyTo] = useState<DiscoveryFlyTo | null>(null);
  const flyToKeyRef = useRef(0);

  const flyToCoords = useCallback((center: [number, number], zoom: number) => {
    flyToKeyRef.current += 1;
    setFlyTo({ center, zoom, key: `flyto-${flyToKeyRef.current}` });
  }, []);

  const flyToPlace = useCallback(
    async (query: string): Promise<GeocodeResult | null> => {
      const result = await geocodePlace(query);
      if (result) flyToCoords(result.center, result.zoom);
      return result;
    },
    [flyToCoords],
  );

  const setDiscoveryMode = useCallback((mode: DiscoveryMapMode2) => {
    setDiscoveryModeRaw(mode);
    setFilters((current) => {
      // videoOnly is left exactly as the user set it: no mode owns it any more.
      const next = { ...current };
      if (mode === 'events') {
        // Phase 12 — Events tab dedicates the map to events: hide HQ pins + campaigns,
        // show the small pulsing event dots (each carrying its host's logo).
        return {
          ...next,
          showNonprofitHq: false,
          showEvents: true,
          showCampaigns: false,
        };
      }
      if (mode === 'discover') {
        // Discover keeps events OFF (opt-in via the Events tab) so the world view stays
        // legible at the global density tier.
        return {
          ...next,
          showNonprofitHq: true,
          showEvents: false,
          showCampaigns: true,
        };
      }
      return next;
    });
  }, []);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    nonprofits.forEach((nonprofit) => {
      getDiscoveryCategoryIdsForOrg(nonprofit).forEach((categoryId) => unique.add(categoryId));
    });
    return [...unique].sort((a, b) => a.localeCompare(b));
  }, [nonprofits]);

  // Intent search over org descriptions. Owned here rather than by the shell
  // because the query it answers is this hook's own filter state; the shell only
  // supplies the viewport reader.
  const semantic = useSemanticMapSearch(filters.query, {
    boundsRef: options.viewportBoundsRef,
    enabled: options.semanticSearchEnabled ?? true,
  });

  // Stale intent results must never filter a newer query, so an unusable state
  // (loading, failed, answering a previous query) contributes no matches and the
  // substring pass carries the search on its own.
  const semanticMatches = isSemanticStateUsable(semantic, filters.query)
    ? semantic.matches
    : EMPTY_SEMANTIC_MATCHES;

  const network = useNetworkLayer({
    edges: options.networkEdges,
    pins: nonprofits,
    setSelectedId,
    flyToCoords,
  });

  const filteredNonprofits = useMemo(() => {
    const query = filters.query.trim().toLowerCase();

    const passed = nonprofits
      .filter((nonprofit) => getNonprofitLatLng(nonprofit))
      .filter((nonprofit) => {
        const layer = nonprofit.mapItemType;
        if (layer === 'event') {
          if (!filters.showEvents) return false;
        } else if (layer === 'campaign') {
          if (!filters.showCampaigns) return false;
        } else if (!filters.showNonprofitHq) {
          return false;
        }
        if (!matchesDiscoveryCategoryFilter(nonprofit, filters.category)) {
          return false;
        }
        if (!matchesDiscoveryTypeFilter(nonprofit, filters.type)) {
          return false;
        }
        if (!matchesDiscoveryOrgSizeFilter(nonprofit, filters.orgSize)) {
          return false;
        }
        if (filters.partnerOnly && !isVideoPartner(nonprofit)) return false;
        if (filters.videoOnly && !isVideoPartner(nonprofit)) return false;
        if (filters.verifiedOnly && !isVerifiedPartner(nonprofit)) return false;
        return matchesDiscoveryQuery(nonprofit, query, semanticMatches);
      })
      .sort((a, b) => {
        const semanticDelta = compareSemanticRank(a, b, semanticMatches);
        if (semanticDelta !== 0) return semanticDelta;
        const priority = compareDiscoveryMarkerPriority(a, b);
        if (priority !== 0) return priority;
        return (a.name || '').localeCompare(b.name || '');
      });

    // LAST, so no filter added later can re-admit a suppressed member.
    return applyNetworkLayer(passed, network);
  }, [filters, nonprofits, semanticMatches, network]);

  const visibleResults = useMemo(
    () => filteredNonprofits.slice(0, MAX_RESULTS),
    [filteredNonprofits],
  );

  /**
   * Map canvas receives the full sidebar-filtered feed. Viewport bounds + pan
   * refresh decide which pins render — not a GPS-radius pre-filter.
   */
  const mapNonprofits = useMemo(() => filteredNonprofits, [filteredNonprofits]);

  const videoPartners = useMemo(() => selectVideoPartners(nonprofits), [nonprofits]);

  const selectedNonprofit = useMemo(
    () => filteredNonprofits.find((nonprofit) => nonprofit.id === selectedId) || null,
    [filteredNonprofits, selectedId],
  );

  const hoveredNonprofit = useMemo(
    () => filteredNonprofits.find((nonprofit) => nonprofit.id === hoveredId) || null,
    [filteredNonprofits, hoveredId],
  );

  const updateFilter = useCallback(
    <K extends keyof DiscoveryMapFilters>(key: K, value: DiscoveryMapFilters[K]) => {
      userTouchedFilterKeysRef.current.add(key);
      setFilters((current) => ({ ...current, [key]: value }));
    },
    [],
  );

  const resetFilters = useCallback(() => {
    // Reset restores the lens-aware defaults: a funder returns to their
    // baseline (Verified Only ON); other personas return to today's shared
    // defaults. Mode returns to Discover in both cases.
    setFilters({ ...getDefaultDiscoveryFilters(personaLens), ...initialFiltersRef.current });
    setSelectedId(null);
    setHoveredId(null);
    setDiscoveryModeRaw('discover');
  }, [personaLens]);

  const applyPrompt = useCallback((query: string) => {
    setFilters((current) => ({ ...current, query }));
  }, []);

  // One owner for query-driven camera flight. The place parse used to live
  // inside applyPrompt, which only the action bus (tour chips, voice, LAM) and
  // Ask Phil reach; a donor TYPING "food banks in Paris" from a Bay Area
  // viewport filtered the feed and the camera never moved, so the Paris
  // matches sat outside the only geographic gate there is (the window). Every
  // path that changes the query now converges here: settle past the semantic
  // debounce so results filter first and a half-typed place is never geocoded
  // mid-word, then fly. Deduped by extracted place so typing more of the cause
  // half never re-flies; clearing the place re-arms it, so a donor who panned
  // away and retypes the same place gets the flight again.
  const lastFlownPlaceRef = useRef<string | null>(null);
  useEffect(() => {
    const place = extractQueryPlace(filters.query);
    if (!place) {
      lastFlownPlaceRef.current = null;
      return undefined;
    }
    const key = place.toLowerCase();
    if (key === lastFlownPlaceRef.current) return undefined;
    const timer = window.setTimeout(() => {
      lastFlownPlaceRef.current = key;
      void flyToPlace(place);
    }, QUERY_FLYOVER_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [filters.query, flyToPlace]);

  // The model object MUST be referentially stable across renders that changed
  // nothing in it. Consumers put `model` straight into useEffect dependency
  // arrays (DiscoveryMapShell's `?profile=` deep-link effect, useMapUiActionBridge,
  // useDiscoveryMapViewport's onDensityTierFromZoom). While this returned a bare
  // object literal, every one of those effects re-fired on every render — and the
  // deep-link effect calls flyToCoords, which mints a NEW flyTo key each time and
  // so can never bail out. That was an unbounded render loop that pegged the tab
  // for as long as `?profile=` was in the URL (i.e. the whole time the profile
  // sheet was open, which is why its close button appeared dead).
  // A typed query is explicit intent, and the marker pipeline lifts its tier
  // caps on it (see selectVisibleMarkers). Derived here so every surface reads
  // "is a search running" from one place rather than re-deriving the trim.
  const searchActive = filters.query.trim().length > 0;
  const semanticStatus = semantic.status;

  return useMemo(
    () => ({
      applyPrompt,
      categories,
      densityTier,
      discoveryMode,
      filteredNonprofits,
      filters,
      flyTo,
      flyToCoords,
      flyToPlace,
      hoveredId,
      hoveredNonprofit,
      mapNonprofits,
      network,
      resetFilters,
      searchActive,
      selectedId,
      selectedNonprofit,
      semanticStatus,
      setDensityTier,
      setDiscoveryMode,
      setHoveredId,
      setSelectedId,
      updateFilter,
      videoPartners,
      visibleResults,
    }),
    [
      applyPrompt,
      categories,
      densityTier,
      discoveryMode,
      filteredNonprofits,
      filters,
      flyTo,
      flyToCoords,
      flyToPlace,
      hoveredId,
      hoveredNonprofit,
      mapNonprofits,
      network,
      resetFilters,
      searchActive,
      selectedId,
      selectedNonprofit,
      semanticStatus,
      setDiscoveryMode,
      updateFilter,
      videoPartners,
      visibleResults,
    ],
  );
}
