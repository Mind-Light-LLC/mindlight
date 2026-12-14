/**
 * Intent-based map search: the pure half.
 *
 * The donor types what they care about ("food insecurity in kids", "wildfire
 * recovery") and the map answers from what organizations SAY THEY DO, not from
 * whether those words happen to appear in their name. That comparison is a
 * vector one, and the vectors live in `nonprofits.embedding_v3` (Voyage, 1024
 * dims), so the query has to be embedded by the same model. That happens
 * server-side in the `semantic-search` edge function, because the browser must
 * never hold a Voyage key.
 *
 * This module holds only the shapes and the parsing, so the request/response
 * contract is unit-testable without a network. The hook that debounces and
 * calls is `../hooks/useSemanticMapSearch`.
 *
 * SUBSTRING IS NOT REPLACED, IT IS UNIONED. Semantic recall is the whole point,
 * but a donor typing an org's exact name must still find it, and vector
 * similarity is not reliable for short proper nouns ("ASPCA"). So a match is
 * `semantic OR substring`, never `semantic INSTEAD OF substring`. That also
 * makes the failure path free: when the edge call errors, the key is missing,
 * the query is too short, or an org has no vector, the union degrades to
 * exactly today's behavior rather than to an empty map.
 */

/** Viewport window handed to the RPC so results are scoped to what the donor is looking at. */
export type DiscoveryViewportBounds = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

/**
 * Under this length a query cannot carry intent, and the edge function rejects
 * it at 3 characters anyway. Below the floor we never spend an embedding.
 */
export const SEMANTIC_MIN_QUERY_LENGTH = 3;

/** Debounce window on keystrokes. Long enough to skip mid-word, short enough to feel live. */
export const SEMANTIC_SEARCH_DEBOUNCE_MS = 300;

/** How many semantic matches to ask for. Above the map's own render ceiling is pointless. */
export const SEMANTIC_SEARCH_MATCH_COUNT = 60;

/**
 * Cosine-similarity floor. Voyage query embeddings against org description
 * documents sit well above this for a real topical match; below it the tail is
 * noise, and noise on a map reads as a wrong pin rather than as a weak result.
 */
export const SEMANTIC_SEARCH_THRESHOLD = 0.28;

export type SemanticMapSearchStatus = 'idle' | 'loading' | 'ready' | 'failed';

export type SemanticMapSearchState = {
  status: SemanticMapSearchStatus;
  /** The query these matches answer. Stale results must never filter a newer query. */
  query: string;
  /** nonprofit id -> similarity. Empty on idle, failure, or a genuinely empty result. */
  matches: ReadonlyMap<string, number>;
};

export const IDLE_SEMANTIC_SEARCH_STATE: SemanticMapSearchState = {
  status: 'idle',
  query: '',
  matches: new Map<string, number>(),
};

export function normalizeSemanticQuery(query: string): string {
  return query.trim();
}

/** Worth spending an embedding on? Short and blank queries stay on substring. */
export function isSemanticQueryEligible(query: string): boolean {
  return normalizeSemanticQuery(query).length >= SEMANTIC_MIN_QUERY_LENGTH;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** A bbox is only sent when all four edges are real numbers and ordered. */
export function isUsableBounds(bounds: DiscoveryViewportBounds | null): boolean {
  if (!bounds) return false;
  const { minLat, maxLat, minLng, maxLng } = bounds;
  if (![minLat, maxLat, minLng, maxLng].every(isFiniteNumber)) return false;
  if (minLat > maxLat || minLng > maxLng) return false;
  return minLat >= -90 && maxLat <= 90 && minLng >= -180 && maxLng <= 180;
}

/**
 * Request body for the `semantic-search` edge function's map route.
 *
 * `action: 'map'` selects the thin response (ids plus similarity). The map
 * already holds every glance field from its own `public_map_items` projection
 * row, so asking search for org columns would re-open the tiered data contract
 * from the far side. See `publicMapFeed.ts`.
 */
export function buildSemanticMapSearchRequest(
  query: string,
  bounds: DiscoveryViewportBounds | null,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    action: 'map',
    query: normalizeSemanticQuery(query),
    count: SEMANTIC_SEARCH_MATCH_COUNT,
    threshold: SEMANTIC_SEARCH_THRESHOLD,
  };
  if (isUsableBounds(bounds) && bounds) {
    body.bbox = {
      min_lat: bounds.minLat,
      max_lat: bounds.maxLat,
      min_lng: bounds.minLng,
      max_lng: bounds.maxLng,
    };
  }
  return body;
}

export type SemanticMapMatch = { nonprofitId: string; similarity: number };

function readMatchRow(row: unknown): SemanticMapMatch | null {
  if (!row || typeof row !== 'object') return null;
  const record = row as Record<string, unknown>;
  const id = record.nonprofit_id ?? record.id;
  if (typeof id !== 'string' || id.trim() === '') return null;
  const similarity = record.similarity;
  return {
    nonprofitId: id,
    similarity: isFiniteNumber(similarity) ? similarity : 0,
  };
}

/**
 * Parse the edge response. Fails CLOSED to an empty list on any shape it does
 * not recognise, because a half-read payload would silently narrow the map and
 * look like "no organizations do that" instead of like a broken call.
 */
export function parseSemanticMapMatches(payload: unknown): SemanticMapMatch[] {
  if (!payload || typeof payload !== 'object') return [];
  const rows = (payload as Record<string, unknown>).matches;
  if (!Array.isArray(rows)) return [];
  const out: SemanticMapMatch[] = [];
  for (const row of rows) {
    const parsed = readMatchRow(row);
    if (parsed) out.push(parsed);
  }
  return out;
}

export function toSemanticMatchMap(matches: SemanticMapMatch[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const match of matches) {
    const existing = map.get(match.nonprofitId);
    if (existing === undefined || match.similarity > existing) {
      map.set(match.nonprofitId, match.similarity);
    }
  }
  return map;
}

/** Are these results the answer to the query being rendered right now? */
export function isSemanticStateUsable(
  state: SemanticMapSearchState,
  query: string,
): state is SemanticMapSearchState & { status: 'ready' } {
  return state.status === 'ready' && state.query === normalizeSemanticQuery(query);
}

/**
 * Semantic similarity for an org, or null when it is not a semantic match.
 *
 * Two ids are checked because the map feed and the vector store key
 * differently: a `public_map_items` row's `id` is the map item, while the
 * organization it belongs to is `nonprofit_id` (surfaced as
 * `profileRouteNonprofitId`). The RPC returns the ORG id, so an HQ pin only
 * matches through the second one.
 */
export function semanticScoreFor(
  matches: ReadonlyMap<string, number>,
  ids: { id?: string | null; profileRouteNonprofitId?: string | null },
): number | null {
  const orgId = ids.profileRouteNonprofitId;
  if (orgId) {
    const byOrg = matches.get(orgId);
    if (byOrg !== undefined) return byOrg;
  }
  if (ids.id) {
    const byId = matches.get(ids.id);
    if (byId !== undefined) return byId;
  }
  return null;
}
