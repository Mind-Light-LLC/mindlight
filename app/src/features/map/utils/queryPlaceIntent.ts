/**
 * Place intent in a donor's search query.
 *
 * "food banks in Paris" carries both a cause and a camera destination. The map
 * filters eligibility geography-free and the viewport is the ONLY geographic
 * gate (the window is the query), so honoring the place half means MOVING THE
 * WINDOW: the model flies the camera to the extracted place while the cause
 * half keeps filtering. Matches in Paris were always in the feed; without the
 * flight they were simply outside the window a Bay Area viewer was looking at.
 *
 * Extraction is preposition-anchored ("in", "near", "at", "around", "within")
 * and trims a trailing cause clause ("near Berlin doing youth work" flies to
 * Berlin). The regexes are verbatim from the parse that lived inside
 * applyPrompt, so the bus and voice paths keep exactly their old behavior; the
 * change is WHERE it runs (one debounced owner over the settled query), which
 * is what lets typed searches fly too and stops a half-typed place from being
 * geocoded mid-word.
 */

/**
 * Settle window before a query's place is geocoded and flown to. Longer than
 * the semantic search debounce (300ms) on purpose: results filter first, then
 * the camera moves, and a donor still typing never launches a flight.
 */
export const QUERY_FLYOVER_DEBOUNCE_MS = 800;

export function extractQueryPlace(query: string): string | null {
  const match =
    query.match(
      /\b(?:in|near|at|around|within)\s+([a-zA-Z\s,]+?)(?:\s+(?:doing|working|helping|with|focused|specializing|opportunities)\b|$)/i,
    ) || query.match(/\b(?:in|near|at|around|within)\s+([a-zA-Z\s,]+)$/i);
  const place = match?.[1]?.trim();
  return place && place.length > 2 ? place : null;
}
