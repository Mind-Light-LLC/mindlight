/**
 * Deterministic CSV inference for GenesisSheet Store mode.
 *
 * Parses an uploaded `.csv` (RFC 4180 quoting, CRLF or LF, optional BOM),
 * derives a stable snake_case key per header, infers one closed column type per
 * column (`currency | number | date | status | text`), and sanitizes every cell
 * so a spreadsheet formula can never ride along into the record. The same input
 * always yields the same output: no locale, clock, or randomness is read.
 */

import type { StoreCellValue, StoreColumnType, StoreRowData, StoreSchemaColumn } from './types';

export const CSV_STORE_MAX_ROWS = 5000;
export const CSV_STORE_MAX_COLUMNS = 60;
export const CSV_STORE_MAX_CELL_LENGTH = 2000;
const STATUS_MAX_DISTINCT = 8;

const CURRENCY_HEADER_RE =
  /(amount|cost|price|budget|revenue|gift|grant|award|pledge|donation|salary|fee|total|usd|dollar|\$)/i;
const NUMBER_RE = /^-?\d+(\.\d+)?$/;
const GROUPED_NUMBER_RE = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/;
const CURRENCY_RE = /^\(?-?\$\s?-?\d{1,3}(,?\d{3})*(\.\d{1,2})?\)?$/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ][\d:.]+Z?)?$/;
const US_DATE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/;
// eslint-disable-next-line no-control-regex -- strip ASCII control bytes from uploaded CSV cells
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export interface CsvStoreInference {
  columns: StoreSchemaColumn[];
  rows: StoreRowData[];
  skippedRowCount: number;
  truncated: boolean;
}

/** Split CSV text into rows of raw cells. Quoted fields may hold commas, quotes, and newlines. */
export function parseCsv(text: string): string[][] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  // Drop only truly empty lines; delimiter-only rows (`,,,`) are kept so the
  // caller can count them as skipped.
  return rows.filter((r) => r.length > 1 || r[0].trim().length > 0);
}

/** Trim, strip control characters, neutralize formula prefixes, and cap length. */
export function sanitizeCell(raw: string): string {
  let value = raw.replace(CONTROL_CHARS_RE, '').trim();
  const looksNumeric = NUMBER_RE.test(value) || CURRENCY_RE.test(value);
  while (!looksNumeric && value.length > 0 && /^[=+\-@\t]/.test(value)) {
    value = value.slice(1).trimStart();
  }
  return value.slice(0, CSV_STORE_MAX_CELL_LENGTH);
}

/** Stable snake_case key for a header; duplicates get a numeric suffix. */
export function toColumnKeys(headers: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((header, index) => {
    const base =
      header
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48) || `column_${index + 1}`;
    const keyed = /^[0-9]/.test(base) ? `c_${base}` : base;
    const count = seen.get(keyed) ?? 0;
    seen.set(keyed, count + 1);
    return count === 0 ? keyed : `${keyed}_${count + 1}`;
  });
}

function parseNumeric(value: string): number | null {
  const negative = /^\(.*\)$/.test(value) || value.includes('-');
  const digits = value.replace(/[()$,\s-]/g, '');
  if (!/^\d+(\.\d+)?$/.test(digits)) return null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? (negative ? -parsed : parsed) : null;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** ISO `YYYY-MM-DD` for a valid ISO or US `M/D/YYYY` date, else null. */
export function normalizeDate(value: string): string | null {
  let year: number;
  let month: number;
  let day: number;
  const iso = ISO_DATE_RE.exec(value);
  const us = iso ? null : US_DATE_RE.exec(value);
  if (iso) {
    [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (us) {
    const rawYear = Number(us[3]);
    [year, month, day] = [rawYear < 100 ? 2000 + rawYear : rawYear, Number(us[1]), Number(us[2])];
  } else {
    return null;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  const valid =
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day;
  return valid ? `${year}-${pad(month)}-${pad(day)}` : null;
}

function isPlainNumber(value: string): boolean {
  return NUMBER_RE.test(value) || GROUPED_NUMBER_RE.test(value);
}

/** Infer one closed column type from a header and its sanitized, non-empty values. */
export function inferColumnType(header: string, values: readonly string[]): StoreColumnType {
  const present = values.filter((v) => v.length > 0);
  if (present.length === 0) return 'text';
  if (present.every((v) => CURRENCY_RE.test(v))) return 'currency';
  if (present.every(isPlainNumber)) {
    return CURRENCY_HEADER_RE.test(header) ? 'currency' : 'number';
  }
  if (present.every((v) => normalizeDate(v) !== null)) return 'date';
  const distinct = new Set(present.map((v) => v.toLowerCase()));
  const shortValues = present.every((v) => v.length <= 32);
  if (
    shortValues &&
    present.length >= 3 &&
    distinct.size <= STATUS_MAX_DISTINCT &&
    distinct.size <= Math.ceil(present.length / 2)
  ) {
    return 'status';
  }
  return 'text';
}

/** Coerce one sanitized cell to the stored value for its column type. */
export function coerceCell(type: StoreColumnType, value: string): StoreCellValue {
  if (value.length === 0) return null;
  if (type === 'currency') {
    const parsed = parseNumeric(value);
    return parsed === null ? null : Math.round(parsed * 100) / 100;
  }
  if (type === 'number') return parseNumeric(value);
  if (type === 'date') return normalizeDate(value);
  return value;
}

function statusOptions(values: readonly string[]): string[] {
  const byLower = new Map<string, string>();
  for (const v of values) {
    if (v.length > 0 && !byLower.has(v.toLowerCase())) byLower.set(v.toLowerCase(), v);
  }
  return [...byLower.values()].sort((a, b) => a.localeCompare(b, 'en'));
}

/** Parse, infer, sanitize, and coerce a CSV upload into Store columns and rows. */
export function inferCsvStore(text: string, options: { maxRows?: number } = {}): CsvStoreInference {
  const maxRows = options.maxRows ?? CSV_STORE_MAX_ROWS;
  const [headerRow, ...body] = parseCsv(text);
  if (!headerRow) return { columns: [], rows: [], skippedRowCount: 0, truncated: false };

  const headers = headerRow.slice(0, CSV_STORE_MAX_COLUMNS).map((h) => sanitizeCell(h));
  const keys = toColumnKeys(headers);
  const truncated = body.length > maxRows;
  const kept = body.slice(0, maxRows);
  let skippedRowCount = 0;
  const cleanRows: string[][] = [];
  for (const raw of kept) {
    const cells = headers.map((_, i) => sanitizeCell(raw[i] ?? ''));
    if (cells.every((c) => c.length === 0)) {
      skippedRowCount += 1;
    } else {
      cleanRows.push(cells);
    }
  }

  const columns: StoreSchemaColumn[] = headers.map((label, i) => {
    const values = cleanRows.map((r) => r[i]);
    const type = inferColumnType(label, values);
    const column: StoreSchemaColumn = { key: keys[i], label: label || keys[i], type };
    return type === 'status' ? { ...column, options: statusOptions(values) } : column;
  });

  const rows = cleanRows.map((cells) => {
    const data: StoreRowData = {};
    columns.forEach((col, i) => {
      data[col.key] = coerceCell(col.type, cells[i]);
    });
    return data;
  });

  return { columns, rows, skippedRowCount, truncated };
}
