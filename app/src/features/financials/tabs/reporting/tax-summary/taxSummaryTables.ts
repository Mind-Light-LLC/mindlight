import type { ReportNode } from '@features/artifacts';
import { ACKNOWLEDGMENT_THRESHOLD, APPRAISAL_THRESHOLD, type TaxSummary } from './taxSummaryModel';

/**
 * The document pieces of the tax summary: paragraph and heading nodes, the
 * money format the tables print, and the two tables (by month, and the two
 * IRS thresholds). Kept beside the builder so each file stays readable.
 */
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

export function monthTable(report: TaxSummary, currency: string): ReportNode {
  return table(
    ['Month', 'Gifts', `Total (${currency})`, `Deductible (${currency})`],
    [
      ...report.months.map((m) => [m.label, String(m.gifts), money(m.total), money(m.deductible)]),
      [
        `${report.year}, total`,
        String(report.giftsReceived),
        money(report.totalReceived),
        money(report.deductibleTotal),
      ],
    ],
  );
}

export function thresholdTable(report: TaxSummary, currency: string): ReportNode {
  return table(
    ['Threshold', 'Gifts', `Total (${currency})`],
    [
      [
        `Gifts of ${money(ACKNOWLEDGMENT_THRESHOLD)} or more (written acknowledgment, Publication 1771)`,
        String(report.acknowledgment.gifts),
        money(report.acknowledgment.total),
      ],
      [
        `Noncash gifts of ${money(APPRAISAL_THRESHOLD)} or more (qualified appraisal, Form 8283)`,
        String(report.appraisal.gifts),
        money(report.appraisal.total),
      ],
    ],
  );
}
