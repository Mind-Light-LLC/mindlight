import type { GrantReportDataset } from '@api';
import type {
  ReportDataState,
  ReportMetricSnapshot,
  ReportSourceSnapshot,
} from '@features/artifacts';
import { buildFunderReport, type FunderReportInput } from '@lib/export/funderReport/model';
import { allocationCoversDate, measurementPeriod } from '../../reportScope';
import { currencyCaveat, observationCaveat, recipientCaveat, type ReadStates } from './sources';
import type { GrantReportSnapshotSetup } from './types';

function dataState(value: number | null, states: ReportDataState[]): ReportDataState {
  if (states.includes('failed')) return 'failed';
  if (states.some((state) => state !== 'complete')) return 'partial';
  return value === null ? 'missing' : 'complete';
}

export function snapshotMetrics(
  data: GrantReportDataset,
  input: FunderReportInput,
  setup: GrantReportSnapshotSetup,
  states: ReadStates,
  sources: ReportSourceSnapshot[],
): ReportMetricSnapshot[] {
  const model = buildFunderReport(input);
  const grantRef = `grant:${data.grantId}`;
  const approved = data.allocations.filter(
    (row) => row.grant_id === data.grantId && row.status === 'approved',
  );
  const allocationRefs = approved.map((row) => `allocation:${row.id}`);
  const base = {
    nonprofitId: data.nonprofitId,
    grantId: data.grantId,
    periodStart: setup.periodStart,
    periodEnd: setup.periodEnd,
    denominator: null,
  };
  const context = [
    { severity: 'context' as const, statement: observationCaveat },
    ...(!setup.recipientRequirementsConfirmed
      ? [{ severity: 'material' as const, statement: recipientCaveat }]
      : []),
  ];
  const metrics: ReportMetricSnapshot[] = model.figures.map((figure) => {
    const key =
      figure.key === 'allocated'
        ? 'commitments'
        : figure.key === 'spent'
          ? 'period-spending'
          : figure.key;
    const label =
      figure.key === 'allocated'
        ? 'All approved program commitments'
        : figure.key === 'remaining'
          ? 'Overall grant balance'
          : figure.label;
    const sourceIds = [grantRef, 'manual:reporting-currency'];
    if (figure.key !== 'awarded') sourceIds.push('read:allocations', ...allocationRefs);
    if (['spent', 'remaining'].includes(figure.key))
      sourceIds.push(
        'read:transactions',
        'read:programs',
        ...sources
          .filter((source) => /^(transaction|program):/.test(source.id))
          .map((source) => source.id),
      );
    const state = dataState(
      figure.value,
      sourceIds.map((id) => sources.find((source) => source.id === id)?.state ?? 'missing'),
    );
    const value = state === 'complete' ? figure.value : null;
    const provenance = {
      ...figure.provenance,
      id: `grant:${key}`,
      label,
      displayValue: value === null ? 'Not available' : `${value} ${setup.currency}`,
      formula:
        figure.key === 'allocated'
          ? 'Sum of all approved commitments from this grant to programs, across all allocation dates. This is not the budget for the reporting period.'
          : figure.provenance.formula,
      gaps: [
        ...figure.provenance.gaps,
        { severity: 'material' as const, statement: currencyCaveat },
        ...context,
      ],
      sources: [
        ...figure.provenance.sources,
        {
          label: 'Reporting currency confirmed by the nonprofit',
          kind: 'manual' as const,
          detail: 'manual:reporting-currency',
        },
      ],
    };
    return {
      ...base,
      id: `grant:${key}`,
      label,
      value,
      state,
      unit: 'currency',
      currency: setup.currency,
      role: figure.key === 'awarded' ? 'actual' : 'derived',
      population:
        figure.key === 'allocated'
          ? 'All approved commitments for the selected grant; not limited to the reporting period.'
          : 'Selected awarded grant.',
      sourceIds: [...new Set(sourceIds)],
      provenance,
    };
  });
  const outcomeIds = new Set(input.outcomes.map((row) => row.id));
  for (const row of data.outcomes.filter((outcome) => outcomeIds.has(outcome.id))) {
    const period = measurementPeriod(row.measurement_period);
    if (!period?.start || !period.end) continue;
    const program = data.programs.find((item) => item.id === row.program_id);
    const sourceIds = [
      grantRef,
      `outcome:${row.id}`,
      'read:outcomes',
      'read:allocations',
      'read:programs',
      ...approved
        .filter(
          (a) =>
            a.program_id === row.program_id &&
            allocationCoversDate(a, period.start!) &&
            allocationCoversDate(a, period.end!),
        )
        .map((a) => `allocation:${a.id}`),
      ...(program ? [`program:${program.id}`] : []),
    ];
    for (const role of ['actual', 'target'] as const) {
      const recorded = role === 'actual' ? row.metric_achieved : row.metric_target;
      const state = dataState(recorded, [
        states.outcomes,
        states.allocations,
        states.programs,
        program ? 'complete' : 'missing',
      ]);
      const value = state === 'complete' ? recorded : null;
      const label = `Associated program outcome: ${row.metric_name} (${role})`;
      metrics.push({
        ...base,
        id: `outcome:${row.id}:${role}`,
        label,
        value,
        state,
        role,
        periodStart: period.start,
        periodEnd: period.end,
        unit: row.metric_unit || 'unit not recorded',
        currency: null,
        population: `Program: ${program?.name || row.program_id}. Association does not establish causal grant impact.`,
        sourceIds,
        provenance: {
          id: `outcome:${row.id}:${role}`,
          label,
          displayValue: value === null ? 'Not available' : String(value),
          formula: `Recorded program ${role} within its measurement period, preserved without rounding. No causal share is assigned to this grant.`,
          sources: [
            {
              label: 'Recorded program outcome and its measurement period',
              kind: 'workspace',
              detail: `outcome:${row.id}`,
              rowCount: 1,
            },
          ],
          gaps: [
            ...context,
            ...(state === 'complete'
              ? []
              : [
                  {
                    severity: 'blocking' as const,
                    statement:
                      recorded === null
                        ? `The program ${role} has not been recorded.`
                        : 'Complete allocation, program, and outcome coverage is required for this figure.',
                  },
                ]),
            ...(!row.metric_unit
              ? [
                  {
                    severity: 'material' as const,
                    statement: 'The outcome unit has not been recorded.',
                  },
                ]
              : []),
          ],
          asOf: input.asOf,
        },
      });
    }
  }
  return metrics;
}
