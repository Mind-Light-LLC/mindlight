/**
 * Acronym and EIN matching for organization names. Pure: no I/O, no React.
 *
 * Why this exists. The local arm of federated search matches `name ilike
 * %query%`, so on the 2026-09-08 rehearsal typing "HDSA" returned Hchdsa
 * Charitable Foundation (the four letters sit inside its name) and missed
 * Huntington's Disease Society of America, whose name is written in full.
 * People type the acronym they say out loud, and a CFO will type his own.
 *
 * The rules are deliberately small: initials of the significant words, an
 * exact-acronym match ranks above a substring match and below a name-prefix
 * match, and a nine-digit EIN matches with or without its hyphen.
 */

/** Words that never contribute an initial: articles, joiners, corporate suffixes. */
const INSIGNIFICANT = new Set([
  'a',
  'an',
  'the',
  'of',
  'and',
  'for',
  'in',
  'on',
  'at',
  'to',
  'by',
  'with',
  'de',
  'del',
  'la',
  'las',
  'los',
  'el',
  'y',
  'inc',
  'incorporated',
  'llc',
  'ltd',
  'co',
  'corp',
  'corporation',
]);

/** Lowercase word tokens; a possessive ("Huntington's") stays one word. */
function words(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * The initials of a name's significant words, uppercase.
 * "Huntington's Disease Society of America" -> "HDSA";
 * "Hchdsa Charitable Foundation" -> "HCF".
 */
export function acronymOf(name: string): string {
  return words(name)
    .filter((w) => !INSIGNIFICANT.has(w))
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

/**
 * A query that reads as an acronym: one token of two to five letters in any
 * case, or six uppercase letters (such as "UNICEF" or "UNESCO"). Six-letter
 * lowercase or title-case words ("narika", "bridge") are ordinary names and
 * skip the 200-row first-letter scan.
 */
export function looksLikeAcronym(query: string): boolean {
  return /^(?:[A-Za-z]{2,5}|[A-Z]{6})$/.test(query.trim());
}

/** Does this organization's acronym equal the query, ignoring case? */
export function isAcronymMatch(name: string, query: string): boolean {
  const q = query.trim().toUpperCase();
  return q.length > 0 && acronymOf(name) === q;
}

/**
 * The `ilike` pattern that fetches every candidate an acronym could name: the
 * names beginning with its first letter. The acronym filter runs on the client
 * because initials cannot be computed inside a PostgREST `or` clause.
 */
export function acronymCandidatePattern(query: string): string {
  return `${query.trim().slice(0, 1).toLowerCase()}%`;
}

/**
 * Every spelling of an EIN the local arm should try. A full nine-digit EIN is
 * searched both bare and hyphenated (XX-XXXXXXX) because the directory holds
 * both shapes; a partial number is searched as typed and as bare digits.
 * A query with no digits yields nothing, so no EIN clause is added.
 */
export function einSearchTerms(query: string): string[] {
  const digits = query.replace(/\D/g, '');
  if (digits.length === 0) return [];
  if (digits.length === 9) {
    return unique([digits, `${digits.slice(0, 2)}-${digits.slice(2)}`]);
  }
  return unique([query.trim(), digits]);
}

/** Is this the organization whose nine-digit EIN was typed, hyphen or not? */
export function isEinMatch(ein: string | null | undefined, query: string): boolean {
  const typed = query.replace(/\D/g, '');
  return typed.length === 9 && String(ein || '').replace(/\D/g, '') === typed;
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}
