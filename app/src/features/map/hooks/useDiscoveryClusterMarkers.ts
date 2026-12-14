import { useEffect, useRef, type MutableRefObject } from 'react';
import mapboxgl from 'mapbox-gl';
import styles from '../DiscoveryMap.module.css';
import type { DiscoveryClusterMarker } from '../utils/discoveryClusterLayout';
import { getDiscoveryCategoryColor } from '../utils/categoryCatalog';
import { getCategoryIconNode } from '../utils/categoryIconMarks';
import { getNonprofitLogo, hasDiscoveryLogo } from '../utils';
import { mountClusterFaceAvatar } from '../utils/markerAvatar';
import { CLUSTER_FLIGHT_DURATION_MS, resolveClusterFlightCamera } from '../utils/clusterFlight';

/** Inputs that require a rebuilt cluster coin (face, badge, or tint changed). */
function clusterSignature(cluster: DiscoveryClusterMarker): string {
  return [
    cluster.dominant.id ?? '',
    getNonprofitLogo(cluster.dominant) ?? '',
    cluster.dominant.category ?? '',
    cluster.count,
    cluster.mixedCategory ? 'mixed' : 'single',
  ].join('|');
}

export interface DiscoveryClusterMarkersParams {
  mapRef: MutableRefObject<mapboxgl.Map | null>;
  clusters: DiscoveryClusterMarker[];
  gesturesEnabled: boolean;
  hoverPauseRef: MutableRefObject<boolean>;
  /** Shared with pin markers so `useMarkerViewportFade` covers cluster coins too. */
  markerElementsRef: MutableRefObject<Map<string, HTMLButtonElement>>;
  markerCoordsRef: MutableRefObject<Map<string, [number, number]>>;
  /**
   * Camera-loop rails (same ones the zoom dial's flyTo rides). The spin/zoom rAF loop
   * `jumpTo`s toward targetZoomRef every frame, which cancels any easing it does not
   * know about — a cluster tap must flag the flight and move the loop's target with it
   * or the camera snaps straight back.
   */
  isFlyingRef: MutableRefObject<boolean>;
  targetZoomRef: MutableRefObject<number | undefined>;
  /**
   * Fired once a cluster flight lands. The viewport hook skips its zoom-to-tier
   * sync while `isFlyingRef` is set, so a flight that lands at street level
   * would otherwise leave the dial reading GLOBAL; the canvas resyncs it here.
   */
  onFlightEnd?: (map: mapboxgl.Map) => void;
}

type MountedCluster = { marker: mapboxgl.Marker; element: HTMLButtonElement; signature: string };

/**
 * Mounts cluster coins (dominant member's face + "+N" badge) as Mapbox markers anchored
 * at the cluster's true centroid via `setLngLat`. Same marker contract as pins: the host
 * is never transformed; the collision offset rides `--marker-dx/dy` on the offset wrap.
 * Tapping a coin flies the camera into the area its members occupy (see
 * `utils/clusterFlight.ts`), landing with every member on screen and never short of
 * the zoom at which the coin splits.
 */
export function useDiscoveryClusterMarkers({
  mapRef,
  clusters,
  gesturesEnabled,
  hoverPauseRef,
  markerElementsRef,
  markerCoordsRef,
  isFlyingRef,
  targetZoomRef,
  onFlightEnd,
}: DiscoveryClusterMarkersParams): void {
  const mountedRef = useRef<Map<string, MountedCluster>>(new Map());
  // Latched so a parent that defines the callback inline does not rebuild every coin.
  const onFlightEndRef = useRef(onFlightEnd);
  onFlightEndRef.current = onFlightEnd;

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const mounted = mountedRef.current;
    const nextIds = new Set(clusters.map((c) => c.id));

    // Remove clusters that merged away or split into pins.
    mounted.forEach((entry, id) => {
      if (nextIds.has(id)) return;
      entry.marker.remove();
      mounted.delete(id);
      markerElementsRef.current.delete(id);
      markerCoordsRef.current.delete(id);
    });

    for (const cluster of clusters) {
      const lngLat: [number, number] = [cluster.display.lng, cluster.display.lat];
      const signature = clusterSignature(cluster);
      const existing = mounted.get(cluster.id);

      if (existing && existing.signature === signature) {
        existing.marker.setLngLat(lngLat);
        markerCoordsRef.current.set(cluster.id, lngLat);
        const wrap = existing.element.parentElement;
        wrap?.style.setProperty('--marker-dx', `${cluster.display.offsetPx.x}px`);
        wrap?.style.setProperty('--marker-dy', `${cluster.display.offsetPx.y}px`);
        continue;
      }
      if (existing) {
        existing.marker.remove();
        mounted.delete(cluster.id);
        markerElementsRef.current.delete(cluster.id);
        markerCoordsRef.current.delete(cluster.id);
      }

      // Dominant category tints the face even when the cluster is mixed: the
      // composition ring below carries the mix, so neutral-grey coins (which
      // made a 300-org flood read as anonymous groups) are gone by design.
      const color = getDiscoveryCategoryColor(cluster.dominant.category);

      const hostEl = document.createElement('div');
      hostEl.className = styles.markerHost;
      const offsetEl = document.createElement('div');
      offsetEl.className = styles.markerOffsetWrap;
      offsetEl.style.setProperty('--marker-dx', `${cluster.display.offsetPx.x}px`);
      offsetEl.style.setProperty('--marker-dy', `${cluster.display.offsetPx.y}px`);

      const markerEl = document.createElement('button');
      markerEl.type = 'button';
      markerEl.className = styles.marker;
      markerEl.style.setProperty('--marker-color', color);
      markerEl.dataset.clusterCount = `${cluster.count}`;
      markerEl.setAttribute('aria-label', `Zoom into ${cluster.count} nonprofits`);
      markerEl.title = `${cluster.count} nonprofits`;

      mountClusterFaceAvatar({
        host: markerEl,
        logoUrl: getNonprofitLogo(cluster.dominant),
        name: cluster.dominant.name,
        faceColor: color,
        categoryIconNode: getCategoryIconNode(cluster.dominant.category),
        hasUploadedLogo: hasDiscoveryLogo(cluster.dominant),
        extraCount: cluster.count - 1,
        ringSegments: cluster.categoryShares.map((share) => ({
          color: getDiscoveryCategoryColor(share.category),
          share: share.share,
        })),
        styles: {
          coin: styles.markerCoin,
          coinFace: styles.coinFace,
          coinFront: styles.coinFront,
          coinBack: styles.coinBack,
          coinEdge: styles.coinEdge,
          coinIcon: styles.coinIcon,
          coinGlint: styles.coinGlint,
          markerCluster: styles.markerCluster,
          markerClusterBadge: styles.markerClusterBadge,
          markerClusterRing: styles.markerClusterRing,
        },
      });

      if (gesturesEnabled) {
        const { flight } = cluster;
        markerEl.addEventListener('click', () => {
          // Frame the members against the live viewport: the zoom that fits them
          // depends on the canvas size, so it is resolved at tap time.
          const camera = resolveClusterFlightCamera(map, flight);
          // Ride the same rails as the dial's flyTo: flag the flight so the camera
          // loop pauses, and move its zoom target so it does not drag us back after.
          isFlyingRef.current = true;
          targetZoomRef.current = camera.zoom;
          map.flyTo({
            center: camera.center,
            zoom: camera.zoom,
            duration: CLUSTER_FLIGHT_DURATION_MS,
            essential: true,
          });
          map.once('moveend', () => {
            isFlyingRef.current = false;
            onFlightEndRef.current?.(map);
          });
        });
      }
      markerEl.addEventListener('mouseenter', () => {
        hoverPauseRef.current = true;
      });
      markerEl.addEventListener('mouseleave', () => {
        hoverPauseRef.current = false;
      });

      offsetEl.appendChild(markerEl);
      hostEl.appendChild(offsetEl);
      const marker = new mapboxgl.Marker({ element: hostEl, anchor: 'center' })
        .setLngLat(lngLat)
        .addTo(map);

      mounted.set(cluster.id, { marker, element: markerEl, signature });
      markerElementsRef.current.set(cluster.id, markerEl);
      markerCoordsRef.current.set(cluster.id, lngLat);

      markerEl.style.setProperty('--marker-enter', '0');
      requestAnimationFrame(() => {
        requestAnimationFrame(() => markerEl.style.setProperty('--marker-enter', '1'));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shared marker refs are stable singletons from Canvas
  }, [clusters, gesturesEnabled, mapRef]);

  useEffect(() => {
    const mounted = mountedRef.current;
    const elements = markerElementsRef.current;
    const coords = markerCoordsRef.current;
    return () => {
      mounted.forEach((entry, id) => {
        entry.marker.remove();
        elements.delete(id);
        coords.delete(id);
      });
      mounted.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- unmount-only teardown over stable ref singletons
  }, []);
}
