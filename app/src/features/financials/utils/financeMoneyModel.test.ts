import { describe, expect, it } from 'vitest';
import type { FinanceMoneyInput, FinanceMoneySource } from './financeMoneyContract';
import {
  financeCurrencyScale,
  normalizeFinanceMoney,
  parseFinanceDecimal,
} from './financeMoneyModel';
import { reconcileFinanceMoney, type FinanceSourceRead } from './financeReconciliationModel';

const record = (overrides: Partial<FinanceMoneyInput> = {}): FinanceMoneyInput => ({
  id: 'txn-1',
  nonprofitId: 'org-1',
  sourceReadId: 'ledger',
  sourceField: 'financial_transactions.amount',
  amount: '12.34',
  currency: 'USD',
  currencyEvidence: 'provider_record',
  sourceSystem: 'quickbooks',
  sourceRecordId: 'purchase-1',
  effectiveDate: '2026-09-05',
  ...overrides,
});

describe('exact finance decimal parsing', () => {
  it.each([
    ['0', 2, 0n],
    ['-0.00', 2, 0n],
    ['0.29', 2, 29n],
    ['+12.3400', 2, 1234n],
    ['-12.34', 2, -1234n],
    ['1.234', 3, 1234n],
    ['1.2345', 4, 12345n],
    ['90', 0, 90n],
  ] as const)('parses %s at scale %s without floating arithmetic', (value, scale, units) => {
    expect(parseFinanceDecimal(value, scale)).toEqual({ units, issue: null });
  });
  it.each([
    null,
    undefined,
    '',
    ' ',
    '1,234.00',
    '12USD',
    '1e2',
    '.2',
    '1.',
    NaN,
    Infinity,
    {},
    true,
  ])('rejects malformed input %s', (amount) =>
    expect(parseFinanceDecimal(amount, 2).units).toBeNull(),
  );
  it('does not round excess precision or a floating-point tail', () => {
    expect(parseFinanceDecimal('1.001', 2).issue).toBe('fraction_precision');
    expect(parseFinanceDecimal(0.1 + 0.2, 2).issue).toBe('fraction_precision');
    expect(parseFinanceDecimal('90.01', 0).issue).toBe('fraction_precision');
  });
  it('requires strings when numeric input cannot preserve storage precision', () => {
    expect(parseFinanceDecimal(90071992547409.92, 2).issue).toBe('unsafe_number');
    expect(parseFinanceDecimal('90071992547409.92', 2)).toEqual({
      units: 9007199254740992n,
      issue: null,
    });
  });
  it('rejects ambiguous decimal numbers before the scaled safe-integer boundary', () => {
    const amount = Number('70368744177664.01');
    expect(parseFinanceDecimal(amount, 2).issue).toBe('unsafe_number');
    const sourceField = 'pledges.total_amount';
    expect(normalizeFinanceMoney(record({ sourceField, amount })).amountMinor).toBeNull();
    expect(
      normalizeFinanceMoney(record({ sourceField, amount: '70368744177664.01' })).amountMinor,
    ).toBe(7036874417766401);
  });
});

describe('verified currency denominations', () => {
  it.each([
    ['usd', 2],
    ['CAD', 2],
    ['EUR', 2],
    ['JPY', 0],
    ['ISK', 0],
    ['UGX', 0],
    ['BHD', 3],
    ['KWD', 3],
    ['CLF', 4],
    ['UYW', 4],
  ] as const)('recognizes %s scale %s', (code, scale) => {
    expect(financeCurrencyScale(code)).toBe(scale);
  });
  it.each([null, '', ' USD ', 'US', 'ZZZ', 'XXX', 'XAU', 'BGN'])(
    'does not invent support for %s',
    (code) => {
      expect(financeCurrencyScale(code)).toBeNull();
    },
  );
});

describe('persisted finance amount contracts', () => {
  it.each([
    ['financial_transactions.amount', '12.34', 1234, 'major'],
    ['vendor_invoices.amount', 1234, 1234, 'fixed_hundredths'],
    ['expense_requests.amount', 1234, 1234, 'fixed_hundredths'],
    ['donations.amount', '12.34', 1234, 'major'],
    ['financial_accounts.balance', '12.34', 1234, 'major'],
    ['plaid_accounts.balance_current', '12.34', 1234, 'major'],
    ['pledges.total_amount', '12.34', 1234, 'major'],
    ['pledges.received_amount', '12.34', 1234, 'major'],
    ['pledges.balance_amount', '12.34', 1234, 'major'],
    ['pledges.present_value', '12.34', 1234, 'major'],
    ['pledge_installments.amount', '12.34', 1234, 'major'],
    ['pledge_installments.received_amount', '12.34', 1234, 'major'],
    ['payroll_allocations.gross_amount', '12.34', 1234, 'major'],
  ] as const)('normalizes %s exactly once', (sourceField, amount, amountMinor, persistedUnit) => {
    expect(normalizeFinanceMoney(record({ sourceField, amount }))).toMatchObject({
      status: 'known',
      amountMinor,
      currency: 'USD',
      currencyScale: 2,
      contract: { persistedUnit },
      issues: [],
    });
  });
  it('preserves the original inputs and evidence instead of replacing them with a formatted value', () => {
    const input = record({ amount: '-12.34', currency: 'cad' });
    const value = normalizeFinanceMoney(input);
    expect(value.source).toEqual(input);
    expect(value).toMatchObject({ amountMinor: -1234, currency: 'CAD' });
  });
  it('keeps a zero distinct from unknown currency and missing amount', () => {
    expect(normalizeFinanceMoney(record({ amount: 0 })).amountMinor).toBe(0);
    expect(normalizeFinanceMoney(record({ amount: null })).status).toBe('withheld');
    expect(normalizeFinanceMoney(record({ amount: 0, currency: null }))).toMatchObject({
      status: 'withheld',
      amountMinor: null,
      currency: null,
      issues: ['currency_unknown'],
    });
  });
  it.each(['unknown', null] as const)(
    'withholds a default currency without evidence %s',
    (currencyEvidence) => {
      const value = normalizeFinanceMoney(record({ currencyEvidence }));
      expect(value.amountMinor).toBeNull();
      expect(value.issues).toContain('currency_evidence_missing');
    },
  );
  it('distinguishes source currency shape from recognized denomination', () => {
    expect(normalizeFinanceMoney(record({ currency: 'ZZZ' }))).toMatchObject({
      status: 'withheld',
      currency: 'ZZZ',
      currencyScale: null,
      issues: ['currency_unsupported'],
    });
  });
  it('separates legacy storage hundredths from zero-decimal currency minor units', () => {
    expect(
      normalizeFinanceMoney(
        record({ sourceField: 'vendor_invoices.amount', amount: 9000, currency: 'JPY' }),
      ),
    ).toMatchObject({
      status: 'known',
      amountMinor: 90,
      currencyScale: 0,
      contract: { persistedScale: 2 },
    });
    expect(
      normalizeFinanceMoney(
        record({ sourceField: 'vendor_invoices.amount', amount: 9001, currency: 'JPY' }),
      ),
    ).toMatchObject({ status: 'withheld', amountMinor: null, issues: ['currency_precision'] });
    expect(normalizeFinanceMoney(record({ amount: '90.00', currency: 'JPY' })).amountMinor).toBe(
      90,
    );
  });
  it('respects three and four denomination digits without changing storage precision', () => {
    expect(normalizeFinanceMoney(record({ amount: '1.23', currency: 'BHD' })).amountMinor).toBe(
      1230,
    );
    expect(normalizeFinanceMoney(record({ amount: '1.23', currency: 'CLF' })).amountMinor).toBe(
      12300,
    );
    expect(normalizeFinanceMoney(record({ amount: '1.234', currency: 'BHD' })).issues).toContain(
      'storage_precision',
    );
    expect(
      normalizeFinanceMoney(record({ amount: 1234.5, sourceField: 'vendor_invoices.amount' }))
        .issues,
    ).toContain('storage_precision');
  });
  it.each([
    ['financial_transactions.amount', '10000000000.00'],
    ['donations.amount', '100000000.00'],
    ['financial_accounts.balance', '1000000000000.00'],
    ['plaid_accounts.balance_current', '10000000000000.00'],
    ['pledges.total_amount', '100000000000000.00'],
    ['payroll_allocations.gross_amount', '10000000000000000.00'],
    ['vendor_invoices.amount', 2147483648],
    ['expense_requests.amount', -2147483649],
  ] as const)('enforces actual SQL bounds for %s', (sourceField, amount) => {
    expect(normalizeFinanceMoney(record({ sourceField, amount })).issues).toContain(
      'storage_range',
    );
  });
  it('accepts both signed int32 boundaries and refuses unsafe public numbers', () => {
    expect(
      normalizeFinanceMoney(record({ sourceField: 'vendor_invoices.amount', amount: 2147483647 }))
        .amountMinor,
    ).toBe(2147483647);
    expect(
      normalizeFinanceMoney(record({ sourceField: 'expense_requests.amount', amount: -2147483648 }))
        .amountMinor,
    ).toBe(-2147483648);
    expect(
      normalizeFinanceMoney(
        record({ sourceField: 'payroll_allocations.gross_amount', amount: '90071992547409.92' }),
      ).issues,
    ).toContain('unsafe_amount');
  });
  it('rejects unidentifiable records and an unknown source contract', () => {
    expect(normalizeFinanceMoney(record({ id: '' })).issues).toContain('missing_lineage');
    expect(
      normalizeFinanceMoney(record({ sourceField: 'pledges.amount' as FinanceMoneySource })).issues,
    ).toContain('invalid_source');
  });
  it('does not multiply an already allocated payroll share by its percentage', () => {
    const input = {
      ...record({ sourceField: 'payroll_allocations.gross_amount', amount: '250.00' }),
      allocation_pct: 25,
    };
    expect(normalizeFinanceMoney(input).amountMinor).toBe(25000);
  });
  it('combines the same balance measure only after explicit source reconciliation', () => {
    const records = [
      normalizeFinanceMoney(record({ sourceField: 'financial_accounts.balance' })),
      normalizeFinanceMoney(
        record({
          id: 'bank',
          sourceReadId: 'bank',
          sourceRecordId: 'account-2',
          sourceField: 'plaid_accounts.balance_current',
        }),
      ),
    ];
    const sourceReads: FinanceSourceRead[] = records.map(({ source }) => ({
      id: source.sourceReadId,
      nonprofitId: source.nonprofitId,
      sourceField: source.sourceField,
      status: 'complete',
      authorized: true,
      sourcePresent: true,
      rowCount: 1,
      currency: 'USD',
      currencyEvidence: 'source_configuration',
      period: null,
      asOf: '2026-09-30',
      dateField: 'as_of',
      sourceRunId: null,
    }));
    const value = reconcileFinanceMoney({
      nonprofitId: 'org-1',
      currency: 'USD',
      records,
      sourceReads,
      basis: {
        kind: 'position',
        reference: 'verified-account-reconciliation-1',
        reconciliation: 'reconciled',
        sourceReadIds: ['ledger', 'bank'],
        period: null,
        overlap: 'verified_disjoint',
      },
    });
    expect(value).toMatchObject({ status: 'known', amountMinor: 2468, currency: 'USD' });
  });
});
