import { describe, it, expect } from 'vitest';
import {
  buildFinancialPosition,
  sectionForAccountType,
  type TrialBalanceLineLike,
} from './statementsModel';

const line = (
  id: string,
  name: string,
  type: string | null,
  debit = 0,
  credit = 0,
): TrialBalanceLineLike => ({
  account_external_id: id,
  account_name: name,
  account_type: type,
  debit,
  credit,
});

/** A balanced set: assets 1200 = liabilities 200 + net assets 1000. */
const balanced: TrialBalanceLineLike[] = [
  line('35', 'Checking', 'Bank', 1200),
  line('60', 'Accounts Payable', 'Accounts Payable', 0, 200),
  line('90', 'Net Assets Without Donor Restrictions', 'Equity', 0, 1000),
];

describe('sectionForAccountType', () => {
  it('maps the QuickBooks vocabulary onto the five sections', () => {
    expect(sectionForAccountType('Bank')).toBe('asset');
    expect(sectionForAccountType('Fixed Asset')).toBe('asset');
    expect(sectionForAccountType('Accounts Receivable')).toBe('asset');
    expect(sectionForAccountType('Accounts Payable')).toBe('liability');
    expect(sectionForAccountType('Long Term Liability')).toBe('liability');
    expect(sectionForAccountType('Equity')).toBe('net_assets');
    expect(sectionForAccountType('Income')).toBe('revenue');
    expect(sectionForAccountType('Expense')).toBe('expense');
  });

  it('returns null rather than guessing an unknown type', () => {
    // Guessing a section for an account we do not understand is how a balance
    // sheet silently goes wrong. Null becomes a stated gap instead.
    expect(sectionForAccountType('Nonprofit Widget Account')).toBeNull();
    expect(sectionForAccountType(null)).toBeNull();
    expect(sectionForAccountType('')).toBeNull();
  });
});

describe('buildFinancialPosition', () => {
  it('balances a clean trial balance and reports no gaps', () => {
    const p = buildFinancialPosition(balanced);
    expect(p.totalAssets).toBe(1200);
    expect(p.totalLiabilitiesAndNetAssets).toBe(1200);
    expect(p.balances).toBe(true);
    expect(p.trialBalanceBalances).toBe(true);
    expect(p.derivable).toBe(true);
    expect(p.gaps).toEqual([]);
  });

  it('folds the period surplus into net assets so the sheet still balances', () => {
    // Mid-year the provider has not closed revenue into equity, so without this
    // the two sides differ by exactly the surplus.
    const p = buildFinancialPosition([
      line('35', 'Checking', 'Bank', 1500),
      line('90', 'Net Assets', 'Equity', 0, 1000),
      line('40', 'Contributions', 'Income', 0, 800),
      line('50', 'Payroll', 'Expense', 300),
    ]);
    expect(p.balances).toBe(true);
    expect(p.netAssets.total).toBe(1500);
    const surplus = p.netAssets.lines.find((l) => l.accountId === '__surplus');
    expect(surplus?.amount).toBe(500);
    expect(p.activity.revenue.total).toBe(800);
    expect(p.activity.expenses.total).toBe(300);
    expect(p.activity.changeInNetAssets).toBe(500);
  });

  it('exposes Statement of Activities from the same trial balance', () => {
    const p = buildFinancialPosition([
      line('35', 'Checking', 'Bank', 1500),
      line('90', 'Net Assets', 'Equity', 0, 1000),
      line('40', 'Contributions', 'Income', 0, 800),
      line('41', 'Events', 'Other Income', 0, 200),
      line('50', 'Payroll', 'Expense', 400),
      line('51', 'Rent', 'Expense', 100),
    ]);
    expect(p.derivable).toBe(true);
    expect(p.activity.revenue.lines.map((l) => l.label)).toEqual(['Contributions', 'Events']);
    expect(p.activity.expenses.lines.map((l) => l.label)).toEqual(['Payroll', 'Rent']);
    expect(p.activity.changeInNetAssets).toBe(500);
  });

  it('withholds activity figures when the trial balance does not balance', () => {
    const p = buildFinancialPosition([
      line('40', 'Contributions', 'Income', 0, 800),
      line('50', 'Payroll', 'Expense', 300),
    ]);
    expect(p.derivable).toBe(false);
    // Totals may still be computed internally, but the UI must gate on derivable.
    expect(p.activity.changeInNetAssets).toBe(500);
  });

  it('refuses to derive anything from an unbalanced trial balance', () => {
    const p = buildFinancialPosition([
      line('35', 'Checking', 'Bank', 1200),
      line('60', 'Accounts Payable', 'Accounts Payable', 0, 999),
    ]);
    expect(p.trialBalanceBalances).toBe(false);
    expect(p.derivable).toBe(false);
    expect(p.gaps.some((g) => g.includes('does not balance'))).toBe(true);
  });

  it('refuses to derive anything from an empty period', () => {
    const p = buildFinancialPosition([]);
    expect(p.derivable).toBe(false);
    expect(p.gaps.some((g) => g.includes('nothing to build a statement from'))).toBe(true);
  });

  it('reports unclassified accounts as incomplete rather than dropping them silently', () => {
    // A sheet that omits an account still balances, which is what makes the
    // omission dangerous. It has to be said out loud.
    const p = buildFinancialPosition([...balanced, line('99', 'Mystery', null, 500)]);
    expect(p.gaps.some((g) => g.includes('1 account(s) could not be placed'))).toBe(true);
    expect(p.gaps.some((g) => g.includes('incomplete rather than merely rounded'))).toBe(true);
  });

  it('lets a contra account reduce its section instead of flipping it', () => {
    // Accumulated depreciation is a credit sitting in an asset account.
    const p = buildFinancialPosition([
      line('70', 'Buildings', 'Fixed Asset', 10000),
      line('71', 'Accumulated Depreciation', 'Fixed Asset', 0, 2500),
      line('90', 'Net Assets', 'Equity', 0, 7500),
    ]);
    expect(p.totalAssets).toBe(7500);
    expect(p.assets.lines.find((l) => l.accountId === '71')?.amount).toBe(-2500);
    expect(p.balances).toBe(true);
  });

  it('sorts each section by magnitude so the largest line reads first', () => {
    const p = buildFinancialPosition([
      line('1', 'Small', 'Bank', 10),
      line('2', 'Large', 'Bank', 900),
      line('3', 'Medium', 'Bank', 100),
      line('90', 'Net Assets', 'Equity', 0, 1010),
    ]);
    expect(p.assets.lines.map((l) => l.label)).toEqual(['Large', 'Medium', 'Small']);
  });

  it('parses numeric strings, since postgres numeric arrives as text', () => {
    const p = buildFinancialPosition([
      line('35', 'Checking', 'Bank', '1200.50' as unknown as number),
      line('90', 'Net Assets', 'Equity', 0, '1200.50' as unknown as number),
    ]);
    expect(p.totalAssets).toBe(1200.5);
    expect(p.balances).toBe(true);
  });
});
