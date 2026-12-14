/**
 * Forward-geocoding for the Discovery Map voice / agent layer.
 *
 * Resolves a place name ("Los Angeles", "Texas", "Japan") to a map center plus a
 * suggested zoom aligned with the discovery density tiers. This is the missing
 * piece that lets a voice intent like "show me nonprofits in Los Angeles" move
 * the globe (see docs/engineering/VOICE_INTEGRATION_PLAN.md sec 5.1).
 *
 * Reuses VITE_MAPBOX_TOKEN, which is already client-exposed for the map canvas
 * (DiscoveryMapCanvas.tsx), so this introduces no new secret. Results are cached
 * in-memory for the session to avoid repeat lookups for the same place.
 */

export type GeocodeResult = {
  /** [lng, lat] — matches the Mapbox flyTo center order used by the canvas. */
  center: [number, number];
  /** Suggested zoom, aligned with discovery density tiers. */
  zoom: number;
  /** Human-readable resolved place (for spoken / on-screen confirmation). */
  placeName: string;
  /**
   * Mapbox `place_type` of the match (`address`, `poi`, `place`, `region`, ...).
   * Recorded as `geocode_precision` when a workspace location is saved, so the
   * map can be honest later about a pin that only resolved to a whole city.
   */
  placeType?: string;
  /** Context pieces the address form fills in from the match. */
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
};

type MapboxContextEntry = { id?: string; text?: string; short_code?: string };

type MapboxGeocodeFeature = {
  center?: [number, number];
  place_name?: string;
  place_type?: string[];
  text?: string;
  context?: MapboxContextEntry[];
};

/** Pull `place`, `region`, `postcode`, `country` out of a Mapbox context array. */
function readContext(feature: MapboxGeocodeFeature | undefined): {
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
} {
  const out: { city?: string; state?: string; postalCode?: string; country?: string } = {};
  for (const entry of feature?.context ?? []) {
    const id = entry.id ?? '';
    if (id.startsWith('place.') && entry.text) out.city = entry.text;
    else if (id.startsWith('region.')) {
      out.state = entry.short_code?.replace(/^[A-Z]{2}-/, '') || entry.text;
    } else if (id.startsWith('postcode.') && entry.text) out.postalCode = entry.text;
    else if (id.startsWith('country.')) out.country = entry.short_code?.toUpperCase() || entry.text;
  }
  // A match that IS a city has no `place.` context entry of its own.
  if (!out.city && feature?.place_type?.includes('place') && feature.text) out.city = feature.text;
  return out;
}

type MapboxGeocodeResponse = {
  features?: MapboxGeocodeFeature[];
};

export type GeocodeOptions = {
  /** Override the Mapbox token (tests / non-Vite contexts). */
  token?: string;
  /** Inject a fetch implementation (tests). Defaults to global fetch. */
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  /**
   * Mapbox `types` filter. Defaults to place-level results, which is what the
   * voice/agent "fly me to Los Angeles" path wants. `geocodeAddress` widens it
   * to street addresses for the workspace location form.
   */
  types?: string;
};

/**
 * Zoom per Mapbox place_type, aligned with the documented density-tier zooms
 * (global 1.55 / national 3.6 / regional 5.4 / local 10.75) so a geocoded jump
 * lands at a sensible marker density.
 */
const ZOOM_BY_PLACE_TYPE: Record<string, number> = {
  country: 3.6, // national tier
  region: 5.4, // state / province -> regional tier
  district: 7,
  place: 10.75, // city -> local tier
  locality: 11,
  neighborhood: 12.5,
  postcode: 11,
  address: 14,
  poi: 14,
};

const DEFAULT_PLACE_ZOOM = 10.75;

const GEOCODE_PLACE_TYPES = 'country,region,district,place,locality,neighborhood,postcode';

const zoomForPlaceType = (placeTypes: string[] | undefined): number => {
  if (!placeTypes || placeTypes.length === 0) return DEFAULT_PLACE_ZOOM;
  for (const placeType of placeTypes) {
    const zoom = ZOOM_BY_PLACE_TYPE[placeType];
    if (typeof zoom === 'number') return zoom;
  }
  return DEFAULT_PLACE_ZOOM;
};

const normalizeQuery = (query: string): string => query.trim().toLowerCase();

const resultCache = new Map<string, GeocodeResult | null>();

const readEnvToken = (): string | undefined => {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  return env?.VITE_MAPBOX_TOKEN;
};

/**
 * Resolve a place name to a center + zoom. Returns null when the query is empty,
 * no token is configured, the request fails, or nothing matches. Successful and
 * empty-match results are cached; transient/network errors are not.
 */
export const geocodePlace = async (
  query: string,
  options: GeocodeOptions = {},
): Promise<GeocodeResult | null> => {
  const normalized = normalizeQuery(query);
  if (!normalized) return null;

  const types = options.types ?? GEOCODE_PLACE_TYPES;
  const cacheKey = `${types}|${normalized}`;
  const cached = resultCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const token = options.token ?? readEnvToken();
  if (!token) return null;

  const doFetch = options.fetchImpl ?? fetch;
  const url =
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(normalized)}.json` +
    `?access_token=${encodeURIComponent(token)}&limit=1&types=${types}`;

  try {
    const response = await doFetch(url, { signal: options.signal });
    if (!response.ok) {
      resultCache.set(cacheKey, null);
      return null;
    }
    const data = (await response.json()) as MapboxGeocodeResponse;
    const feature = data.features?.[0];
    const center = feature?.center;
    if (!center || center.length !== 2) {
      resultCache.set(cacheKey, null);
      return null;
    }
    const result: GeocodeResult = {
      center: [center[0], center[1]],
      zoom: zoomForPlaceType(feature?.place_type),
      placeName: feature?.place_name ?? feature?.text ?? query.trim(),
      placeType: feature?.place_type?.[0],
      ...readContext(feature),
    };
    resultCache.set(cacheKey, result);
    return result;
  } catch {
    // Network error / abort — do not cache, allow a later retry.
    return null;
  }
};

/**
 * Street-address resolution for the workspace location form. Same request path
 * as `geocodePlace`, widened to address and POI matches and falling back to the
 * place types so "Pasadena, CA" still resolves when no street is given.
 */
export const geocodeAddress = (
  query: string,
  options: Omit<GeocodeOptions, 'types'> = {},
): Promise<GeocodeResult | null> =>
  geocodePlace(query, { ...options, types: `address,poi,${GEOCODE_PLACE_TYPES}` });

/** Test-only: reset the in-memory cache between cases. */
export const __resetGeocodeCacheForTests = (): void => {
  resultCache.clear();
};
