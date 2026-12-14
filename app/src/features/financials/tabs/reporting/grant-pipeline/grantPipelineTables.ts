import type { ReportNode } from '@features/artifacts';
import type { GrantPipeline } from './grantPipelineModel';

/**
 * The document pieces of the grant pipeline report: paragraph and heading
 * nodes, the money format the tables print, and the two tables (by status,
 * the pipeline list). Kept beside the builder so each file stays readable.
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
/** "September 22, 2026" from a YYYY-MM-DD day, read as a calendar day. */
export const longDate = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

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

export function statusTable(report: GrantPipeline, currency: string): ReportNode {
  const all = report.rows.length;
  const requested = report.rows.reduce((t, r) => t + (r.amountRequested ?? 0), 0);
  return table(
    ['Status', 'Grants', `Requested (${currency})`],
    [
      ...report.byStatus.map((r) => [r.label, String(r.grants), money(r.requested)]),
      ['All grants', String(all), money(requested)],
    ],
  );
}

export function pipelineTable(report: GrantPipeline, currency: string): ReportNode {
  return table(
    ['Grant', 'Funder', 'Program', 'Status', 'Deadline', 'Days', `Requested (${currency})`],
    report.rows.map((r) => [
      r.grant,
      r.funder,
      r.program,
      r.status,
      r.deadline ?? '',
      r.daysToDeadline === null ? '' : String(r.daysToDeadline),
      r.amountRequested === null ? '' : money(r.amountRequested),
    ]),
  );
}
