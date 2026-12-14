import type { ReportMetricSnapshot, ReportSourceSnapshot } from '@features/artifacts';
import type { GrantPipeline } from './grantPipelineModel';
import { money } from './grantPipelineTables';
import type { GrantPipelineSnapshotRequest } from './buildGrantPipelineSnapshot';

/**
 * The figures of the grant pipeline report: the two sources it read and the
 * six metrics with provenance. Split from the builder so each file stays
 * readable; the builder assembles the document, this file says what every
 * number is, where it came from and what it cannot see.
 */
type Gap = ReportMetricSnapshot['provenance']['gaps'][number];

export function pipelineFigures(
  request: GrantPipelineSnapshotRequest,
  report: GrantPipeline,
): { sources: ReportSourceSnapshot[]; metrics: ReportMetricSnapshot[] } {
  const { setup } = request;
  const observedAt = setup.confirmedAt;
  const rowsOf: Record<string, number> = {
    'read:grants': request.grants.length,
    'read:programs': Object.keys(request.programNames).length,
  };
  const recordOf: Record<string, [string, string]> = {
    'read:grants': ['nonprofit_grants', 'deadline'],
    'read:programs': ['nonprofit_programs', 'created_at'],
  };
  const sourceLabel: Record<string, string> = {
    'read:grants': 'Grants recorded in the workspace',
    'read:programs': 'Programs recorded in the workspace',
  };
  const sources: ReportSourceSnapshot[] = Object.entries(recordOf).map(
    ([id, [recordId, dateField]]) => ({
      id,
      nonprofitId: setup.nonprofitId,
      recordId,
      dateField,
      state: 'complete',
      observedAt,
      value: { rows: rowsOf[id] },
      evidenceRef: null,
    }),
  );
  const list = (rows: GrantPipeline['rows']) => rows.map((r) => r.grant).join(', ');
  const gaps = {
    overdue: report.overdueOpen.length
      ? [
          {
            severity: 'material' as const,
            statement: `${report.overdueOpen.length} open ${report.overdueOpen.length === 1 ? 'grant has' : 'grants have'} a deadline before ${report.asOf} and no decision recorded: ${list(report.overdueOpen)}.`,
            remedy: 'Record the outcome or the new deadline in Grants, then prepare again.',
          },
        ]
      : [],
    undated: report.undatedOpen.length
      ? [
          {
            severity: 'material' as const,
            statement: `${report.undatedOpen.length} open ${report.undatedOpen.length === 1 ? 'grant carries' : 'grants carry'} no deadline: ${list(report.undatedOpen)}.`,
            remedy: 'Record the deadline in Grants, then prepare again.',
          },
        ]
      : [],
    noAmount: report.noAmount.length
      ? [
          {
            severity: 'material' as const,
            statement: `${report.noAmount.length} ${report.noAmount.length === 1 ? 'grant carries' : 'grants carry'} no requested amount and ${report.noAmount.length === 1 ? 'is' : 'are'} excluded from the totals: ${list(report.noAmount)}.`,
            remedy: 'Record the amount requested in Grants, then prepare again.',
          },
        ]
      : [],
    decisionDate: [
      {
        severity: 'context' as const,
        statement:
          'The workspace records no decision date, so a grant counts in this year when its record last changed this year.',
      },
    ],
    noAward: [
      {
        severity: 'context' as const,
        statement:
          'The workspace records requested amounts only; no awarded amount is recorded on these grants.',
      },
    ],
    noDeadline:
      report.nextDeadline === null
        ? [
            {
              severity: 'material' as const,
              statement: `No open grant carries a deadline on or after ${report.asOf}.`,
            },
          ]
        : [],
  };
  const base = {
    nonprofitId: setup.nonprofitId,
    grantId: null,
    periodStart: report.yearStart,
    periodEnd: report.asOf,
    population: null,
    denominator: null,
  };
  const metric = (
    id: string,
    label: string,
    value: number | null,
    unit: 'count' | 'money' | 'days',
    role: ReportMetricSnapshot['role'],
    formula: string,
    metricGaps: Gap[],
  ): ReportMetricSnapshot => {
    const display =
      value === null
        ? 'None'
        : unit === 'money'
          ? `${money(value)} ${setup.currency}`
          : `${value} ${unit === 'days' ? (value === 1 ? 'day' : 'days') : value === 1 ? 'grant' : 'grants'}`;
    return {
      ...base,
      id: `gp:${id}`,
      label,
      value,
      state:
        value === null
          ? 'missing'
          : metricGaps.some((gap) => gap.severity !== 'context')
            ? 'partial'
            : 'complete',
      unit,
      currency: unit === 'money' ? setup.currency : null,
      role,
      sourceIds: ['read:grants'],
      provenance: {
        id: `gp:${id}`,
        label,
        displayValue: display,
        formula,
        sources: [
          { label: sourceLabel['read:grants'], kind: 'workspace', rowCount: rowsOf['read:grants'] },
        ],
        gaps: metricGaps,
        asOf: observedAt,
      },
    };
  };
  const metrics: ReportMetricSnapshot[] = [
    metric(
      'open-count',
      'Grants in the open pipeline',
      report.openCount,
      'count',
      'actual',
      'Grants whose status is neither awarded nor declined, as of the report date.',
      [...gaps.overdue, ...gaps.undated],
    ),
    metric(
      'open-requested',
      'Requested in the open pipeline',
      report.openRequested,
      'money',
      'derived',
      'Sum of the recorded amount requested across the open pipeline.',
      [...gaps.noAmount, ...gaps.overdue],
    ),
    metric(
      'awarded-count',
      'Awarded this year',
      report.awardedThisYear,
      'count',
      'actual',
      `Grants whose status is awarded or reporting and whose record last changed between ${report.yearStart} and ${report.asOf}.`,
      [...gaps.decisionDate, ...gaps.noAward],
    ),
    metric(
      'closed-count',
      'Declined or closed this year',
      report.closedThisYear,
      'count',
      'actual',
      `Grants whose status is declined, rejected, failed or dismissed and whose record last changed between ${report.yearStart} and ${report.asOf}.`,
      gaps.decisionDate,
    ),
    metric(
      'next-deadline-days',
      'Days to the next deadline',
      report.daysToNextDeadline,
      'days',
      'derived',
      `Whole days from ${report.asOf} to the earliest open deadline on or after it${report.nextDeadline ? ` (${report.nextDeadline})` : ''}.`,
      [...gaps.noDeadline, ...gaps.undated],
    ),
    metric(
      'overdue-count',
      'Overdue open grants',
      report.overdueOpen.length,
      'count',
      'actual',
      `Open grants whose deadline is before ${report.asOf}.`,
      [],
    ),
  ];
  return { sources, metrics };
}
