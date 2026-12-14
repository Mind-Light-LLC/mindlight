import type { FigureProvenance } from '@lib/provenance/types';
import type { AccountingSourceClass } from './sourceClass';

export {
  ACCOUNTING_SOURCE_CLASSES,
  evaluateOperatingFigureSource,
  formatAccountingSourceLabel,
  isAccountingSourceClass,
  isFunderOperatingSource,
  isValidTaxYear,
  resolveRowOrInputSource,
  validateSourceAttribution,
  type AccountingSourceClass,
  type FinancialSourceAttribution,
  type OperatingSourceCheck,
} from './sourceClass';
export {
  BUDGET_SCHEDULE_CATEGORIES,
  computeStructuredBudgetTotals,
  type BudgetScheduleCategory,
  type StructuredBudgetDiscrepancy,
  type StructuredBudgetLineItem,
  type StructuredBudgetRollupResult,
  type StructuredBudgetSchedule,
  type StructuredBudgetSubtotal,
} from './structuredBudget';

/** One approved allocation of grant funding to a program. */
export interface AllocationLike {
  id: string;
  program_id: string | null;
  allocated_amount: number;
  status: string;
  sourceClass?: AccountingSourceClass;
  taxYear?: number | null;
}

/** One recorded outcome. `metric_achieved` null means not recorded, never zero. */
export interface OutcomeLike {
  id: string;
  program_id: string | null;
  metric_name: string;
  metric_target: number | null;
  metric_achieved: number | null;
  metric_unit: string | null;
  source_attribution: string;
  notes?: string | null;
}

/** One expense coded to a program. */
export interface SpendLike {
  program_id: string | null;
  amount: number;
  sourceId?: string;
  allocationId?: string;
  transactionDate?: string;
  sourceClass?: AccountingSourceClass;
  taxYear?: number | null;
}

export interface ProgramLike {
  id: string;
  name: string;
}

export interface FunderReportInput {
  organizationName: string;
  funderName: string | null;
  grantTitle: string | null;
  /** What the funder awarded. Null when the award was never recorded. */
  amountAwarded: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  programs: readonly ProgramLike[];
  allocations: readonly AllocationLike[];
  outcomes: readonly OutcomeLike[];
  spend: readonly SpendLike[];
  spendReadStatus?: 'complete' | 'partial' | 'failed' | 'unverified';
  allocationReadStatus?: 'complete' | 'partial' | 'failed' | 'unverified';
  spendBasis?: 'reporting-period' | 'project-to-date';
  spendingIssues?: readonly string[];
  scopeIssues?: readonly string[];
  /** Accounting provenance class for report financial figures. */
  sourceClass?: AccountingSourceClass;
  /** Four-digit tax/fiscal year associated with `sourceClass` (required for `tax_filing_990`). */
  taxYear?: number | null;
  awardSourceClass?: AccountingSourceClass;
  allocationSourceClass?: AccountingSourceClass;
  spendSourceClass?: AccountingSourceClass;
  /** Written by a person. Never generated, never inferred from the data. */
  narrative?: { activities?: string; challenges?: string };
  asOf: string;
}

/**
 * A figure as it will print. `value` null means not answerable; `display` is what
 * the PDF writes, so the number and its words can never disagree.
 */
export interface ReportFigure {
  key: string;
  label: string;
  value: number | null;
  display: string;
  provenance: FigureProvenance;
  sourceClass?: AccountingSourceClass;
  taxYear?: number | null;
}

export interface OutcomeLine {
  metricName: string;
  programName: string | null;
  target: number | null;
  achieved: number | null;
  unit: string | null;
  /** Null unless BOTH target and achieved are recorded and the target is positive. */
  percentOfTarget: number | null;
  achievedDisplay: string;
  targetDisplay: string;
  /** Where the figure came from, verbatim from `source_attribution`. */
  attribution: string;
  /** Reports accepted from the field carry their own provenance sentence. */
  fromFieldReport: boolean;
}

export interface FunderReportModel {
  organizationName: string;
  funderName: string;
  grantTitle: string;
  periodLabel: string;
  figures: ReportFigure[];
  outcomes: OutcomeLine[];
  narrative: { activities: string | null; challenges: string | null };
  /** Labels of figures carrying a blocking gap. The PDF prints these as a notice. */
  blockedLabels: string[];
  sourceClass?: AccountingSourceClass;
  taxYear?: number | null;
  sourceWarnings?: string[];
  asOf: string;
}
