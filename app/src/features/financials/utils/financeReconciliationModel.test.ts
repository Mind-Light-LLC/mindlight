import { describe, expect, it } from 'vitest';
import type { FinanceMoneyInput } from './financeMoneyContract';
import { normalizeFinanceMoney } from './financeMoneyModel';
import {
  reconcileFinanceMoney,
  type FinanceAccountingBasis,
  type FinanceSourceRead,
} from './financeReconciliationModel';

const period = { start: '2026-09-01', end: '2026-09-30' };
const record = (overrides: Partial<FinanceMoneyInput> = {}) =>
  normalizeFinanceMoney({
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
const read = (overrides: Partial<FinanceSourceRead> = {}): FinanceSourceRead => ({
  id: 'ledger',
  nonprofitId: 'org-1',
  sourceField: 'financial_transactions.amount',
  status: 'complete',
  sourcePresent: true,
  authorized: true,
  rowCount: 1,
  currency: 'USD',
  currencyEvidence: 'source_configuration',
  period,
  dateField: 'transaction_date',
  asOf: '2026-09-30',
  sourceRunId: 'run-1',
  ...overrides,
});
const basis = (overrides: Partial<FinanceAccountingBasis> = {}): FinanceAccountingBasis => ({
  kind: 'accrual',
  reference: 'trial-balance-1',
  reconciliation: 'reconciled',
  sourceReadIds: ['ledger'],
  period,
  overlap: 'unknown',
  ...overrides,
});
type Input = Parameters<typeof reconcileFinanceMoney>[0];
const aggregate = (overrides: Partial<Input> = {}) =>
  reconcileFinanceMoney({
    nonprofitId: 'org-1',
    currency: 'USD',
    records: [record()],
    sourceReads: [read()],
    basis: basis(),
    ...overrides,
  });
const issuesFor = (overrides: Partial<Input>) => aggregate(overrides).issues;

describe('one explicit basis for an amount', () => {
  it('keeps the selected accounting basis and its original reconciliation status', () => {
    expect(aggregate()).toMatchObject({
      status: 'known',
      amountMinor: 1234,
      reconciliation: 'reconciled',
      basisReference: 'trial-balance-1',
      includedRecordIds: ['txn-1'],
      includedSourceReadIds: ['ledger'],
      issues: [],
    });
  });
  it('does not add receipt and payroll source copies to the ledger', () => {
    const result = aggregate({
      records: [
        record(),
        record({ id: 'donation', sourceReadId: 'donations', sourceField: 'donations.amount' }),
        record({
          id: 'payroll',
          sourceReadId: 'payroll',
          sourceField: 'payroll_allocations.gross_amount',
        }),
      ],
      sourceReads: [
        read(),
        read({ id: 'donations', sourceField: 'donations.amount' }),
        read({ id: 'payroll', sourceField: 'payroll_allocations.gross_amount' }),
      ],
    });
    expect(result).toMatchObject({
      amountMinor: 1234,
      excludedSourceReadIds: ['donations', 'payroll'],
    });
  });
  it.each(['unknown', 'unreconciled', 'not_applicable'] as const)(
    'never promotes %s into an accounting total',
    (reconciliation) => {
      expect(aggregate({ basis: basis({ reconciliation }) })).toMatchObject({
        status: 'withheld',
        amountMinor: null,
        reconciliation,
      });
    },
  );
  it('requires a known basis, stable reference, selected sources, and period', () => {
    for (const change of [
      { kind: 'unknown' },
      { reference: null },
      { sourceReadIds: [] },
      { period: null },
    ] as const) {
      expect(aggregate({ basis: basis(change) }).status).toBe('withheld');
    }
  });
  it('can expose a clearly recorded operational total without calling it cash or accrual', () => {
    const result = aggregate({
      basis: basis({ kind: 'recorded', reconciliation: 'not_applicable' }),
    });
    expect(result.status).toBe('known');
    expect(result.basisKind).toBe('recorded');
    expect(result.reconciliation).toBe('not_applicable');
  });
});

describe('source completeness and empty states', () => {
  it('allows a complete authorized source with known currency to prove empty zero', () => {
    const empty = aggregate({ records: [], sourceReads: [read({ rowCount: 0 })] });
    expect(empty).toMatchObject({ status: 'empty', amountMinor: 0, sourcePresent: true });
  });
  it.each(['partial', 'unavailable', 'not_connected'] as const)(
    'does not turn %s into zero',
    (status) => {
      expect(
        aggregate({ records: [], sourceReads: [read({ status, rowCount: 0 })] }),
      ).toMatchObject({ status: 'withheld', amountMinor: null });
    },
  );
  it('distinguishes recorded but unknown money from an absent source', () => {
    const unknown = aggregate({ records: [record({ currency: null })] });
    expect(unknown).toMatchObject({ amountMinor: null, sourcePresent: true });
    expect(
      aggregate({
        records: [],
        sourceReads: [read({ status: 'not_connected', sourcePresent: false, rowCount: 0 })],
      }),
    ).toMatchObject({ amountMinor: null, sourcePresent: false });
  });
  it('refuses unauthorized, missing, truncated, and incorrectly counted source reads', () => {
    for (const reads of [
      [],
      [read({ authorized: false })],
      [read({ rowCount: null })],
      [read({ rowCount: 2 })],
      [read({ rowCount: -1 })],
      [read({ sourcePresent: false })],
    ]) {
      expect(aggregate({ sourceReads: reads }).amountMinor).toBeNull();
    }
  });
  it('requires independent source currency evidence even for an empty result', () => {
    for (const change of [
      { currency: null },
      { currency: 'EUR' },
      { currencyEvidence: 'unknown' },
    ] as const) {
      expect(
        aggregate({ records: [], sourceReads: [read({ ...change, rowCount: 0 })] }).amountMinor,
      ).toBeNull();
    }
    expect(aggregate({ currency: null }).amountMinor).toBeNull();
  });
  it('rejects tenant and source-field mismatches instead of publishing their amounts', () => {
    expect(issuesFor({ records: [record({ nonprofitId: 'other' })] })).toContain('tenant_mismatch');
    expect(issuesFor({ sourceReads: [read({ nonprofitId: 'other' })] })).toContain(
      'tenant_mismatch',
    );
    expect(issuesFor({ sourceReads: [read({ sourceField: 'donations.amount' })] })).toContain(
      'source_mismatch',
    );
  });
});

describe('dates, overlap, and exact arithmetic', () => {
  it('requires the read and every selected record to match the requested period', () => {
    const older = { start: '2026-08-01', end: '2026-08-31' };
    expect(issuesFor({ sourceReads: [read({ period: older })] })).toContain('period_mismatch');
    expect(issuesFor({ records: [record({ effectiveDate: '2026-10-01' })] })).toContain(
      'period_mismatch',
    );
    expect(issuesFor({ records: [record({ effectiveDate: null })] })).toContain(
      'date_provenance_missing',
    );
  });
  it.each([{ asOf: null }, { dateField: '' }, { asOf: '2026-02-30' }, { asOf: 'yesterday' }])(
    'does not invent date provenance %s',
    (change) => {
      expect(issuesFor({ sourceReads: [read(change)] })).toContain('date_provenance_missing');
    },
  );
  it('refuses duplicate records and duplicate read selections', () => {
    expect(
      issuesFor({ records: [record(), record()], sourceReads: [read({ rowCount: 2 })] }),
    ).toContain('duplicate_record');
    expect(issuesFor({ basis: basis({ sourceReadIds: ['ledger', 'ledger'] }) })).toContain(
      'duplicate_source',
    );
    expect(issuesFor({ sourceReads: [read(), read()] })).toContain('duplicate_source');
  });
  it('requires verified source separation before aggregating multiple sources', () => {
    const input = {
      records: [
        record(),
        record({
          id: 'txn-2',
          sourceReadId: 'bank',
          sourceSystem: 'plaid',
          sourceRecordId: 'debit-1',
        }),
      ],
      sourceReads: [read(), read({ id: 'bank', asOf: '2026-09-29' })],
    };
    expect(
      aggregate({ ...input, basis: basis({ sourceReadIds: ['ledger', 'bank'] }) }).issues,
    ).toContain('source_overlap_unknown');
    expect(
      aggregate({
        ...input,
        basis: basis({ sourceReadIds: ['ledger', 'bank'], overlap: 'verified_disjoint' }),
      }),
    ).toMatchObject({ amountMinor: 2468, asOf: '2026-09-29' });
  });
  it('still rejects duplicate source identities even with claimed separation', () => {
    expect(
      aggregate({
        records: [record(), record({ id: 'txn-2', sourceReadId: 'second' })],
        sourceReads: [read(), read({ id: 'second' })],
        basis: basis({ sourceReadIds: ['ledger', 'second'], overlap: 'verified_disjoint' }),
      }).issues,
    ).toContain('duplicate_record');
  });
  it.each([
    ['financial_transactions.amount', 'donations.amount'],
    ['pledges.total_amount', 'pledges.balance_amount'],
  ] as const)('does not add unlike measures %s and %s', (first, second) => {
    expect(
      issuesFor({
        records: [
          record({ sourceField: first }),
          record({
            id: 'txn-2',
            sourceReadId: 'second',
            sourceField: second,
            sourceRecordId: 'p2',
          }),
        ],
        sourceReads: [read({ sourceField: first }), read({ id: 'second', sourceField: second })],
        basis: basis({
          kind: 'recorded',
          reconciliation: 'not_applicable',
          sourceReadIds: ['ledger', 'second'],
          overlap: 'verified_disjoint',
        }),
      }),
    ).toContain('incompatible_sources');
  });
  it('withholds mixed currencies without inventing an exchange rate', () => {
    expect(issuesFor({ records: [record({ currency: 'EUR' })] })).toContain('currency_mismatch');
    expect(aggregate({ records: [record({ currency: 'EUR' })] }).amountMinor).toBeNull();
  });
  it('adds exact minor units and retains signed zero totals', () => {
    const records = [
      record({ amount: '0.10' }),
      record({ id: 'txn-2', sourceRecordId: 'p2', amount: '0.20' }),
    ];
    expect(aggregate({ records, sourceReads: [read({ rowCount: 2 })] }).amountMinor).toBe(30);
    expect(aggregate({ records: [record({ amount: '0.00' })] })).toMatchObject({
      status: 'known',
      amountMinor: 0,
    });
  });
  it('withholds totals outside the safe public integer range', () => {
    const sourceField = 'payroll_allocations.gross_amount';
    const records = [
      record({ sourceField, amount: '45035996273704.96' }),
      record({ id: 'p2', sourceRecordId: 'p2', sourceField, amount: '45035996273704.96' }),
    ];
    const result = aggregate({
      records,
      sourceReads: [read({ sourceField, rowCount: 2 })],
      basis: basis({ kind: 'allocation', reconciliation: 'not_applicable' }),
    });
    expect(result).toMatchObject({
      amountMinor: null,
      status: 'withheld',
      issues: ['unsafe_total'],
    });
  });
});
