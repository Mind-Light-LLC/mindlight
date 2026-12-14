import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';
import { allocationBasesCard } from './allocationBasesCard';
import { useAllocationBasesExpanded, useRecurringExpensesExpanded } from './recurringBasesExpanded';
import { recurringExpensesCard } from './recurringExpensesCard';

const DATA = {
  nonprofitId: 'org-1',
  nonprofit: { id: 'org-1', name: 'Harbor Hope' },
  period: 'month',
  cash: { bankBalance: 120_000, cashKnown: true },
  recurringExpenses: {
    status: 'ready',
    retry: vi.fn(),
    rows: [{ id: 'r1', name: 'HQ Lease', amount: 480_000, frequency: 'monthly', status: 'active' }],
  },
  costAllocationBases: {
    status: 'ready',
    retry: vi.fn(),
    rows: [
      {
        id: 'b1',
        name: 'HQ Square Footage',
        basis_type: 'square_footage',
        program_pct: 78,
        management_pct: 14,
        fundraising_pct: 8,
        effective_from: '2026-01-01',
      },
    ],
  },
} as unknown as FinanceCardData;

function wrap() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <FinanceCardDataContext.Provider value={DATA}>{children}</FinanceCardDataContext.Provider>
    </QueryClientProvider>
  );
}

const makeCtx = (
  card: ExpandedStencilContext['card'],
  visibility: 'full' | 'summary' = 'full',
): ExpandedStencilContext => ({
  card,
  page: 'finances',
  visibility,
  orgKey: 'org-1',
  collapse: vi.fn(),
  open: vi.fn(),
});

describe('recurringBasesExpanded', () => {
  it('builds recurring area+battery and allocation-bases donut models', () => {
    const rec = renderHook(
      () => useRecurringExpensesExpanded(makeCtx(recurringExpensesCard.card)),
      { wrapper: wrap() },
    );
    expect(rec.result.current.graph?.kind).toBe('area');

    const bases = renderHook(() => useAllocationBasesExpanded(makeCtx(allocationBasesCard.card)), {
      wrapper: wrap(),
    });
    expect(bases.result.current.graph?.kind).toBe('donut');
  });
});
