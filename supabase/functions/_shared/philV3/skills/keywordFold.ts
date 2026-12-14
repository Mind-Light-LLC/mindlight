/**
 * Shared keyword folding for Phil routing predicates (Edge / Deno runtime).
 *
 * Every keyword-matching predicate in the registry compares a user's raw sentence
 * against phrases a developer typed. Two kinds of punctuation decide routes when they
 * should not:
 *   - hyphenation: authors write "thank you letter" AND "thank-you letter" and miss one,
 *   - list commas: "program, admin, and fundraising" does not contain the phrase
 *     "admin and fundraising", so a correct question misses by one comma.
 *
 * Folding both sides removes the whole class instead of one instance of it. Only
 * separators are folded; apostrophes and periods are left alone so possessives and
 * abbreviations keep their shape.
 *
 * Pure. No I/O. No `any`. No em dashes.
 */

/** Separator characters folded to a single space (hyphens, dashes, list punctuation). */
const SEPARATOR_RE = /[‐-―\-,;:]+/g;

/**
 * Fold a string for keyword comparison: lowercase, separators become spaces, runs of
 * whitespace collapse to one, ends trimmed. Pure; never throws.
 */
export function foldForKeyword(value: string): string {
  return value.toLowerCase().replace(SEPARATOR_RE, ' ').replace(/\s+/g, ' ').trim();
}

/** True when `haystack` contains any of `needles`, comparing folded on both sides. */
export function foldedIncludesAny(haystack: string, needles: readonly string[]): boolean {
  const folded = foldForKeyword(haystack);
  return needles.some((needle) => folded.includes(foldForKeyword(needle)));
}
