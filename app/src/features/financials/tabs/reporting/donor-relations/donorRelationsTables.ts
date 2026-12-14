import type { ReportNode } from '@features/artifacts';
import type { DonorRow } from './donorRelationsModel';

/**
 * The document pieces of the donor relations report: paragraph and heading
 * nodes, the money format the table prints, and the one table (by donor).
 * The table stops at DONOR_TABLE_CAP rows so a large file stays a document
 * the Studio can open; the builder says so when it cut.
 */
export const DONOR_TABLE_CAP = 500;

export const paragraph = (text: string): ReportNode => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text }] : [],
});
export const heading = (text: string): ReportNode => ({
  type: 'heading',
  attrs: { level: 2 },
  content: [{ type: 'text', text }],
});
export const money = (value: number): string =>
  `${value < 0 ? '-' : ''}${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function table(headers: string[], rows: string[][]): ReportNode {
  const row = (cells: string[], header: boolean): ReportNode => ({
    type: 'tableRow',
    content: cells.map((text) => ({
      type: header ? 'tableHeader' : 'tableCell',
      content: [paragraph(text)],
    })),
  });
  return { type: 'table', content: [row(headers, true), ...rows.map((r) => row(r, false))] };
}

/** Donor, gifts, first and last gift, total and noncash total. Never the email. */
export function donorTable(donors: readonly DonorRow[], currency: string): ReportNode {
  return table(
    ['Donor', 'Gifts', 'First gift', 'Last gift', `Total (${currency})`, `Noncash (${currency})`],
    donors
      .slice(0, DONOR_TABLE_CAP)
      .map((d) => [
        d.name,
        String(d.gifts),
        d.firstGift ?? '',
        d.lastGift ?? '',
        money(d.total),
        money(d.noncash),
      ]),
  );
}
