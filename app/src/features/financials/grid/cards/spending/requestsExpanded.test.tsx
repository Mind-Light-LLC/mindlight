import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';
import { requestsCard } from './requestsCard';
import { useRequestsExpanded } from './requestsExpanded';

const DATA = {
  nonprofitId: 'org-1',
  nonprofit: { id: 'org-1', name: 'Harbor Hope' },
  expenseRequests: {
    status: 'ready',
    retry: vi.fn(),
    rows: [
      {
        id: 'req-1',
        status: 'submitted',
        amount: 550_000,
        description: 'Pantry refrigeration unit',
        category: 'Equipment',
        created_at: '2026-11-08T12:00:00Z',
      },
    ],
  },
} as unknown as FinanceCardData;

const wrap =
  (data: FinanceCardData = DATA) =>
  ({ children }: { children: ReactNode }) => (
    <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
  );

const makeCtx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: requestsCard.card,
  page: 'finances',
  visibility,
  orgKey: 'org-1',
  collapse: vi.fn(),
  open: vi.fn(),
});

describe('requestsExpanded', () => {
  it('builds expense requests queue with dual-control confirm and summary redaction', () => {
    const full = renderHook(() => useRequestsExpanded(makeCtx('full')), { wrapper: wrap() });
    expect(full.result.current.rows[0]?.primary).toBe('Pantry refrigeration unit');
    expect(full.result.current.rows[0]?.actions[0]?.confirm?.prompt).toContain(
      'Requires 2 approvers',
    );

    const summary = renderHook(() => useRequestsExpanded(makeCtx('summary')), { wrapper: wrap() });
    expect(summary.result.current.rows[0]?.primary).toBe('Pending expense requests');
    expect(summary.result.current.rows[0]?.actions).toEqual([]);
  });
});
