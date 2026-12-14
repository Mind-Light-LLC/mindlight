import { describe, expect, it } from 'vitest';
import {
  ACCOUNTING_SOURCE_CLASSES,
  attachSourceMetadata,
  evaluateOperatingFigureSource,
  formatAccountingSourceLabel,
  isAccountingSourceClass,
  isFunderOperatingSource,
  isValidTaxYear,
  makeReportFigure,
  resolveRowOrInputSource,
  validateSourceAttribution,
  type AccountingSourceClass,
  type FinancialSourceAttribution,
} from './sourceClass';
import type { ReportFigure } from './types';

describe('sourceClass type guards and constants', () => {
  it('lists all four canonical accounting source classes', () => {
    expect(ACCOUNTING_SOURCE_CLASSES).toEqual([
      'audited_financials',
      'ledger_actuals',
      'board_approved_budget',
      'tax_filing_990',
    ]);
  });

  it('recognizes valid accounting source classes and rejects unknown values', () => {
    for (const cls of ACCOUNTING_SOURCE_CLASSES) {
      expect(isAccountingSourceClass(cls)).toBe(true);
    }
    expect(isAccountingSourceClass('estimated_guess')).toBe(false);
    expect(isAccountingSourceClass('')).toBe(false);
    expect(isAccountingSourceClass(null)).toBe(false);
    expect(isAccountingSourceClass(undefined)).toBe(false);
    expect(isAccountingSourceClass(990)).toBe(false);
  });

  it('allows GAAP and budget sources for operating reports while forbidding tax_filing_990', () => {
    expect(isFunderOperatingSource('audited_financials')).toBe(true);
    expect(isFunderOperatingSource('ledger_actuals')).toBe(true);
    expect(isFunderOperatingSource('board_approved_budget')).toBe(true);
    expect(isFunderOperatingSource('tax_filing_990')).toBe(false);
  });

  it('validates four-digit integer tax years between 1990 and 2100 inclusive', () => {
    expect(isValidTaxYear(1990)).toBe(true);
    expect(isValidTaxYear(2024)).toBe(true);
    expect(isValidTaxYear(2100)).toBe(true);
    expect(isValidTaxYear(1989)).toBe(false);
    expect(isValidTaxYear(2101)).toBe(false);
    expect(isValidTaxYear(2024.5)).toBe(false);
    expect(isValidTaxYear(Number.NaN)).toBe(false);
    expect(isValidTaxYear('2024')).toBe(false);
    expect(isValidTaxYear(null)).toBe(false);
  });
});

describe('formatAccountingSourceLabel and validateSourceAttribution', () => {
  it('formats operating labels with optional fiscal year', () => {
    expect(formatAccountingSourceLabel({ sourceClass: 'audited_financials' })).toBe(
      'Audited financial statements',
    );
    expect(
      formatAccountingSourceLabel({ sourceClass: 'audited_financials', fiscalYear: 2025 }),
    ).toBe('Audited financial statements (FY 2025)');
    expect(formatAccountingSourceLabel({ sourceClass: 'ledger_actuals', fiscalYear: null })).toBe(
      'Ledger actuals',
    );
    expect(
      formatAccountingSourceLabel({ sourceClass: 'board_approved_budget', fiscalYear: 2026 }),
    ).toBe('Board-approved budget (FY 2026)');
  });

  it('formats Form 990 labels with required taxYear and throws when taxYear is missing', () => {
    expect(formatAccountingSourceLabel({ sourceClass: 'tax_filing_990', taxYear: 2023 })).toBe(
      'IRS Form 990 tax filing (TY 2023)',
    );
    expect(() => formatAccountingSourceLabel({ sourceClass: 'tax_filing_990' })).toThrow(/taxYear/);
    expect(() =>
      formatAccountingSourceLabel({ sourceClass: 'tax_filing_990', taxYear: 1850 }),
    ).toThrow(/taxYear/);
  });

  it('validates attributions across operating, valid 990, unlabeled 990, and unknown classes', () => {
    expect(
      validateSourceAttribution({ sourceClass: 'board_approved_budget', fiscalYear: 2026 }),
    ).toEqual({
      valid: true,
      label: 'Board-approved budget (FY 2026)',
      errors: [],
    });

    expect(
      validateSourceAttribution({
        sourceClass: 'tax_filing_990',
        taxYear: 2024,
        label: '   ',
      }),
    ).toEqual({
      valid: true,
      label: 'IRS Form 990 tax filing (TY 2024)',
      errors: [],
    });

    expect(
      validateSourceAttribution({
        sourceClass: 'tax_filing_990',
        taxYear: 2024,
        label: 'Prior revenue per IRS Form 990 tax filing (TY 2024)',
      }).valid,
    ).toBe(true);

    const missingLabel = validateSourceAttribution({
      sourceClass: 'tax_filing_990',
      taxYear: 2024,
      label: 'Annual operating budget $500,000',
    });
    expect(missingLabel.valid).toBe(false);
    expect(missingLabel.label).toBe('IRS Form 990 tax filing (TY 2024)');
    expect(missingLabel.errors[0]).toContain('Form 990 attribution label must include');

    const missingYear = validateSourceAttribution({ sourceClass: 'tax_filing_990', taxYear: null });
    expect(missingYear.valid).toBe(false);
    expect(missingYear.label).toBeNull();
    expect(missingYear.errors[0]).toContain('taxYear');

    const invalidClass = validateSourceAttribution({
      sourceClass: 'unverified_spreadsheet' as AccountingSourceClass,
    } satisfies FinancialSourceAttribution);
    expect(invalidClass.valid).toBe(false);
    expect(invalidClass.errors[0]).toContain('Invalid accounting source class');
  });
});

describe('evaluateOperatingFigureSource and resolveRowOrInputSource', () => {
  it('returns unblocked check when no sourceClass is provided or an operating source is used', () => {
    expect(evaluateOperatingFigureSource()).toEqual({
      blocked: false,
      sourceLabel: null,
      gaps: [],
      warnings: [],
    });

    const operating = evaluateOperatingFigureSource('ledger_actuals', 2026);
    expect(operating).toEqual({
      blocked: false,
      sourceClass: 'ledger_actuals',
      taxYear: 2026,
      sourceLabel: 'Ledger actuals (FY 2026)',
      gaps: [],
      warnings: [],
    });
  });

  it('blocks tax_filing_990 with tailored gap copy depending on whether taxYear is valid', () => {
    const withYear = evaluateOperatingFigureSource('tax_filing_990', 2024);
    expect(withYear.blocked).toBe(true);
    expect(withYear.sourceLabel).toBe('IRS Form 990 tax filing (TY 2024)');
    expect(withYear.gaps[0]?.severity).toBe('blocking');
    expect(withYear.gaps[0]?.statement).toContain('IRS Form 990 tax filing (TY 2024)');
    expect(withYear.gaps[0]?.remedy).toContain('Replace Form 990');

    const withoutYear = evaluateOperatingFigureSource('tax_filing_990', null);
    expect(withoutYear.blocked).toBe(true);
    expect(withoutYear.sourceLabel).toBeNull();
    expect(withoutYear.gaps[0]?.statement).toContain('four-digit tax year (TY <year>)');
  });

  it('prioritizes any row citing tax_filing_990 over explicit operating overrides', () => {
    const check = resolveRowOrInputSource(
      'ledger_actuals',
      'audited_financials',
      [{ sourceClass: 'ledger_actuals' }, { sourceClass: 'tax_filing_990', taxYear: 2023 }],
      2026,
    );
    expect(check.blocked).toBe(true);
    expect(check.sourceClass).toBe('tax_filing_990');
    expect(check.taxYear).toBe(2023);
  });

  it('falls back through explicit, fallback, and row metadata when no row cites Form 990', () => {
    const fromRow = resolveRowOrInputSource(
      undefined,
      undefined,
      [{}, { sourceClass: 'audited_financials', taxYear: 2025 }],
      undefined,
    );
    expect(fromRow.blocked).toBe(false);
    expect(fromRow.sourceClass).toBe('audited_financials');
    expect(fromRow.sourceLabel).toBe('Audited financial statements (FY 2025)');

    const fromFallback = resolveRowOrInputSource(
      'board_approved_budget',
      'ledger_actuals',
      [],
      2026,
    );
    expect(fromFallback.sourceClass).toBe('board_approved_budget');
    expect(fromFallback.taxYear).toBe(2026);
  });
});

describe('attachSourceMetadata and makeReportFigure', () => {
  it('leaves figure untouched without sourceClass and overrides gaps when sourceCheck is blocked', () => {
    const baseCheck = evaluateOperatingFigureSource();
    const unblockedFig = makeReportFigure({
      key: 'spent',
      label: 'Spent',
      value: 1200,
      display: '$1,200',
      formula: 'sum(spend)',
      sources: [],
      gaps: [{ severity: 'note', statement: 'Informational note' }],
      asOf: '2026-12-01T00:00:00.000Z',
      sourceCheck: baseCheck,
    });
    expect(unblockedFig.sourceClass).toBeUndefined();
    expect(unblockedFig.provenance.id).toBe('funder_report.spent');
    expect(unblockedFig.provenance.gaps).toEqual([
      { severity: 'note', statement: 'Informational note' },
    ]);

    const untouched: ReportFigure = attachSourceMetadata(unblockedFig, baseCheck);
    expect(untouched).toBe(unblockedFig);

    const blockedCheck = evaluateOperatingFigureSource('tax_filing_990', 2024);
    const blockedFig = makeReportFigure({
      key: 'spent',
      label: 'Spent',
      value: null,
      display: 'Not recorded',
      formula: 'sum(spend)',
      sources: [],
      gaps: [{ severity: 'note', statement: 'Superseded note' }],
      asOf: '2026-12-01T00:00:00.000Z',
      sourceCheck: blockedCheck,
    });
    expect(blockedFig.sourceClass).toBe('tax_filing_990');
    expect(blockedFig.taxYear).toBe(2024);
    expect(blockedFig.provenance.gaps).toEqual(blockedCheck.gaps);
  });
});
