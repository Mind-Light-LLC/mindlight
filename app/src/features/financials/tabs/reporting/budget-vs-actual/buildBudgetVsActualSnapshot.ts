import {
  validateSavedReport,
  type ReportMetadata,
  type ReportMetricSnapshot,
  type ReportNode,
  type ReportSnapshot,
  type ReportSourceSnapshot,
} from '@features/artifacts';
import type { BoardPackTxn } from '../../../utils/boardMoneyPackModel';
import {
  buildBudgetVsActual,
  type BudgetLine,
  type BudgetRecord,
  type BudgetVsActual,
  type ProgramName,
} from './budgetVsActualModel';

/**
 * The Budget vs Actual template (T402, second template): the organization's
 * active budget against the expenses recorded in its period, one row per
 * program, prepared into a report document the Studio edits. The headline
 * figures are metrics with provenance; the program table is a document table
 * whose numbers the Excel export reads back as numbers. Same discipline as
 * the board package: every figure names what it read and what it could not,
 * and the document is validated against the report contract before it is
 * handed back. Persistence stays with the caller.
 */
export const BUDGET_VS_ACTUAL_TEMPLATE = {
  id: 'mind-light-budget-vs-actual',
  version: '1',
  issuer: 'Mind Light',
  jurisdiction: 'Internal management use',
  framework:
    'Unaudited management report. Planned amounts are the active budget; actuals are expense, payroll and bill transactions dated in its period.',
  effectiveDate: '2026-09-17',
  sourceUrl: 'https://mindlight.studio',
  requiredFields: ['recipient', 'preparer', 'reviewer'],
  customization:
    'Issuer homepage reference. This saved structure is an internal budget report prepared from the active budget and recorded transactions; it is not an audited financial statement.',
} as const;

export interface BudgetVsActualSetup {
  nonprofitId: string;
  organizationName: string;
  actorId: string;
  recipient: string;
  preparer: string;
  reviewer: string;
  /** ISO instant the person confirmed the preparation. */
  confirmedAt: string;
  currency: string;
  fiscalYearStartMonth: number;
}

export interface BudgetVsActualSnapshotRequest {
  artifactId: string;
  budget: BudgetRecord;
  lines: readonly BudgetLine[];
  programs: readonly ProgramName[];
  transactions: readonly BoardPackTxn[];
  brand: ReportMetadata['brand'];
  setup: BudgetVsActualSetup;
}

export interface BudgetVsActualSnapshotResult {
  doc: ReportSnapshot | null;
  issues: string[];
}

const paragraph = (text: string): ReportNode => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text }] : [],
});
const heading = (text: string): ReportNode => ({
  type: 'heading',
  attrs: { level: 2 },
  content: [{ type: 'text', text }],
});
const cell = (text: string, header = false): ReportNode => ({
  type: header ? 'tableHeader' : 'tableCell',
  content: [paragraph(text)],
});
const tableRow = (cells: string[], header = false): ReportNode => ({
  type: 'tableRow',
  content: cells.map((text) => cell(text, header)),
});
const money = (value: number): string =>
  `${value < 0 ? '-' : ''}${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const percent = (used: number | null): string =>
  used === null ? 'no plan' : `${Math.round(used * 100)}%`;

function programTable(report: BudgetVsActual, currency: string): ReportNode {
  // A period with no recorded expenses states no actuals: blank cells, never zeros.
  const stated = report.transactionsInPeriod > 0;
  const actual = (value: number): string => (stated ? money(value) : '');
  return {
    type: 'table',
    content: [
      tableRow(
        ['Program', `Planned (${currency})`, `Actual (${currency})`, 'Variance', 'Used'],
        true,
      ),
      ...report.rows.map((row) =>
        tableRow([
          row.label,
          money(row.planned),
          actual(row.actual),
          actual(row.variance),
          stated ? percent(row.used) : '',
        ]),
      ),
      tableRow([
        'Total',
        money(report.totalPlanned),
        actual(report.totalActual),
        actual(report.totalVariance),
        stated
          ? percent(report.totalPlanned > 0 ? report.totalActual / report.totalPlanned : null)
          : '',
      ]),
    ],
  };
}

function figures(
  request: BudgetVsActualSnapshotRequest,
  report: BudgetVsActual,
): { sources: ReportSourceSnapshot[]; metrics: ReportMetricSnapshot[] } {
  const { setup } = request;
  const observedAt = setup.confirmedAt;
  const sources: ReportSourceSnapshot[] = [
    {
      id: 'read:budget',
      nonprofitId: setup.nonprofitId,
      recordId: request.budget.id,
      dateField: 'period_start',
      state: 'complete',
      observedAt,
      value: {
        name: request.budget.name,
        status: request.budget.status,
        lines: request.lines.length,
      },
      evidenceRef: null,
    },
    {
      id: 'read:transactions',
      nonprofitId: setup.nonprofitId,
      recordId: 'financial_transactions',
      dateField: 'transaction_date',
      state: report.transactionsInPeriod ? 'complete' : 'missing',
      observedAt,
      value: { rows: request.transactions.length, rowsInPeriod: report.transactionsInPeriod },
      evidenceRef: null,
    },
  ];
  const stated = report.transactionsInPeriod > 0;
  const uncoded = report.rows.find((row) => row.kind === 'unassigned');
  const noRecordsGap = stated
    ? []
    : [
        {
          severity: 'material' as const,
          statement: `No expense transactions are recorded for ${report.period.label}, so actual spending is not stated.`,
          remedy:
            "Record or import the period's expenses in Spending, then prepare the report again.",
        },
      ];
  const codingGap = uncoded?.transactions
    ? [
        {
          severity: 'material' as const,
          statement: `${uncoded.transactions} ${uncoded.transactions === 1 ? 'expense is' : 'expenses are'} not coded to a program; the totals include ${uncoded.transactions === 1 ? 'it' : 'them'} on the row "Not coded to a program".`,
          remedy: 'Code them in Spending, then prepare the report again.',
        },
      ]
    : [];
  const base = {
    nonprofitId: setup.nonprofitId,
    grantId: null,
    periodStart: report.period.start,
    periodEnd: report.period.end,
    population: null,
    denominator: null,
    unit: 'money',
    currency: setup.currency,
  };
  const metric = (
    id: string,
    label: string,
    value: number | null,
    role: ReportMetricSnapshot['role'],
    formula: string,
    sourceIds: string[],
    gaps: ReportMetricSnapshot['provenance']['gaps'] = [],
  ): ReportMetricSnapshot => ({
    ...base,
    id: `bva:${id}`,
    label,
    value,
    state: value === null ? 'missing' : gaps.length ? 'partial' : 'complete',
    role,
    sourceIds,
    provenance: {
      id: `bva:${id}`,
      label,
      displayValue: value === null ? 'Not available' : `${money(value)} ${setup.currency}`,
      formula,
      sources: sourceIds.map((sourceId) =>
        sourceId === 'read:budget'
          ? {
              label: `Active budget "${request.budget.name}"`,
              kind: 'workspace' as const,
              rowCount: request.lines.length,
            }
          : {
              label: 'Recorded expense, payroll and bill transactions in the period',
              kind: 'workspace' as const,
              rowCount: report.transactionsInPeriod,
            },
      ),
      gaps,
      asOf: observedAt,
    },
  });
  const metrics: ReportMetricSnapshot[] = [
    metric(
      'planned',
      'Planned spending',
      report.totalPlanned,
      'target',
      'Sum of the active budget line items.',
      ['read:budget'],
    ),
    metric(
      'actual',
      'Actual spending',
      stated ? report.totalActual : null,
      'actual',
      `Sum of expense, payroll and bill transactions dated ${report.period.start} to ${report.period.end}.`,
      ['read:transactions'],
      [...noRecordsGap, ...codingGap],
    ),
    metric(
      'variance',
      'Remaining against plan',
      stated ? report.totalVariance : null,
      'derived',
      'Planned spending minus actual spending; negative means over plan.',
      ['read:budget', 'read:transactions'],
      [...noRecordsGap, ...codingGap],
    ),
  ];
  return { sources, metrics };
}

export function buildBudgetVsActualSnapshot(
  request: BudgetVsActualSnapshotRequest,
): BudgetVsActualSnapshotResult {
  try {
    const { artifactId, setup, brand } = structuredClone(request);
    const issues: string[] = [];
    for (const field of ['recipient', 'preparer', 'reviewer'] as const)
      if (!setup[field].trim()) issues.push(`The report ${field} is not selected.`);
    const report = buildBudgetVsActual({
      budget: request.budget,
      lines: request.lines,
      programs: request.programs,
      transactions: request.transactions,
      fiscalYearStartMonth: setup.fiscalYearStartMonth,
      now: new Date(setup.confirmedAt),
    });
    const { sources, metrics } = figures(request, report);
    issues.push(...report.issues);
    const uniqueIssues = [...new Set(issues)];
    const doc: ReportSnapshot = {
      type: 'doc',
      attrs: {
        reporting: {
          schemaVersion: 1,
          reportId: artifactId,
          title: `Budget vs Actual, ${report.period.label}`,
          scope: {
            nonprofitId: setup.nonprofitId,
            grantId: null,
            programIds: report.rows.filter((row) => row.kind === 'program').map((row) => row.key),
            reportFamily: 'budget-vs-actual',
            periodStart: report.period.start,
            periodEnd: report.period.end,
            bounds: 'inclusive',
            recipient: setup.recipient,
            dueOn: null,
            preparer: setup.preparer,
            reviewer: setup.reviewer,
          },
          template: {
            ...BUDGET_VS_ACTUAL_TEMPLATE,
            requiredFields: [...BUDGET_VS_ACTUAL_TEMPLATE.requiredFields],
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
          `Draft prepared from the active budget "${request.budget.name}" and the expenses recorded for ${report.period.label}. Review the coding gaps before sharing.`,
        ),
        heading('Summary'),
        ...metrics.map((m): ReportNode => ({ type: 'reportMetric', attrs: { metricId: m.id } })),
        heading('By program'),
        programTable(report, setup.currency),
        heading('Notes on variances'),
        paragraph(''),
        heading('Coding and sources'),
        ...(uniqueIssues.length
          ? uniqueIssues.map(paragraph)
          : [
              paragraph(
                'Every expense in the period is coded to a program and the budget has a period.',
              ),
            ]),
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
