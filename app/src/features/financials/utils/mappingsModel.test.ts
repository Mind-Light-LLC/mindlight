import { describe, it, expect } from 'vitest';
import {
  buildMappingsSummary,
  expectsFunctionType,
  toMappingRow,
  type AccountRow,
} from './mappingsModel';

const acct = (o: Partial<AccountRow>): AccountRow => ({
  id: o.id ?? 'a1',
  name: o.name ?? 'Program Supplies',
  account_type: o.account_type ?? 'Expense',
  account_sub_type: o.account_sub_type ?? null,
  function_type: o.function_type ?? null,
  fund_type: o.fund_type ?? null,
  classification_source: o.classification_source ?? null,
  classification_rationale: o.classification_rationale ?? null,
});

describe('only expense-like accounts owe a functional class', () => {
  it('expects one for expense accounts', () => {
    expect(expectsFunctionType('Expense')).toBe(true);
    expect(expectsFunctionType('Cost of Goods Sold')).toBe(true);
  });

  it('does NOT expect one for income, asset or liability accounts', () => {
    // A null function_type on a bank account is correct, not a gap. Flagging it
    // would bury the real gaps in noise.
    ['Bank', 'Income', 'Accounts Receivable', 'Credit Card', null].forEach((t) =>
      expect(expectsFunctionType(t)).toBe(false),
    );
  });

  it('an unclassified INCOME account is not a gap', () => {
    expect(toMappingRow(acct({ account_type: 'Income' })).unclassified).toBe(false);
  });

  it('an unclassified EXPENSE account is a gap', () => {
    expect(toMappingRow(acct({ account_type: 'Expense' })).unclassified).toBe(true);
  });
});

describe("Phil's proposal is not a human's agreement", () => {
  it('flags an unconfirmed proposal even when it is fully classified', () => {
    const row = toMappingRow(
      acct({ function_type: 'program', classification_source: 'phil_proposed' }),
    );
    expect(row.functionType).toBe('program');
    // Treating a guess as agreed is how an inferred 990 becomes an asserted one.
    expect(row.needsConfirmation).toBe(true);
  });

  it('does not flag a human-confirmed row', () => {
    expect(
      toMappingRow(acct({ function_type: 'program', classification_source: 'human_confirmed' }))
        .needsConfirmation,
    ).toBe(false);
  });

  it('rejects a function_type that is not one of the three IRS classes', () => {
    expect(toMappingRow(acct({ function_type: 'misc' })).functionType).toBeNull();
    expect(toMappingRow(acct({ fund_type: 'sort-of' })).fundType).toBeNull();
  });
});

describe('coverage tells the truth about an unmapped org', () => {
  it('an EMPTY chart of accounts is 0 coverage, never 100', () => {
    // This is the exact production state (0 rows). Reporting "fully mapped"
    // here would hide the defect this surface exists to expose.
    const s = buildMappingsSummary([]);
    expect(s.coverage).toBe(0);
    expect(s.rows).toHaveLength(0);
    expect(s.needsDecision).toHaveLength(0);
  });

  it('null input behaves like empty rather than throwing', () => {
    expect(buildMappingsSummary(null).coverage).toBe(0);
  });

  it('counts only expense-like accounts in the denominator', () => {
    const s = buildMappingsSummary([
      acct({ id: '1', account_type: 'Expense', function_type: 'program' }),
      acct({ id: '2', account_type: 'Expense' }), // gap
      acct({ id: '3', account_type: 'Bank' }), // not expected, excluded
    ]);
    expect(s.coverage).toBe(0.5);
    expect(s.needsDecision.map((r) => r.id)).toEqual(['2']);
  });

  it('an unconfirmed proposal counts as covered but still needs a decision', () => {
    const s = buildMappingsSummary([
      acct({ id: '1', function_type: 'program', classification_source: 'phil_proposed' }),
    ]);
    expect(s.coverage).toBe(1);
    expect(s.confirmedCount).toBe(0);
    expect(s.needsDecision).toHaveLength(1);
  });
});
