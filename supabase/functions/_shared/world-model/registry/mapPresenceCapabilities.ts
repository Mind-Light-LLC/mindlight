/**
 * The Giving Map, as something Phil can read.
 *
 * WHY. Phil had 25 read verbs covering grants, donors, finance, programs,
 * events, campaigns, team, volunteers, verification and board packs, and NONE
 * for the map. `TOOL_SURFACE_MAP` labels seven dashboard surfaces and
 * `discovery-map` was not among them. So the one surface that connects an
 * organization to every other organization was the single surface the agent was
 * structurally blind to, and "who else works on this near us" could only be
 * declined.
 *
 * WHY A BOUNDING BOX AND NOT THE EXISTING RPCS. Two looked like the answer and
 * neither is, both checked against production on 2026-09-04:
 *
 *   - `find_similar_nonprofits(...)` returns the right SHAPE (proximity miles,
 *     match reasons, similarity scores) and **zero rows**, because it scores on
 *     embeddings and the embedding column is not populated. Building on it would
 *     have produced a verb that abstains forever, which is the failure mode
 *     `grant_spend` is already in.
 *   - `get_nonprofits_in_viewport(...)` is **broken on production**: its body
 *     selects `n.is_claimed`, a column `nonprofits` does not have, so every call
 *     raises. Nothing in the app calls it, which is why nobody noticed.
 *
 * `nonprofits` itself carries `latitude` / `longitude` on 629 rows, so a plain
 * bounding box over the table is the only one of the three that answers.
 *
 * PUBLIC DATA, DELIBERATELY. This reads the same public directory the visitor
 * map renders. It returns no contact details, no financials and no team, and it
 * is not scoped to the caller's own organization because "who else is near us"
 * is a question ABOUT other organizations. Every column named below is one the
 * public profile already shows.
 *
 * Consumes the spine only via sibling registry modules. No `any`. No em dashes.
 */

import type { Capability, CapabilityHandler } from './types.ts';

/** Degrees of latitude per mile. Constant enough at any latitude. */
const MILES_PER_DEGREE_LAT = 69.0;

/** Cap on rows returned, so a wide radius cannot pull the whole directory. */
const MAX_RESULTS = 25;

/** Widest radius the verb will honor. Beyond this, "nearby" stops meaning it. */
const MAX_RADIUS_MILES = 250;

/**
 * Longitude degrees shrink toward the poles, so a fixed degree box is far wider
 * in miles at the equator than in Alaska. Dividing by cos(latitude) keeps the
 * box honest. Clamped because cos approaches zero at the poles and would produce
 * an unbounded box.
 */
function lngDegreesForMiles(miles: number, atLatitude: number): number {
  const radians = (atLatitude * Math.PI) / 180;
  const shrink = Math.max(Math.cos(radians), 0.05);
  return miles / (MILES_PER_DEGREE_LAT * shrink);
}

/** Great-circle distance in miles, for reporting how near "nearby" actually is. */
function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Where this organization sits on the map, and whether it is on it at all.
 *
 * The honest answer to "are we on the map" is frequently NO: an organization
 * without coordinates never reaches the globe, and signup does not geocode. This
 * verb says so plainly rather than implying presence.
 */
const getMapPresenceHandler: CapabilityHandler = async (_args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };

  const { data, error } = await ctx.db
    .from('nonprofits')
    .select('id,name,latitude,longitude,city,state,category,verification_status,logo_url')
    .eq('id', nonprofitId)
    .limit(1);

  if (error) return { ok: false, error: 'Could not read your map presence.' };
  const row = (Array.isArray(data) ? data[0] : null) as Record<string, unknown> | null;
  if (!row) return { ok: false, error: 'Organization not found.' };

  const lat = typeof row.latitude === 'number' ? row.latitude : null;
  const lng = typeof row.longitude === 'number' ? row.longitude : null;
  const onMap = lat !== null && lng !== null;

  return {
    ok: true,
    data: {
      onMap,
      // Named so the model states the CAUSE rather than guessing at one. Without
      // coordinates an org is absent from the globe no matter how complete its
      // profile is, and that is a fixable, specific thing to tell a person.
      reasonAbsent: onMap ? null : 'no coordinates on record, so the pin cannot be placed',
      name: (row.name as string | null) ?? null,
      city: (row.city as string | null) ?? null,
      state: (row.state as string | null) ?? null,
      category: (row.category as string | null) ?? null,
      verificationStatus: (row.verification_status as string | null) ?? null,
      hasLogo: Boolean(row.logo_url),
      latitude: lat,
      longitude: lng,
    },
    provenance: { source: 'nonprofits', asOf: new Date().toISOString() },
  };
};

/**
 * Other organizations near this one, from the public directory.
 *
 * Returns [] rather than failing when this organization has no coordinates,
 * because "we are not on the map" is an answer and the caller should say it, not
 * present an empty neighbourhood as if the area were empty.
 */
const listNearbyOrgsHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };

  const rawRadius = typeof args?.radiusMiles === 'number' ? args.radiusMiles : 25;
  const radiusMiles = Math.min(Math.max(rawRadius, 1), MAX_RADIUS_MILES);
  const rawLimit = typeof args?.limit === 'number' ? args.limit : 10;
  const limit = Math.min(Math.max(rawLimit, 1), MAX_RESULTS);
  const category = typeof args?.category === 'string' ? args.category.trim() : '';

  const { data: self, error: selfError } = await ctx.db
    .from('nonprofits')
    .select('latitude,longitude')
    .eq('id', nonprofitId)
    .limit(1);

  if (selfError) return { ok: false, error: 'Could not read your location.' };
  const selfRow = (Array.isArray(self) ? self[0] : null) as Record<string, unknown> | null;
  const lat = typeof selfRow?.latitude === 'number' ? selfRow.latitude : null;
  const lng = typeof selfRow?.longitude === 'number' ? selfRow.longitude : null;
  if (lat === null || lng === null) {
    return {
      ok: true,
      data: {
        count: 0,
        organizations: [],
        radiusMiles,
        // The empty result and its cause travel together. A bare [] would read
        // as "nobody is near you", which is a different and false claim.
        unavailableReason:
          'your organization has no coordinates on record, so there is no point to measure from',
      },
      provenance: { source: 'nonprofits', asOf: new Date().toISOString() },
    };
  }

  const latDelta = radiusMiles / MILES_PER_DEGREE_LAT;
  const lngDelta = lngDegreesForMiles(radiusMiles, lat);

  let query = ctx.db
    .from('nonprofits')
    .select('id,name,city,state,category,description,latitude,longitude,verification_status')
    .neq('id', nonprofitId)
    .gte('latitude', lat - latDelta)
    .lte('latitude', lat + latDelta)
    .gte('longitude', lng - lngDelta)
    .lte('longitude', lng + lngDelta)
    // The box is a coarse prefilter; the exact circle is applied below. Pull a
    // few extra so trimming corners does not starve the result.
    .limit(limit * 4);

  if (category) query = query.eq('category', category);

  const { data, error } = await query;
  if (error) return { ok: false, error: 'Could not read nearby organizations.' };

  const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
  const organizations = rows
    .map((row) => {
      const rlat = typeof row.latitude === 'number' ? row.latitude : null;
      const rlng = typeof row.longitude === 'number' ? row.longitude : null;
      if (rlat === null || rlng === null) return null;
      return {
        nonprofitId: row.id as string,
        name: (row.name as string | null) ?? null,
        city: (row.city as string | null) ?? null,
        state: (row.state as string | null) ?? null,
        category: (row.category as string | null) ?? null,
        description: typeof row.description === 'string' ? row.description.slice(0, 240) : null,
        verificationStatus: (row.verification_status as string | null) ?? null,
        distanceMiles: Math.round(haversineMiles(lat, lng, rlat, rlng) * 10) / 10,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    // The box includes corners further away than the radius; the circle is the
    // promise the verb's name makes, so it is enforced here.
    .filter((row) => row.distanceMiles <= radiusMiles)
    .sort((a, b) => a.distanceMiles - b.distanceMiles)
    .slice(0, limit);

  return {
    ok: true,
    data: { count: organizations.length, organizations, radiusMiles, unavailableReason: null },
    provenance: { source: 'nonprofits', asOf: new Date().toISOString() },
  };
};

const getMapPresence: Capability = {
  name: 'get_map_presence',
  description:
    'Use when the user asks whether their organization appears on the Giving Map, ' +
    'how they show up publicly, or why they cannot find themselves on it. ' +
    'Returns onMap, reasonAbsent, city, state, category, verificationStatus, hasLogo.',
  access: 'read',
  scope: 'workspace',
  domain: 'discovery',
  input: { type: 'object', properties: {}, required: [] },
  output: {
    type: 'object',
    description: "This organization's presence on the public Giving Map.",
    fields: { onMap: { type: 'boolean' }, reasonAbsent: { type: 'string' } },
  },
  preconditions: { requiredEntities: [], requiresAuth: true },
  handler: getMapPresenceHandler,
  tags: ['map', 'discovery', 'public-profile'],
};

const listNearbyOrgs: Capability = {
  name: 'list_nearby_orgs',
  description:
    'Use when the user asks who else works near them, who their neighbours or peers are, ' +
    'or which organizations share their cause in their area. ' +
    'Returns name, city, state, category, description and distanceMiles for public organizations ' +
    'within a radius. Returns no contact details, financials or team information.',
  access: 'read',
  scope: 'workspace',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      radiusMiles: {
        type: 'integer',
        description: 'Search radius in miles (1-250). Default 25.',
        minimum: 1,
        maximum: MAX_RADIUS_MILES,
      },
      limit: {
        type: 'integer',
        description: 'Maximum organizations to return (1-25). Default 10.',
        minimum: 1,
        maximum: MAX_RESULTS,
      },
      category: {
        type: 'string',
        description: 'Optional exact category filter, e.g. "Food Security".',
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Public organizations near this one, nearest first.',
    fields: { count: { type: 'number' }, organizations: { type: 'array' } },
  },
  preconditions: { requiredEntities: [], requiresAuth: true },
  handler: listNearbyOrgsHandler,
  tags: ['map', 'discovery', 'peers'],
};

export const MAP_PRESENCE_CAPABILITIES: readonly Capability[] = Object.freeze([
  getMapPresence,
  listNearbyOrgs,
]);
