/**
 * The single construction of what an import will write.
 *
 * This used to live inline in `DonorImporter.handleImport`, which meant the
 * only way to find out what a file would do to the workspace was to let it do
 * it. `previewImport` existed and was unit tested, but nothing rendered it, so
 * every donor import this product has ever run was a blind write.
 *
 * Pulling it out is what makes a review step honest. The preview and the write
 * now call the SAME function, so the numbers an org approves are computed from
 * the same payloads that get sent, not from a parallel estimate that can drift
 * away from the writer. A preview derived separately is worse than none: it
 * reads as a guarantee and is not one.
 *
 * Every data row ends in exactly one of two places: a payload, or the
 * not-imported list with its reasons. Nothing is filled in to make a row
 * writable (CSV import spec, decisions D5 and D6, 2026-09-27): a gift with no
 * date is not dated today, a refund is not turned positive, a pledge is not
 * counted as money received, a row with no donor is not called "Anonymous".
 * Optional cells that could not be filled are listed per column as gaps.
 *
 * Row numbers are the spreadsheet's (header = row 1); blank rows keep their place.
 *
 * Pure. No network, no clock, no randomness.
 */

import { assignImportKeys } from './importKey';
import { resolveContacts, type ResolvedContact } from './contactResolver';
import { MAPPING_FIELDS } from './mappingFields';
import { isBlankRow, mapRow, type DateField, type MappedRow } from './rowMapper';
import type { DonorImportMapping } from './types';
import { detectDateOrder, type DateOrderEvidence } from './valueParsers';

export type CsvRow = Record<string, unknown>;

/**
 * One donation as `finance-orchestrator` receives it. The contact fields ride
 * along on the gift because the orchestrator upserts the constituent from the
 * same payload; that shape is the pipeline's, not ours.
 */
export interface DonationPayload {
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
  external_id: string;
  donor_name: string;
  donor_email: string | null;
  alternate_emails: string[];
  first_name: string | null;
  last_name: string | null;
  org_name: string | null;
  entity_type: string | null;
  phone: string | null;
  address_line1: string | null;
  address_line2: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
  address_country: string | null;
  constituent_id: string | null;
  /** Every constituent ID this donor was entered under (D2). */
  constituent_ids: string[];
  tags: string[];
}

export type NotImportedReason =
  | 'totals_row'
  | 'no_donor'
  | 'no_amount'
  | 'unreadable_amount'
  | 'refund_or_adjustment'
  | 'zero_amount'
  | 'no_gift_date'
  | 'unreadable_gift_date'
  | 'pledge'
  | 'soft_credit'
  | 'in_kind'
  | 'other_income';

export interface NotImportedRow {
  rowNumber: number;
  reasons: NotImportedReason[];
  /** The amount when it could be read, so the money still balances. */
  amount: number | null;
}

/** A mapped column whose cell could not be filled on some imported rows. */
export interface ColumnGap {
  field: string;
  header: string;
  emptyRows: number[];
  unreadableRows: number[];
}

export interface ImportPlan {
  /** Every data row that is not blank, mapped, in file order. */
  allRows: MappedRow[];
  /** Rows with no value in any column, skipped and counted. */
  blankRowNumbers: number[];
  /** The rows that will be written, in file order. */
  writableRows: MappedRow[];
  /** Every other data row, with every reason it is not written. */
  notImported: NotImportedRow[];
  /** One record per human, joined across every ID and email the file carries. */
  donors: ResolvedContact[];
  /** What the orchestrator will be sent, index-aligned with `writableRows`. */
  payloads: DonationPayload[];
  gaps: ColumnGap[];
  dateOrders: Partial<Record<DateField, DateOrderEvidence>>;
}

export interface PlanOptions {
  currentYear: number;
}

const FIRST_DATA_ROW = 2;
const DATE_FIELDS: readonly DateField[] = ['created_at', 'received_date', 'deposit_date'];
const TOTALS_CELL = /^(grand\s+)?(sub)?totals?:?$/i;
const REQUIRED_FIELDS = new Set(['amount', 'created_at']);
const EMAIL_FIELDS = new Set(['donor_email', 'email_work', 'email_alternate']);
const READ_FIELDS: Partial<Record<string, keyof MappedRow['readings']>> = {
  deductible_amount: 'deductible_amount',
  received_date: 'received_date',
  deposit_date: 'deposit_date',
};

function hasDonor(row: MappedRow): boolean {
  const { constituent_id: cid, matchEmails, full_name: name, org_name: org } = row.contact;
  return Boolean(cid || matchEmails.length > 0 || name || org);
}

function readableAmount(row: MappedRow): number | null {
  return row.readings.amount.kind === 'ok' ? row.readings.amount.value : null;
}

/**
 * A footer a CRM report adds: a cell reading only "Total" (or "Subtotal",
 * "Grand total") on a row with no email or ID, or a donorless row whose amount
 * equals everything else in the file added up. Imported, it would double the
 * org's revenue under a donor called Total.
 */
function isTotalsRow(raw: CsvRow, row: MappedRow, sumOfOthers: number): boolean {
  if (row.contact.constituent_id || row.contact.matchEmails.length > 0) return false;
  if (Object.values(raw).some((value) => TOTALS_CELL.test(String(value ?? '').trim()))) {
    return true;
  }
  const amount = readableAmount(row);
  return !hasDonor(row) && amount !== null && amount > 0 && Math.abs(amount - sumOfOthers) < 0.005;
}

function reasonsFor(row: MappedRow): NotImportedReason[] {
  const reasons: NotImportedReason[] = [];
  if (!hasDonor(row)) reasons.push('no_donor');
  const amount = row.readings.amount;
  if (amount.kind === 'missing') reasons.push('no_amount');
  else if (amount.kind === 'unreadable') reasons.push('unreadable_amount');
  else if (amount.value < 0) reasons.push('refund_or_adjustment');
  else if (amount.value === 0) reasons.push('zero_amount');
  const date = row.readings.created_at;
  if (date.kind === 'missing') reasons.push('no_gift_date');
  else if (date.kind === 'unreadable') reasons.push('unreadable_gift_date');
  if (row.notAGift) reasons.push(row.notAGift);
  return reasons;
}

/** Optional mapped cells that were empty, or could not be read, on imported rows. */
function findGaps(
  raws: readonly CsvRow[],
  rows: readonly MappedRow[],
  mapping: DonorImportMapping,
): ColumnGap[] {
  const gaps: ColumnGap[] = [];
  for (const field of MAPPING_FIELDS) {
    const header = mapping[field.key as keyof DonorImportMapping];
    if (!header || REQUIRED_FIELDS.has(field.key)) continue;
    const gap: ColumnGap = { field: field.key, header, emptyRows: [], unreadableRows: [] };
    rows.forEach((row, index) => {
      const text = String(raws[index][header] ?? '').trim();
      const reading = READ_FIELDS[field.key];
      if (!text) gap.emptyRows.push(row.rowNumber);
      else if (EMAIL_FIELDS.has(field.key) && !text.includes('@')) {
        gap.unreadableRows.push(row.rowNumber);
      } else if (reading && row.readings[reading].kind === 'unreadable') {
        gap.unreadableRows.push(row.rowNumber);
      }
    });
    if (gap.emptyRows.length || gap.unreadableRows.length) gaps.push(gap);
  }
  return gaps;
}

function toPayload(row: MappedRow, donor: ResolvedContact | undefined, key: string) {
  const primary = donor?.contact.email || row.contact.email || null;
  return {
    ...row.gift,
    external_id: key,
    donor_name: donor?.contact.full_name || row.contact.full_name || donor?.contact.org_name || '',
    donor_email: primary,
    alternate_emails: (donor?.emails || []).filter((email) => email !== (primary || '')),
    first_name: donor?.contact.first_name || null,
    last_name: donor?.contact.last_name || null,
    org_name: donor?.contact.org_name || null,
    entity_type: donor?.contact.entity_type || null,
    phone: donor?.contact.phone || null,
    address_line1: donor?.contact.address_line1 || null,
    address_line2: donor?.contact.address_line2 || null,
    address_city: donor?.contact.address_city || null,
    address_state: donor?.contact.address_state || null,
    address_zip: donor?.contact.address_zip || null,
    address_country: donor?.contact.address_country || null,
    constituent_id: donor?.contact.constituent_id || null,
    constituent_ids: donor?.constituentIds || [],
    tags: donor?.contact.tags || [],
  };
}

export function buildImportPlan(
  rows: readonly CsvRow[],
  mapping: DonorImportMapping,
  options: PlanOptions,
): ImportPlan {
  const dateOrders: Partial<Record<DateField, DateOrderEvidence>> = {};
  for (const field of DATE_FIELDS) {
    const header = mapping[field];
    if (header) dateOrders[field] = detectDateOrder(rows.map((row) => row[header]));
  }

  // Trailing blank records are the file's final newline, not rows anyone wrote.
  let end = rows.length;
  while (end > 0 && isBlankRow(rows[end - 1])) end -= 1;

  const blankRowNumbers: number[] = [];
  const raws: CsvRow[] = [];
  const allRows: MappedRow[] = [];
  rows.slice(0, end).forEach((raw, index) => {
    const rowNumber = index + FIRST_DATA_ROW;
    if (isBlankRow(raw)) {
      blankRowNumbers.push(rowNumber);
      return;
    }
    raws.push(raw);
    allRows.push(mapRow(raw, mapping, { rowNumber, currentYear: options.currentYear, dateOrders }));
  });

  const positiveTotal = allRows.reduce(
    (sum, row) => sum + Math.max(readableAmount(row) ?? 0, 0),
    0,
  );
  const writableRows: MappedRow[] = [];
  const writableRaws: CsvRow[] = [];
  const notImported: NotImportedRow[] = [];
  allRows.forEach((row, index) => {
    const amount = readableAmount(row);
    const sumOfOthers = positiveTotal - Math.max(amount ?? 0, 0);
    const reasons: NotImportedReason[] = isTotalsRow(raws[index], row, sumOfOthers)
      ? ['totals_row']
      : reasonsFor(row);
    if (reasons.length === 0) {
      writableRows.push(row);
      writableRaws.push(raws[index]);
    } else notImported.push({ rowNumber: row.rowNumber, reasons, amount });
  });

  const donors = resolveContacts(writableRows);
  const donorForRow = new Map<number, ResolvedContact>();
  donors.forEach((donor) => donor.rowIndexes.forEach((i) => donorForRow.set(i, donor)));

  // Content-derived so a re-import of the same file updates its gifts instead
  // of duplicating them. See importKey.ts.
  const keys = assignImportKeys(
    writableRows.map((row) => ({
      donor_name: row.contact.full_name,
      donor_email: row.contact.email,
      amount: row.gift.amount,
      created_at: row.gift.created_at,
      campaign: row.gift.campaign,
      source_gift_id: row.gift.source_gift_id,
    })),
  );

  return {
    allRows,
    blankRowNumbers,
    writableRows,
    notImported,
    donors,
    payloads: writableRows.map((row, index) => toPayload(row, donorForRow.get(index), keys[index])),
    gaps: findGaps(writableRaws, writableRows, mapping),
    dateOrders,
  };
}
