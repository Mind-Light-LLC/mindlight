/**
 * Phase 11 — small heuristic to detect when a search query is really a question
 * (intended for Phil) vs a keyword search (intended for the local filter).
 *
 * Tuned to be permissive on the question side — if the user typed "?" or led with
 * a wh-word, we surface an "Ask Phil" affordance without making them switch modes.
 *
 * Examples:
 *   "education in Detroit"            → false (keyword)
 *   "what nonprofits help vets?"      → true
 *   "tell me about animal shelters"   → true
 *   "find me food banks near Boston"  → true
 *   "ASPCA"                           → false
 */
const QUESTION_LEADERS = [
  'how',
  'what',
  'why',
  'who',
  'when',
  'where',
  'which',
  'tell me',
  'explain',
  'recommend',
  'find me',
  'show me',
  'help me',
  'should',
  'can you',
  'is there',
  'are there',
];

const QUANTITY_REGEX =
  /^(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|hundred)\s+(?:nonprofit|org|charit|cause|group|project|film)s?/i;
const VOLUNTEER_REGEX = /\bvolunte(?:er|ering|ers)\b/i;
const EVENT_REGEX = /\b(event|events|happenings|activities)\b/i;

/**
 * Humanitarian-situation terms, MIRRORED from `looksCrisisShaped` in
 * `supabase/functions/crisis-discovery/types.ts`. Cross-runtime imports are forbidden, so
 * the duplication is deliberate; keep the two lists in step.
 *
 * WHY THIS CLAUSE EXISTS. On 2026-08-13 the founder searched "whos helping for the
 * earthquake in columbia" on the live map and got the bare substring filter. Two things
 * were wrong and this is the second: even spelled "who is", a phrase like "orgs helping
 * earthquake victims colombia" carries no wh-leader at all, so the chip never appeared and
 * the crisis path was never called. The SERVER gate accepted every one of those queries.
 * A client gate narrower than the server gate means a whole class of real questions is
 * unanswerable no matter what the backend can do.
 *
 * Still narrow by construction: it wants a crisis term AND a help-or-ask shape, so "ASPCA"
 * and "education in Detroit" stay on the client-side filter, per the discovery-map rule
 * that keyword search must not route through Phil.
 */
const CRISIS_TERMS = [
  'disaster',
  'earthquake',
  'quake',
  'flood',
  'flooding',
  'hurricane',
  'typhoon',
  'cyclone',
  'tornado',
  'wildfire',
  'landslide',
  'mudslide',
  'tsunami',
  'volcano',
  'eruption',
  'famine',
  'drought',
  'humanitarian',
  'crisis',
  'emergency',
  'catastrophe',
  'refugee',
  'refugees',
  'displaced',
  'displacement',
  'war',
  'conflict',
];

const HELP_SHAPE = [
  'help',
  'helping',
  'respond',
  'responding',
  'response',
  'support',
  'supporting',
  'assist',
  'assisting',
  'aid',
  'donate',
  'donating',
  'give',
  'relief',
  'working on',
  'on the ground',
];

/**
 * Strip apostrophes so contracted and dropped-apostrophe forms reduce to the same token.
 * "who's" and "whos" both become "whos", which then matches the "who" leader by prefix.
 * Covers the straight quote, the typographic quote iOS substitutes, and the backtick.
 */
function normalizeForLeaders(query: string): string {
  return query.replace(/['‘’`]/g, '');
}

export function isQuestionShaped(rawQuery: string): boolean {
  const query = (rawQuery ?? '').trim().toLowerCase();
  if (!query) return false;
  if (query.endsWith('?')) return true;

  // Standard WH-question leaders, tolerant of "who's" / "whos" / "whats".
  // Matched on a prefix rather than a whole word so the contracted forms land: a user
  // typing "whos helping" is asking a question by any reading a product should apply.
  const leaderText = normalizeForLeaders(query);
  if (
    QUESTION_LEADERS.some(
      (leader) =>
        leaderText === leader ||
        leaderText.startsWith(`${leader} `) ||
        leaderText.startsWith(`${leader}s `),
    )
  ) {
    return true;
  }

  // A humanitarian situation plus a help-or-ask shape, even with no wh-leader.
  // This is what makes the client gate at least as wide as the server's.
  if (
    CRISIS_TERMS.some((term) => query.includes(term)) &&
    HELP_SHAPE.some((term) => query.includes(term))
  ) {
    return true;
  }

  // Smart triggers for Phil mapping & action intelligence:
  // 1. Quantity-prefixed searches (e.g., "5 nonprofits doing X", "10 orgs in Y")
  if (QUANTITY_REGEX.test(query)) return true;

  // 2. Volunteer-focused searches (e.g., "volunteer opportunities")
  if (VOLUNTEER_REGEX.test(query)) return true;

  // 3. Event-based queries (e.g., "events in Seattle")
  if (EVENT_REGEX.test(query)) return true;

  return false;
}
