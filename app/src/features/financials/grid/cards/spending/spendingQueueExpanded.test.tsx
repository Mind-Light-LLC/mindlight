import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';
import { spendingCard } from './spendingCard';
import { useSpendingExpanded } from './spendingQueueExpanded';

const DATA = {
  nonprofitId: 'org-1',
  nonprofit: { id: 'org-1', name: 'Harbor Hope' },
  readiness: { state: 'ready', retry: vi.fn() },
  transactions: [
    {
      id: 'tx-1',
      amount: -640,
      transaction_type: 'expense',
      vendor_name: 'Sunrise Pantry',
      description: 'Pantry bags',
      transaction_date: '2026-11-10',
      category: null,
      program_id: null,
      program_area: null,
    },
  ],
} as unknown as FinanceCardData;

const wrap =
  (data: FinanceCardData = DATA) =>
  ({ children }: { children: ReactNode }) => (
    <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
  );

const makeCtx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: spendingCard.card,
  page: 'finances',
  visibility,
  orgKey: 'org-1',
  collapse: vi.fn(),
  open: vi.fn(),
});

describe('spendingQueueExpanded', () => {
  it('builds spending action queue and redacts vendor names in summary mode', () => {
    const full = renderHook(() => useSpendingExpanded(makeCtx('full')), { wrapper: wrap() });
    expect(full.result.current.rows[0]?.primary).toBe('Sunrise Pantry');

    const summary = renderHook(() => useSpendingExpanded(makeCtx('summary')), { wrapper: wrap() });
    expect(summary.result.current.rows[0]?.primary).toBe('Charges needing coding');
    expect(summary.result.current.rows[0]?.actions).toEqual([]);
  });
});
