import { describe, it, expect } from 'vitest';
import { buildRunwayProvenance, buildCashPositionProvenance } from './financeProvenance';
import { isBlocked, leadGap, emptySources } from '@lib/provenance/types';

const healthy = {
  runwayMonths: 8.2,
  cashPosition: 100000,
  unrestricted: 100000,
  restrictionSource: 'fund_ledger' as const,
  avgMonthlyBurn: 12200,
  counts: { manualAccounts: 2, plaidAccounts: 1, funds: 3, expenseTransactions: 40 },
};

describe('runway provenance', () => {
  it('states the calculation with the org own numbers in it, not a formula', () => {
    const p = buildRunwayProvenance(healthy);
    expect(p.formula).toContain('USD 100,000');
    expect(p.formula).toContain('USD 12,200');
    expect(p.displayValue).toBe('8.2 months');
  });

  it('names every source, including the ones that returned nothing', () => {
    const p = buildRunwayProvenance({
      ...healthy,
      counts: { ...healthy.counts, funds: 0 },
    });
    expect(p.sources.map((s) => s.label)).toContain('Fund balances, for the restricted split');
    expect(emptySources(p).map((s) => s.label)).toEqual([
      'Fund balances, for the restricted split',
    ]);
  });

  // The whole point of the layer: an org with no spending has no burn rate, so
  // runway is not a small number, it is not a number at all.
  it('refuses to present a runway when nothing has been spent', () => {
    const p = buildRunwayProvenance({ ...healthy, avgMonthlyBurn: 0, runwayMonths: 0 });
    expect(isBlocked(p)).toBe(true);
    expect(leadGap(p)?.statement).toMatch(/no monthly burn/i);
    expect(p.displayValue).toBe('Not set up');
  });

  it('refuses when no account has been entered or linked', () => {
    const p = buildRunwayProvenance({
      ...healthy,
      counts: { ...healthy.counts, manualAccounts: 0, plaidAccounts: 0 },
    });
    expect(isBlocked(p)).toBe(true);
  });

  // Only the plaid_proxy path still divides TOTAL cash. There the panel says
  // so rather than letting a director quote an overstated figure.
  it('says plainly when restricted money is inflating the plaid_proxy number', () => {
    const p = buildRunwayProvenance({
      ...healthy,
      restrictionSource: 'plaid_proxy',
      unrestricted: 60000,
    });
    const gap = p.gaps.find((g) => g.statement.includes('not free to spend'));
    expect(gap?.severity).toBe('material');
    expect(gap?.statement).toContain('USD 40,000');
    expect(gap?.statement).toContain('shorter');
    expect(gap?.remedy).toContain('upper bound');
    // The formula on this path honestly names total cash as the numerator.
    expect(p.formula).toContain('Cash on hand');
    expect(p.formula).toContain('USD 100,000');
    expect(p.notation?.spoken).toContain('cash on hand');
  });

  it('does not raise that gap when every dollar is unrestricted', () => {
    const p = buildRunwayProvenance(healthy);
    expect(p.gaps.some((g) => g.statement.includes('not free to spend'))).toBe(false);
  });

  // With a real fund ledger the hook divides unrestricted cash, so there is no
  // overstatement to disclose and the formula names the numerator it uses.
  it('carries no overstatement gap on the fund ledger path and says unrestricted', () => {
    const p = buildRunwayProvenance({
      ...healthy,
      runwayMonths: 4.0,
      unrestricted: 40000,
      avgMonthlyBurn: 10000,
    });
    expect(p.gaps.some((g) => g.statement.includes('not free to spend'))).toBe(false);
    expect(p.displayValue).toBe('4 months');
    expect(p.formula).toContain('Unrestricted cash');
    expect(p.formula).toContain('USD 40,000');
    expect(p.formula).toContain('USD 10,000');
    expect(p.notation?.latex).toContain('unrestricted cash');
    expect(p.notation?.spoken).toContain('unrestricted cash');
  });

  it('discloses that the restricted split is a guess when no funds exist', () => {
    const p = buildRunwayProvenance({ ...healthy, restrictionSource: 'plaid_proxy' });
    const gap = p.gaps.find((g) => g.statement.includes('guessed'));
    expect(gap?.severity).toBe('material');
    expect(gap?.remedy).toMatch(/Fund Balances/);
  });

  it('warns that spending outside a linked account is invisible', () => {
    const p = buildRunwayProvenance({
      ...healthy,
      counts: { ...healthy.counts, plaidAccounts: 0 },
    });
    expect(p.gaps.some((g) => g.statement.includes('not linked'))).toBe(true);
  });

  it('orders gaps worst first, so the lead line is the one that matters', () => {
    const p = buildRunwayProvenance({
      ...healthy,
      avgMonthlyBurn: 0,
      unrestricted: 10,
      restrictionSource: 'plaid_proxy',
    });
    expect(leadGap(p)?.severity).toBe('blocking');
  });

  it('carries the id the design manifest requires provenance for', () => {
    expect(buildRunwayProvenance(healthy).id).toBe('financials.runway');
  });
});

describe('cash position provenance', () => {
  const base = {
    currency: 'USD',
    cashPosition: 42000,
    manualTotal: 42000,
    linkedTotal: 0,
    counts: { manualAccounts: 3, plaidAccounts: 0 },
  };

  it('names the currency and entered balance date without promising automatic matching', () => {
    const p = buildCashPositionProvenance(base);
    expect(p.formula).toContain('Recorded USD balances');
    expect(p.formula).toContain('refreshing this page does not make them current');
    expect(p.displayValue).toBe('USD 42,000');
  });

  it('says a hand-entered balance is only as current as the last person to touch it', () => {
    const p = buildCashPositionProvenance(base);
    expect(leadGap(p)?.severity).toBe('context');
    expect(leadGap(p)?.statement).toMatch(/typed in by someone/i);
  });

  it('calls a zero with no accounts a zero, not a balance', () => {
    const p = buildCashPositionProvenance({
      ...base,
      cashPosition: 0,
      manualTotal: 0,
      counts: { manualAccounts: 0, plaidAccounts: 0 },
    });
    expect(isBlocked(p)).toBe(true);
    expect(leadGap(p)?.statement).toMatch(/zero rather than a balance/i);
  });

  it('withholds an unmatched manual and linked account total', () => {
    const p = buildCashPositionProvenance({
      ...base,
      counts: { manualAccounts: 1, plaidAccounts: 2 },
    });
    expect(isBlocked(p)).toBe(true);
    expect(p.displayValue).toBe('Withheld');
  });
});
