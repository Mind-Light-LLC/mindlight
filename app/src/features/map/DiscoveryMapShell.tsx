import { useNavigate, useSearchParams } from 'react-router';
import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { DiscoveryProfileSheet } from '@features/discovery-public';
import { DiscoveryMapAuthButton } from './components/DiscoveryMapAuthButton';
import { DiscoveryMapFirstOpenTour } from './components/DiscoveryMapFirstOpenTour';
import type { CSSProperties } from 'react';
import styles from './DiscoveryMap.module.css';
import { DiscoveryMapCanvas } from './components/DiscoveryMapCanvas';
import { DiscoveryFloatingSearch } from './components/DiscoveryFloatingSearch';
import { DiscoveryEventsEmptyNote } from './components/DiscoveryEventsEmptyNote';
import { DiscoveryModeToggle } from './components/DiscoveryModeToggle';
import { useDiscoveryMapRouteSheets } from './hooks/useDiscoveryMapRouteSheets';

/* eslint-disable no-restricted-syntax -- Load on-demand only when an event drawer is opened to keep discovery-public bundle under baseline. */
const MapEventCheckoutDrawer = lazy(() =>
  import('./components/MapEventCheckoutDrawer').then((m) => ({
    default: m.MapEventCheckoutDrawer,
  })),
);
// The World Lens (section, legend, catalog, ramp) is the same shape of load:
// its chrome mounts with the standalone map, in a chunk of its own.
const WorldLens = lazy(() => import('./components/WorldLens'));
// Phil's World Lens sheet and the intent parser that routes a question to it
// load on the first ask, so an unasked map pays nothing for them.
const WorldLensPhilSheet = lazy(() =>
  import('./components/WorldLensPhilSheet').then((m) => ({ default: m.WorldLensPhilSheet })),
);
const loadWorldLensIntent = () => import('./utils/worldLensIntent');
/* eslint-enable no-restricted-syntax */
import { NetworkOpenBar } from './components/NetworkOpenBar';
import { DiscoverySearchPanel } from './components/DiscoverySearchPanel';
import { DiscoveryZoomDial } from './components/DiscoveryZoomDial';
import { DiscoveryCrisisAnswer } from './components/DiscoveryCrisisAnswer';
import { useCrisisDiscovery } from './hooks/useCrisisDiscovery';
import { useWorldLensAsk } from './hooks/useWorldLensAsk';
import type { WorldLensClickedPlace, WorldLensLayerInput } from './hooks/useWorldLensLayer';

import { useDiscoveryMapModel } from './hooks/useDiscoveryMapModel';
import { useNetworkEdges } from './hooks/useNetworkEdges';
import type { DiscoveryMapModel } from './hooks/useDiscoveryMapModel';
import type { ViewportBoundsReader } from './hooks/useSemanticMapSearch';
import { useFollowedNonprofitIds } from './hooks/useFollowedNonprofitIds';
import { resolveDiscoveryPersonaLens } from './utils/discoveryPersonaLens';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { useMapUiActionBridge } from './hooks/useMapUiActionBridge';
import { useNoSwipeBack } from './hooks/useNoSwipeBack';
import { useUserGeoLocation } from './hooks/useUserGeoLocation';
import { useFastHomepageNonprofits } from '@hooks/useFastHomepageNonprofits';
import { usePublicMapFeed } from './hooks/usePublicMapFeed';
import { transformNonprofit, isValidNonprofit } from '@hooks/nonprofitTransform';
import { CURATED_HOMEPAGE_NONPROFITS } from '../../data/curatedHomepageNonprofits';
import type { DiscoveryDensityTier, DiscoveryMapMode, DiscoveryNonprofit } from './types';
import { GLOBE_CENTER, US_CENTER } from './utils/usStateCenters';
import { ZOOM_FOR_TIER } from './utils/discoveryMapManifest';
import type { VisibleSet } from './visibility/mapVisibility';
import { useDiscoveryCameraActions } from './hooks/useDiscoveryCameraActions';

interface DiscoveryMapShellProps {
  mode?: DiscoveryMapMode;
  blurredMap?: boolean;
  enableRealtime?: boolean;
  chromeProgress?: number;
  model?: DiscoveryMapModel;
  nonprofitId?: string;
}

/**
 * Projection feed: the bundled curated set paints only while the first fetch is in
 * flight. Once the projection answers, it owns the render even when empty (an empty
 * v1 result is an empty map, never the broad set). Legacy feed keeps the old
 * full → fast → curated waterfall. The fast/curated rows carry loose `coordinates:
 * number[]` typings, so the boundary cast the old inline ternary applied lives here.
 */
const WORLD_LENS_OFF: WorldLensLayerInput = { option: null, readings: new Map(), shaded: false };

function resolveMapFeedData(
  feed: { usesPublicMapFeed: boolean; isComplete: boolean },
  fullData: DiscoveryNonprofit[],
  fastData: unknown[],
  curatedFallback: unknown[],
): DiscoveryNonprofit[] {
  if (feed.usesPublicMapFeed) {
    if (fullData.length > 0 || feed.isComplete) return fullData;
    return curatedFallback as DiscoveryNonprofit[];
  }
  if (fullData.length > 0) return fullData;
  return (fastData.length > 0 ? fastData : curatedFallback) as DiscoveryNonprofit[];
}

function DiscoveryMapShell({
  mode = 'standalone',
  blurredMap = false,
  enableRealtime = true,
  chromeProgress = 1,
  model: externalModel,
  nonprofitId,
}: DiscoveryMapShellProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  // With VITE_PUBLIC_MAP_FEED_V1 on, this is the thin `public_map_items`
  // projection and the ONLY network feed for pins/glance data; the legacy
  // broad query never runs (fail-closed contract in usePublicMapFeed). With
  // the flag off, the hook delegates to the legacy progressive feed and this
  // surface behaves exactly as before.
  const feed = usePublicMapFeed({ enableLiveRealtime: externalModel ? false : enableRealtime });
  const { data: fastData = [] } = useFastHomepageNonprofits({
    // The fast first-paint query also reads `nonprofits`; on the projection
    // feed it must not fire. Its bundled placeholder rows are unused too —
    // see internalData below.
    enabled: !feed.usesPublicMapFeed,
  });
  const fullData = feed.data as DiscoveryNonprofit[];
  const curatedFallback = useMemo(
    () =>
      CURATED_HOMEPAGE_NONPROFITS.filter(isValidNonprofit)
        .map(transformNonprofit)
        .filter((np) => np.coordinates !== null),
    [],
  );
  const internalData = resolveMapFeedData(feed, fullData, fastData, curatedFallback);
  const geo = useUserGeoLocation();
  const geoContext = useMemo(
    () => ({ coords: geo.coords }) satisfies { coords: [number, number] | null },
    [geo.coords],
  );
  const { user } = useAuth();
  const { profile } = useProfile();
  // Funder lens applies on the standalone /map surface only. It changes the
  // verifiedOnly DEFAULT and a viewer-local highlight; never data or order.
  const personaLens = mode === 'standalone' ? resolveDiscoveryPersonaLens(profile) : null;
  // Filled in by DiscoveryMapCanvas once the globe is real; the intent search
  // reads it at call time to scope results to the visible window.
  const viewportBoundsRef = useRef<ViewportBoundsReader | null>(null);
  // Network edges are fetched once and fail OPEN: no edges means no
  // suppression, which is exactly how the map behaved before networks existed.
  const { edges: networkEdges } = useNetworkEdges();
  const internalModel = useDiscoveryMapModel(internalData, {
    geo: geoContext,
    personaLens,
    viewportBoundsRef,
    networkEdges,
  });
  const model = externalModel ?? internalModel;

  const followedNonprofitIds = useFollowedNonprofitIds({
    profileId: user?.id ?? null,
    enabled: personaLens === 'funder',
  });
  const isHomepageMode = mode === 'homepage';
  const isWorkspaceMode = mode === 'workspace';

  const requestSignIn = useCallback(() => {
    window.dispatchEvent(new Event('open-auth-modal'));
  }, []);

  const {
    profileRouteId,
    eventRouteId,
    openProfileFor,
    openProfileById,
    closeProfileSheet,
    closeEventDrawer,
    handleMapPinSelect,
    handleOpenFullPage,
  } = useDiscoveryMapRouteSheets({
    model,
    internalData,
    isHomepageMode,
    isWorkspaceMode,
    searchParams,
    setSearchParams,
    navigate,
    requestSignIn,
  });

  /** From the one derivation, so sidebar and canvas cannot disagree. See mapVisibility. */
  const [visibleSet, setVisibleSet] = useState<VisibleSet | null>(null);

  /**
   * Crisis-aware discovery. Replaces the philExternalPrompt wire that used to live here:
   * that state was set by the Ask Phil chip and consumed only by DiscoveryPhilOrb, which
   * has been commented out since the voice work was parked, so tapping the chip re-ran the
   * keyword filter and produced no visible answer at all.
   */
  const crisis = useCrisisDiscovery();

  // The World Lens: one global indicator shaded under the globe by country,
  // Off by default. The lazy chrome owns the selection and hands the canvas
  // what to shade; the canvas reports how many shown countries have no reading.
  const [worldLensSlot, setWorldLensSlot] = useState<HTMLElement | null>(null);
  const [worldLensNoData, setWorldLensNoData] = useState<number | null>(null);
  const [worldLensLayer, setWorldLensLayer] = useState<WorldLensLayerInput>(WORLD_LENS_OFF);
  // A click on a shaded country opens its place sheet where the filter panel
  // stands; Back to filters clears it. The sheet's map_focus camera flies once.
  const [worldLensPlace, setWorldLensPlace] = useState<WorldLensClickedPlace | null>(null);
  const clearWorldLensPlace = useCallback(() => setWorldLensPlace(null), []);

  /**
   * Fly to the place of concern once, when an event resolves.
   *
   * The camera is derived in the hook and carried on the answer, so this depends on a
   * value that changes exactly once per resolution. A re-render does not re-fly and yank
   * the camera back while the donor is panning around the answer, and no dependency-array
   * escape hatch is needed to get that. Nothing happens when the resolver gave no usable
   * coordinates: flying somewhere arbitrary is worse than not flying.
   */
  const crisisCamera = crisis.state.camera;
  const flyToCoords = model.flyToCoords;
  const flyToWorldLensCamera = useCallback(
    (camera: { center: [number, number]; zoom: number }) => flyToCoords(camera.center, camera.zoom),
    [flyToCoords],
  );
  useEffect(() => {
    if (!crisisCamera) return;
    flyToCoords(crisisCamera.center, crisisCamera.zoom);
  }, [crisisCamera, flyToCoords]);

  // A World Lens question (a lens, a place, or who works where) is answered
  // from the verbs by Phil's sheet; anything else still goes the crisis way.
  // The camera follows the answer's map_focus once, the same way as above.
  const worldAsk = useWorldLensAsk();
  const worldCamera = worldAsk.state.answer?.camera ?? null;
  useEffect(() => {
    if (!worldCamera) return;
    flyToCoords(worldCamera.center, worldCamera.zoom);
  }, [worldCamera, flyToCoords]);
  const askPhil = useCallback(
    (query: string) => {
      void loadWorldLensIntent().then(({ detectWorldLensIntent }) => {
        const intent = detectWorldLensIntent(query);
        if (intent) {
          crisis.dismiss();
          worldAsk.ask(query, intent);
        } else {
          worldAsk.dismiss();
          crisis.ask(query);
        }
      });
    },
    [crisis, worldAsk],
  );

  const handleTierSelect = useCallback(
    (next: DiscoveryDensityTier) => {
      model.setDensityTier(next);
      // Every tier below global centres on the visitor, or the US without a fix.
      const center: [number, number] = next === 'global' ? GLOBE_CENTER : (geo.coords ?? US_CENTER);
      model.flyToCoords(center, ZOOM_FOR_TIER[next]);
    },
    [geo.coords, model],
  );

  // Enter on a keyword query frames every match. Without this the search was a
  // dead end: it filtered the feed, the canvas only mounts pins inside the current
  // viewport, and so a match anywhere else on the globe showed up as a count in the
  // sidebar over an empty planet.
  const { focusSearchResults, densityTierFromZoom } = useDiscoveryCameraActions(
    model,
    GLOBE_CENTER,
  );

  const didBootstrapLocalFlyRef = useRef(false);

  // Voice agent / LAM map_control drive the map through the map UI action bus
  // (read-only, routed through the model). See VOICE_INTEGRATION_PLAN.md sec 4.3.
  useMapUiActionBridge(model);

  // A swipe right opened the map from the homepage; a second one must not read as Back.
  useNoSwipeBack();

  // Destructured because `geo.request()` reads as a method call, which makes the
  // hook rule demand the whole `geo` object — and useUserGeoLocation returns a
  // fresh object literal each render, so that would re-fire the effect constantly.
  // `request` is a useCallback and does not use `this`, so lifting it out is safe.
  const { request: requestGeo, status: geoStatus } = geo;

  useEffect(() => {
    if (isHomepageMode || isWorkspaceMode) return;
    if (geoStatus === 'idle') {
      void requestGeo();
    }
  }, [requestGeo, geoStatus, isHomepageMode, isWorkspaceMode]);

  useEffect(() => {
    if (isHomepageMode || isWorkspaceMode) return;
    if (didBootstrapLocalFlyRef.current) return;
    // Wait until geolocation request has finished (granted, denied, or manual).
    if (geo.status === 'idle' || geo.status === 'pending') return;

    didBootstrapLocalFlyRef.current = true;

    if (!geo.coords) {
      model.setDensityTier('global');
      model.flyToCoords(GLOBE_CENTER, ZOOM_FOR_TIER.global);
      return;
    }

    model.setDensityTier('local');
    model.flyToCoords(geo.coords, ZOOM_FOR_TIER.local);
  }, [geo.coords, geo.status, isHomepageMode, isWorkspaceMode, model]);

  const dial = useMemo(
    () => <DiscoveryZoomDial tier={model.densityTier} onSelect={handleTierSelect} geo={geo} />,
    [geo, handleTierSelect, model.densityTier],
  );

  const boundedChromeProgress = Math.min(1, Math.max(0, chromeProgress));
  const shellStyle = {
    '--chrome-progress': `${boundedChromeProgress}`,
    '--map-chrome-pointer-events': boundedChromeProgress > 0.55 ? 'auto' : 'none',
  } as CSSProperties & Record<'--chrome-progress' | '--map-chrome-pointer-events', string>;

  return (
    <section
      className={`${styles.shell} discoveryGlassScopeMap ${mode === 'homepage' ? styles.homepage : mode === 'workspace' ? styles.workspace : styles.standalone}`}
      data-density-tier={model.densityTier}
      data-discovery-mode={model.discoveryMode}
      style={shellStyle}
    >
      {isHomepageMode ? null : (
        <div className={styles.mapLayer}>
          <DiscoveryMapCanvas
            nonprofits={model.mapNonprofits}
            networkIndex={model.network.index}
            selectedId={model.selectedId}
            onSelect={handleMapPinSelect}
            onOpenFullPage={handleOpenFullPage}
            blurred={blurredMap}
            presentation="hero"
            gesturesEnabled
            flyTo={model.flyTo}
            onVisibleSetChange={setVisibleSet}
            densityTier={model.densityTier}
            geo={geoContext}
            highlightNonprofitId={isWorkspaceMode ? nonprofitId : undefined}
            followedNonprofitIds={personaLens === 'funder' ? followedNonprofitIds : undefined}
            onDensityTierFromZoom={densityTierFromZoom}
            searchActive={model.searchActive}
            onRegisterViewportBounds={(read) => {
              viewportBoundsRef.current = read;
            }}
            worldLens={isWorkspaceMode ? undefined : worldLensLayer}
            onWorldLensNoDataCount={setWorldLensNoData}
            onWorldLensPlaceClick={isWorkspaceMode ? undefined : setWorldLensPlace}
          />
        </div>
      )}

      {isWorkspaceMode || worldLensPlace ? null : (
        <DiscoverySearchPanel
          categories={model.categories}
          filters={model.filters}
          resultCount={model.filteredNonprofits.length}
          shownCount={visibleSet?.shown.length}
          densityTier={model.densityTier}
          onReset={model.resetFilters}
          onUpdateFilter={model.updateFilter}
          zoomDial={
            <>
              {dial}
              <div ref={setWorldLensSlot} />
            </>
          }
        />
      )}

      {isWorkspaceMode ? null : (
        <DiscoveryFloatingSearch
          filters={model.filters}
          onUpdateFilter={model.updateFilter}
          results={model.visibleResults}
          onSelectResult={openProfileFor}
          onFocusResults={focusSearchResults}
          onAskPhil={(query) => {
            // Keyword filtering still runs underneath: an answer is an additional
            // surface, never a replacement for client-side search (discovery-map rules).
            model.applyPrompt(query);
            askPhil(query);
          }}
        />
      )}

      {isWorkspaceMode ? null : (
        <div className={styles.mapTopRightChrome}>
          <div className={styles.mapAuthWrap}>
            <DiscoveryMapAuthButton onOpenSignIn={requestSignIn} />
          </div>
        </div>
      )}

      {isWorkspaceMode ? null : (
        <Suspense fallback={null}>
          <WorldLens
            slot={worldLensSlot}
            noDataCount={worldLensNoData}
            onLayerInput={setWorldLensLayer}
            clickedPlace={worldLensPlace}
            onBack={clearWorldLensPlace}
            onSelectResponder={openProfileById}
            onCamera={flyToWorldLensCamera}
          />
        </Suspense>
      )}

      {/* Renders nothing unless a network is open. Mounted on every surface
          including the workspace map: leaving someone inside an opened network
          with no exit is a trap regardless of which surface they are on. */}
      <NetworkOpenBar network={model.network} />

      {isWorkspaceMode ? null : (
        <DiscoveryModeToggle mode={model.discoveryMode} onChange={model.setDiscoveryMode} />
      )}

      {isWorkspaceMode ? null : (
        <DiscoveryEventsEmptyNote
          mode={model.discoveryMode}
          eventCount={model.filteredNonprofits.length}
        />
      )}

      {/* The answer to a question-shaped query. Standalone /map only: the homepage
          backdrop is passive and the workspace globe shows one organization's own
          presence, so neither is a place to answer a donor's question about a disaster.

          This replaces the commented-out DiscoveryPhilOrb block that used to sit here.
          The orb was parked with the voice work, which left the Ask Phil chip wired to
          state nothing rendered. */}
      {!isHomepageMode && !isWorkspaceMode ? (
        <DiscoveryCrisisAnswer
          state={crisis.state}
          onDismiss={crisis.dismiss}
          onSelectResponder={openProfileById}
        />
      ) : null}

      {!isHomepageMode && !isWorkspaceMode && worldAsk.state.status !== 'idle' ? (
        <Suspense fallback={null}>
          <WorldLensPhilSheet
            state={worldAsk.state}
            onAsk={askPhil}
            onDismiss={worldAsk.dismiss}
            onToggleMinimized={worldAsk.toggleMinimized}
            onSelectResponder={openProfileById}
          />
        </Suspense>
      ) : null}

      {!isHomepageMode && !isWorkspaceMode && profileRouteId ? (
        <DiscoveryProfileSheet routeId={profileRouteId} onClose={closeProfileSheet} />
      ) : null}

      {!isHomepageMode && !isWorkspaceMode && eventRouteId ? (
        <Suspense fallback={null}>
          <MapEventCheckoutDrawer eventId={eventRouteId} onClose={closeEventDrawer} />
        </Suspense>
      ) : null}

      {/* Standalone /map only: the passive hero backdrop and workspace embed
          are not "opening the map" in the first-visit sense this tour covers. */}
      {!isHomepageMode && !isWorkspaceMode ? (
        <DiscoveryMapFirstOpenTour searchActive={model.filters.query.trim().length > 0} />
      ) : null}
    </section>
  );
}

export default DiscoveryMapShell;
