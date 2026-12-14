import type { ReportNode, SavedReportRevision } from '@features/artifacts';
import type { Letterhead } from './reportStandards';

/**
 * The spreadsheet view of a saved report (T403): every recorded figure with
 * what it says about itself, every table in the document, and the source
 * records behind them. Numbers are numbers, never formulas, so a board member
 * opening the workbook cannot change a figure by accident and a figure the
 * report withheld stays withheld ("Not available", not 0).
 *
 * Pure over the saved revision, so the sheets can be tested without the
 * spreadsheet library; `reportDocumentXLSX` turns them into bytes.
 */
type SheetCell = string | number | null;

interface ReportSheet {
  /** Excel caps sheet names at 31 characters and forbids a few characters. */
  name: string;
  rows: SheetCell[][];
}

const STATE_LABEL: Record<string, string> = {
  complete: 'complete',
  missing: 'missing',
  partial: 'partial',
  failed: 'failed',
  stale: 'stale',
  estimated: 'estimate',
  'not-applicable': 'not applicable',
};

export function sheetName(name: string, taken: Set<string>): string {
  const base =
    name
      .replace(/[\\/?*[\]:]/g, ' ')
      .trim()
      .slice(0, 28) || 'Sheet';
  let candidate = base;
  let n = 2;
  while (taken.has(candidate.toLowerCase()))
    candidate = `${base.slice(0, 28 - String(n).length - 1)} ${n++}`;
  taken.add(candidate.toLowerCase());
  return candidate;
}

function text(node: ReportNode): string {
  if (typeof node.text === 'string') return node.text;
  return (node.content ?? []).map(text).join('');
}

/**
 * A table cell that reads as a number becomes one: "1,234.50", "(9,000)",
 * "$12,500", "5.5%" (kept as the fraction 0.055 with the percent noted by the
 * caller's column) are all numbers a person typed; anything else stays text.
 */
export function cellValue(raw: string): SheetCell {
  const s = raw.trim();
  if (!s) return null;
  const negative = /^\(.*\)$/.test(s);
  const stripped = s.replace(/^\(|\)$/g, '').replace(/[$,\s]/g, '');
  if (/^-?\d+(\.\d+)?$/.test(stripped)) {
    const n = Number(stripped);
    return negative ? -n : n;
  }
  return s;
}

function tableRows(table: ReportNode): SheetCell[][] {
  return (table.content ?? [])
    .filter((row) => row.type === 'tableRow')
    .map((row) =>
      (row.content ?? [])
        .filter((cell) => cell.type === 'tableCell' || cell.type === 'tableHeader')
        .map((cell) => (cell.type === 'tableHeader' ? text(cell).trim() : cellValue(text(cell)))),
    );
}

/** The heading a block sits under, for naming its sheet. */
function sectionTitles(content: readonly ReportNode[]): string[] {
  const titles: string[] = [];
  let current = 'Report';
  for (const node of content) {
    if (node.type === 'heading') current = text(node).trim() || current;
    titles.push(current);
  }
  return titles;
}

export function reportWorkbookSheets(
  revision: SavedReportRevision,
  letterhead: Letterhead | null = null,
): ReportSheet[] {
  const meta = revision.doc.attrs.reporting;
  const taken = new Set<string>();
  const orgName = letterhead?.displayName || meta.brand.theme.orgName;
  const sheets: ReportSheet[] = [];

  const figures: SheetCell[][] = [
    [orgName, meta.title, `Version ${revision.version}`, `Saved ${revision.savedAt}`],
    [`Period ${meta.scope.periodStart} to ${meta.scope.periodEnd}`, null, null, null],
    [],
    ['Figure', 'Value', 'Unit', 'Currency', 'State', 'Role', 'As of', 'How it was read'],
    ...meta.metrics.map((metric): SheetCell[] => [
      metric.label,
      metric.value,
      metric.unit,
      metric.currency,
      STATE_LABEL[metric.state] ?? metric.state,
      metric.role,
      metric.provenance.asOf ?? null,
      metric.provenance.formula,
    ]),
  ];
  const gaps = meta.metrics.flatMap((metric) =>
    metric.provenance.gaps.map((gap): SheetCell[] => [
      metric.label,
      gap.severity,
      gap.statement,
      gap.remedy ?? null,
    ]),
  );
  if (gaps.length) figures.push([], ['Figure', 'Gap', 'What it means', 'Remedy'], ...gaps);
  sheets.push({ name: sheetName('Figures', taken), rows: figures });

  const titles = sectionTitles(revision.doc.content);
  revision.doc.content.forEach((node, index) => {
    if (node.type !== 'table') return;
    const rows = tableRows(node);
    if (!rows.length) return;
    sheets.push({ name: sheetName(titles[index], taken), rows });
  });

  sheets.push({
    name: sheetName('Sources', taken),
    rows: [
      ['Source', 'Record', 'Date field', 'State', 'Captured', 'Evidence'],
      ...meta.sources.map((source): SheetCell[] => [
        source.id,
        source.recordId,
        source.dateField,
        STATE_LABEL[source.state] ?? source.state,
        source.observedAt,
        source.evidenceRef,
      ]),
      [],
      [
        `Template ${meta.template.id} v${meta.template.version}, ${meta.template.issuer}`,
        meta.template.framework,
        null,
        null,
        null,
        null,
      ],
      ...(letterhead?.footerLines.map((line): SheetCell[] => [
        line,
        null,
        null,
        null,
        null,
        null,
      ]) ?? []),
      [
        `Saved reference ${revision.artifactId} / ${revision.checkpointId}, revision ${revision.version}`,
        'Figures are values, not formulas. A withheld figure is blank, never zero.',
        null,
        null,
        null,
        null,
      ],
    ],
  });
  return sheets;
}
