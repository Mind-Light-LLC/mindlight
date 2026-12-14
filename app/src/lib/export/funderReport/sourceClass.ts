import type { ProvenanceGap, ProvenanceSource } from '@lib/provenance/types';
import type { ReportFigure } from './types';

export const ACCOUNTING_SOURCE_CLASSES = [
  'audited_financials',
  'ledger_actuals',
  'board_approved_budget',
  'tax_filing_990',
] as const;

export type AccountingSourceClass = (typeof ACCOUNTING_SOURCE_CLASSES)[number];

const SOURCE_SET: ReadonlySet<string> = new Set(ACCOUNTING_SOURCE_CLASSES);

export function isAccountingSourceClass(value: unknown): value is AccountingSourceClass {
  return typeof value === 'string' && SOURCE_SET.has(value);
}

/** True for accounting sources permitted in operating grant budgets and spend reports. */
export function isFunderOperatingSource(cls: AccountingSourceClass): boolean {
  return cls !== 'tax_filing_990';
}

export function isValidTaxYear(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1990 && value <= 2100;
}

export interface FinancialSourceAttribution {
  sourceClass: AccountingSourceClass;
  taxYear?: number | null;
  fiscalYear?: number | null;
  label?: string | null;
}

const OPERATING_LABELS: Record<Exclude<AccountingSourceClass, 'tax_filing_990'>, string> = {
  audited_financials: 'Audited financial statements',
  ledger_actuals: 'Ledger actuals',
  board_approved_budget: 'Board-approved budget',
};

export function formatAccountingSourceLabel(attr: FinancialSourceAttribution): string {
  if (attr.sourceClass === 'tax_filing_990') {
    if (!isValidTaxYear(attr.taxYear)) {
      throw new Error(
        'IRS Form 990 tax-filing figures require an explicit four-digit taxYear (TY <year>).',
      );
    }
    return `IRS Form 990 tax filing (TY ${attr.taxYear})`;
  }
  const fy = isValidTaxYear(attr.fiscalYear) ? ` (FY ${attr.fiscalYear})` : '';
  return `${OPERATING_LABELS[attr.sourceClass]}${fy}`;
}

export function validateSourceAttribution(attr: FinancialSourceAttribution): {
  valid: boolean;
  label: string | null;
  errors: string[];
} {
  if (!isAccountingSourceClass(attr.sourceClass)) {
    return {
      valid: false,
      label: null,
      errors: [`Invalid accounting source class: ${String(attr.sourceClass)}`],
    };
  }
  if (attr.sourceClass === 'tax_filing_990') {
    if (!isValidTaxYear(attr.taxYear)) {
      return {
        valid: false,
        label: null,
        errors: [
          'IRS Form 990 tax-filing figures require an explicit four-digit taxYear (TY <year>).',
        ],
      };
    }
    const label = `IRS Form 990 tax filing (TY ${attr.taxYear})`;
    if (attr.label && attr.label.trim().length > 0 && !attr.label.includes(label)) {
      return {
        valid: false,
        label,
        errors: [`Form 990 attribution label must include "${label}".`],
      };
    }
    return { valid: true, label, errors: [] };
  }
  return { valid: true, label: formatAccountingSourceLabel(attr), errors: [] };
}

export interface OperatingSourceCheck {
  blocked: boolean;
  sourceClass?: AccountingSourceClass;
  taxYear?: number | null;
  sourceLabel: string | null;
  gaps: ProvenanceGap[];
  warnings: string[];
}

const REMEDY_990 =
  'Replace Form 990 tax-filing figures with ledger actuals, audited financial statements, or a board-approved budget.';

export function evaluateOperatingFigureSource(
  sourceClass?: AccountingSourceClass,
  taxYear?: number | null,
): OperatingSourceCheck {
  if (!sourceClass) {
    return { blocked: false, sourceLabel: null, gaps: [], warnings: [] };
  }
  if (isFunderOperatingSource(sourceClass)) {
    return {
      blocked: false,
      sourceClass,
      taxYear: taxYear ?? null,
      sourceLabel: formatAccountingSourceLabel({ sourceClass, fiscalYear: taxYear }),
      gaps: [],
      warnings: [],
    };
  }
  const hasYear = isValidTaxYear(taxYear);
  const label = hasYear ? `IRS Form 990 tax filing (TY ${taxYear})` : null;
  const statement = hasYear
    ? `Operating grant report figures cannot cite ${label}; Form 990 follows IRS tax rules rather than GAAP.`
    : 'Operating grant report figures cannot cite IRS Form 990 tax-filing figures, and Form 990 figures require an explicit four-digit tax year (TY <year>).';
  return {
    blocked: true,
    sourceClass,
    taxYear: taxYear ?? null,
    sourceLabel: label,
    gaps: [{ severity: 'blocking', statement, remedy: REMEDY_990 }],
    warnings: [statement],
  };
}

export function resolveRowOrInputSource(
  explicit: AccountingSourceClass | undefined,
  fallback: AccountingSourceClass | undefined,
  rows: readonly { sourceClass?: AccountingSourceClass; taxYear?: number | null }[],
  fallbackTaxYear: number | null | undefined,
): OperatingSourceCheck {
  const row990 = rows.find((r) => r.sourceClass === 'tax_filing_990');
  if (row990) {
    return evaluateOperatingFigureSource('tax_filing_990', row990.taxYear ?? fallbackTaxYear);
  }
  const chosen = explicit ?? fallback ?? rows.find((r) => r.sourceClass !== undefined)?.sourceClass;
  const rowYear = rows.find((r) => r.taxYear != null)?.taxYear;
  return evaluateOperatingFigureSource(chosen, fallbackTaxYear ?? rowYear);
}

export function attachSourceMetadata(
  figure: ReportFigure,
  check: OperatingSourceCheck,
): ReportFigure {
  if (!check.sourceClass) return figure;
  return { ...figure, sourceClass: check.sourceClass, taxYear: check.taxYear ?? null };
}

export function makeReportFigure(args: {
  key: string;
  label: string;
  value: number | null;
  display: string;
  formula: string;
  sources: ProvenanceSource[];
  gaps: ProvenanceGap[];
  asOf: string;
  sourceCheck: OperatingSourceCheck;
}): ReportFigure {
  return attachSourceMetadata(
    {
      key: args.key,
      label: args.label,
      value: args.value,
      display: args.display,
      provenance: {
        id: `funder_report.${args.key}`,
        label: args.label,
        displayValue: args.display,
        formula: args.formula,
        sources: args.sources,
        gaps: args.sourceCheck.blocked ? args.sourceCheck.gaps : args.gaps,
        asOf: args.asOf,
      },
    },
    args.sourceCheck,
  );
}
