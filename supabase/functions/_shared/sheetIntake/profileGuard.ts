/**
 * The server's check that a sheet profile carries no cell values (Edge / Deno).
 *
 * D10: the model sees headers and statistics, never rows. The browser computes
 * the profile (src/features/sheet-intake/sheetProfile.ts, landing in its own
 * cell), and this guard is
 * what makes that a property of the server rather than a promise of the client:
 *
 *   - every key is on an allowlist; a profile carrying any other key (a
 *     "samples" array, an "examples" field) is refused, not trimmed;
 *   - the only free text is a header, bounded in length;
 *   - every other leaf is a number or a member of a closed vocabulary;
 *   - the result is rebuilt field by field, so nothing unlisted can ride along.
 *
 * A profile that fails any check returns null and the caller answers 400. Pure.
 * No `any`. No em dashes.
 */

import { COLUMN_TYPES, type ColumnType } from './fields.ts';

export const MAX_HEADER_LENGTH = 120;
export const MAX_COLUMNS = 200;
const MAX_ROWS = 5_000_000;

export const DATE_FORMATS = [
  'iso_date',
  'iso_datetime',
  'month_day_year',
  'day_month_year',
  'slashed_ambiguous',
  'two_digit_year',
  'named_month',
  'excel_serial',
] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

export interface ColumnStats {
  index: number;
  header: string;
  inferredType: ColumnType;
  rowCount: number;
  blankCount: number;
  distinctCount: number;
  dateFormats: DateFormat[];
  numeric: { min: number; max: number } | null;
  length: { min: number; max: number } | null;
  patterns: { email: number; phone: number; currency: number; id: number };
}

export interface SheetProfile {
  version: 1;
  fileKind: 'csv' | 'xlsx';
  rowCount: number;
  blankRowCount: number;
  columns: ColumnStats[];
}

const PROFILE_KEYS = ['version', 'fileKind', 'rowCount', 'blankRowCount', 'columns'];
const COLUMN_KEYS = [
  'index',
  'header',
  'inferredType',
  'rowCount',
  'blankCount',
  'distinctCount',
  'dateFormats',
  'numeric',
  'length',
  'patterns',
];
const PATTERN_KEYS = ['email', 'phone', 'currency', 'id'];
const RANGE_KEYS = ['min', 'max'];

type Obj = Record<string, unknown>;

function exactObject(value: unknown, keys: readonly string[]): Obj | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const obj = value as Obj;
  if (Object.keys(obj).some((key) => !keys.includes(key))) return null;
  if (keys.some((key) => !(key in obj))) return null;
  return obj;
}

function count(value: unknown, max = MAX_ROWS): number | null {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max
    ? (value as number)
    : null;
}

type Range = { min: number; max: number };

/** null is a valid "no range"; undefined means the value was malformed. */
function range(value: unknown, integers: boolean): Range | null | undefined {
  if (value === null) return null;
  const obj = exactObject(value, RANGE_KEYS);
  if (!obj) return undefined;
  const ok = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && (!integers || Number.isInteger(v));
  if (!ok(obj.min) || !ok(obj.max) || (obj.min as number) > (obj.max as number)) return undefined;
  return { min: obj.min as number, max: obj.max as number };
}

function parseColumn(value: unknown, rowCount: number, position: number): ColumnStats | null {
  const obj = exactObject(value, COLUMN_KEYS);
  if (!obj) return null;
  const header = typeof obj.header === 'string' ? obj.header.trim() : '';
  if (header.length === 0 || header.length > MAX_HEADER_LENGTH) return null;
  if (!(COLUMN_TYPES as readonly unknown[]).includes(obj.inferredType)) return null;
  if (obj.index !== position || obj.rowCount !== rowCount) return null;
  const blankCount = count(obj.blankCount, rowCount);
  const distinctCount = count(obj.distinctCount, rowCount);
  if (blankCount === null || distinctCount === null) return null;
  const formats = obj.dateFormats;
  if (!Array.isArray(formats) || formats.length > DATE_FORMATS.length) return null;
  if (!formats.every((d) => (DATE_FORMATS as readonly unknown[]).includes(d))) return null;
  const numeric = range(obj.numeric, false);
  const length = range(obj.length, true);
  if (numeric === undefined || length === undefined) return null;
  const patterns = exactObject(obj.patterns, PATTERN_KEYS);
  if (!patterns) return null;
  const tallies = PATTERN_KEYS.map((key) => count(patterns[key], rowCount));
  if (tallies.some((t) => t === null)) return null;
  const [email, phone, currency, id] = tallies as number[];
  return {
    index: position,
    header,
    inferredType: obj.inferredType as ColumnType,
    rowCount,
    blankCount,
    distinctCount,
    dateFormats: [...new Set(formats as DateFormat[])],
    numeric,
    length,
    patterns: { email, phone, currency, id },
  };
}

/** The validated, rebuilt profile, or null when anything in it is not a statistic. */
export function parseSheetProfile(raw: unknown): SheetProfile | null {
  const obj = exactObject(raw, PROFILE_KEYS);
  if (!obj || obj.version !== 1) return null;
  if (obj.fileKind !== 'csv' && obj.fileKind !== 'xlsx') return null;
  const rowCount = count(obj.rowCount);
  const blankRowCount = count(obj.blankRowCount);
  if (rowCount === null || blankRowCount === null) return null;
  if (!Array.isArray(obj.columns) || obj.columns.length === 0) return null;
  if (obj.columns.length > MAX_COLUMNS) return null;
  const columns: ColumnStats[] = [];
  for (let i = 0; i < obj.columns.length; i += 1) {
    const column = parseColumn(obj.columns[i], rowCount, i);
    if (!column) return null;
    columns.push(column);
  }
  return { version: 1, fileKind: obj.fileKind, rowCount, blankRowCount, columns };
}

/** A stable sha256 of the validated profile: the provenance key of a proposal. */
export async function profileHash(profile: SheetProfile): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(profile));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
