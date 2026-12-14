/**
 * partViiOfficers.ts — pure parser for the officers / directors / trustees / key
 * employees an org reports on IRS Form 990 Part VII (Section A) and the Form
 * 990EZ officer list. This is the AUTHORITATIVE roster (a public IRS filing),
 * distinct from the best-effort website roster in `onboardingDiscovery.ts`.
 *
 * Input is an e-filed 990 XML string. IRS e-file XML uses the default namespace
 * `http://www.irs.gov/efile`, so real filings carry NO element prefix, but this
 * parser tolerates a prefix (`efile:PersonNm`) defensively. Two shapes are
 * handled:
 *   - 990 (full):   <IRS990>   ... <Form990PartVIISectionAGrp> ...
 *   - 990EZ:        <IRS990EZ> ... <OfficerDirectorTrusteeEmplGrp> ...
 * Older schema versions used slightly different child tag names, so each field
 * is matched against a small set of accepted synonyms.
 *
 * Dependency-free: no XML library, no DOM, no network, no DB. A regex scanner
 * pulls each officer group block, then reads its simple leaf children. Names are
 * required; blank-name rows are skipped and duplicate names are de-duplicated
 * (first occurrence wins, matching the storage upsert key on name).
 *
 * No `any`. Strict Deno. No em dashes.
 */

export interface Form990Officer {
  /** Person name exactly as filed (business-name fallback for org officers). */
  name: string;
  /** Title as filed, e.g. "Executive Director". Empty string when omitted. */
  title: string;
  /** Reportable compensation from the org (USD). Undefined when not reported. */
  compensation?: number;
  /** Average hours per week devoted to the position. Undefined when not reported. */
  avgHoursPerWeek?: number;
}

/** The two Part VII / officer container element local-names, by form shape. */
const OFFICER_GROUP_TAGS = [
  'Form990PartVIISectionAGrp', // 990 (full) Part VII Section A
  'OfficerDirectorTrusteeEmplGrp', // 990EZ officer/director/trustee list
] as const;

/** Accepted leaf tag synonyms per field (modern first, legacy after). */
const NAME_PERSON_TAGS = ['PersonNm', 'NamePerson'] as const;
const NAME_BUSINESS_TAGS = ['BusinessNameLine1Txt', 'BusinessNameLine1'] as const;
const TITLE_TAGS = ['TitleTxt', 'Title'] as const;
const AVG_HOURS_TAGS = [
  'AverageHoursPerWeekRt', // 990 modern
  'AverageHrsPerWkDevotedToPosRt', // 990EZ modern
  'AverageHoursPerWeek', // legacy
  'AverageHoursPerWeekDevotedToPosition', // legacy 990EZ
] as const;
const COMP_TAGS = [
  'ReportableCompFromOrgAmt', // 990 modern
  'CompensationAmt', // 990EZ modern
  'ReportableCompFromOrganization', // legacy 990
  'Compensation', // legacy 990EZ
] as const;

/** Tax-year tags, in preference order. */
const TAX_YEAR_TAGS = ['TaxYr', 'TaxYear'] as const;
const TAX_PERIOD_END_TAGS = ['TaxPeriodEndDt', 'TaxPeriodEndDate'] as const;

/** Escape a tag name for safe use inside a RegExp. */
function escapeTag(tag: string): string {
  return tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Decode the minimal XML entity set that appears in filed names / titles. */
function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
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
    });
}

/** Collapse whitespace and decode entities to a clean scalar string. */
function cleanText(raw: string): string {
  return decodeXmlEntities(raw).replace(/\s+/g, ' ').trim();
}

/**
 * Return the text of the first leaf element in `block` whose local-name matches
 * one of `tags` (namespace prefix tolerated), or '' when none is present.
 */
function firstLeafText(block: string, tags: readonly string[]): string {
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
function firstLeafNumber(block: string, tags: readonly string[]): number | undefined {
  const text = firstLeafText(block, tags);
  if (!text) return undefined;
  const normalized = text.replace(/[$,\s]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return undefined;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : undefined;
}

/** Extract every officer group block (both 990 and 990EZ shapes). */
function extractOfficerBlocks(xml: string): string[] {
  const blocks: string[] = [];
  for (const tag of OFFICER_GROUP_TAGS) {
    const t = escapeTag(tag);
    const re = new RegExp(`<(?:[\\w.-]+:)?${t}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${t}>`, 'gi');
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml)) !== null) {
      blocks.push(m[1]);
    }
  }
  return blocks;
}

/** Read the officer name (person first, then a business-name-line fallback). */
function readOfficerName(block: string): string {
  const person = firstLeafText(block, NAME_PERSON_TAGS);
  if (person) return person;
  return firstLeafText(block, NAME_BUSINESS_TAGS);
}

/**
 * Parse Form 990 / 990EZ Part VII officers from an e-filed XML string.
 *
 * Pure and defensive: any input that is empty, malformed, or missing Part VII
 * yields an empty array rather than throwing. Blank-name rows are skipped;
 * duplicate names (case-insensitive) are collapsed to the first occurrence so
 * the result maps one-to-one onto the (nonprofit_id, name) storage key.
 */
export function parsePartViiOfficers(xml: string): Form990Officer[] {
  if (typeof xml !== 'string' || xml.length === 0) return [];

  const officers: Form990Officer[] = [];
  const seen = new Set<string>();

  for (const block of extractOfficerBlocks(xml)) {
    const name = readOfficerName(block);
    if (!name) continue; // skip vacant / blank-name positions

    const key = name.toLowerCase();
    if (seen.has(key)) continue; // de-duplicate by name
    seen.add(key);

    const officer: Form990Officer = {
      name,
      title: firstLeafText(block, TITLE_TAGS),
    };
    const compensation = firstLeafNumber(block, COMP_TAGS);
    if (compensation !== undefined) officer.compensation = compensation;
    const avgHoursPerWeek = firstLeafNumber(block, AVG_HOURS_TAGS);
    if (avgHoursPerWeek !== undefined) officer.avgHoursPerWeek = avgHoursPerWeek;

    officers.push(officer);
  }

  return officers;
}

/**
 * Extract the filing's tax year from the return header. Prefers an explicit
 * <TaxYr>, then the year of <TaxPeriodEndDt>. Returns null when neither is a
 * plausible four-digit year, so callers can store tax_year as nullable.
 */
export function extractReturnTaxYear(xml: string): number | null {
  if (typeof xml !== 'string' || !xml) return null;

  const explicit = firstLeafText(xml, TAX_YEAR_TAGS);
  const explicitYear = Number(explicit);
  if (Number.isInteger(explicitYear) && explicitYear >= 1900 && explicitYear <= 2200) {
    return explicitYear;
  }

  const periodEnd = firstLeafText(xml, TAX_PERIOD_END_TAGS);
  const m = periodEnd.match(/^(\d{4})-\d{2}-\d{2}/);
  if (m) {
    const year = Number(m[1]);
    if (Number.isInteger(year) && year >= 1900 && year <= 2200) return year;
  }
  return null;
}
