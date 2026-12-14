import type mapboxgl from 'mapbox-gl';

/**
 * Satellite-imagery treatment for the discovery map. We keep Mapbox's photo
 * basemap (the cheapest, fastest way to give the user a real-looking earth),
 * strip admin/landuse/water vector fills so the basemap stays pure satellite,
 * and strip the most distracting
 * labels (street names, POIs, road number shields). Everything else stays
 * vanilla — no per-layer paint expressions, no custom biome polygons, no
 * per-frame fog animation. The point is fast paint and minimal GPU work.
 *
 * CORRECTED 2026-08-16, and recorded rather than quietly edited, because the
 * claim below was load-bearing and false for the entire life of this file.
 *
 * It read: "satellite-streets-v12 still paints `national-park` (and similar
 * fills) as pale washed polygons. At regional zoom those look like rectangular
 * tile discoloration over places like the Bay Area / Point Reyes. Hide every
 * fill / fill-extrusion / hillshade, not only `landuse*`."
 *
 * The symptom is real and was reported again on 2026-08-16, over Sacramento.
 * The cause named here is not. Fetched from the Styles API that day,
 * satellite-streets-v12 contains **86 layers: 64 line, 20 symbol, 1 raster, 1
 * background, and ZERO fill, fill-extrusion or hillshade**. The type branch in
 * `shouldHideMapboxLayer` has therefore been matching nothing, and no fill has
 * ever tinted this basemap. See `mapboxStyleCensus.ts` for the inventory.
 *
 * The basemap imagery was ruled out the same day by measurement rather than
 * argument: sampling the pixel columns either side of shared tile edges (same
 * ground, adjacent pixels) gives a colour jump of 2 to 6, against 16 to 54 of
 * ordinary drift within a single tile. Mapbox satellite is seamless across tile
 * boundaries; it varies less across a seam than across normal terrain.
 *
 * So the rectangular discoloration is still UNEXPLAINED, and this file is not
 * where it lives. The remaining candidate is raster tile resolution, a stretched
 * lower-zoom parent persisting where child tiles never resolved, which needs a
 * network trace of api.mapbox.com while reproducing it. Do not add another
 * speculative guard here; that is how the fill branch got written.
 *
 * The fill branch is KEPT, now labelled for what it is: cheap insurance in case
 * the style is swapped or Mapbox reintroduces fills. It is not a fix for
 * anything currently observed, and the census test fails if it silently starts
 * or stops matching.
 */

const HIDDEN_LAYER_PATTERN = new RegExp(
  [
    // Road, bridge, and tunnel geometry + labels. `^road-` covers both the
    // road line layers (road-primary, road-secondary, road-motorway, ...)
    // and the road labels / shields, killing the orange-and-white highway
    // grid that otherwise dominates the satellite imagery.
    '^road-',
    '^bridge-',
    '^tunnel-',
    // `path-pedestrian-label` is a footpath name, same clutter family as the
    // street labels above, and it matched none of these prefixes. Found
    // 2026-08-16 by the census test asserting that every symbol layer left
    // visible is one we restyle: it was visible AND unstyled, so footpath names
    // painted over satellite imagery in Mapbox's default colours.
    '^path-',
    // Admin / landuse fills tint regions (blocky "jurisdiction" overlays at local zoom).
    '^admin-',
    '^landuse',
    '^landcover',
    '^building',
    // Named fills that do NOT match ^landuse (Mapbox Streets layer ids).
    '^national-park',
    '^aeroway-polygon',
    '^land-structure',
    // Vector water fill tints inland polygons — keep satellite imagery only.
    '^water$',
    '^water-',
    '^waterway',
    // Other clutter we don't want over the satellite imagery.
    '^waterway-label',
    '^water-line-label',
    '^water-point-label',
    '^natural-line-label',
    '^natural-point-label',
    '^poi',
    '^transit',
    '^ferry',
    '^airport-label',
    '^hillshade',
  ].join('|'),
  'i',
);

/**
 * Place labels that get the readable cream-on-dark treatment.
 *
 * `settlement-` added 2026-08-16, and it is the half that was missing. The
 * pattern was `place-|country-|continent-|state-`, which is Mapbox Streets v8
 * naming. satellite-streets-v12 has no `place-*` layer at all: its city labels
 * are `settlement-major-label`, `settlement-minor-label` and
 * `settlement-subdivision-label`. So the treatment reached three layers, the
 * continent, country and state names, and none of the city names, which are the
 * labels actually competing with satellite imagery.
 *
 * That is the same failure as the fill branch above: a pattern written against
 * a schema the style no longer uses, passing its tests because the tests
 * invented the layer ids they asserted on. Both are now checked against
 * `mapboxStyleCensus.ts`.
 */
const PLACE_LABEL_LAYER_PATTERN = /^(place-|settlement-|country-|continent-|state-)/i;

/** Atmosphere baseline. Static — no animation loop touching it. */
export const INITIAL_FOG: Parameters<mapboxgl.Map['setFog']>[0] = {
  color: 'rgb(28, 70, 120)',
  'high-color': 'rgb(56, 110, 170)',
  'horizon-blend': 0.06,
  'space-color': 'rgb(4, 8, 16)',
  'star-intensity': 0,
};

type HideableLayer = { id: string; type?: string };

/**
 * Pure predicate for which satellite-streets layers to hide.
 * Exported for unit tests (Bay Area washout regression).
 */
export function shouldHideMapboxLayer(layer: HideableLayer): boolean {
  if (layer.type === 'fill' || layer.type === 'fill-extrusion' || layer.type === 'hillshade') {
    return true;
  }
  return HIDDEN_LAYER_PATTERN.test(layer.id);
}

/**
 * Which symbol layers get the readable place-label treatment.
 *
 * Exported for the census test. The pattern was previously inlined and
 * untestable, which is why it went four layer-ids stale without anything
 * noticing.
 */
export function shouldStylePlaceLabel(layer: HideableLayer): boolean {
  return layer.type === 'symbol' && PLACE_LABEL_LAYER_PATTERN.test(layer.id);
}

/**
 * Apply the satellite treatment. Single pass, no listeners, no animations.
 * Called from `style.load` so the layer set is in place.
 */
export function applyMapboxDarkVectorStyle(map: mapboxgl.Map): void {
  // Hide visual clutter (road labels, POIs, transit/ferry/airport overlays)
  // and every fill that would tint satellite imagery.
  const layers = map.getStyle().layers;
  if (layers) {
    for (const layer of layers) {
      if (shouldHideMapboxLayer(layer)) {
        map.setLayoutProperty(layer.id, 'visibility', 'none');
      }
    }
  }

  if (layers) {
    for (const layer of layers) {
      if (!shouldStylePlaceLabel(layer)) continue;
      try {
        map.setPaintProperty(layer.id, 'text-color', 'rgba(245, 239, 224, 0.95)');
        map.setPaintProperty(layer.id, 'text-halo-color', 'rgba(0, 0, 0, 0.72)');
        map.setPaintProperty(layer.id, 'text-halo-width', 1.4);
        map.setPaintProperty(layer.id, 'text-halo-blur', 0.5);
      } catch {
        /* symbol layer may omit text-halo on some style versions */
      }
    }
  }

  map.setFog(INITIAL_FOG);
}

/**
 * Kept for backward-compat with the rAF tick loop in `DiscoveryMapCanvas`.
 * The breathing fog animation was burning a setFog call every frame; we now
 * make it a no-op so the loop stays cheap. The static initial fog set in
 * `applyMapboxDarkVectorStyle` is enough for the look.
 */
export function pulseAtmosphereFog(_map: mapboxgl.Map, _now: number): void {
  // Intentional no-op for perf. The atmosphere is set once at style.load.
}
