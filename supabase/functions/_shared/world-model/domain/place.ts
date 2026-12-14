/**
 * Place: a named piece of the world the Discovery Map can shade, focus on, and
 * ask "who works here" about.
 *
 * The id is the JOIN KEY, and it is never ours. A country is its ISO 3166-1
 * alpha-3 code (`NER`, `KEN`), which is what Mapbox's `country-boundaries-v1`
 * tileset carries as `iso_3166_1_alpha_3` and what every global indicator
 * source (World Bank, UNICEF, UN WPP, HDX HAPI) keys its rows on. A first or
 * second level unit is its OCHA Common Operational Dataset p-code (`NE001`),
 * which the humanitarian 3W and the HDX admin boundaries share. Geometry
 * stays in the vector tiles; a Place carries only enough shape (centroid and
 * bounding box) to point a camera. Nothing here invents a footprint.
 *
 * No `any`. No em dashes.
 */

/** ISO 3166-1 alpha-3 for admin level 0, an OCHA p-code for levels 1 and 2. */
export type PlaceId = string;

/** 0 is a country, 1 a first-level unit (state, region), 2 a second-level unit. */
export type PlaceAdminLevel = 0 | 1 | 2;

/** A WGS84 point, latitude first so it reads like every other geo type here. */
export type PlaceCentroid = { latitude: number; longitude: number };

/** [west, south, east, north] in WGS84 degrees, the order mapbox `fitBounds` takes. */
export type PlaceBbox = readonly [number, number, number, number];

export type Place = {
  /** The join key: ISO-3 at level 0, p-code below it. Upper case, trimmed. */
  id: PlaceId;
  /** The display name in English, as the source spells it. */
  name: string;
  adminLevel: PlaceAdminLevel;
  /** Null when the source has no point for it; the camera then uses the bbox or nothing. */
  centroid: PlaceCentroid | null;
  /** Null when unknown; `map_focus` says so instead of guessing a box. */
  bbox: PlaceBbox | null;
  /** The containing place's id, null for a country. */
  parent: PlaceId | null;
  /**
   * ISO 3166-1 alpha-2, present at level 0 only. Carried because the
   * `nonprofits.country` column and several sources speak alpha-2, and a join
   * that needs a lookup table to make is a join someone skips.
   */
  alpha2?: string | null;
};

const ISO3 = /^[A-Z]{3}$/;
/**
 * OCHA p-codes: alpha-2 country prefix, then a run that holds at least one
 * digit (NE001, KE047, SO2201). The digit is what keeps a bare word such as
 * NIGER from reading as a code.
 */
const PCODE = /^[A-Z]{2}(?=[0-9A-Z]*[0-9])[0-9A-Z]{2,10}$/;

export function isIso3(value: unknown): value is string {
  return typeof value === 'string' && ISO3.test(value);
}

export function isPCode(value: unknown): value is string {
  return typeof value === 'string' && !ISO3.test(value) && PCODE.test(value);
}

/** A string that could be a place id, normalized (trimmed, upper case), or null. */
export function normalizePlaceId(value: unknown): PlaceId | null {
  if (typeof value !== 'string') return null;
  const id = value.trim().toUpperCase();
  return isIso3(id) || isPCode(id) ? id : null;
}

/** The admin level a bare id implies. Level 2 cannot be told from 1 by shape alone. */
export function adminLevelOf(id: PlaceId): PlaceAdminLevel {
  return isIso3(id) ? 0 : 1;
}

/** The smallest box containing every given box; null when none has one. */
export function unionBbox(boxes: ReadonlyArray<PlaceBbox | null>): PlaceBbox | null {
  let out: [number, number, number, number] | null = null;
  for (const box of boxes) {
    if (!box) continue;
    if (!out) {
      out = [box[0], box[1], box[2], box[3]];
      continue;
    }
    out = [
      Math.min(out[0], box[0]),
      Math.min(out[1], box[1]),
      Math.max(out[2], box[2]),
      Math.max(out[3], box[3]),
    ];
  }
  return out;
}
