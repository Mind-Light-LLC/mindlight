import { describe, expect, it } from 'vitest';
import {
  buildCashPosition,
  summarizeAccountBalances,
  type FinancialAccount,
} from './cashAccountsModel';

const manual = (values: Partial<FinancialAccount> = {}): FinancialAccount => ({
  id: 'cash-1',
  nonprofit_id: 'org-1',
  name: 'Petty cash',
  balance: 100,
  currency: 'USD',
  as_of: '2026-09-09T00:00:00Z',
  is_active: true,
  ...values,
});
const bank = (values: Record<string, unknown> = {}) => ({
  id: 'bank-1',
  type: 'depository',
  subtype: 'checking',
  balance_current: 200,
  iso_currency_code: 'USD',
  last_balance_update: '2026-09-10T12:00:00Z',
  ...values,
});

describe('cash account evidence', () => {
  it('keeps currencies and manual/bank snapshots separate', () => {
    const groups = summarizeAccountBalances([
      manual(),
      manual({ id: 'cad', currency: 'CAD', balance: 300 }),
      manual({ id: 'linked', plaid_account_id: 'bank-1', balance: 200 }),
    ]);
    expect(groups.map(({ currency, source, amount }) => ({ currency, source, amount }))).toEqual([
      { currency: 'CAD', source: 'manual', amount: 300 },
      { currency: 'USD', source: 'bank', amount: 200 },
      { currency: 'USD', source: 'manual', amount: 100 },
    ]);
  });
  it('retains a known zero and the oldest entered balance date', () => {
    const result = buildCashPosition(
      [manual({ balance: 0 }), manual({ id: 'older', balance: 0, as_of: '2026-09-01T00:00:00Z' })],
      [],
    );
    expect(result).toMatchObject({
      total: 0,
      known: true,
      issue: null,
      currency: 'USD',
      asOf: '2026-09-01',
    });
  });
  it('withholds a USD overview when any included currency is foreign or unknown', () => {
    for (const currency of ['CAD', null]) {
      const result = buildCashPosition([manual(), manual({ id: 'foreign', currency })], []);
      expect(result.known).toBe(false);
      expect(result.issue).toMatch(/currency/i);
    }
  });
  it('does not claim an unmatched manual account and bank feed are distinct cash', () => {
    const result = buildCashPosition([manual()], [bank()]);
    expect(result.known).toBe(false);
    expect(result.issue).toMatch(/match/i);
  });
  it('ignores inactive, linked mirror, hidden and non-cash bank rows', () => {
    const result = buildCashPosition(
      [manual({ is_active: false }), manual({ plaid_account_id: 'bank-1' })],
      [
        bank(),
        bank({ id: 'credit', type: 'credit', balance_current: 900 }),
        bank({ id: 'hidden', is_hidden: true, balance_current: 900 }),
      ],
    );
    expect(result).toMatchObject({ total: 200, manualCount: 0, linkedCount: 1, issue: null });
  });
  it('refuses a missing balance rather than turning it into zero', () => {
    expect(buildCashPosition([], [bank({ balance_current: null })]).issue).toMatch(/balance/i);
  });
  it('does not invent a balance date from the time the UI fetched it', () => {
    expect(buildCashPosition([manual({ as_of: null })], []).asOf).toBeNull();
  });
  it('adds whole cents without a floating-point tail', () => {
    expect(
      buildCashPosition([manual({ balance: 0.1 }), manual({ id: 'other', balance: 0.2 })], [])
        .total,
    ).toBe(0.3);
  });
});
