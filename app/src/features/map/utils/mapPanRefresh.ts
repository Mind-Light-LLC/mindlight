import type mapboxgl from 'mapbox-gl';

/** Throttle pan-driven React refreshes (legacy live pan updates). */
export const MAP_PAN_REFRESH_THROTTLE_MS = 120;

/**
 * Refreshes marker selection + collision only when the camera settles.
 * Avoids pin shuffle during flyTo and in-progress pans.
 */
export function attachMapLayoutRefresh(map: mapboxgl.Map, onRefresh: () => void): () => void {
  const flush = () => onRefresh();
  map.on('moveend', flush);
  map.on('zoomend', flush);
  map.on('resize', flush);
  return () => {
    map.off('moveend', flush);
    map.off('zoomend', flush);
    map.off('resize', flush);
  };
}

/**
 * Calls `onRefresh` while the map pans (throttled) and once more on moveend/resize.
 */
export function attachMapPanRefresh(
  map: mapboxgl.Map,
  onRefresh: () => void,
  throttleMs: number = MAP_PAN_REFRESH_THROTTLE_MS,
): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    onRefresh();
  };

  const schedule = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      onRefresh();
    }, throttleMs);
  };

  map.on('move', schedule);
  map.on('moveend', flush);
  map.on('resize', flush);

  return () => {
    map.off('move', schedule);
    map.off('moveend', flush);
    map.off('resize', flush);
    if (timer) clearTimeout(timer);
  };
}
