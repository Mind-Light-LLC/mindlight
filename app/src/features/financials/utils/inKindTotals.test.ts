import { describe, expect, it } from 'vitest';
import { deriveInKindTotals } from './inKindTotals';
import { daysCashIsTrustworthy } from './daysCashOnHand';

/**
 * The point of this module is that the guard can fire at all. Before it,
 * `OverviewTab` passed literal zeros, so `daysCashIsTrustworthy` was
 * unreachable in production while passing every test at the component level.
 *
 * The last block below is the one that matters: it wires the derivation into
 * the real guard rather than asserting on totals in isolation.
 */

const txn = (type: string, amount: number, noncash = false) => ({
  transaction_type: type,
  amount,
  is_noncash: noncash,
});
const gift = (amount: number, noncash = false, status = 'completed') => ({
  amount,
  is_noncash: noncash,
  status,
});

describe('deriveInKindTotals', () => {
  it('returns zeros for an org with nothing recorded', () => {
    expect(deriveInKindTotals([], [])).toEqual({ nonCashRevenue: 0, nonCashExpenses: 0 });
    expect(deriveInKindTotals(null, undefined)).toEqual({
      nonCashRevenue: 0,
      nonCashExpenses: 0,
    });
  });

  it('ignores rows that are not flagged in kind', () => {
    const out = deriveInKindTotals([txn('expense', 5000), txn('income', 9000)], [gift(400)]);
    expect(out).toEqual({ nonCashRevenue: 0, nonCashExpenses: 0 });
  });

  it('takes expenses from the ledger only', () => {
    // The displayed and subtracted figure has to come from the table the burn
    // is computed from, so a flagged DONATION never inflates it.
    const out = deriveInKindTotals([txn('expense', 1200, true)], [gift(999_999, true)]);
    expect(out.nonCashExpenses).toBe(1200);
  });

  it('treats an untyped ledger row as an expense', () => {
    const out = deriveInKindTotals([{ amount: 700, is_noncash: true }], []);
    expect(out.nonCashExpenses).toBe(700);
  });

  it('unions ledger income and donations for the revenue signal', () => {
    const out = deriveInKindTotals([txn('income', 300, true)], [gift(200, true)]);
    expect(out.nonCashRevenue).toBe(500);
  });

  it('drops refunded gifts but keeps ones with no status', () => {
    const out = deriveInKindTotals(
      [],
      [gift(100, true, 'refunded'), gift(50, true, ''), gift(25, true, 'completed')],
    );
    expect(out.nonCashRevenue).toBe(75);
  });

  it('clamps a negative or unparseable amount rather than letting it cancel a real row', () => {
    const out = deriveInKindTotals(
      [
        txn('expense', -400, true),
        txn('expense', 600, true),
        { transaction_type: 'expense', amount: 'abc', is_noncash: true },
      ],
      [],
    );
    expect(out.nonCashExpenses).toBe(600);
  });

  it('reads a numeric amount delivered as a string', () => {
    // `donations.amount` and `financial_transactions.amount` are Postgres
    // numeric, which PostgREST can hand back as a string.
    const out = deriveInKindTotals(
      [{ transaction_type: 'income', amount: '250.50', is_noncash: true }],
      [],
    );
    expect(out.nonCashRevenue).toBeCloseTo(250.5);
  });
});

describe('the guard this arms', () => {
  it('WITHHOLDS the runway when in-kind revenue has no offsetting expense', () => {
    // A food bank books donated food as revenue and never codes the matching
    // expense. This is the case the guard was written for, and the case the
    // literal zeros made impossible to reach.
    const totals = deriveInKindTotals([], [gift(195_290_761, true)]);
    const verdict = daysCashIsTrustworthy({ hasExpenseHistory: true, ...totals });
    expect(verdict.trustworthy).toBe(false);
    expect(verdict.reason).toMatch(/in-kind expense/i);
  });

  it('allows the runway once the offsetting expense is coded', () => {
    const totals = deriveInKindTotals(
      [txn('income', 195_290_761, true), txn('expense', 195_290_761, true)],
      [],
    );
    const verdict = daysCashIsTrustworthy({ hasExpenseHistory: true, ...totals });
    expect(verdict.trustworthy).toBe(true);
  });

  it('leaves an org with no in-kind at all completely unaffected', () => {
    // The regression that would matter most: 629 of 629 live orgs have zero
    // flagged rows, so arming this must be a no-op for every one of them.
    const totals = deriveInKindTotals([txn('expense', 4000), txn('income', 9000)], [gift(500)]);
    expect(totals).toEqual({ nonCashRevenue: 0, nonCashExpenses: 0 });
    expect(daysCashIsTrustworthy({ hasExpenseHistory: true, ...totals }).trustworthy).toBe(true);
  });
});
