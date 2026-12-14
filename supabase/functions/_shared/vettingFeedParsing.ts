/**
 * vettingFeedParsing.ts - pure-function parsers for non-IRS authoritative
 * charity vetting feeds ingested into the Verified Nonprofit Graph:
 *
 *   - California AG Registry of Charitable Trusts (AB 488 good-standing feed)
 *   - US Treasury OFAC SDN (Specially Designated Nationals charity screening)
 *
 * No DB access here. Re-exported from `irsFeedParsing.ts`.
 * Zero `any`, zero em dashes.
 */

import { parse as parseCsv } from 'jsr:@std/csv@1.0.3/parse';
import { normalizeEin } from './irsFeedParsing.ts';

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

function trim(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim() : '';
}

function trimOrNull(raw: unknown): string | null {
  const value = trim(raw);
  return value.length === 0 ? null : value;
}

function dropLeadingBlankLines(text: string): string {
  return text.replace(/^(?:[^\S\r\n]*\r?\n)+/, '');
}

/**
 * Parse YYYY-MM-DD, MM/DD/YYYY, or DD-MON-YYYY into an ISO date (YYYY-MM-DD).
 */
function parseFlexibleDate(raw: string | null | undefined): string | null {
  const value = (raw ?? '').trim();
  if (!value) return null;
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const mdy = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) return `${mdy[3]}-${mdy[1].padStart(2, '0')}-${mdy[2].padStart(2, '0')}`;
  const dmy = value.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (!dmy) return null;
  const mm = MONTH_TO_MM[dmy[2].toUpperCase()];
  if (!mm) return null;
  return `${dmy[3]}-${mm}-${dmy[1].padStart(2, '0')}`;
}

function normalizeHeaderKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function firstMatchingField(
  normalizedRow: Record<string, string>,
  aliases: readonly string[],
): string {
  for (const alias of aliases) {
    const val = normalizedRow[alias];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return '';
}

// ---------------------------------------------------------------------------
// California AG Registry of Charitable Trusts (AB 488)
// ---------------------------------------------------------------------------

export type CaAb488StandingStatus =
  'current' | 'delinquent' | 'suspended' | 'revoked' | 'not_registered' | 'other';

export interface CaAb488Row {
  ein: string;
  ein_norm: string;
  rct_number: string | null;
  legal_name: string | null;
  registry_status_raw: string | null;
  standing_status: CaAb488StandingStatus;
  in_good_standing: boolean;
  status_date: string | null;
  city: string | null;
  state: string | null;
  payload: Record<string, string>;
}

/**
 * Classify a California AG Registry status string into a canonical standing
 * bucket. Fails closed: unknown, delinquent, suspended, revoked, or
 * unregistered statuses never map to 'current'.
 */
export function classifyCaAb488Status(raw: string | null | undefined): CaAb488StandingStatus {
  const normalized = (raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return 'other';
  if (normalized.includes('delinquent')) return 'delinquent';
  if (normalized.includes('revoked')) return 'revoked';
  if (
    normalized.includes('suspend') ||
    normalized.includes('may not operate') ||
    normalized.includes('cease')
  ) {
    return 'suspended';
  }
  if (normalized.includes('not registered') || normalized.includes('unregistered')) {
    return 'not_registered';
  }
  if (
    normalized === 'current' ||
    normalized === 'current - awaiting reporting' ||
    normalized === 'current awaiting reporting' ||
    normalized === 'good standing' ||
    normalized === 'in good standing' ||
    normalized === 'exempt'
  ) {
    return 'current';
  }
  return 'other';
}

/**
 * Under California AB 488 (Gov. Code section 12599.9), only charities in
 * good standing with the California AG Registry of Charitable Trusts may
 * receive facilitated disbursements. Fails closed on all non-current values.
 */
export function caAb488IsGoodStanding(status: string | null | undefined): boolean {
  return classifyCaAb488Status(status) === 'current';
}

export function parseCaAb488Csv(csvText: string): CaAb488Row[] {
  const cleaned = dropLeadingBlankLines(csvText).trim();
  if (!cleaned) return [];

  const rows = parseCsv(cleaned, { skipFirstRow: true, strip: true }) as unknown as Record<
    string,
    string
  >[];
  const out: CaAb488Row[] = [];

  for (const rawRow of rows) {
    const normalizedRow: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawRow)) {
      normalizedRow[normalizeHeaderKey(k)] = typeof v === 'string' ? v.trim() : '';
    }

    const ein = firstMatchingField(normalizedRow, ['fein', 'ein', 'federal_ein', 'tax_id']);
    const ein_norm = normalizeEin(ein);
    if (!ein_norm) continue;

    const registryStatusRaw = trimOrNull(
      firstMatchingField(normalizedRow, [
        'registry_status',
        'status',
        'standing_status',
        'charity_status',
      ]),
    );
    const standingStatus = classifyCaAb488Status(registryStatusRaw);
    const statusDateRaw = firstMatchingField(normalizedRow, [
      'status_date',
      'effective_date',
      'as_of_date',
      'last_updated',
    ]);

    out.push({
      ein,
      ein_norm,
      rct_number: trimOrNull(
        firstMatchingField(normalizedRow, [
          'rct_number',
          'ct_number',
          'registration_number',
          'registry_number',
        ]),
      ),
      legal_name: trimOrNull(
        firstMatchingField(normalizedRow, [
          'organization_name',
          'legal_name',
          'charity_name',
          'name',
        ]),
      ),
      registry_status_raw: registryStatusRaw,
      standing_status: standingStatus,
      in_good_standing: standingStatus === 'current',
      status_date: parseFlexibleDate(statusDateRaw),
      city: trimOrNull(firstMatchingField(normalizedRow, ['city'])),
      state: trimOrNull(firstMatchingField(normalizedRow, ['state'])) ?? 'CA',
      payload: { ...rawRow },
    });
  }

  return out;
}

// ---------------------------------------------------------------------------
// US Treasury OFAC SDN (Specially Designated Nationals)
// ---------------------------------------------------------------------------

export interface OfacSdnRow {
  ent_num: string;
  sdn_name: string;
  normalized_name: string;
  sdn_type: string | null;
  program: string | null;
  ein_norm: string | null;
  remarks: string | null;
  is_entity: boolean;
  payload: Record<string, string>;
}

const OFAC_SDN_COLUMNS = [
  'ent_num',
  'sdn_name',
  'sdn_type',
  'program',
  'title',
  'call_sign',
  'vess_type',
  'tonnage',
  'grt',
  'vess_flag',
  'vess_owner',
  'remarks',
] as const;

const OFAC_NULL_SENTINEL = '-0-';

function cleanOfacField(raw: string | undefined): string | null {
  const value = trim(raw);
  if (!value || value === OFAC_NULL_SENTINEL) return null;
  return value;
}

/** Normalize an organization name for deterministic OFAC screening matches. */
export function normalizeEntityName(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

/** Extract a 9-digit US EIN/FEIN from an OFAC Remarks field if present. */
export function extractEinFromOfacRemarks(remarks: string | null | undefined): string | null {
  if (!remarks) return null;
  const match = remarks.match(
    /(?:US\s*FEIN|FEIN|EIN|TAX\s*ID(?:\s*NO\.?)?)[:#\s-]*(\d{2}-?\d{7})\b/i,
  );
  if (!match) return null;
  const einNorm = normalizeEin(match[1]);
  return einNorm || null;
}

function isHeaderRow(firstFields: readonly string[]): boolean {
  const first = (firstFields[0] ?? '').trim().toLowerCase();
  return first === 'ent_num' || first === 'entnum' || first === 'entity_number';
}

export function parseOfacSdnCsv(csvText: string): OfacSdnRow[] {
  const cleaned = dropLeadingBlankLines(csvText).split('\u001a').join('').trim();
  if (!cleaned) return [];

  const records = parseCsv(cleaned, {
    skipFirstRow: false,
    fieldsPerRecord: -1,
    lazyQuotes: true,
    strip: true,
  }) as string[][];

  if (records.length === 0) return [];
  const startIndex = isHeaderRow(records[0]) ? 1 : 0;
  const out: OfacSdnRow[] = [];

  for (let idx = startIndex; idx < records.length; idx++) {
    const fields = records[idx];
    const entNum = trim(fields[0]);
    const sdnName = cleanOfacField(fields[1]);
    if (!entNum || !sdnName) continue;

    const payload: Record<string, string> = {};
    OFAC_SDN_COLUMNS.forEach((col, i) => {
      payload[col] = trim(fields[i] ?? '');
    });

    const sdnType = cleanOfacField(fields[2]);
    const program = cleanOfacField(fields[3]);
    const remarks = cleanOfacField(fields[11]);
    const isEntity = sdnType === null || sdnType.toLowerCase() === 'entity';
    const einFromCol = fields.length > 12 ? normalizeEin(fields[12]) : '';
    const einNorm = (einFromCol || extractEinFromOfacRemarks(remarks)) ?? null;

    out.push({
      ent_num: entNum,
      sdn_name: sdnName,
      normalized_name: normalizeEntityName(sdnName),
      sdn_type: sdnType,
      program,
      ein_norm: einNorm,
      remarks,
      is_entity: isEntity,
      payload,
    });
  }

  return out;
}

/**
 * Screen a nonprofit against parsed OFAC SDN rows by exact EIN first, then
 * exact normalized entity name (excluding non-entity rows like individuals).
 */
export function matchOfacSdn(
  rows: readonly OfacSdnRow[],
  query: { ein?: string | null; legalName?: string | null },
): OfacSdnRow | null {
  const einNorm = normalizeEin(query.ein);
  if (einNorm) {
    const byEin = rows.find((r) => r.ein_norm === einNorm);
    if (byEin) return byEin;
  }
  const normName = normalizeEntityName(query.legalName);
  if (normName) {
    const byName = rows.find((r) => r.is_entity && r.normalized_name === normName);
    if (byName) return byName;
  }
  return null;
}
