/**
 * ═══════════════════════════════════════════════════════════════
 * MEASURED LAYER CENSUS — mapbox://styles/mapbox/satellite-streets-v12
 * ═══════════════════════════════════════════════════════════════
 *
 * The real layer inventory of the style the discovery map loads, fetched from
 * the Mapbox Styles API on 2026-08-16 with the deployed public token.
 *
 * WHY THIS FILE EXISTS
 *
 * `mapboxDarkVectorStyle.ts` hides layers by predicate. A predicate can stop
 * matching anything without failing: the layers it names simply are not in the
 * style any more, the map looks the same, every unit test still passes because
 * the tests assert against objects the test file invents. That already happened
 * twice here, and both were found by fetching the style rather than reading it:
 *
 *   1. The fill branch. The module's header asserted that satellite-streets-v12
 *      "still paints national-park (and similar fills) as pale washed polygons",
 *      and the predicate hides every fill / fill-extrusion / hillshade to stop
 *      it. The style contains ZERO layers of those three types. The branch has
 *      been matching nothing, and the washout it was written against cannot
 *      have been coming from fills.
 *   2. The place-label pattern. It matched `place-`, `country-`, `continent-`
 *      and `state-`, which is Mapbox Streets v8 naming. v12 calls its city
 *      labels `settlement-major-label`, `settlement-minor-label` and
 *      `settlement-subdivision-label`, so the readable cream-on-dark treatment
 *      reached three continent and state layers and none of the city names,
 *      which are the labels actually competing with satellite imagery.
 *
 * So the census is the fixture the tests assert against. A predicate that
 * matches nothing in it now fails loudly instead of passing quietly.
 *
 * HOW TO REFRESH IT
 *
 *   curl -s "https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12?access_token=$VITE_MAPBOX_TOKEN" \
 *     | jq -r '.layers[] | .id + "|" + .type'
 *
 * Paste the result below and re-run the suite. If a predicate stops matching,
 * the suite tells you which one and you decide whether the layer moved or the
 * concern went away. Do not edit a predicate to make a test pass without
 * checking the style first; that is the loop this file exists to break.
 */

export type CensusLayer = { id: string; type: string };

/** Measured 2026-08-16. 86 layers: 64 line, 20 symbol, 1 raster, 1 background. */
export const SATELLITE_STREETS_V12_LAYERS: readonly CensusLayer[] = [
  { id: 'background', type: 'background' },
  { id: 'satellite', type: 'raster' },
  { id: 'tunnel-minor-case', type: 'line' },
  { id: 'tunnel-street-case', type: 'line' },
  { id: 'tunnel-minor-link-case', type: 'line' },
  { id: 'tunnel-secondary-tertiary-case', type: 'line' },
  { id: 'tunnel-primary-case', type: 'line' },
  { id: 'tunnel-major-link-case', type: 'line' },
  { id: 'tunnel-motorway-trunk-case', type: 'line' },
  { id: 'tunnel-path', type: 'line' },
  { id: 'tunnel-steps', type: 'line' },
  { id: 'tunnel-pedestrian', type: 'line' },
  { id: 'tunnel-minor', type: 'line' },
  { id: 'tunnel-minor-link', type: 'line' },
  { id: 'tunnel-major-link', type: 'line' },
  { id: 'tunnel-street', type: 'line' },
  { id: 'tunnel-street-low', type: 'line' },
  { id: 'tunnel-secondary-tertiary', type: 'line' },
  { id: 'tunnel-primary', type: 'line' },
  { id: 'tunnel-motorway-trunk', type: 'line' },
  { id: 'road-path', type: 'line' },
  { id: 'road-steps', type: 'line' },
  { id: 'road-pedestrian', type: 'line' },
  { id: 'road-minor-case', type: 'line' },
  { id: 'road-street-case', type: 'line' },
  { id: 'road-minor-link-case', type: 'line' },
  { id: 'road-secondary-tertiary-case', type: 'line' },
  { id: 'road-primary-case', type: 'line' },
  { id: 'road-major-link-case', type: 'line' },
  { id: 'road-motorway-trunk-case', type: 'line' },
  { id: 'road-minor', type: 'line' },
  { id: 'road-minor-link', type: 'line' },
  { id: 'road-major-link', type: 'line' },
  { id: 'road-street', type: 'line' },
  { id: 'road-street-low', type: 'line' },
  { id: 'road-secondary-tertiary', type: 'line' },
  { id: 'road-primary', type: 'line' },
  { id: 'road-motorway-trunk', type: 'line' },
  { id: 'bridge-path', type: 'line' },
  { id: 'bridge-steps', type: 'line' },
  { id: 'bridge-pedestrian', type: 'line' },
  { id: 'bridge-minor-case', type: 'line' },
  { id: 'bridge-street-case', type: 'line' },
  { id: 'bridge-minor-link-case', type: 'line' },
  { id: 'bridge-secondary-tertiary-case', type: 'line' },
  { id: 'bridge-primary-case', type: 'line' },
  { id: 'bridge-major-link-case', type: 'line' },
  { id: 'bridge-motorway-trunk-case', type: 'line' },
  { id: 'bridge-minor', type: 'line' },
  { id: 'bridge-minor-link', type: 'line' },
  { id: 'bridge-major-link', type: 'line' },
  { id: 'bridge-street', type: 'line' },
  { id: 'bridge-street-low', type: 'line' },
  { id: 'bridge-secondary-tertiary', type: 'line' },
  { id: 'bridge-primary', type: 'line' },
  { id: 'bridge-motorway-trunk', type: 'line' },
  { id: 'bridge-major-link-2-case', type: 'line' },
  { id: 'bridge-motorway-trunk-2-case', type: 'line' },
  { id: 'bridge-major-link-2', type: 'line' },
  { id: 'bridge-motorway-trunk-2', type: 'line' },
  { id: 'aerialway', type: 'line' },
  { id: 'admin-1-boundary-bg', type: 'line' },
  { id: 'admin-0-boundary-bg', type: 'line' },
  { id: 'admin-1-boundary', type: 'line' },
  { id: 'admin-0-boundary', type: 'line' },
  { id: 'admin-0-boundary-disputed', type: 'line' },
  { id: 'road-label', type: 'symbol' },
  { id: 'road-intersection', type: 'symbol' },
  { id: 'road-number-shield', type: 'symbol' },
  { id: 'road-exit-shield', type: 'symbol' },
  { id: 'path-pedestrian-label', type: 'symbol' },
  { id: 'ferry-aerialway-label', type: 'symbol' },
  { id: 'waterway-label', type: 'symbol' },
  { id: 'natural-line-label', type: 'symbol' },
  { id: 'natural-point-label', type: 'symbol' },
  { id: 'water-line-label', type: 'symbol' },
  { id: 'water-point-label', type: 'symbol' },
  { id: 'poi-label', type: 'symbol' },
  { id: 'transit-label', type: 'symbol' },
  { id: 'airport-label', type: 'symbol' },
  { id: 'settlement-subdivision-label', type: 'symbol' },
  { id: 'settlement-minor-label', type: 'symbol' },
  { id: 'settlement-major-label', type: 'symbol' },
  { id: 'state-label', type: 'symbol' },
  { id: 'country-label', type: 'symbol' },
  { id: 'continent-label', type: 'symbol' },
];
