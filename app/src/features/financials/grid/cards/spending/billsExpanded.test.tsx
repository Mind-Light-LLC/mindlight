import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';
import { billsCard } from './billsCard';
import { useBillsExpanded } from './billsExpanded';

const DATA = {
  nonprofitId: 'org-1',
  nonprofit: { id: 'org-1', name: 'Harbor Hope' },
  invoices: {
    status: 'ready',
    retry: vi.fn(),
    rows: [
      {
        id: 'inv-1',
        vendor_id: 'v1',
        vendors: { name: 'Sunrise Pantry', category: 'services' },
        invoice_number: 'INV-101',
        description: 'Monthly delivery',
        amount: 650_000,
        currency: 'USD',
        due_date: '2026-12-20',
        status: 'pending',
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
  card: billsCard.card,
  page: 'finances',
  visibility,
  orgKey: 'org-1',
  collapse: vi.fn(),
  open: vi.fn(),
});

describe('billsExpanded', () => {
  it('builds bill queue with dual-control confirm and redacts vendor names in summary mode', () => {
    const full = renderHook(() => useBillsExpanded(makeCtx('full')), { wrapper: wrap() });
    expect(full.result.current.rows[0]?.primary).toBe('Sunrise Pantry');
    expect(full.result.current.rows[0]?.actions[0]?.confirm?.prompt).toContain(
      'Requires 2 approvers',
    );

    const summary = renderHook(() => useBillsExpanded(makeCtx('summary')), { wrapper: wrap() });
    expect(summary.result.current.rows[0]?.primary).toBe('Open vendor bills');
    expect(summary.result.current.rows[0]?.actions).toEqual([]);
  });
});
