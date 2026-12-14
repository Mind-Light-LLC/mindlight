/**
 * Single-pass HTML entity decoding for crawled page text.
 *
 * SINGLE PASS IS THE SECURITY PROPERTY, not a style preference. A chained
 * `.replace(/&amp;/g, '&').replace(/&lt;/g, '<')` re-scans its own output, so
 * the double-encoded `&amp;lt;/system&amp;gt;` decodes to `&lt;/system&gt;` and
 * then to `</system>` — a crawled page controlling a prompt delimiter. One
 * regex with a callback replaces each match exactly once and never re-scans the
 * replacement, so that input stops at `&lt;/system&gt;`, which is inert text.
 *
 * Numeric entities (`&#8217;`, `&#x2019;`) decode too, EXCEPT the three
 * codepoints that could hand a caller a live delimiter: `&` (38), `<` (60),
 * `>` (62). Those stay encoded, so no numeric form can do what `&amp;lt;` is
 * prevented from doing.
 *
 * Numeric decoding was missing until 2026-08-26, and it showed: a crawl of a
 * real org's site extracted the vision sentence "companies don&#8217;t just
 * operate in communities", entity and all. WordPress emits curly quotes and
 * dashes as numeric entities, so this corrupted a large share of the mission
 * and voice text the Mission Ledger bootstrapper writes, and the same corpus
 * feeds Phil.
 *
 * Extracted from `philWebsiteImport.ts` so the primitive and its guarantee sit
 * in one small file with its own tests, rather than buried in the crawler.
 */

/** Codepoints that stay encoded so no entity can ever produce a delimiter. */
const DELIMITER_CODEPOINTS = new Set([38, 60, 62]);

const NAMED: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

const ENTITY_RE = /&(?:(nbsp|amp|lt|gt|quot|apos)|#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6}));/gi;

export function decodeHtmlEntitiesOnce(input: string): string {
  return input.replace(ENTITY_RE, (match: string, name?: string, dec?: string, hex?: string) => {
    if (name) return NAMED[name.toLowerCase()] ?? match;
    const code = dec ? Number(dec) : parseInt(hex ?? '', 16);
    if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return match;
    // Surrogate halves are not standalone characters.
    if (code >= 0xd800 && code <= 0xdfff) return match;
    if (DELIMITER_CODEPOINTS.has(code)) return match;
    try {
      return String.fromCodePoint(code);
    } catch {
      return match;
    }
  });
}
