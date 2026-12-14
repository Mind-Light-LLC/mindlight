/**
 * xmlScan.ts — tiny dependency-free helpers for scanning IRS e-file 990 XML.
 *
 * IRS e-file XML uses the default namespace `http://www.irs.gov/efile`, so real
 * filings carry NO element prefix, but these helpers tolerate a prefix
 * (`efile:Amt`) defensively. There is no XML library, no DOM, no network here:
 * a regex scanner pulls container blocks and reads simple leaf children. This is
 * the shared primitive layer under the field-specific 990 parsers
 * (`partViiOfficers.ts` officers, `partXvGrants.ts` foundation grants).
 *
 * No `any`. Strict Deno. No em dashes.
 */

/** Escape a tag name for safe use inside a RegExp. */
export function escapeTag(tag: string): string {
  return tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Decode the minimal XML entity set that appears in filed names / purposes. */
export function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#[xX]([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&');
}

/** Collapse whitespace and decode entities to a clean scalar string. */
export function cleanText(raw: string): string {
  return decodeXmlEntities(raw).replace(/\s+/g, ' ').trim();
}

/**
 * Return the text of the first leaf element in `block` whose local-name matches
 * one of `tags` (namespace prefix tolerated), or '' when none is present.
 */
export function firstLeafText(block: string, tags: readonly string[]): string {
  for (const tag of tags) {
    const t = escapeTag(tag);
    const re = new RegExp(`<(?:[\\w.-]+:)?${t}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${t}>`, 'i');
    const m = re.exec(block);
    if (m) return cleanText(m[1]);
  }
  return '';
}

/**
 * Parse a numeric leaf (strip currency formatting). Returns undefined when the
 * tag is absent or the value is not a finite number. A filed 0 is preserved.
 */
export function firstLeafNumber(block: string, tags: readonly string[]): number | undefined {
  const text = firstLeafText(block, tags);
  if (!text) return undefined;
  const normalized = text.replace(/[$,\s]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return undefined;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Extract every block whose container element local-name matches `tag`
 * (namespace prefix tolerated). Returns the inner content of each occurrence.
 */
export function extractBlocks(xml: string, tag: string): string[] {
  const blocks: string[] = [];
  const t = escapeTag(tag);
  const re = new RegExp(`<(?:[\\w.-]+:)?${t}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${t}>`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    blocks.push(m[1]);
  }
  return blocks;
}

/** Extract the FIRST block for `tag` (inner content), or '' when absent. */
export function firstBlock(xml: string, tag: string): string {
  const t = escapeTag(tag);
  const re = new RegExp(`<(?:[\\w.-]+:)?${t}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${t}>`, 'i');
  const m = re.exec(xml);
  return m ? m[1] : '';
}
