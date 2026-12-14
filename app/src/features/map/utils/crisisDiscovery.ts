/**
 * Crisis-aware discovery: the pure half.
 *
 * The donor asks "what organizations are helping with the disaster in Colombia" and the map
 * answers by naming the event they did not name, flying there, and listing who is responding.
 * The resolution happens server-side in the `crisis-discovery` edge function, because it
 * spends a strong-tier model call with web tools and the browser holds no key.
 *
 * This module holds only shapes and parsing, so the contract is unit-testable without a
 * network. The hook that calls is `../hooks/useCrisisDiscovery`.
 *
 * IT NEVER REPLACES SEARCH, IT ANSWERS ON TOP OF IT. Keyword filtering keeps running
 * underneath, per the Discovery Map rule that keyword search stays client-side. A crisis
 * answer is an additional surface for a question-shaped query, and every failure path
 * (ineligible query, transport error, no event found, unparseable payload) resolves to
 * "no answer", which leaves the map exactly as it behaves today.
 */

import { safeExternalHref } from '@lib/url/safeExternalHref';

export type CrisisSource = {
  title: string;
  url: string;
  publisher: string;
};

export type CrisisBbox = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

export type CrisisEvent = {
  headline: string;
  eventType: string;
  placeLabel: string;
  countryCode: string | null;
  occurredOn: string | null;
  bbox: CrisisBbox | null;
  centerLat: number | null;
  centerLng: number | null;
  sources: CrisisSource[];
};

export type CrisisResponder = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  logoUrl: string | null;
  websiteUrl: string | null;
  donationUrl: string | null;
  acceptsLiveDonations: boolean;
  matchReason: 'response_site' | 'mission_match';
  responseSiteLabel: string | null;
};

export type CrisisAnswerStatus = 'idle' | 'loading' | 'ready' | 'none';

/** Where the camera should go for this answer. Null when we have no usable coordinates. */
export type CrisisCamera = { center: [number, number]; zoom: number };

export type CrisisAnswerState = {
  status: CrisisAnswerStatus;
  /** The query this answer belongs to. A stale answer must never sit under a newer query. */
  query: string;
  event: CrisisEvent | null;
  responders: CrisisResponder[];
  /**
   * Derived once, when the answer arrives, rather than recomputed by the consumer.
   *
   * It lives here so the flight is a property of the ANSWER, not of whatever the shell
   * happens to memoize. That keeps the zero-coverage guarantee intact (the camera is
   * computed from the event alone, before responders are even looked at) and it keeps the
   * consumer from needing a dependency-array escape hatch to avoid re-flying on every
   * render, which is exactly the suppression that broke the lint ratchet.
   */
  camera: CrisisCamera | null;
};

export const IDLE_CRISIS_STATE: CrisisAnswerState = {
  status: 'idle',
  query: '',
  event: null,
  responders: [],
  camera: null,
};

/**
 * Client-side pre-gate, deliberately looser than the server's. The server owns the real
 * cost decision; this only avoids a round trip on obviously-not-crisis input. Anything
 * that passes here and fails there comes back as "no answer" and costs nothing.
 */
export function isCrisisQueryEligible(query: string): boolean {
  return query.trim().length >= 8;
}

function readString(row: Record<string, unknown>, key: string): string {
  const v = row[key];
  return typeof v === 'string' ? v : '';
}

function readNullableString(row: Record<string, unknown>, key: string): string | null {
  const v = row[key];
  return typeof v === 'string' && v.length > 0 ? v : null;
}

function readNumber(row: Record<string, unknown>, key: string): number | null {
  const v = row[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function parseSources(raw: unknown): CrisisSource[] {
  if (!Array.isArray(raw)) return [];
  const out: CrisisSource[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const url = safeExternalHref(row.url);
    if (!url) continue;
    out.push({
      title: readString(row, 'title') || url,
      url,
      publisher: readString(row, 'publisher'),
    });
  }
  return out;
}

function parseBbox(row: Record<string, unknown>): CrisisBbox | null {
  const raw = row.bbox;
  if (typeof raw !== 'object' || raw === null) return null;
  const b = raw as Record<string, unknown>;
  const minLat = readNumber(b, 'min_lat');
  const maxLat = readNumber(b, 'max_lat');
  const minLng = readNumber(b, 'min_lng');
  const maxLng = readNumber(b, 'max_lng');
  if (minLat === null || maxLat === null || minLng === null || maxLng === null) return null;
  if (minLat >= maxLat || minLng >= maxLng) return null;
  return { minLat, maxLat, minLng, maxLng };
}

/**
 * Parse the event. Returns null unless the payload carries a headline AND at least one
 * source: this is a factual claim about a live disaster on a donor-facing surface, so an
 * unsourced headline is dropped rather than rendered.
 */
export function parseCrisisEvent(payload: unknown): CrisisEvent | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const root = payload as Record<string, unknown>;
  const raw = root.event;
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;

  const headline = readString(row, 'headline').trim();
  const sources = parseSources(row.sources);
  if (!headline || sources.length === 0) return null;

  return {
    headline,
    eventType: readString(row, 'event_type') || 'other',
    placeLabel: readString(row, 'place_label'),
    countryCode: readNullableString(row, 'country_code'),
    occurredOn: readNullableString(row, 'occurred_on'),
    bbox: parseBbox(row),
    centerLat: readNumber(row, 'center_lat'),
    centerLng: readNumber(row, 'center_lng'),
    sources,
  };
}

export function parseCrisisResponders(payload: unknown): CrisisResponder[] {
  if (typeof payload !== 'object' || payload === null) return [];
  const root = payload as Record<string, unknown>;
  if (!Array.isArray(root.responders)) return [];

  const out: CrisisResponder[] = [];
  for (const entry of root.responders) {
    if (typeof entry !== 'object' || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const id = readString(row, 'id');
    const name = readString(row, 'name');
    if (!id || !name) continue;
    out.push({
      id,
      name,
      description: readNullableString(row, 'description'),
      category: readNullableString(row, 'category'),
      city: readNullableString(row, 'city'),
      state: readNullableString(row, 'state'),
      country: readNullableString(row, 'country'),
      logoUrl: readNullableString(row, 'logo_url'),
      // Org-written and rendered as links, so they pass the one guard here: a stored
      // javascript: donate page reads as no donate page, and the card falls back to
      // opening the profile instead of offering "Give on their site".
      websiteUrl: safeExternalHref(row.website_url) ?? null,
      donationUrl: safeExternalHref(row.donation_url) ?? null,
      acceptsLiveDonations: row.accepts_live_donations === true,
      matchReason: row.match_reason === 'response_site' ? 'response_site' : 'mission_match',
      responseSiteLabel: readNullableString(row, 'response_site_label'),
    });
  }
  return out;
}

/**
 * Camera target for the answer. Prefers the resolved center, falls back to the bbox
 * centroid. Zoom is chosen from the bbox span so a city-scale event fills the screen and a
 * country-scale one does not: a fixed zoom would either bury a town or overshoot a nation.
 *
 * Returns null when neither is usable, and the caller then leaves the camera alone. Flying
 * somewhere arbitrary is worse than not flying.
 */
export function resolveCrisisCamera(
  event: CrisisEvent | null,
): { center: [number, number]; zoom: number } | null {
  if (!event) return null;

  const bbox = event.bbox;
  let lat = event.centerLat;
  let lng = event.centerLng;

  if ((lat === null || lng === null) && bbox) {
    lat = (bbox.minLat + bbox.maxLat) / 2;
    lng = (bbox.minLng + bbox.maxLng) / 2;
  }
  if (lat === null || lng === null) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  let zoom = 5.4;
  if (bbox) {
    const span = Math.max(bbox.maxLat - bbox.minLat, bbox.maxLng - bbox.minLng);
    if (span <= 0.5) zoom = 9;
    else if (span <= 2) zoom = 7;
    else if (span <= 6) zoom = 5.4;
    else if (span <= 20) zoom = 3.8;
    else zoom = 2.6;
  }

  return { center: [lng, lat], zoom };
}

/**
 * What the give action should do for one responder, stated honestly.
 *
 *   'live'    the four-part gate passes and we can take the gift ourselves
 *   'extern'  we hold their own donate page and can send the donor straight to it
 *   'profile' we have neither, so the only honest action is to open their profile
 *
 * There is deliberately no fourth state that implies a gift is possible when it is not.
 */
export function resolveGiveAction(responder: CrisisResponder): 'live' | 'extern' | 'profile' {
  if (responder.acceptsLiveDonations) return 'live';
  if (responder.donationUrl) return 'extern';
  return 'profile';
}
