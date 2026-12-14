import { validateSavedReport, type ReportNode, type ReportSnapshot } from '@features/artifacts';
import { assembleFunderReportInput } from '../../assembleFunderReportInput';
import { fundedProgramIds } from '../../reportScope';
import { snapshotMetrics } from './metrics';
import {
  captureSources,
  currencyCaveat,
  observationCaveat,
  readStates,
  recipientCaveat,
  scopedTransactions,
  sourceCodingIssues,
} from './sources';
import { inputIssues, moneyIssues } from './validation';
import type { GrantReportSnapshotRequest, GrantReportSnapshotResult } from './types';

const paragraph = (text: string): ReportNode => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text }] : [],
});
const heading = (text: string): ReportNode => ({
  type: 'heading',
  attrs: { level: 2 },
  content: [{ type: 'text', text }],
});
const readStatus = (state: string): 'complete' | 'partial' | 'failed' =>
  state === 'complete' ? 'complete' : state === 'failed' ? 'failed' : 'partial';

/** Produces an unsaved draft. Persistence and review authority remain with the caller. */
export function buildGrantReportSnapshot(
  request: GrantReportSnapshotRequest,
): GrantReportSnapshotResult {
  try {
    const captured = structuredClone(request);
    const invalid = inputIssues(captured);
    if (invalid.length) return { doc: null, issues: invalid };
    const { artifactId, loaded, setup, brand } = captured;
    const data = loaded.data!;
    const unsafe = moneyIssues(data, scopedTransactions(data, setup), setup.currency);
    if (unsafe.length) return { doc: null, issues: unsafe };
    const issues: string[] = [currencyCaveat, observationCaveat];
    if (!setup.recipientRequirementsConfirmed) issues.push(recipientCaveat);
    if (loaded.error) issues.push(loaded.error.message);
    for (const field of ['recipient', 'preparer', 'reviewer'] as const)
      if (!setup[field].trim()) issues.push(`The report ${field} is not selected.`);
    const states = readStates(loaded, issues);
    const input = assembleFunderReportInput({
      ...data,
      organizationName: setup.organizationName,
      period: { start: setup.periodStart, end: setup.periodEnd },
      narrative: setup.narrative,
      asOf: loaded.observation.finishedAt,
      allocationRead: readStatus(states.allocations),
      transactionRead: readStatus(states.transactions),
      programRead: readStatus(states.programs),
      outcomeRead: readStatus(states.outcomes),
    });
    input.spendingIssues = [...(input.spendingIssues ?? []), ...sourceCodingIssues(data, setup)];
    const sources = captureSources(loaded, setup, states);
    const metrics = snapshotMetrics(data, input, setup, states, sources);
    issues.push(
      ...(input.scopeIssues ?? []),
      ...(input.spendingIssues ?? []),
      ...metrics.flatMap((metric) => metric.provenance.gaps.map((gap) => gap.statement)),
    );
    const uniqueIssues = [...new Set(issues)];
    const doc: ReportSnapshot = {
      type: 'doc',
      attrs: {
        reporting: {
          schemaVersion: 1,
          reportId: artifactId,
          title: `${data.grant.title || data.grant.grant_name || 'Awarded grant'} report`,
          scope: {
            nonprofitId: setup.nonprofitId,
            grantId: setup.grantId,
            programIds: fundedProgramIds(
              data.allocations.filter((row) => row.grant_id === data.grantId),
            ),
            reportFamily: 'grant-report',
            periodStart: setup.periodStart,
            periodEnd: setup.periodEnd,
            bounds: 'inclusive',
            recipient: setup.recipient,
            dueOn: setup.dueOn,
            preparer: setup.preparer,
            reviewer: setup.reviewer,
          },
          template: setup.template,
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
        ...(!setup.recipientRequirementsConfirmed ? [paragraph(recipientCaveat)] : []),
        paragraph(
          'Draft prepared from recorded spending and associated program evidence. Review the source gaps before sharing.',
        ),
        heading('Financial record'),
        ...metrics
          .filter((metric) => metric.currency !== null)
          .map((metric): ReportNode => ({ type: 'reportMetric', attrs: { metricId: metric.id } })),
        heading('Associated program outcomes'),
        ...metrics
          .filter((metric) => metric.currency === null)
          .map((metric): ReportNode => ({ type: 'reportMetric', attrs: { metricId: metric.id } })),
        ...(!input.outcomes.length
          ? [paragraph('No supported program outcomes are available for this reporting period.')]
          : []),
        heading('Activities'),
        paragraph(setup.narrative.activities),
        heading('Challenges'),
        paragraph(setup.narrative.challenges),
        heading('Source gaps and reporting basis'),
        ...uniqueIssues.map(paragraph),
      ],
    };
    // Validate the document contract only; this temporary envelope is never returned or persisted.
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
      issues: ['Report inputs are invalid. Reload the source data and review the report setup.'],
    };
  }
}
