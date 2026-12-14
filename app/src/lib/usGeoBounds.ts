/**
 * United States geographic bounds.
 *
 * Mind Light is built global-capable. By default the public map feed is constrained
 * to the United States. Set `VITE_MAP_WORLDWIDE_NONPROFITS=true` to include any
 * active row with valid coordinates (see `src/lib/mapNonprofitFeed.ts`).
 * Bounding boxes are used rather than a country column because lat/lng are
 * required on every map row.
 */

export interface GeoBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/** Contiguous US, Alaska, Hawaii, and Puerto Rico / USVI. */
export const US_BOUNDING_BOXES: readonly GeoBox[] = [
  { minLat: 24.4, maxLat: 49.4, minLng: -125.0, maxLng: -66.9 }, // contiguous US
  { minLat: 51.2, maxLat: 71.5, minLng: -168.0, maxLng: -129.9 }, // Alaska
  { minLat: 18.9, maxLat: 22.3, minLng: -160.3, maxLng: -154.7 }, // Hawaii
  { minLat: 17.6, maxLat: 18.6, minLng: -67.3, maxLng: -64.5 }, // Puerto Rico / USVI
];

/** True when a coordinate falls within the United States (incl. AK, HI, PR/USVI). */
export function isWithinUnitedStates(lat: number, lng: number): boolean {
  return US_BOUNDING_BOXES.some(
    (b) => lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng,
  );
}
