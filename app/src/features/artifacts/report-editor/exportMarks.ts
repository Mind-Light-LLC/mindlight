import type { Letterhead } from '@lib/export/reportStandards';
import type { ReportMetricSnapshot, ReportSnapshot, SavedReportRevision } from '../reporting/types';
import type { ReportExportFormat } from './types';

/**
 * What the export drawer says about the file before it leaves, read from the
 * saved version and the organization's Report standards. Every line here is a
 * statement of what the exporters will do with that input; nothing is a
 * setting the drawer could change, because those live in Settings and on the
 * saved document, where the trail can see them.
 */
export const FORMAT_LABEL: Record<ReportExportFormat, string> = {
  pdf: 'PDF',
  docx: 'Word',
  xlsx: 'Excel',
};

export function exportMarks(
  saved: SavedReportRevision,
  letterhead: Letterhead | null,
  format: ReportExportFormat,
): string[] {
  const meta = saved.doc.attrs.reporting;
  const reviewed = meta.review.status === 'reviewed';
  const estimates = meta.metrics.filter(
    (metric) => metric.state === 'estimated' || metric.role === 'derived',
  ).length;
  const lines: string[] = [];
  if (reviewed) lines.push(`Reviewed version ${saved.version}: no draft mark.`);
  else if (letterhead?.standards.footer.draftWatermark ?? true)
    lines.push('DRAFT on every page until this version is reviewed.');
  else lines.push('Not yet reviewed; the file says so in its opening notice.');
  if (estimates)
    lines.push(
      `${estimates} ${estimates === 1 ? 'figure is an estimate or derived' : 'figures are estimates or derived'} and ${estimates === 1 ? 'prints' : 'print'} labeled as such.`,
    );
  if (letterhead) {
    lines.push(
      `${letterhead.standards.pageSize === 'a4' ? 'A4' : 'Letter'} pages${letterhead.standards.footer.pageNumbers ? `, numbered, with ${letterhead.displayName}` : ''}. Letterhead: ${[letterhead.addressLine, letterhead.ein ? `EIN ${letterhead.ein}` : ''].filter(Boolean).join(', ') || 'name only'}.`,
    );
    lines.push(...letterhead.footerLines);
  } else lines.push('Letter pages. Set Report standards in Settings for letterhead and footer.');
  if (format === 'xlsx')
    lines.push('Figures are values, not formulas. A withheld figure is blank, never zero.');
  else if (format === 'docx')
    lines.push("Word edits made elsewhere are outside this version's review.");
  else lines.push(`Typeface Liberation Sans. Logo: ${meta.brand.logo.state}.`);
  return lines;
}

interface FigureChange {
  label: string;
  before: string;
  after: string;
}

function figure(metric: ReportMetricSnapshot | undefined): string {
  if (!metric) return 'not in this version';
  if (metric.value === null) return `not available (${metric.state})`;
  const value =
    metric.unit === 'money' && metric.currency
      ? new Intl.NumberFormat('en-US', { style: 'currency', currency: metric.currency }).format(
          metric.value,
        )
      : String(metric.value);
  return metric.state === 'complete' ? value : `${value} (${metric.state})`;
}

/**
 * The figures a source refresh would change, against the saved version. Read
 * from the refresh proposal the editor already holds; nothing is fetched here.
 */
export function figureChanges(
  saved: SavedReportRevision,
  proposal: ReportSnapshot | null,
): FigureChange[] {
  if (!proposal) return [];
  const before = new Map(saved.doc.attrs.reporting.metrics.map((m) => [m.id, m]));
  const after = new Map(proposal.attrs.reporting.metrics.map((m) => [m.id, m]));
  const ids = [...new Set([...before.keys(), ...after.keys()])];
  return ids.flatMap((id) => {
    const a = before.get(id);
    const b = after.get(id);
    if (a && b && a.value === b.value && a.state === b.state) return [];
    return [{ label: (a ?? b)?.label ?? id, before: figure(a), after: figure(b) }];
  });
}
