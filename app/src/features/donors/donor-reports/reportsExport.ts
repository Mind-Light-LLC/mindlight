import { orgLocalDate } from '@lib/orgLocalDate';

/**
 * Donor Reports: CSV exports.
 *
 * The row builders are pure and tested; `downloadCsv` is the one browser-only
 * function, and it is the same Blob + anchor idiom the rest of the donors
 * feature uses (`donor-segment-builder/helpers.ts`, `DonorCRMTable`), so a
 * reader does not meet a third download mechanism here.
 *
 * Both exports carry the SAME numbers the screen shows, from the same
 * derivations, rather than re-deriving from raw rows. An export that disagrees
 * with the surface it was launched from is how a report loses its credibility.
 */

import { formatGiftDate, toCsv } from './reportsModel';
import type { DonorStatement, LapsedDonor } from './reportsSeries';

const LAPSED_HEADERS = [
  'Donor',
  'Email',
  'Lifetime given',
  'Gift count',
  'Last gift date',
  'Last gift year',
] as const;

/** The lapsed list, exactly as ranked on screen. */
export function lapsedCsv(rows: readonly LapsedDonor[]): string {
  return toCsv(
    LAPSED_HEADERS,
    rows.map((row) => [
      row.name || 'Anonymous',
      row.email,
      row.lifetimeTotal.toFixed(2),
      row.giftCount,
      row.lastGift ? formatGiftDate(row.lastGift) : '',
      row.lastGiftYear ?? '',
    ]),
  );
}

const STATEMENT_HEADERS = [
  'Donor',
  'Email',
  'Tax year',
  'Total given',
  'Gift count',
  'First gift',
  'Last gift',
  'Deductible amount recorded',
] as const;

/**
 * One row per donor for the chosen year.
 *
 * The last column is not decoration. `deductible_amount` is populated on zero
 * rows in this system, so the export states that per row rather than letting a
 * spreadsheet full of totals imply a deductible figure nobody recorded.
 */
export function statementsCsv(rows: readonly DonorStatement[]): string {
  return toCsv(
    STATEMENT_HEADERS,
    rows.map((row) => [
      row.name || 'Anonymous',
      row.email,
      row.year,
      row.total.toFixed(2),
      row.giftCount,
      row.firstGift ? formatGiftDate(row.firstGift) : '',
      row.lastGift ? formatGiftDate(row.lastGift) : '',
      'none recorded; full gift amount shown',
    ]),
  );
}

export interface YtdGiftExportRow {
  donorName: string;
  donorEmail: string;
  amount: number;
  date: string | null;
  designation: string;
  donorYtdTotal: number;
}

const YTD_GIFT_HEADERS = [
  'Date received',
  'Donor',
  'Email',
  'Gift amount',
  'Designation',
  'Donor YTD total',
] as const;

/** Chronological year-to-date gifts, matching GivingYearPopup's ledger. */
export function ytdGiftsCsv(rows: readonly YtdGiftExportRow[]): string {
  return toCsv(
    YTD_GIFT_HEADERS,
    rows.map((row) => [
      row.date ? formatGiftDate(row.date) : '',
      row.donorName || 'Anonymous',
      row.donorEmail,
      row.amount.toFixed(2),
      row.designation,
      row.donorYtdTotal.toFixed(2),
    ]),
  );
}

/** Build a stable, dated filename for an export. */
export function exportFilename(kind: string, scope: string | number, today: Date): string {
  const stamp = orgLocalDate(today);
  return `${kind}_${scope}_${stamp}.csv`;
}

/** Hand a CSV string to the browser as a download. */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
