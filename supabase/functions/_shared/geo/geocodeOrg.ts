/**
 * Geocode an organization at SIGN-UP time, under the same publish contract Scout uses.
 *
 * WHY THIS EXISTS. Until now only Scout geocoded. `create-account-provision-from-ein`
 * inserted the row with `status:'active'` and no coordinates at all, and every surface that
 * shows an org on the map filters on a non-null coordinate:
 *
 *   - the live map query:  status=eq.active & latitude=not.is.null & longitude=not.is.null
 *   - the projection:      public_map_items_sync_from_nonprofit() publishes only when
 *                          `public_map_coord_ok(latitude, longitude)`, and DELETEs otherwise
 *
 * So a nonprofit that signed up could never appear on the map, however complete its profile.
 * Measured 2026-08-19: 629 orgs, 627 map-eligible, and exactly ONE with an `owner_id`.
 * Every pin on the map came from Scout.
 *
 * THE CONTRACT IS NOT RE-STATED HERE. `evaluatePublishGate` in scout/publishGate.ts is the
 * single definition of what may reach the public map (precision floor, LLM estimates never
 * publishable, null-island and range checks, the on-land backstop). This module imports it.
 * If the two arms ever disagree about what is publishable, that is a bug in one caller, not
 * a second opinion worth having.
 *
 * WHAT IS DELIBERATELY DIFFERENT FROM SCOUT: there is no LLM coordinate fallback. Scout keeps
 * one because a held row lands in an operator queue, where a rough starting point saves a
 * reviewer time. A sign-up has no reviewer; the gate would hold an LLM estimate anyway, so
 * the call would buy a coordinate we are required to discard. We skip it and let the org add
 * an address instead.
 */

import { evaluatePublishGate, mapboxPrecision, resolveOnLand } from '../../scout/publishGate.ts';

/** Columns this module is responsible for on `public.nonprofits`. */
export interface OrgGeocode {
  latitude: number | null;
  longitude: number | null;
  geocode_precision: string | null;
  geocode_source: string | null;
  on_land: boolean | null;
  geocoded_at: string | null;
}

export interface OrgGeocodeOutcome extends OrgGeocode {
  /** True when the coordinate cleared the publish gate and the org will appear on the map. */
  publishable: boolean;
  /** Machine-readable reason the coordinate was withheld, straight from the gate. */
  heldReason: string | null;
}

export interface GeocodeOrgInput {
  name: string;
  mailingAddress?: string | null;
  city?: string | null;
  state?: string | null;
}

export interface GeocodeOrgDeps {
  mapboxToken?: string | null;
  fetchImpl?: typeof fetch;
  /** Injectable clock so a test can assert `geocoded_at` without freezing global time. */
  now?: () => Date;
}

/** Nothing found, nothing claimed. Every field null, publishable false. */
const EMPTY: OrgGeocodeOutcome = {
  latitude: null,
  longitude: null,
  geocode_precision: null,
  geocode_source: null,
  on_land: null,
  geocoded_at: null,
  publishable: false,
  heldReason: 'missing_coordinate',
};

/**
 * Most specific query first: a street address beats a named org, which beats a bare city.
 * The first hit wins, so a org with a real mailing address lands at street precision and one
 * with only city/state lands at `city`, which is exactly the floor the gate allows.
 */
export function buildGeocodeQueries(input: GeocodeOrgInput): string[] {
  const city = input.city?.trim() || '';
  const state = input.state?.trim() || '';
  const cityState = [city, state].filter(Boolean).join(', ');
  const name = input.name?.trim() || '';

  return [
    input.mailingAddress?.trim() || '',
    name && cityState ? `${name}, ${cityState}` : '',
    cityState,
  ].filter((q): q is string => q.length > 0);
}

/**
 * Resolve a coordinate for a newly provisioned organization and decide, via the shared gate,
 * whether it may reach the public map.
 *
 * The caller writes `latitude`/`longitude` ONLY when `publishable` is true. The diagnostic
 * columns (`geocode_precision`, `geocode_source`, `on_land`) are returned either way, because
 * they are what explains a held row without needing a separate reason column: a row sitting
 * off the map with `geocode_precision = 'region'` is self-describing.
 *
 * Never throws. A geocoding outage must not fail a sign-up; it costs the org its map pin
 * until an address is added, which is recoverable, whereas a failed provision is not.
 */
export async function geocodeOrgForPublication(
  input: GeocodeOrgInput,
  deps: GeocodeOrgDeps = {},
): Promise<OrgGeocodeOutcome> {
  const token = deps.mapboxToken ?? null;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? (() => new Date());

  if (!token) return { ...EMPTY, heldReason: 'missing_geocode_source' };

  const queries = buildGeocodeQueries(input);
  if (queries.length === 0) return EMPTY;

  let latitude: number | null = null;
  let longitude: number | null = null;
  let precision: string | null = null;

  for (const query of queries) {
    if (latitude !== null && longitude !== null) break;
    try {
      const url =
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json` +
        `?access_token=${token}&limit=1`;
      const res = await fetchImpl(url);
      if (!res.ok) continue;
      const data = await res.json();
      const feature = Array.isArray(data?.features) ? data.features[0] : undefined;
      const center = feature?.center;
      // A malformed 200 is not a coordinate. Mapbox returns [lng, lat]; anything else is
      // skipped rather than coerced, because a coerced NaN would read as a real point.
      if (!Array.isArray(center) || center.length < 2) continue;
      const [lng, lat] = center;
      if (typeof lat !== 'number' || typeof lng !== 'number') continue;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      latitude = lat;
      longitude = lng;
      precision = mapboxPrecision(feature?.place_type);
    } catch {
      // Network error on one query is not fatal; try the next, broader one.
    }
  }

  if (latitude === null || longitude === null) return EMPTY;

  const onLand = await resolveOnLand(latitude, longitude, token, fetchImpl);

  const decision = evaluatePublishGate({
    name: input.name,
    latitude,
    longitude,
    geocode_precision: precision,
    geocode_source: 'mapbox',
    on_land: onLand,
  });

  return {
    // Withheld coordinates are not written: the live map filters on presence, NOT on
    // precision, so persisting a below-floor point would place exactly the unverifiable pin
    // the gate exists to keep off the map.
    latitude: decision.publishable ? latitude : null,
    longitude: decision.publishable ? longitude : null,
    geocode_precision: precision,
    geocode_source: 'mapbox',
    on_land: onLand,
    geocoded_at: now().toISOString(),
    publishable: decision.publishable,
    heldReason: decision.heldReason,
  };
}
