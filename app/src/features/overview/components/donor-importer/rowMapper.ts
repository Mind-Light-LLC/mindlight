/**
 * Turns the flat CSV rows into the two records the import actually writes: a
 * CONSTITUENT (upserted once per donor) and a GIFT per row.
 *
 * Pure. No network, no clock, no randomness, so the whole mapping is unit
 * testable and a re-import of the same file produces byte-identical payloads.
 * The current year (for two-digit years) arrives in the context.
 *
 * MATCHING. A donor is matched on email, case and whitespace insensitive, and
 * on ANY of their emails rather than only the primary one. Exports carry
 * several typed email columns (home, work, alternate) and the same human
 * appears under different ones across years, so matching the primary alone
 * splits one donor into two and every gift history built on top of it is wrong.
 * `matchEmails` is the full set for one row, in priority order. A name is never
 * a matching key: see contactResolver.ts.
 *
 * READINGS. `readings` keeps valueParsers.ts's answer per cell, so the plan can
 * name a cell that could not be filled instead of writing a zero or today.
 */

import { classifyGiftType, type NotImportedGiftType } from './giftTypes';
import { EMAIL_FIELD_KEYS, MAPPING_FIELDS } from './mappingFields';
import type { DonorImportMapping } from './types';
import {
  readDate,
  readMoney,
  type DateOrderEvidence,
  type DateReading,
  type MoneyReading,
} from './valueParsers';

export interface MappedContact {
  constituent_id: string | null;
  matchEmails: string[];
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  org_name: string | null;
  email: string | null;
  phone: string | null;
  address_line1: string | null;
  address_line2: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
  address_country: string | null;
  entity_type: string | null;
  tags: string[];
}

export interface MappedGift {
  amount: number;
  created_at: string | null;
  campaign: string | null;
  fund: string | null;
  appeal: string | null;
  gift_type: string | null;
  payment_method: string | null;
  check_number: string | null;
  deductible_amount: number | null;
  tribute_name: string | null;
  is_tribute: boolean;
  received_date: string | null;
  deposit_date: string | null;
  message: string | null;
  source_gift_id: string | null;
}

export type DateField = 'created_at' | 'received_date' | 'deposit_date';

/** What the reader made of every cell that can fail to read. */
export interface RowReadings {
  amount: MoneyReading;
  deductible_amount: MoneyReading;
  created_at: DateReading;
  received_date: DateReading;
  deposit_date: DateReading;
}

export interface MappedRow {
  /** The row's number as the spreadsheet shows it: the header is row 1. */
  rowNumber: number;
  contact: MappedContact;
  gift: MappedGift;
  readings: RowReadings;
  /** Set when the gift type says the row is not money received (giftTypes.ts). */
  notAGift: NotImportedGiftType | null;
}

export interface MapContext {
  rowNumber: number;
  currentYear: number;
  /** Per-column date order, decided from the whole column (detectDateOrder). */
  dateOrders: Partial<Record<DateField, DateOrderEvidence>>;
}

type CsvRow = Record<string, unknown>;

const GIFT_KEYS = new Set(MAPPING_FIELDS.filter((f) => f.side === 'gift').map((f) => f.key));

/** Month first, the US convention, when a column has no evidence either way. */
const US_ORDER: DateOrderEvidence = {
  order: 'mdy',
  certain: false,
  conflicting: false,
  slashed: false,
};

function cell(row: CsvRow, header: string | undefined): string | null {
  if (!header) return null;
  const raw = row[header];
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  return text.length > 0 ? text : null;
}

export function normalizeEmail(value: string | null): string {
  return (value || '').trim().toLowerCase();
}

/** Every email on the row, normalized, deduped, primary first. */
export function collectEmails(row: CsvRow, mapping: DonorImportMapping): string[] {
  const seen = new Set<string>();
  const emails: string[] = [];
  for (const key of EMAIL_FIELD_KEYS) {
    const value = normalizeEmail(cell(row, mapping[key as keyof DonorImportMapping]));
    if (value && value.includes('@') && !seen.has(value)) {
      seen.add(value);
      emails.push(value);
    }
  }
  return emails;
}

function buildFullName(first: string | null, last: string | null, mapped: string | null) {
  if (mapped) return mapped;
  const joined = [first, last].filter(Boolean).join(' ').trim();
  return joined.length > 0 ? joined : null;
}

/** True when the row carries no value in any column. */
export function isBlankRow(row: CsvRow): boolean {
  return Object.values(row).every(
    (value) => value === null || value === undefined || String(value).trim() === '',
  );
}

/**
 * Gives every parsed record every header, and drops the blank records a file's
 * final newline leaves behind. A blank line in the middle keeps its place, so row
 * numbers still match the spreadsheet. Needed because the parser runs with blank
 * lines kept, and a blank line parses to a record holding only the first header.
 */
export function padRowsToHeaders(rows: readonly unknown[], headers: readonly string[]): CsvRow[] {
  const padded = rows.map((row) => {
    const source = (row && typeof row === 'object' ? row : {}) as CsvRow;
    return Object.fromEntries(headers.map((header) => [header, source[header] ?? ''])) as CsvRow;
  });
  let end = padded.length;
  while (end > 0 && isBlankRow(padded[end - 1])) end -= 1;
  return padded.slice(0, end);
}

export function mapRow(row: CsvRow, mapping: DonorImportMapping, context: MapContext): MappedRow {
  const get = (key: string) => cell(row, mapping[key as keyof DonorImportMapping]);
  const date = (field: DateField) =>
    readDate(get(field), context.dateOrders[field] ?? US_ORDER, context.currentYear);

  const first = get('first_name');
  const last = get('last_name');
  const emails = collectEmails(row, mapping);
  const tags = (get('tags') || '')
    .split(/[;,|]/)
    .map((t) => t.trim())
    .filter(Boolean);
  const tribute = get('tribute_name');

  const readings: RowReadings = {
    amount: readMoney(get('amount')),
    deductible_amount: readMoney(get('deductible_amount')),
    created_at: date('created_at'),
    received_date: date('received_date'),
    deposit_date: date('deposit_date'),
  };
  const money = (reading: MoneyReading) => (reading.kind === 'ok' ? reading.value : null);
  const day = (reading: DateReading) => (reading.kind === 'ok' ? reading.value : null);

  return {
    rowNumber: context.rowNumber,
    contact: {
      constituent_id: get('constituent_id'),
      matchEmails: emails,
      first_name: first,
      last_name: last,
      full_name: buildFullName(first, last, get('donor_name')),
      org_name: get('org_name'),
      email: emails[0] ?? null,
      phone: get('phone'),
      address_line1: get('address_line1'),
      address_line2: get('address_line2'),
      address_city: get('address_city'),
      address_state: get('address_state'),
      address_zip: get('address_zip'),
      address_country: get('address_country'),
      entity_type: get('entity_type'),
      tags,
    },
    gift: {
      amount: money(readings.amount) ?? 0,
      created_at: day(readings.created_at),
      campaign: get('campaign'),
      fund: get('fund'),
      appeal: get('appeal'),
      gift_type: get('gift_type'),
      payment_method: get('payment_method'),
      check_number: get('check_number'),
      deductible_amount: money(readings.deductible_amount),
      tribute_name: tribute,
      is_tribute: Boolean(tribute),
      received_date: day(readings.received_date),
      deposit_date: day(readings.deposit_date),
      message: get('message'),
      source_gift_id: get('source_gift_id'),
    },
    readings,
    notAGift: classifyGiftType(get('gift_type')),
  };
}

/** True when the mapping binds at least one column that is not a gift column. */
export function mappingCarriesContactDetail(mapping: DonorImportMapping): boolean {
  return Object.entries(mapping).some(([key, header]) => Boolean(header) && !GIFT_KEYS.has(key));
}
