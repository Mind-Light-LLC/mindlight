/**
 * The country place index: every ISO-3 country as a Place with a name, its
 * alpha-2, a mainland bounding box and a label point.
 *
 * PROVENANCE. `countryBounds.json` was computed on 2026-10-12 from Natural
 * Earth 1:50m Admin 0 Countries (public domain), file
 * `ne_50m_admin_0_countries.geojson` from github.com/nvkelso/natural-earth-vector.
 * Per feature: id = ISO_A3_EH (falling back to ISO_A3, then ADM0_A3 where
 * Natural Earth writes -99), name = NAME_EN, alpha2 = ISO_A2_EH, label =
 * [LABEL_Y, LABEL_X]. The bbox is the box of the feature's LARGEST polygon by
 * planar area, rounded to 0.01 degrees, so France frames metropolitan France
 * and not Reunion, and the United States frames the lower 48. Six mainlands
 * cross the antimeridian (USA, RUS, NZL, KIR, FJI, ATA); where the largest
 * polygon still spans it, the box is 24 by 16 degrees around the label point.
 * 240 rows. The generator lived in the build session's scratchpad; re-run it
 * against the same file to reproduce every number.
 *
 * This is geometry for the CAMERA only. The shading geometry stays in Mapbox's
 * country-boundaries tileset, joined on the same ISO-3.
 *
 * No `any`. No em dashes.
 */

import type { Place, PlaceBbox } from '../../../domain/place.ts';
import { placeIndexFrom, type WorldPlaceIndex } from '../sources.ts';
import bounds from './countryBounds.json' with { type: 'json' };

/** [name, alpha2 | null, [west, south, east, north], [latitude, longitude]] */
type BoundsRow = [string, string | null, [number, number, number, number], [number, number]];

export const COUNTRY_BOUNDS_SOURCE =
  'Natural Earth 1:50m Admin 0 Countries (ne_50m_admin_0_countries.geojson), public domain';

function isRow(value: unknown): value is BoundsRow {
  if (!Array.isArray(value) || value.length !== 4) return false;
  const [name, alpha2, bbox, label] = value;
  return (
    typeof name === 'string' &&
    (alpha2 === null || typeof alpha2 === 'string') &&
    Array.isArray(bbox) &&
    bbox.length === 4 &&
    bbox.every((n) => typeof n === 'number') &&
    Array.isArray(label) &&
    label.length === 2 &&
    label.every((n) => typeof n === 'number')
  );
}

/** Every country as a Place, in ISO-3 order. */
export function countryPlaces(): Place[] {
  const out: Place[] = [];
  for (const [id, raw] of Object.entries(bounds as Record<string, unknown>)) {
    if (!isRow(raw) || !/^[A-Z]{3}$/.test(id)) continue;
    const [name, alpha2, bbox, label] = raw;
    out.push({
      id,
      name,
      adminLevel: 0,
      centroid: { latitude: label[0], longitude: label[1] },
      bbox: bbox as PlaceBbox,
      parent: null,
      alpha2,
    });
  }
  return out;
}

let cached: WorldPlaceIndex | null = null;

/** The index over the 240 countries, built once per isolate. */
export function countryPlaceIndex(): WorldPlaceIndex {
  if (!cached) cached = placeIndexFrom(countryPlaces());
  return cached;
}
