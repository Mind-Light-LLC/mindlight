import {
  validateSavedReport,
  type ReportMetadata,
  type ReportNode,
  type ReportSnapshot,
} from '@features/artifacts';
import { taxSummaryFigures } from './taxSummaryMetrics';
import { buildTaxSummary, type TaxGiftLike } from './taxSummaryModel';
import { heading, monthTable, paragraph, thresholdTable } from './taxSummaryTables';

/**
 * The tax summary template (T404, IRS half): one calendar year of recorded
 * gifts prepared into a report document the Studio edits, replacing the
 * fixed jsPDF print under Settings. The eight headline figures are metrics
 * with provenance; the month and threshold tables are document tables the
 * Excel export reads back as numbers. Same discipline as the other finance
 * templates: every figure names what it read and what it could not, and the
 * document is validated against the report contract before it is handed
 * back. Persistence stays with the caller.
 */
export const TAX_SUMMARY_TEMPLATE = {
  id: 'mind-light-tax-summary',
  version: '1',
  issuer: 'Mind Light',
  jurisdiction: 'Internal management use',
  framework:
    'Unaudited summary of recorded gifts for one calendar year, using the IRS Publication 1771 vocabulary for acknowledgments. This is not a Form 990 schedule and not a filing; the deductible figures are what the organization recorded, not tax advice.',
  effectiveDate: '2026-09-22',
  sourceUrl: 'https://mindlight.studio',
  requiredFields: ['recipient', 'preparer', 'reviewer'],
  customization:
    'Issuer homepage reference. This saved structure is an internal tax summary prepared from recorded gifts; it is not a filing and not an audited statement.',
} as const;

export interface TaxSummarySetup {
  nonprofitId: string;
  organizationName: string;
  actorId: string;
  year: number;
  recipient: string;
  preparer: string;
  reviewer: string;
  /** ISO instant the person confirmed the preparation. */
  confirmedAt: string;
  currency: string;
}

export interface TaxSummarySnapshotRequest {
  artifactId: string;
  donations: readonly TaxGiftLike[];
  brand: ReportMetadata['brand'];
  setup: TaxSummarySetup;
}

export interface TaxSummarySnapshotResult {
  doc: ReportSnapshot | null;
  issues: string[];
}

export function buildTaxSummarySnapshot(
  request: TaxSummarySnapshotRequest,
): TaxSummarySnapshotResult {
  try {
    const { artifactId, setup, brand } = structuredClone(request);
    const issues: string[] = [];
    for (const field of ['recipient', 'preparer', 'reviewer'] as const)
      if (!setup[field].trim()) issues.push(`The report ${field} is not selected.`);
    const report = buildTaxSummary({
      year: setup.year,
      donations: request.donations,
      currency: setup.currency,
    });
    const { sources, metrics } = taxSummaryFigures(
      { ...setup, donations: request.donations },
      report,
    );
    issues.push(...report.issues);
    const uniqueIssues = [...new Set(issues)];
    const doc: ReportSnapshot = {
      type: 'doc',
      attrs: {
        reporting: {
          schemaVersion: 1,
          reportId: artifactId,
          title: `Tax summary, ${setup.year}`,
          scope: {
            nonprofitId: setup.nonprofitId,
            grantId: null,
            programIds: [],
            reportFamily: 'tax-summary',
            periodStart: report.periodStart,
            periodEnd: report.periodEnd,
            bounds: 'inclusive',
            recipient: setup.recipient,
            dueOn: null,
            preparer: setup.preparer,
            reviewer: setup.reviewer,
          },
          template: {
            ...TAX_SUMMARY_TEMPLATE,
            requiredFields: [...TAX_SUMMARY_TEMPLATE.requiredFields],
          },
          brand,
          metrics,
          sources,
          review: {
            status: 'draft',
            reviewerId: null,
            reviewedRevision: null,
            reviewedAt: null,
            reviewedArtifactId: null,
            reviewedCheckpointId: null,
          },
        },
      },
      content: [
        paragraph(
          `Draft prepared from ${report.giftsReceived} recorded gifts for calendar year ${setup.year}. The figures are what the organization recorded, not tax advice; read the gaps before sharing.`,
        ),
        heading('Summary'),
        ...metrics.map((m): ReportNode => ({ type: 'reportMetric', attrs: { metricId: m.id } })),
        heading('By month'),
        monthTable(report, setup.currency),
        heading('Acknowledgment thresholds'),
        thresholdTable(report, setup.currency),
        heading('Notes'),
        paragraph(''),
        heading('Sources and gaps'),
        ...(uniqueIssues.length
          ? uniqueIssues.map(paragraph)
          : [paragraph('Every counted gift carries a date and a recorded deductible amount.')]),
      ],
    };
    const checked = validateSavedReport({
      artifactId,
      nonprofitId: setup.nonprofitId,
      checkpointId: 'unsaved-validation',
      version: 1,
      savedAt: setup.confirmedAt,
      actorId: setup.actorId,
      doc,
    });
    return checked.value
      ? { doc: checked.value.doc, issues: uniqueIssues }
      : { doc: null, issues: checked.issues };
  } catch {
    return {
      doc: null,
      issues: ['Report inputs are invalid. Reload the finance data and try again.'],
    };
  }
}
