/**
 * The place verbs of the World Lens: `world_who_works_here` and `map_focus`.
 *
 * `world_who_works_here` is the second join on the same key the indicator
 * layer uses. It answers in two tiers and labels each:
 *
 *   - Mind Light organizations, through `OrgPresenceSource`: those that
 *     DECLARED the place as a service area first (`basis: 'declared'`), then
 *     those whose address sits in it (`basis: 'located'`). An organization is
 *     drawn as its declared admin units or as one pin at its address. There
 *     is no third shape; a footprint nobody declared is never drawn. An org
 *     with no coordinates and no declared area has `geometry: null` and is
 *     listed, not placed. The reader over `nonprofits` lands with the adapter
 *     cell (WL-02), where its schema attestation belongs; the default here
 *     knows nobody and says so.
 *   - Public records (OCHA 3W, IATI) as counts only, and in this build as
 *     `available: false` with the reason, because no adapter reads them yet.
 *
 * `map_focus` turns place ids into one camera instruction: the union of the
 * places' bounding boxes for `fitBounds`. A place the index does not know, or
 * one with no box, is reported by id rather than guessed.
 *
 * No `any`. No em dashes.
 */

import { normalizePlaceId, type Place, type PlaceId, unionBbox } from '../../domain/place.ts';
import type { Capability, CapabilityHandler } from '../types.ts';
import { clampLimit } from '../helpers.ts';
import { placeIdsArg } from './indicatorCapabilities.ts';
import { worldLensSources } from './sources.ts';
import { worldLensReceipt } from './receipt.ts';

const MAX_ORGS = 50;
const MAX_FOCUS_PLACES = 50;

async function resolvePlace(raw: unknown): Promise<Place | null> {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const sources = worldLensSources();
  const id = normalizePlaceId(raw);
  return (id ? await sources.places.byId(id) : null) ?? (await sources.places.resolve(raw));
}

// ─── world_who_works_here ───────────────────────────────────────────────

const whoWorksHereHandler: CapabilityHandler = async (args, ctx) => {
  const place = await resolvePlace(args.place);
  if (!place) {
    return {
      ok: false,
      error: `Unknown place "${String(args.place ?? '')}". Pass an ISO-3 code, a p-code, or a country name.`,
    };
  }
  const cause = typeof args.cause === 'string' && args.cause.trim() ? args.cause.trim() : null;
  const limit = clampLimit(args.limit, 1, MAX_ORGS, 20);
  const asOf = new Date().toISOString();

  const organizations = await worldLensSources().presence.whoWorksHere(
    { place, cause, limit },
    ctx,
  );
  const declaredCount = organizations.filter((o) => o.basis === 'declared').length;

  const data = {
    place: { id: place.id, name: place.name, adminLevel: place.adminLevel },
    cause,
    count: organizations.length,
    declaredCount,
    locatedCount: organizations.length - declaredCount,
    organizations,
    publicRecords: {
      available: false,
      ocha3w: null,
      iati: null,
      note: 'OCHA 3W and IATI are not read in this build; counts will appear when their adapters land.',
    },
  };
  return {
    ok: true,
    data: { ...data, receipt: worldLensReceipt('world_who_works_here', data, 'nonprofits') },
    provenance: { source: 'nonprofits', asOf },
  };
};

const worldWhoWorksHere: Capability = {
  name: 'world_who_works_here',
  description:
    'Use when the user asks who is working in a country or region, or which organizations serve a ' +
    'place or a cause there. Returns organizations by the areas they declared first, then by address, ' +
    'each drawn as its declared admin units or a single pin, never an invented footprint; plus whether ' +
    'public records (OCHA 3W, IATI) are available. Returns no contact details or financials. ' +
    'Do NOT use for organizations near the caller (use list_nearby_orgs).',
  access: 'read',
  scope: 'public',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      place: {
        type: 'string',
        description:
          'ISO-3 code, OCHA p-code, or country name (e.g. "NER" or "Niger"). Call map_focus ' +
          'with the name to confirm the code, or take an id from world_places_where.',
      },
      cause: { type: 'string', description: 'Optional exact category filter, e.g. "Education".' },
      limit: {
        type: 'integer',
        description: 'Maximum organizations (1-50). Default 20.',
        minimum: 1,
        maximum: MAX_ORGS,
      },
    },
    required: ['place'],
  },
  output: {
    type: 'object',
    description: 'Organizations working in the place, declared first, then located.',
    fields: {
      count: { type: 'number' },
      organizations: { type: 'array' },
      publicRecords: { type: 'object' },
    },
  },
  preconditions: { requiredEntities: [], requiresAuth: false },
  handler: whoWorksHereHandler,
  tags: ['world-lens', 'map', 'discovery'],
};

// ─── map_focus ──────────────────────────────────────────────────────────

const mapFocusHandler: CapabilityHandler = async (args) => {
  const parsed = placeIdsArg(args.places);
  const raw = [...parsed.ids, ...parsed.rejected].slice(0, MAX_FOCUS_PLACES);
  const places: Place[] = [];
  const unknown: string[] = [];
  for (const item of raw) {
    const place = await resolvePlace(item);
    if (place) places.push(place);
    else unknown.push(String(item));
  }
  if (places.length === 0) {
    return { ok: false, error: 'No known places to focus on.' };
  }
  const bbox = unionBbox(places.map((p) => p.bbox));
  const withoutBox = places.filter((p) => !p.bbox).map((p) => p.id);
  const padding = clampLimit(args.padding, 0, 200, 48);
  const data = {
    action: bbox ? 'fitBounds' : 'none',
    bbox,
    padding,
    placeIds: places.map((p) => p.id),
    places: places.map((p) => ({ id: p.id, name: p.name, adminLevel: p.adminLevel })),
    unknownPlaceIds: unknown,
    placesWithoutBounds: withoutBox,
    unavailableReason: bbox ? null : 'none of the matched places has a bounding box on record',
  };
  return {
    ok: true,
    data: { ...data, receipt: worldLensReceipt('map_focus', data, 'world_lens_place_index') },
    provenance: { source: 'world_lens_place_index', asOf: new Date().toISOString() },
  };
};

const mapFocus: Capability = {
  name: 'map_focus',
  description:
    'Use after a world_* answer to move the map camera onto the places it named. Takes place ids ' +
    'and returns a fitBounds instruction over their combined bounding box. Reads nothing about any ' +
    'organization. Do NOT use to guess where something is; unknown ids are returned as unknown.',
  access: 'read',
  scope: 'public',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      places: {
        type: 'string',
        description:
          'ISO-3 codes, p-codes or country names to frame, comma separated, up to 50 ' +
          '(e.g. "NER, Kenya"). Take ids from world_places_where or world_rank, or call ' +
          'world_who_works_here for one place.',
      },
      padding: {
        type: 'integer',
        description: 'Pixels of padding (0-200). Default 48.',
        minimum: 0,
        maximum: 200,
      },
    },
    required: ['places'],
  },
  output: {
    type: 'object',
    description: 'A camera instruction: fitBounds with a bbox, or none with the reason.',
    fields: { action: { type: 'string' }, bbox: { type: 'array' }, placeIds: { type: 'array' } },
  },
  preconditions: { requiredEntities: [], requiresAuth: false },
  handler: mapFocusHandler,
  tags: ['world-lens', 'map', 'discovery'],
};

export const WORLD_PLACE_CAPABILITIES: readonly Capability[] = Object.freeze([
  worldWhoWorksHere,
  mapFocus,
]);
