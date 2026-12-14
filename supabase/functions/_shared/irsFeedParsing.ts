/**
 * irsFeedParsing.ts - pure-function parsers for the IRS and regulatory vetting
 * feeds we ingest into the Verified Nonprofit Graph.
 *
 * Sources:
 *   - BMF (EO Business Master File):
 *     https://www.irs.gov/pub/irs-soi/eo1.csv ... eo4.csv (4 regional files)
 *   - Pub 78 (cumulative list of orgs eligible for tax-deductible donations):
 *     https://apps.irs.gov/pub/epostcard/data-download-pub78.zip
 *   - Auto-Revocation List:
 *     https://apps.irs.gov/pub/epostcard/data-download-revocation.zip
 *   - CA AG Registry AB 488 good-standing feed + US Treasury OFAC SDN
 *     (re-exported from `./vettingFeedParsing.ts`)
 *
 * No DB access here. Each parser takes a header-less or header-having string
 * and yields strongly-typed row objects ready for further processing.
 */

import { parse as parseCsv } from 'jsr:@std/csv@1.0.3/parse';

// ─── Common helpers ──────────────────────────────────────────────────────

/** Strip non-digits; return empty string if not exactly 9 digits. */
export function normalizeEin(raw: string | null | undefined): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  return digits.length === 9 ? digits : '';
}

/** Parse an IRS YYYYMM string into an ISO date (first of month). */
function parseYyyymmToDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = raw.match(/^(\d{4})(\d{2})$/);
  if (!m) return null;
  const yyyy = Number(m[1]);
  const mm = Number(m[2]);
  if (yyyy < 1900 || yyyy > 2100 || mm < 1 || mm > 12) return null;
  return `${m[1]}-${m[2]}-01`;
}

const MONTH_TO_MM: Record<string, string> = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  SEP: '09',
  OCT: '10',
  NOV: '11',
  DEC: '12',
};

/**
 * Parse an auto-revocation date into an ISO date. The IRS data dictionary
 * documents MM/DD/YYYY; downloads have also been seen with DD-MON-YYYY
 * (e.g. 15-NOV-2017). Both are accepted; anything else is null.
 */
function parseAutoRevDate(raw: string | null | undefined): string | null {
  const t = (raw ?? '').trim();
  if (!t) return null;
  const mdy = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) return `${mdy[3]}-${mdy[1].padStart(2, '0')}-${mdy[2].padStart(2, '0')}`;
  const dmy = t.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (!dmy) return null;
  const mm = MONTH_TO_MM[dmy[2].toUpperCase()];
  if (!mm) return null;
  return `${dmy[3]}-${mm}-${dmy[1].padStart(2, '0')}`;
}

function trim(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim() : '';
}

function trimOrNull(raw: unknown): string | null {
  const t = trim(raw);
  return t.length === 0 ? null : t;
}

/**
 * Drop leading empty/whitespace-only lines. The auto-revocation download
 * ships two leading blank lines before the first data row; without removing
 * them, @std/csv's `fieldsPerRecord: 0` infers its per-record field count from
 * the 0-field blank record and then throws on the first real 12-field row.
 * Inner/trailing blank lines are harmless (0-field records are skipped by the
 * parser) once the count has locked onto a real row.
 */
function dropLeadingBlankLines(text: string): string {
  return text.replace(/^(?:[^\S\r\n]*\r?\n)+/, '');
}

// ─── BMF ─────────────────────────────────────────────────────────────────

/**
 * Column order in the IRS EO BMF extract (eo1..eo4.csv). Documented at
 * https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf
 *
 * The IRS occasionally adds columns; we map only the ones we use, and
 * preserve the entire raw row in `payload` so future columns are not lost.
 */
const BMF_COL = {
  EIN: 'EIN',
  NAME: 'NAME',
  ICO: 'ICO',
  STREET: 'STREET',
  CITY: 'CITY',
  STATE: 'STATE',
  ZIP: 'ZIP',
  GROUP: 'GROUP',
  SUBSECTION: 'SUBSECTION',
  AFFILIATION: 'AFFILIATION',
  CLASSIFICATION: 'CLASSIFICATION',
  RULING: 'RULING',
  DEDUCTIBILITY: 'DEDUCTIBILITY',
  FOUNDATION: 'FOUNDATION',
  ACTIVITY: 'ACTIVITY',
  ORGANIZATION: 'ORGANIZATION',
  STATUS: 'STATUS',
  TAX_PERIOD: 'TAX_PERIOD',
  ASSET_CD: 'ASSET_CD',
  INCOME_CD: 'INCOME_CD',
  FILING_REQ_CD: 'FILING_REQ_CD',
  NTEE_CD: 'NTEE_CD',
} as const;

export interface BmfRow {
  ein: string;
  ein_norm: string;
  legal_name: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  ntee_code: string | null;
  classification: string | null;
  ruling_date: string | null;
  deductibility: string | null;
  status: string | null;
  affiliation: string | null;
  organization_type: string | null;
  filing_req: string | null;
  /** Raw row JSON for forward-compatibility with IRS schema additions. */
  payload: Record<string, string>;
}

export function parseBmfCsv(csvText: string): BmfRow[] {
  // The CSV has a header row; std/csv with `skipFirstRow: true` returns
  // each row as an object keyed by header.
  const rows = parseCsv(csvText, { skipFirstRow: true, strip: true }) as unknown as Record<
    string,
    string
  >[];
  const out: BmfRow[] = [];
  for (const r of rows) {
    const ein = trim(r[BMF_COL.EIN]);
    const ein_norm = normalizeEin(ein);
    if (!ein_norm) continue; // skip rows without a valid EIN
    out.push({
      ein,
      ein_norm,
      legal_name: trimOrNull(r[BMF_COL.NAME]),
      street: trimOrNull(r[BMF_COL.STREET]),
      city: trimOrNull(r[BMF_COL.CITY]),
      state: trimOrNull(r[BMF_COL.STATE]),
      zip: trimOrNull(r[BMF_COL.ZIP]),
      ntee_code: trimOrNull(r[BMF_COL.NTEE_CD]),
      classification: trimOrNull(r[BMF_COL.CLASSIFICATION]),
      ruling_date: parseYyyymmToDate(r[BMF_COL.RULING]),
      deductibility: trimOrNull(r[BMF_COL.DEDUCTIBILITY]),
      status: trimOrNull(r[BMF_COL.STATUS]),
      affiliation: trimOrNull(r[BMF_COL.AFFILIATION]),
      organization_type: trimOrNull(r[BMF_COL.ORGANIZATION]),
      filing_req: trimOrNull(r[BMF_COL.FILING_REQ_CD]),
      payload: { ...r },
    });
  }
  return out;
}

/**
 * IRS BMF status code 01 means "Unconditional Exemption - currently exempt".
 * All other codes indicate revoked, terminated, pending, or denied status.
 * Used by canonicalization to decide good-standing claims.
 */
export function bmfIsActive(status: string | null): boolean {
  return status === '01';
}

/**
 * BMF deductibility code 1 = contributions are tax-deductible. Codes 2/4 are
 * either non-deductible or with restrictions. Pub 78 is the authoritative
 * source for deductibility; BMF is a fallback signal.
 */
export function bmfIsDeductible(code: string | null): boolean {
  return code === '1';
}

/**
 * BMF subsection code 03 = section 501(c)(3) public charities and private
 * foundations. Other codes (04 = social welfare, 06 = business league, etc.)
 * are also 501(c) orgs but not (c)(3).
 */
export function bmfIs501c3(subsection: string | null): boolean {
  return subsection === '03';
}

// ─── Pub 78 ──────────────────────────────────────────────────────────────

/**
 * Pub 78 download is pipe-delimited, not comma-delimited. No header row.
 * Columns: EIN | Legal Name | City | State | Country | Deductibility Code
 *
 * Deductibility codes (single character):
 *   PC = Public Charity
 *   PF = Private Foundation
 *   POF = Private Operating Foundation
 *   SO = Supporting Organization
 *   ... presence in the file at all = tax-deductible (with type detail)
 */
export interface Pub78Row {
  ein: string;
  ein_norm: string;
  legal_name: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  deductibility: string | null;
  payload: Record<string, string>;
}

const PUB78_COLUMNS = ['ein', 'legal_name', 'city', 'state', 'country', 'deductibility'] as const;

export function parsePub78Csv(csvText: string): Pub78Row[] {
  const rows = parseCsv(csvText, {
    columns: PUB78_COLUMNS as unknown as string[],
    skipFirstRow: false,
    fieldsPerRecord: 0,
    separator: '|',
    strip: true,
  }) as unknown as Record<string, string>[];
  const out: Pub78Row[] = [];
  for (const r of rows) {
    const ein = trim(r.ein);
    const ein_norm = normalizeEin(ein);
    if (!ein_norm) continue;
    out.push({
      ein,
      ein_norm,
      legal_name: trimOrNull(r.legal_name),
      city: trimOrNull(r.city),
      state: trimOrNull(r.state),
      country: trimOrNull(r.country),
      deductibility: trimOrNull(r.deductibility),
      payload: { ...r },
    });
  }
  return out;
}

// ─── Auto-Revocation List ────────────────────────────────────────────────

/**
 * Auto-Rev download is pipe-delimited with NO header row (CRLF, leading blank
 * lines). Columns are positional, per the IRS data dictionary
 * (https://www.irs.gov/pub/irs-tege/auto-revocation-data-dictionary.pdf):
 *   0 TIN | 1 Organization Name | 2 Sort Name | 3 Address | 4 City |
 *   5 State | 6 Zip Code | 7 Country | 8 Sub Section Code |
 *   9 Revocation Date | 10 Revocation Posting Date |
 *   11 Exemption Reinstatement Date
 *
 * Column 10 is the date the org was POSTED to the list, present on every row.
 * Only column 11 says an org was reinstated, so `exemption_reinstated` is a
 * non-empty column 11. Reading column 10 as reinstatement would mark every
 * revoked org as reinstated. Rows are read by index, so a trailing pipe (a
 * 13th empty field) changes nothing. Rows whose column 0 is not a 9-digit EIN
 * are dropped by normalizeEin.
 *
 * `lazyQuotes: true` is required because the file is not CSV-quoted: street
 * addresses carry bare double-quotes (e.g. `533 "C" STREET`) that the strict
 * parser would reject. The leading blank lines are stripped (see
 * dropLeadingBlankLines) so `fieldsPerRecord: 0` infers the width from the
 * first real row rather than from a blank record.
 */
export interface AutoRevRow {
  ein: string;
  ein_norm: string;
  legal_name: string | null;
  revocation_date: string | null;
  revocation_posting_date: string | null;
  reinstatement_date: string | null;
  exemption_reinstated: boolean;
  payload: Record<string, string>;
}

const AUTO_REV_COLUMNS = [
  'ein',
  'legal_name',
  'sort_name',
  'street',
  'city',
  'state',
  'zip',
  'country',
  'subsection_code',
  'revocation_date',
  'revocation_posting_date',
  'reinstatement_date',
] as const;

export function parseAutoRevCsv(csvText: string): AutoRevRow[] {
  const records = parseCsv(dropLeadingBlankLines(csvText), {
    skipFirstRow: false,
    fieldsPerRecord: 0,
    lazyQuotes: true,
    separator: '|',
    strip: true,
  }) as string[][];
  const out: AutoRevRow[] = [];
  for (const fields of records) {
    const payload: Record<string, string> = {};
    AUTO_REV_COLUMNS.forEach((name, i) => {
      payload[name] = fields[i] ?? '';
    });
    const ein = trim(payload.ein);
    const ein_norm = normalizeEin(ein);
    if (!ein_norm) continue;
    const reinstatementRaw = trim(payload.reinstatement_date);
    out.push({
      ein,
      ein_norm,
      legal_name: trimOrNull(payload.legal_name),
      revocation_date: parseAutoRevDate(payload.revocation_date),
      revocation_posting_date: parseAutoRevDate(payload.revocation_posting_date),
      reinstatement_date: parseAutoRevDate(reinstatementRaw),
      exemption_reinstated: reinstatementRaw.length > 0,
      payload,
    });
  }
  return out;
}

export {
  caAb488IsGoodStanding,
  classifyCaAb488Status,
  extractEinFromOfacRemarks,
  matchOfacSdn,
  normalizeEntityName,
  parseCaAb488Csv,
  parseOfacSdnCsv,
  type CaAb488Row,
  type CaAb488StandingStatus,
  type OfacSdnRow,
} from './vettingFeedParsing.ts';
