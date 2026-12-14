/**
 * The World Lens fill on the globe: the Mapbox half, loaded on demand.
 *
 * Mapbox's own `country-boundaries-v1` and two fills on `country_boundaries`:
 * the shade (a `match` on `iso_3166_1_alpha_3`) and a hatch over shown polygons
 * with no reading, both under the first symbol layer, hidden while Off. The
 * geometry is the tileset's; a country the source skips is hatched, never
 * approximated. Imported on demand by `hooks/useWorldLensLayer.ts`.
 */
import type mapboxgl from 'mapbox-gl';
import type { WorldLensOption } from './worldLensCatalog';
import {
  WORLD_LENS_TRANSPARENT,
  WORLD_LENS_WORLDVIEW_FILTER,
  worldLensFillColorExpression,
  worldLensNoDataFilter,
  type WorldLensReadings,
} from './worldLensRamp';

export const WORLD_LENS_SOURCE_ID = 'world-lens-countries';
export const WORLD_LENS_FILL_LAYER_ID = 'world-lens-fill';
export const WORLD_LENS_NODATA_LAYER_ID = 'world-lens-no-data';
export const WORLD_LENS_DECLARED_LAYER_ID = 'world-lens-declared';
const HATCH_IMAGE_ID = 'world-lens-hatch';
const SOURCE_LAYER = 'country_boundaries';
const TILESET_URL = 'mapbox://mapbox.country-boundaries-v1';

export interface WorldLensLayerInput {
  option: WorldLensOption | null;
  readings: WorldLensReadings;
  /** Only `ready` shades; loading, error and no-source leave the globe bare. */
  shaded: boolean;
  /** Admin units organizations DECLARED as service areas, outlined whatever the lens. */
  declaredPlaceIds?: string[];
}

/** What a click on a shaded country knows: the tileset's own id, name and subregion. */
export type WorldLensClickedPlace = { id: string; name: string; region: string | null };

function firstSymbolLayerId(map: mapboxgl.Map): string | undefined {
  return map.getStyle()?.layers?.find((layer) => layer.type === 'symbol')?.id;
}

/** An 8px diagonal hatch, drawn once. Null where there is no canvas (tests). */
function hatchImage(): ImageData | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 8;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.strokeStyle = 'rgba(245, 239, 224, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.lineTo(8, 0);
  ctx.stroke();
  return ctx.getImageData(0, 0, 8, 8);
}

export function attachLayers(map: mapboxgl.Map): void {
  if (map.getSource(WORLD_LENS_SOURCE_ID)) return;
  map.addSource(WORLD_LENS_SOURCE_ID, { type: 'vector', url: TILESET_URL });
  const beforeId = firstSymbolLayerId(map);
  map.addLayer(
    {
      id: WORLD_LENS_FILL_LAYER_ID,
      type: 'fill',
      source: WORLD_LENS_SOURCE_ID,
      'source-layer': SOURCE_LAYER,
      filter: WORLD_LENS_WORLDVIEW_FILTER,
      layout: { visibility: 'none' },
      paint: {
        'fill-color': WORLD_LENS_TRANSPARENT,
        'fill-opacity': 0.66,
        'fill-antialias': false,
      },
    },
    beforeId,
  );
  const hatch = hatchImage();
  if (!hatch) return;
  if (!map.hasImage(HATCH_IMAGE_ID)) map.addImage(HATCH_IMAGE_ID, hatch);
  map.addLayer(
    {
      id: WORLD_LENS_NODATA_LAYER_ID,
      type: 'fill',
      source: WORLD_LENS_SOURCE_ID,
      'source-layer': SOURCE_LAYER,
      filter: WORLD_LENS_WORLDVIEW_FILTER,
      layout: { visibility: 'none' },
      paint: { 'fill-pattern': HATCH_IMAGE_ID, 'fill-opacity': 0.42 },
    },
    beforeId,
  );
  map.addLayer(
    {
      id: WORLD_LENS_DECLARED_LAYER_ID,
      type: 'line',
      source: WORLD_LENS_SOURCE_ID,
      'source-layer': SOURCE_LAYER,
      filter: [
        'all',
        WORLD_LENS_WORLDVIEW_FILTER,
        ['in', ['get', 'iso_3166_1_alpha_3'], ['literal', []]],
      ],
      layout: { visibility: 'none' },
      paint: { 'line-color': '#ffffff', 'line-width': 2.5, 'line-opacity': 0.9 },
    },
    beforeId,
  );
}

/** Outline the admin units organizations declared; nothing is drawn for a pin or for no declaration. */
function applyDeclared(map: mapboxgl.Map, ids: string[]): void {
  if (!map.getLayer(WORLD_LENS_DECLARED_LAYER_ID)) return;
  map.setLayoutProperty(
    WORLD_LENS_DECLARED_LAYER_ID,
    'visibility',
    ids.length ? 'visible' : 'none',
  );
  map.setFilter(WORLD_LENS_DECLARED_LAYER_ID, [
    'all',
    WORLD_LENS_WORLDVIEW_FILTER,
    ['in', ['get', 'iso_3166_1_alpha_3'], ['literal', ids]],
  ]);
}

/** Report the shaded country under a click; the handler gets the tileset's own fields. */
export function bindPlaceClick(
  map: mapboxgl.Map,
  onClick: (place: WorldLensClickedPlace) => void,
): () => void {
  const click = (e: mapboxgl.MapMouseEvent) => {
    const feature = map.queryRenderedFeatures(e.point, { layers: [WORLD_LENS_FILL_LAYER_ID] })[0];
    const props = feature?.properties ?? {};
    const id = props.iso_3166_1_alpha_3;
    if (typeof id !== 'string') return;
    const name = typeof props.name_en === 'string' ? props.name_en : id;
    const region =
      typeof props.subregion === 'string'
        ? props.subregion
        : typeof props.region === 'string'
          ? props.region
          : null;
    onClick({ id, name, region });
  };
  const enter = () => {
    map.getCanvas().style.cursor = 'pointer';
  };
  const leave = () => {
    map.getCanvas().style.cursor = '';
  };
  map.on('click', WORLD_LENS_FILL_LAYER_ID, click);
  map.on('mouseenter', WORLD_LENS_FILL_LAYER_ID, enter);
  map.on('mouseleave', WORLD_LENS_FILL_LAYER_ID, leave);
  return () => {
    map.off('click', WORLD_LENS_FILL_LAYER_ID, click);
    map.off('mouseenter', WORLD_LENS_FILL_LAYER_ID, enter);
    map.off('mouseleave', WORLD_LENS_FILL_LAYER_ID, leave);
  };
}

export function detachLayers(map: mapboxgl.Map): void {
  try {
    if (map.getLayer(WORLD_LENS_DECLARED_LAYER_ID)) map.removeLayer(WORLD_LENS_DECLARED_LAYER_ID);
    if (map.getLayer(WORLD_LENS_NODATA_LAYER_ID)) map.removeLayer(WORLD_LENS_NODATA_LAYER_ID);
    if (map.getLayer(WORLD_LENS_FILL_LAYER_ID)) map.removeLayer(WORLD_LENS_FILL_LAYER_ID);
    if (map.getSource(WORLD_LENS_SOURCE_ID)) map.removeSource(WORLD_LENS_SOURCE_ID);
  } catch {
    /* the map may already be destroyed */
  }
}

export function applyInput(map: mapboxgl.Map, input: WorldLensLayerInput): void {
  if (!map.getLayer(WORLD_LENS_FILL_LAYER_ID)) return;
  applyDeclared(map, input.declaredPlaceIds ?? []);
  const visibility = input.shaded && input.option ? 'visible' : 'none';
  map.setLayoutProperty(WORLD_LENS_FILL_LAYER_ID, 'visibility', visibility);
  if (map.getLayer(WORLD_LENS_NODATA_LAYER_ID)) {
    map.setLayoutProperty(WORLD_LENS_NODATA_LAYER_ID, 'visibility', visibility);
    map.setFilter(WORLD_LENS_NODATA_LAYER_ID, worldLensNoDataFilter(input.readings));
  }
  if (!input.shaded || !input.option) return;
  map.setPaintProperty(
    WORLD_LENS_FILL_LAYER_ID,
    'fill-color',
    worldLensFillColorExpression(input.readings, input.option),
  );
}

/** Distinct countries among the shown polygons the tiles have loaded, minus those with a reading. */
export function countNoData(map: mapboxgl.Map, readings: WorldLensReadings): number | null {
  if (!map.getSource(WORLD_LENS_SOURCE_ID)) return null;
  const features = map.querySourceFeatures(WORLD_LENS_SOURCE_ID, {
    sourceLayer: SOURCE_LAYER,
    filter: WORLD_LENS_WORLDVIEW_FILTER,
  });
  if (features.length === 0) return null;
  const codes = new Set<string>();
  for (const feature of features) {
    const code = feature.properties?.iso_3166_1_alpha_3;
    if (typeof code === 'string' && code.length === 3) codes.add(code);
  }
  let missing = 0;
  for (const code of codes) if (!readings.has(code)) missing += 1;
  return missing;
}
