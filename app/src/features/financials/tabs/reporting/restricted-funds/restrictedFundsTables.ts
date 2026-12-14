import type { ReportNode } from '@features/artifacts';
import type { RestrictedFundsRollforward } from './restrictedFundsModel';

/**
 * The document pieces of the restricted funds report: paragraph and heading
 * nodes, the money format the tables print, and the two tables (by class,
 * by named fund). Kept beside the builder so each file stays readable.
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

export function classTable(report: RestrictedFundsRollforward, currency: string): ReportNode {
  const amounts = (opening: number, additions: number, releases: number, closing: number) =>
    [opening, additions, releases, closing].map(money);
  return table(
    [
      'Net asset class',
      ...['Opening', 'Additions', 'Releases', 'Closing'].map((h) => `${h} (${currency})`),
    ],
    [
      ...report.classes.map((r) => [
        r.label,
        ...amounts(r.opening, r.additions, r.releases, r.closing),
      ]),
      [
        'With donor restrictions, total',
        ...amounts(
          report.restrictedOpening,
          report.restrictedAdditions,
          report.releases,
          report.restrictedClosing,
        ),
      ],
    ],
  );
}

export function fundTable(report: RestrictedFundsRollforward, currency: string): ReportNode {
  return table(
    [
      'Fund',
      'Restriction',
      'Purpose',
      'Expires',
      ...['Recorded balance', 'Additions', 'Releases'].map((h) => `${h} (${currency})`),
    ],
    report.funds.map((f) => [
      f.name,
      f.classLabel,
      f.purpose,
      f.expiresAt ?? '',
      money(f.recordedBalance),
      money(f.additions),
      money(f.releases),
    ]),
  );
}
