import type { MutableRefObject } from 'react';
import { useEffect, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import styles from '../DiscoveryMap.module.css';
import type { DiscoveryDensityTier, DiscoveryNonprofit } from '../types';
import { getNonprofitLogo, hasDiscoveryLogo } from '../utils';
import { memberCount, orgIdOf, type NetworkIndex } from '../utils/networkLayer';
import { markerAvatarSignature, mountMarkerAvatar, mountNetworkBadge } from '../utils/markerAvatar';
import { getDiscoveryCategoryColor } from '../utils/categoryCatalog';
import { getCategoryIconNode } from '../utils/categoryIconMarks';
import { getExplicitOperatingScale } from '../utils/discoveryGeographicScope';
import { acceptsLiveDonations } from '../utils/givingSignal';
import type { DiscoveryMarkerDisplayCoord } from '../utils/discoveryMapMarkers';
import type { MarkerHoverCardController } from '../utils/markerHoverCard';
import type { DiscoveryMarkerLayoutMode } from './useDiscoveryMapMarkers';

/** Avatar inputs that, when changed, require a marker rebuild (either coin face). */
const markerAvatarSignatureFor = (np: DiscoveryNonprofit): string =>
  markerAvatarSignature({
    logoUrl: getNonprofitLogo(np),
    category: np.category,
    name: np.name,
    hasUploadedLogo: hasDiscoveryLogo(np),
  });

/**
 * Collision nudge is a screen-space offset. We carry it on a dedicated wrapper element via
 * the `translate` custom properties (compositor-friendly, transitioned in CSS so pins slide
 * to their new positions on zoom/pan instead of jumping) rather than on `.marker` itself:
 * `.marker` already owns `transform` (bubble-in / hover / selected scale) and `translate`
 * (ambient float), and the Mapbox host must never be transformed (antigravity). The wrapper
 * keeps the three concerns isolated. See `.markerOffsetWrap` in DiscoveryMap.module.css.
 */
function applyMarkerDisplayOffset(
  offsetWrapEl: HTMLElement,
  display: DiscoveryMarkerDisplayCoord | undefined,
): void {
  if (!display) return;
  offsetWrapEl.style.setProperty('--marker-dx', `${display.offsetPx.x}px`);
  offsetWrapEl.style.setProperty('--marker-dy', `${display.offsetPx.y}px`);
}
function scheduleMarkerEnterFade(markerEl: HTMLButtonElement): void {
  markerEl.style.setProperty('--marker-enter', '0');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      markerEl.style.setProperty('--marker-enter', '1');
    });
  });
}

/** Category-colored ring; event/campaign layers keep distinct hues. */
function markerFillForDiscovery(nonprofit: DiscoveryNonprofit): string {
  if (nonprofit.mapItemType === 'event') return '#9FD3FF';
  if (nonprofit.mapItemType === 'campaign') return '#D8B8FF';
  return getDiscoveryCategoryColor(nonprofit.category);
}

export interface DiscoveryIncrementalMarkersParams {
  mapRef: MutableRefObject<mapboxgl.Map | null>;
  nonprofits: DiscoveryNonprofit[];
  displayCoords: Map<string, DiscoveryMarkerDisplayCoord>;
  densityTier: DiscoveryDensityTier;
  presentation: 'hero' | 'interactive';
  gesturesEnabled: boolean;
  markerLayoutMode?: DiscoveryMarkerLayoutMode;
  hoverPauseRef: MutableRefObject<boolean>;
  selectedIdRef: MutableRefObject<string | null>;
  markersRef: MutableRefObject<Map<string, mapboxgl.Marker>>;
  markerElementsRef: MutableRefObject<Map<string, HTMLButtonElement>>;
  markerCoordsRef: MutableRefObject<Map<string, [number, number]>>;
  onSelect: (id: string) => void;
  /** Singleton hover info card — pins bind to it as they mount. */
  hoverCard?: MarkerHoverCardController;
  highlightNonprofitId?: string;
  /** Followed-org ids (funder lens) for build-time class application; box-shadow only. */
  followedMarkerIdsRef?: MutableRefObject<ReadonlySet<string>>;
  /**
   * Network membership, for the border and the hub count. Absent, no pin
   * carries a network mark, which is how the map looked before networks
   * existed.
   */
  networkIndex?: NetworkIndex;
}

function resolveDisplayLngLat(
  nonprofit: DiscoveryNonprofit,
  displayCoords: Map<string, DiscoveryMarkerDisplayCoord>,
): [number, number] | null {
  const display = nonprofit.id ? displayCoords.get(nonprofit.id) : undefined;
  if (!display) return null;
  return [display.lng, display.lat];
}

/**
 * Syncs nonprofit markers incrementally onto a Mapbox map (fast curated set →
 * full dataset without teardown). Positions come from collision-aware layout.
 */
export function useDiscoveryIncrementalMarkers({
  mapRef,
  networkIndex,
  nonprofits,
  displayCoords,
  densityTier,
  presentation,
  gesturesEnabled,
  markerLayoutMode = 'collision',
  hoverPauseRef,
  selectedIdRef,
  markersRef,
  markerElementsRef,
  markerCoordsRef,
  onSelect,
  hoverCard,
  highlightNonprofitId,
  followedMarkerIdsRef,
}: DiscoveryIncrementalMarkersParams): void {
  const isFixedGeographic = markerLayoutMode === 'fixed-geographic';
  const leavingMarkersRef = useRef<
    Map<string, { marker: mapboxgl.Marker; element: HTMLButtonElement; timer: any }>
  >(new Map());

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;

    // One Map for the component's lifetime, never reassigned, so capturing it here
    // is identical to reading .current in the cleanup and satisfies the hook rule's
    // ref-staleness check.
    const leavingMarkers = leavingMarkersRef.current;

    const visible = nonprofits.filter((np) => np.id && resolveDisplayLngLat(np, displayCoords));
    const newIds = new Set(visible.map((np) => np.id as string));

    // Process deletions: start fade-out transition, then remove from DOM after 400ms
    markersRef.current.forEach((marker, id) => {
      if (!newIds.has(id)) {
        hoverCard?.notifyMarkerRemoved(id);
        const el = markerElementsRef.current.get(id);
        if (el) {
          el.style.setProperty('--marker-enter', '0');
          el.setAttribute('data-marker-leaving', '1');
          el.style.pointerEvents = 'none';

          const timer = setTimeout(() => {
            leavingMarkersRef.current.delete(id);
            marker.remove();
          }, 400);

          leavingMarkersRef.current.set(id, { marker, element: el, timer });
        } else {
          marker.remove();
        }
        markersRef.current.delete(id);
        markerElementsRef.current.delete(id);
        markerCoordsRef.current.delete(id);
      }
    });

    visible.forEach((nonprofit) => {
      if (!nonprofit.id) return;

      // If the marker was fading out, cancel its removal and restore active status
      const leaving = leavingMarkersRef.current.get(nonprofit.id);
      if (leaving) {
        clearTimeout(leaving.timer);
        leavingMarkersRef.current.delete(nonprofit.id);

        const el = leaving.element;
        el.style.setProperty('--marker-enter', '1');
        el.removeAttribute('data-marker-leaving');
        el.style.pointerEvents = 'auto';

        markersRef.current.set(nonprofit.id, leaving.marker);
        markerElementsRef.current.set(nonprofit.id, el);
        const lLngLat = resolveDisplayLngLat(nonprofit, displayCoords);
        if (lLngLat) {
          markerCoordsRef.current.set(nonprofit.id, lLngLat);
        }
      }

      const lngLat = resolveDisplayLngLat(nonprofit, displayCoords);
      if (!lngLat) return;

      const existing = markersRef.current.get(nonprofit.id);
      if (existing) {
        const existingEl = markerElementsRef.current.get(nonprofit.id);
        if (existingEl && existingEl.dataset.avatarSig !== markerAvatarSignatureFor(nonprofit)) {
          // Avatar inputs changed (logo added/removed, category changed): tear the
          // marker down so it rebuilds with the right coin faces instead of keeping a
          // stale one (existing markers are otherwise only repositioned, never re-faced).
          hoverCard?.notifyMarkerRemoved(nonprofit.id);
          existing.remove();
          markersRef.current.delete(nonprofit.id);
          markerElementsRef.current.delete(nonprofit.id);
          markerCoordsRef.current.delete(nonprofit.id);
        } else {
          existing.setLngLat(lngLat);
          markerCoordsRef.current.set(nonprofit.id, lngLat);
          if (!isFixedGeographic) {
            const wrap = existingEl?.parentElement;
            if (wrap) applyMarkerDisplayOffset(wrap, displayCoords.get(nonprofit.id));
          }
          return;
        }
      }
    });

    const markersToAdd = visible.filter((np) => Boolean(np.id) && !markersRef.current.has(np.id));
    if (markersToAdd.length === 0) return undefined;

    let cancelled = false;
    let rafId = 0;

    const isHero = presentation === 'hero';

    const buildAndMount = (nonprofit: DiscoveryNonprofit, addIdx: number) => {
      if (!nonprofit.id) return;
      const lngLat = resolveDisplayLngLat(nonprofit, displayCoords);
      if (!lngLat) return;

      const stagger = isFixedGeographic ? 0 : addIdx / Math.max(1, markersToAdd.length - 1);
      const color = markerFillForDiscovery(nonprofit);
      const netCount = networkIndex ? memberCount(networkIndex, orgIdOf(nonprofit)) : 0;
      const netIsMember = networkIndex
        ? networkIndex.parentOf.has(orgIdOf(nonprofit) ?? '')
        : false;

      const hostEl = document.createElement('div');
      const markerEl = document.createElement('button');
      const orgLogo = getNonprofitLogo(nonprofit);
      // Marker face: the org's uploaded logo when present, otherwise its primary
      // category icon (see markerAvatar). No initials, no text tags.
      const hasUploadedLogo = hasDiscoveryLogo(nonprofit);
      const display = displayCoords.get(nonprofit.id);
      const isOffset = !isFixedGeographic && (display?.offset ?? false);

      hostEl.className = styles.markerHost;

      markerEl.type = 'button';
      const isGlobalPin =
        densityTier === 'global' && getExplicitOperatingScale(nonprofit) === 'global';
      markerEl.className = [
        styles.marker,
        isHero ? styles.heroMarker : '',
        isOffset ? styles.markerOffset : '',
        isGlobalPin ? styles.markerGlobal : '',
        acceptsLiveDonations(nonprofit) ? styles.markerGivingReady : '',
        netCount > 0 ? styles.markerNetworkHub : '',
        netIsMember ? styles.markerNetworkMember : '',
        followedMarkerIdsRef?.current.has(nonprofit.id) ? styles.markerFollowed : '',
        selectedIdRef.current === nonprofit.id ? styles.selectedMarker : '',
      ]
        .filter(Boolean)
        .join(' ');
      markerEl.dataset.densityTier = densityTier;
      markerEl.style.setProperty('--marker-color', color);
      markerEl.style.setProperty('--marker-stagger', `${stagger}`);
      if (highlightNonprofitId && nonprofit.id !== highlightNonprofitId) {
        markerEl.style.opacity = '0.3';
      }
      if (nonprofit.lastActivityAt) {
        const elapsed = Date.now() - new Date(nonprofit.lastActivityAt).getTime();
        if (elapsed < 24 * 60 * 60 * 1000) {
          markerEl.classList.add(styles.activePulse);
        }
      }
      markerEl.setAttribute('aria-label', `Open ${nonprofit.name || 'nonprofit'}`);
      markerEl.title = nonprofit.name || '';

      // A hub says how many members it opens into, so the pin reads as a
      // network BEFORE it is clicked rather than only after.
      mountNetworkBadge({ markerEl, count: netCount, name: nonprofit.name, styles });

      mountMarkerAvatar({
        host: markerEl,
        logoUrl: orgLogo,
        name: nonprofit.name,
        categoryColor: color,
        categoryIconNode: getCategoryIconNode(nonprofit.category),
        hasUploadedLogo,
        styles: {
          coin: styles.markerCoin,
          coinFace: styles.coinFace,
          coinFront: styles.coinFront,
          coinBack: styles.coinBack,
          coinEdge: styles.coinEdge,
          coinIcon: styles.coinIcon,
          coinGlint: styles.coinGlint,
        },
      });
      markerEl.dataset.avatarSig = markerAvatarSignatureFor(nonprofit);
      const offsetEl = document.createElement('div');
      offsetEl.className = styles.markerOffsetWrap;
      offsetEl.appendChild(markerEl);
      hostEl.appendChild(offsetEl);
      if (!isFixedGeographic) {
        applyMarkerDisplayOffset(offsetEl, display);
      }

      markerEl.addEventListener('click', () => onSelect(nonprofit.id));
      markerEl.addEventListener('mouseenter', () => {
        hoverPauseRef.current = true;
      });
      markerEl.addEventListener('mouseleave', () => {
        hoverPauseRef.current = false;
      });
      // Anchored hover info card (enter delay + leave grace live in the controller).
      hoverCard?.bindMarker(markerEl, nonprofit);

      const marker = new mapboxgl.Marker({ element: hostEl, anchor: 'center' })
        .setLngLat(lngLat)
        .addTo(map);
      markersRef.current.set(nonprofit.id, marker);
      markerElementsRef.current.set(nonprofit.id, markerEl);
      markerCoordsRef.current.set(nonprofit.id, lngLat);
      scheduleMarkerEnterFade(markerEl);
    };

    if (isFixedGeographic) {
      markersToAdd.forEach((nonprofit, idx) => buildAndMount(nonprofit, idx));
    } else if (presentation === 'hero' && !gesturesEnabled) {
      let i = 0;
      const chunk = () => {
        if (cancelled || !mapRef.current) return;
        const end = Math.min(i + 36, markersToAdd.length);
        for (; i < end; i++) {
          buildAndMount(markersToAdd[i], i);
        }
        if (i < markersToAdd.length) {
          rafId = window.requestAnimationFrame(chunk);
        }
      };
      chunk();
    } else {
      markersToAdd.forEach((nonprofit, idx) => buildAndMount(nonprofit, idx));
    }

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      // Cancel active fade-out timers and clean up leaving markers
      leavingMarkers.forEach((val) => {
        clearTimeout(val.timer);
        val.marker.remove();
      });
      leavingMarkers.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stable refs from parent Canvas
  }, [
    densityTier,
    displayCoords,
    gesturesEnabled,
    highlightNonprofitId,
    hoverCard,
    isFixedGeographic,
    nonprofits,
    onSelect,
    presentation,
  ]);
}
