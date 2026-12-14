import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hooks = vi.hoisted(() => ({
  txns: {
    error: null as string | null,
    status: 'success' as 'success' | 'pending',
    transactions: [] as unknown[],
  },
  gifts: {
    error: null as string | null,
    status: 'success' as 'success' | 'pending',
    donations: [] as unknown[],
  },
  manual: {
    error: null as string | null,
    loading: false,
    accounts: [] as unknown[],
  },
  plaid: {
    error: null as string | null,
    loading: false,
    accounts: [] as unknown[],
  },
}));

vi.mock('../../../hooks/useFinancialData', () => ({
  useFinancialData: () => hooks.txns,
}));
vi.mock('@hooks/useDonations', () => ({
  useDonations: () => hooks.gifts,
}));
vi.mock('../../../hooks/useFinancialAccounts', () => ({
  useFinancialAccounts: () => hooks.manual,
}));
vi.mock('@hooks/usePlaidAccounts', () => ({
  usePlaidAccounts: () => hooks.plaid,
}));

import { useBoardPackageInputs } from './useBoardPackageInputs';

const manualAccount = {
  id: 'a',
  nonprofit_id: 'np-1',
  name: 'Operating',
  balance: 5400,
  currency: 'USD',
  is_active: true,
  as_of: '2026-09-20',
};

describe('useBoardPackageInputs', () => {
  beforeEach(() => {
    hooks.txns.error = null;
    hooks.txns.status = 'success';
    hooks.txns.transactions = [];
    hooks.gifts.error = null;
    hooks.gifts.status = 'success';
    hooks.gifts.donations = [];
    hooks.manual.error = null;
    hooks.manual.loading = false;
    hooks.manual.accounts = [];
    hooks.plaid.error = null;
    hooks.plaid.loading = false;
    hooks.plaid.accounts = [];
  });

  it('says the read failed instead of presenting an empty package', () => {
    hooks.txns.error = 'down';
    const { result } = renderHook(() => useBoardPackageInputs('np-1'));
    expect(result.current.state).toBe('error');
    if (result.current.state === 'error') {
      expect(result.current.message).toContain('could not be read');
    }
  });

  it('stays loading until every source has settled', () => {
    hooks.gifts.status = 'pending';
    const { result } = renderHook(() => useBoardPackageInputs('np-1'));
    expect(result.current).toEqual({ state: 'loading' });
  });

  it('reports a known USD cash balance from the same cash model the Studio uses', () => {
    hooks.manual.accounts = [manualAccount];
    const { result } = renderHook(() => useBoardPackageInputs('np-1'));
    expect(result.current.state).toBe('ready');
    if (result.current.state !== 'ready') return;
    expect(result.current.inputs.cash).toEqual({
      balance: 5400,
      asOf: '2026-09-20',
      currency: 'USD',
    });
    expect(result.current.inputs.cashIssue).toBeNull();
  });

  it('does not invent a total when manual and linked cash might be the same money', () => {
    hooks.manual.accounts = [manualAccount];
    hooks.plaid.accounts = [
      {
        type: 'depository',
        subtype: 'checking',
        balance_current: 5400,
        iso_currency_code: 'USD',
        last_balance_update: '2026-09-20',
      },
    ];
    const { result } = renderHook(() => useBoardPackageInputs('np-1'));
    expect(result.current.state).toBe('ready');
    if (result.current.state !== 'ready') return;
    expect(result.current.inputs.cash.balance).toBeNull();
    expect(result.current.inputs.cashIssue).toContain('same cash');
  });
});
