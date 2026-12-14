/**
 * The Mapbox adapter for the visible-set model.
 *
 * `mapVisibility.ts` is deliberately pure and Mapbox-free so it can be reasoned about
 * and tested on its own. This file is the only place that reads a live map object and
 * turns it into a `MapWindow`, which keeps the geometry in one testable module and the
 * I/O in one thin one.
 */
import type mapboxgl from 'mapbox-gl';
import type { DiscoveryNonprofit } from '../types';
import { calculateMLII } from '@utils/ranking';
import { resolveMapOperatingScale } from '../utils/discoveryGeographicScope';
import { resolveVisibleSet, type MapWindow, type VisibleSet } from './mapVisibility';

/** MLII is a 0-100 platform score; the model wants roughly 0..1. */
function signalFor(np: DiscoveryNonprofit, now: number): number {
  return calculateMLII(np, now) / 100;
}

/** Read the live camera into the pure model's window shape. */
export function mapWindowFrom(map: mapboxgl.Map): MapWindow {
  const centre = map.getCenter();
  const bounds = map.getBounds();
  return {
    center: { lng: centre.lng, lat: centre.lat },
    zoom: map.getZoom(),
    bounds: bounds ? { contains: (lngLat) => bounds.contains(lngLat) } : null,
    widthPx: map.getContainer().clientWidth || 1200,
  };
}

/**
 * The window with no bounds. Used by the passive hero canvases, which place everything
 * they are handed and never window by viewport.
 */
export function unboundedWindow(zoom: number): MapWindow {
  return { center: { lng: 0, lat: 0 }, zoom, bounds: null, widthPx: 1200 };
}

export function selectFromMapWindow(params: {
  eligible: DiscoveryNonprofit[];
  map: mapboxgl.Map;
  selectedId?: string | null;
  now?: number;
}): VisibleSet {
  const now = params.now ?? Date.now();
  return resolveVisibleSet({
    eligible: params.eligible,
    window: mapWindowFrom(params.map),
    pinnedIds: params.selectedId ? [params.selectedId] : undefined,
    scaleOf: (np) => resolveMapOperatingScale(np),
    signalOf: (np) => signalFor(np, now),
  });
}
