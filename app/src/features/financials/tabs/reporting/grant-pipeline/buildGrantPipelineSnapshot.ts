import {
  validateSavedReport,
  type ReportMetadata,
  type ReportNode,
  type ReportSnapshot,
} from '@features/artifacts';
import { buildGrantPipeline, type GrantRecord } from './grantPipelineModel';
import { pipelineFigures } from './grantPipelineFigures';
import { heading, longDate, paragraph, pipelineTable, statusTable } from './grantPipelineTables';

/**
 * The grant pipeline status template (T404, grants half): every grant recorded
 * in the workspace as of a date, prepared into a report document the Studio
 * edits. Replaces the Settings export that printed a single application under
 * the name "Grant Pipeline Status". The six headline figures are metrics with
 * provenance; the two tables are document tables the Excel export reads back
 * as numbers. Same discipline as the finance templates: every figure names
 * what it read and what it could not, and the document is validated against
 * the report contract before it is handed back. Persistence stays with the
 * caller.
 */
export const GRANT_PIPELINE_TEMPLATE = {
  id: 'mind-light-grant-pipeline-status',
  version: '1',
  issuer: 'Mind Light',
  jurisdiction: 'Internal management use',
  framework:
    'Unaudited status report of the grants recorded in the workspace as of a date. Amounts are what was recorded as requested; the workspace records no awarded amount on these grants, and nothing here is a receipt.',
  effectiveDate: '2026-09-22',
  sourceUrl: 'https://mindlight.studio',
  requiredFields: ['recipient', 'preparer', 'reviewer'],
  customization:
    'Issuer homepage reference. This saved structure is an internal grant pipeline report prepared from the grants and programs recorded in the workspace; it is not a funder report and not a financial statement.',
} as const;

export interface GrantPipelineSetup {
  nonprofitId: string;
  organizationName: string;
  actorId: string;
  /** YYYY-MM-DD, the day the report is as of. */
  asOf: string;
  recipient: string;
  preparer: string;
  reviewer: string;
  /** ISO instant the person confirmed the preparation. */
  confirmedAt: string;
  currency: string;
}

export interface GrantPipelineSnapshotRequest {
  artifactId: string;
  grants: readonly GrantRecord[];
  programNames: Readonly<Record<string, string>>;
  brand: ReportMetadata['brand'];
  setup: GrantPipelineSetup;
}

export interface GrantPipelineSnapshotResult {
  doc: ReportSnapshot | null;
  issues: string[];
}

export function buildGrantPipelineSnapshot(
  request: GrantPipelineSnapshotRequest,
): GrantPipelineSnapshotResult {
  try {
    const { artifactId, setup, brand } = structuredClone(request);
    const issues: string[] = [];
    for (const field of ['recipient', 'preparer', 'reviewer'] as const)
      if (!setup[field].trim()) issues.push(`The report ${field} is not selected.`);
    const report = buildGrantPipeline({
      grants: request.grants,
      programNames: request.programNames,
      asOf: setup.asOf,
    });
    const { sources, metrics } = pipelineFigures(request, report);
    issues.push(...report.issues);
    const uniqueIssues = [...new Set(issues)];
    const asOfLabel = longDate(setup.asOf);
    const doc: ReportSnapshot = {
      type: 'doc',
      attrs: {
        reporting: {
          schemaVersion: 1,
          reportId: artifactId,
          title: `Grant pipeline, as of ${asOfLabel}`,
          scope: {
            nonprofitId: setup.nonprofitId,
            grantId: null,
            programIds: [],
            reportFamily: 'grant-pipeline',
            periodStart: report.yearStart,
            periodEnd: setup.asOf,
            bounds: 'inclusive',
            recipient: setup.recipient,
            dueOn: null,
            preparer: setup.preparer,
            reviewer: setup.reviewer,
          },
          template: {
            ...GRANT_PIPELINE_TEMPLATE,
            requiredFields: [...GRANT_PIPELINE_TEMPLATE.requiredFields],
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
          `Draft prepared from the ${report.rows.length} ${report.rows.length === 1 ? 'grant' : 'grants'} recorded in the workspace as of ${asOfLabel}. Amounts are what was recorded as requested, not awarded and not received. Review the gaps before sharing.`,
        ),
        heading('Summary'),
        ...metrics.map((m): ReportNode => ({ type: 'reportMetric', attrs: { metricId: m.id } })),
        heading('By status'),
        statusTable(report, setup.currency),
        heading('Pipeline'),
        ...(report.rows.length
          ? [pipelineTable(report, setup.currency)]
          : [paragraph('No grants are recorded in the workspace.')]),
        heading('Notes'),
        paragraph(''),
        heading('Sources and gaps'),
        ...(uniqueIssues.length
          ? uniqueIssues.map(paragraph)
          : [paragraph('Every grant carries a status, a deadline and a requested amount.')]),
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
      issues: ['Report inputs are invalid. Reload the grants and try again.'],
    };
  }
}
