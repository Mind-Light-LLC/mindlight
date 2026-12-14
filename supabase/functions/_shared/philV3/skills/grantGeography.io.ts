/**
 * Does this funder's service area cover this org? (Edge / Deno runtime)
 *
 * Why this exists, and what it is correcting. The first live run of the discovery
 * ladder ruled out a real, eligible opportunity:
 *
 *   "Campbell Foundation ... only funds california, which does not include your
 *    service area."
 *
 * The org's `geographic_scope` is "Los Angeles County, with pilot sites in Boyle
 * Heights and Watts". Los Angeles County IS in California, so that funder was
 * eligible and the ladder discarded it. The cause was a plain substring test:
 * "california" does not contain "los angeles county" and vice versa, so the code
 * concluded they did not overlap.
 *
 * That is the worst direction for this feature to fail in. A false INCLUSION costs
 * a nonprofit an hour reading a page that turns out not to fit. A false EXCLUSION
 * silently hides money they qualify for, and they never learn it existed. The
 * whole point of the ruled-out list is to save time, not to shrink the pool.
 *
 * So the rule here is asymmetric on purpose:
 *
 *   EXCLUDE only on positive evidence of conflict, which in practice means both
 *   sides resolve to a state (or country) and those differ.
 *
 *   Everything else, including every case where a county or city cannot be
 *   resolved to its parent state, returns UNKNOWN. Unknown never excludes. It
 *   surfaces as a thing for the reader to confirm.
 *
 * There is deliberately no county-to-state table. A partial one would be worse
 * than none: it would resolve the counties someone happened to list and quietly
 * mis-resolve the rest, which reintroduces exactly this bug for a smaller and
 * harder-to-notice set of orgs. The clean fix is to read the org's own
 * `nonprofits.state` column, which is a new database read and belongs in its own
 * cell with an attestation.
 *
 * Pure module: no Deno, no DB, no fetch. No `any`. No em dashes.
 */

/** How specific a geography phrase is. */
export type GeoLevel = 'country' | 'state' | 'local' | 'unknown';

export interface ResolvedGeo {
  level: GeoLevel;
  /** Canonical US state name when one is named IN the phrase, else null. */
  state: string | null;
}

/** The verdict for a whole funder/org geography pair. */
export type GeoVerdict = 'includes' | 'conflicts' | 'unknown';

const COUNTRY_WORDS: readonly string[] = [
  'united states',
  'nationwide',
  'national',
  'all 50 states',
  'usa',
  'u.s.',
  'us-wide',
  'anywhere in the united states',
];

/** US states and DC, plus the postal codes, lowercased. */
const STATES: Readonly<Record<string, string>> = {
  alabama: 'alabama',
  alaska: 'alaska',
  arizona: 'arizona',
  arkansas: 'arkansas',
  california: 'california',
  colorado: 'colorado',
  connecticut: 'connecticut',
  delaware: 'delaware',
  florida: 'florida',
  georgia: 'georgia',
  hawaii: 'hawaii',
  idaho: 'idaho',
  illinois: 'illinois',
  indiana: 'indiana',
  iowa: 'iowa',
  kansas: 'kansas',
  kentucky: 'kentucky',
  louisiana: 'louisiana',
  maine: 'maine',
  maryland: 'maryland',
  massachusetts: 'massachusetts',
  michigan: 'michigan',
  minnesota: 'minnesota',
  mississippi: 'mississippi',
  missouri: 'missouri',
  montana: 'montana',
  nebraska: 'nebraska',
  nevada: 'nevada',
  'new hampshire': 'new hampshire',
  'new jersey': 'new jersey',
  'new mexico': 'new mexico',
  'new york': 'new york',
  'north carolina': 'north carolina',
  'north dakota': 'north dakota',
  ohio: 'ohio',
  oklahoma: 'oklahoma',
  oregon: 'oregon',
  pennsylvania: 'pennsylvania',
  'rhode island': 'rhode island',
  'south carolina': 'south carolina',
  'south dakota': 'south dakota',
  tennessee: 'tennessee',
  texas: 'texas',
  utah: 'utah',
  vermont: 'vermont',
  virginia: 'virginia',
  washington: 'washington',
  'west virginia': 'west virginia',
  wisconsin: 'wisconsin',
  wyoming: 'wyoming',
  'district of columbia': 'district of columbia',
};

/** Words that mean the phrase is narrower than a state. */
const LOCAL_WORDS: readonly string[] = [
  'county',
  'city of',
  'borough',
  'parish',
  'township',
  'neighborhood',
  'district',
  'metro',
  'greater',
  'zip',
];

/** Word-boundary containment, so "ohio" never matches inside another word. */
function hasWord(haystack: string, needle: string): boolean {
  const index = haystack.indexOf(needle);
  if (index === -1) return false;
  const before = index === 0 ? ' ' : haystack[index - 1];
  const afterAt = index + needle.length;
  const after = afterAt >= haystack.length ? ' ' : haystack[afterAt];
  return !/[a-z]/.test(before) && !/[a-z]/.test(after);
}

/**
 * Classify one geography phrase.
 *
 * A phrase can be local AND name its state ("Los Angeles County, California"),
 * which is the case that resolves cleanly. `state` is null when no state is named,
 * and the caller must then treat the pair as unknown rather than guessing.
 */
export function resolveGeo(phrase: string): ResolvedGeo {
  const text = phrase.trim().toLowerCase();
  if (text.length === 0) return { level: 'unknown', state: null };

  let state: string | null = null;
  for (const name of Object.keys(STATES)) {
    if (hasWord(text, name)) {
      state = STATES[name];
      break;
    }
  }

  if (LOCAL_WORDS.some((word) => text.includes(word))) {
    return { level: 'local', state };
  }
  if (COUNTRY_WORDS.some((word) => text.includes(word))) {
    return { level: 'country', state: null };
  }
  if (state !== null) {
    // The phrase is a bare state name, so the state IS the scope.
    return { level: 'state', state };
  }
  return { level: 'unknown', state: null };
}

/** The first resolvable state across a list of phrases, else null. */
export function firstState(phrases: readonly string[]): string | null {
  for (const phrase of phrases) {
    const resolved = resolveGeo(phrase);
    if (resolved.state !== null) return resolved.state;
  }
  return null;
}

/** True when any phrase in the list reads as nationwide. */
export function isNationwide(phrases: readonly string[]): boolean {
  return phrases.some((phrase) => resolveGeo(phrase).level === 'country');
}

/** Word-level overlap between two place phrases, ignoring filler. */
const PLACE_FILLER: ReadonlySet<string> = new Set([
  'county',
  'city',
  'of',
  'the',
  'area',
  'region',
  'greater',
  'metro',
  'and',
  'with',
  'sites',
  'in',
  'only',
]);

function placeTokens(phrase: string): Set<string> {
  const out = new Set<string>();
  for (const word of phrase.toLowerCase().split(/[^a-z]+/)) {
    if (word.length > 2 && !PLACE_FILLER.has(word)) out.add(word);
  }
  return out;
}

/** True when two place phrases name the same place, by shared distinctive words. */
export function placesOverlap(a: string, b: string): boolean {
  const left = placeTokens(a);
  for (const token of placeTokens(b)) {
    if (left.has(token)) return true;
  }
  return false;
}

/**
 * Decide whether the funder's stated area covers the org's.
 *
 * Asymmetric on purpose, because the two errors are not equally costly:
 *
 *   `includes`  nationwide funder, OR the same resolved state, OR the two phrases
 *               name the same place ("Los Angeles County" both sides).
 *   `conflicts` ONLY on positive evidence: both sides resolve to a state and the
 *               states differ. This is the sole disqualifier.
 *   `unknown`   everything else, including a county that cannot be resolved to its
 *               parent state. Never disqualifies; surfaces as a caution.
 */
export function geographyVerdict(
  funderGeos: readonly string[],
  orgGeos: readonly string[],
): GeoVerdict {
  if (funderGeos.length === 0 || orgGeos.length === 0) return 'unknown';

  // A nationwide funder covers every US org. Nothing else needs checking.
  if (isNationwide(funderGeos)) return 'includes';

  // Direct place overlap is the clearest positive: both sides said the same place.
  for (const funderGeo of funderGeos) {
    for (const orgGeo of orgGeos) {
      if (placesOverlap(funderGeo, orgGeo)) return 'includes';
    }
  }

  const funderState = firstState(funderGeos);
  const orgState = firstState(orgGeos);

  // The case that broke: the org says "Los Angeles County" and never says
  // California, so its state is unresolvable and we must not conclude anything.
  if (funderState === null || orgState === null) return 'unknown';

  if (funderState === orgState) return 'includes';
  return 'conflicts';
}

/** Human phrase for the caution shown when the verdict is unknown. */
export const GEO_UNKNOWN_CAUTION = 'whether its service area covers yours';
