import { isBlocked } from '@lib/provenance/types';
import {
  evaluateOperatingFigureSource,
  makeReportFigure,
  resolveRowOrInputSource,
  type OperatingSourceCheck,
} from './sourceClass';
import type { FunderReportInput, FunderReportModel, OutcomeLine, ReportFigure } from './types';
export {
  ACCOUNTING_SOURCE_CLASSES,
  BUDGET_SCHEDULE_CATEGORIES,
  computeStructuredBudgetTotals,
  formatAccountingSourceLabel,
  isAccountingSourceClass,
  isFunderOperatingSource,
  isValidTaxYear,
  validateSourceAttribution,
  type AccountingSourceClass,
  type BudgetScheduleCategory,
  type FunderReportInput,
  type FunderReportModel,
  type StructuredBudgetLineItem,
  type StructuredBudgetRollupResult,
  type StructuredBudgetSchedule,
} from './types';

const NOT_RECORDED = 'Not recorded';

export function formatMoney(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return NOT_RECORDED;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return NOT_RECORDED;
  return Math.round(value).toLocaleString('en-US');
}

/** Matches the grant snapshot workflow's two-decimal currency contract. */
function exactCents(amount: number | null): number | null {
  if (amount === null || !Number.isFinite(amount) || amount < 0) return null;
  const decimal = String(amount).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!decimal) return null;
  const cents = BigInt(decimal[1]) * 100n + BigInt((decimal[2] ?? '').padEnd(2, '0'));
  return cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : null;
}

function moneyFromCents(cents: number): number | null {
  if (!Number.isSafeInteger(cents)) return null;
  const magnitude = Math.abs(cents);
  const amount = magnitude / 100;
  if (exactCents(amount) !== magnitude) return null;
  return cents < 0 ? -amount : amount;
}

/** Sum, or null when there is nothing to sum. An empty set is unknown, not zero. */
function sumOrNull(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  let totalCents = 0;
  for (const value of values) {
    const cents = exactCents(value);
    if (cents === null) return null;
    totalCents += cents;
    if (!Number.isSafeInteger(totalCents)) return null;
  }
  return moneyFromCents(totalCents);
}

function periodLabel(start: string | null, end: string | null): string {
  if (!start && !end) return 'Period not recorded';
  if (start && end) return `${start} to ${end}`;
  return start ? `From ${start}` : `Through ${end}`;
}

/**
 * Build the report. Every branch that cannot support a number returns null and a
 * gap rather than a zero.
 */
export function buildFunderReport(input: FunderReportInput): FunderReportModel {
  const programNames = new Map(input.programs.map((p) => [p.id, p.name]));
  const approved = input.allocations.filter((a) => a.status === 'approved');

  const awardSource = evaluateOperatingFigureSource(
    input.awardSourceClass ?? input.sourceClass,
    input.taxYear,
  );
  const allocSource = resolveRowOrInputSource(
    input.allocationSourceClass,
    input.sourceClass,
    approved,
    input.taxYear,
  );
  const spendSource = resolveRowOrInputSource(
    input.spendSourceClass,
    input.sourceClass,
    input.spend,
    input.taxYear,
  );
  const remainingSource: OperatingSourceCheck = awardSource.blocked
    ? awardSource
    : spendSource.blocked
      ? spendSource
      : evaluateOperatingFigureSource(
          spendSource.sourceClass ?? awardSource.sourceClass,
          input.taxYear,
        );

  const rawAwardedCents = awardSource.blocked ? null : exactCents(input.amountAwarded);
  const awarded = rawAwardedCents === null ? null : input.amountAwarded;
  const allocated =
    !allocSource.blocked && input.allocationReadStatus === 'complete'
      ? sumOrNull(approved.map((a) => a.allocated_amount))
      : null;

  const spendIssues = [...(input.spendingIssues ?? [])];
  if (allocated === null && !allocSource.blocked) {
    spendIssues.push('A complete, approved allocation scope is required for grant spending.');
  }
  if (allocSource.blocked) {
    spendIssues.push(...allocSource.warnings);
  }
  if (spendSource.blocked) {
    for (const w of spendSource.warnings) {
      if (!spendIssues.includes(w)) spendIssues.push(w);
    }
  }
  if (input.spendReadStatus !== 'complete') {
    spendIssues.push(
      'The spending source has not been read completely. Refresh and reconcile the source records.',
    );
  }

  const spent = spendIssues.length
    ? null
    : input.spend.length === 0
      ? 0
      : sumOrNull(input.spend.map((s) => s.amount));
  const spentCents = exactCents(spent);
  const remaining =
    !remainingSource.blocked &&
    input.spendBasis === 'project-to-date' &&
    rawAwardedCents !== null &&
    spentCents !== null
      ? moneyFromCents(rawAwardedCents - spentCents)
      : null;

  const figures: ReportFigure[] = [
    makeReportFigure({
      key: 'awarded',
      label: 'Amount awarded',
      value: awarded,
      display: formatMoney(awarded),
      formula: 'The award amount recorded on the grant.',
      sources: [
        {
          label: awardSource.sourceLabel ?? 'The grant record in your workspace',
          kind: awardSource.blocked ? 'public' : 'workspace',
          detail: 'Explicit award evidence required; requested amounts are not awards.',
        },
      ],
      gaps:
        awarded === null
          ? [
              {
                severity: 'blocking',
                statement: 'No award amount is recorded on this grant.',
                remedy: 'Add the awarded amount to the grant before sending this report.',
              },
            ]
          : [],
      asOf: input.asOf,
      sourceCheck: awardSource,
    }),
    makeReportFigure({
      key: 'allocated',
      label: 'Committed to programs',
      value: allocated,
      display: formatMoney(allocated),
      formula:
        'The sum of approved allocations of this grant to programs. Proposed allocations are excluded.',
      sources: [
        {
          label: allocSource.sourceLabel ?? 'Grant allocations you approved',
          kind: allocSource.blocked ? 'public' : 'workspace',
          detail: 'grant_allocations',
          rowCount: approved.length,
        },
      ],
      gaps:
        allocated === null
          ? [
              {
                severity: 'blocking',
                statement: 'Approved allocation coverage is missing, incomplete, or invalid.',
                remedy: 'Allocate the grant to the programs it funds, then approve the allocation.',
              },
            ]
          : [],
      asOf: input.asOf,
      sourceCheck: allocSource,
    }),
    makeReportFigure({
      key: 'spent',
      label: 'Spent in reporting period',
      value: spent,
      display: formatMoney(spent),
      formula:
        'The sum of recorded expenses attributed to this organization, grant and approved allocation within the reporting period. Program totals alone are insufficient.',
      sources: [
        {
          label:
            spendSource.sourceLabel ?? 'Expenses attributed to this grant and reporting period',
          kind: spendSource.blocked ? 'public' : 'workspace',
          detail: 'financial_transactions',
          rowCount: input.spend.length,
        },
      ],
      gaps: spendIssues.length
        ? spendIssues.map((statement) => ({
            severity: 'blocking' as const,
            statement,
            remedy: 'Review the source records and refresh this report.',
          }))
        : spent === null
          ? [
              {
                severity: 'blocking',
                statement:
                  'No supported expense amount is recorded for this grant and reporting period.',
                remedy:
                  'Review the grant and allocation coding, report dates, and source completeness.',
              },
            ]
          : [],
      asOf: input.asOf,
      sourceCheck: spendSource,
    }),
    makeReportFigure({
      key: 'remaining',
      label: 'Remaining',
      value: remaining,
      display: formatMoney(remaining),
      formula: 'Amount awarded minus spending to date.',
      sources: [
        {
          label: 'The grant record in your workspace',
          kind: 'workspace',
          detail: 'Explicit award evidence required; requested amounts are not awards.',
        },
        {
          label: 'Expenses attributed to this grant and reporting period',
          kind: 'workspace',
          detail: 'financial_transactions',
        },
      ],
      gaps:
        remaining === null
          ? [
              {
                severity: 'blocking',
                statement:
                  'Remaining funding needs a confirmed award and complete spending since the project began. A period subtotal cannot establish it.',
              },
            ]
          : [],
      asOf: input.asOf,
      sourceCheck: remainingSource,
    }),
  ];

  const outcomes: OutcomeLine[] = input.outcomes.map((o) => {
    const achieved = Number.isFinite(o.metric_achieved as number) ? o.metric_achieved : null;
    const target = Number.isFinite(o.metric_target as number) ? o.metric_target : null;
    const percentOfTarget =
      achieved !== null && target !== null && target > 0 ? (achieved / target) * 100 : null;
    return {
      metricName: o.metric_name,
      programName: o.program_id ? (programNames.get(o.program_id) ?? null) : null,
      target,
      achieved,
      unit: o.metric_unit,
      percentOfTarget,
      achievedDisplay: formatCount(achieved),
      targetDisplay: formatCount(target),
      attribution: o.source_attribution,
      fromFieldReport: o.source_attribution.startsWith('field_proposal:'),
    };
  });

  const sourceWarnings = [
    ...new Set([...awardSource.warnings, ...allocSource.warnings, ...spendSource.warnings]),
  ];

  return {
    organizationName: input.organizationName,
    funderName: input.funderName || 'Funder not recorded',
    grantTitle: input.grantTitle || 'Grant title not recorded',
    periodLabel: periodLabel(input.periodStart, input.periodEnd),
    figures,
    outcomes,
    narrative: {
      activities: input.narrative?.activities?.trim() || null,
      challenges: input.narrative?.challenges?.trim() || null,
    },
    blockedLabels: [
      ...figures.filter((f) => isBlocked(f.provenance)).map((f) => f.label),
      ...(input.scopeIssues ?? []),
    ],
    ...(input.sourceClass !== undefined ? { sourceClass: input.sourceClass } : {}),
    ...(input.taxYear !== undefined ? { taxYear: input.taxYear } : {}),
    ...(sourceWarnings.length > 0 ? { sourceWarnings } : {}),
    asOf: input.asOf,
  };
}
