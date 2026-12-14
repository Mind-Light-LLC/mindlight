import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';
import { payrollCard } from './payrollCard';
import { usePayrollExpanded } from './payrollExpanded';

const DATA = {
  nonprofitId: 'org-1',
  nonprofit: { id: 'org-1', name: 'Harbor Hope' },
  payrollAllocations: {
    status: 'ready',
    retry: vi.fn(),
    rows: [
      {
        id: 'p1',
        period_start: '2026-10-16',
        period_end: '2026-10-31',
        employee_ref: 'Jordan Rivera (Director)',
        function_type: 'program',
        program_id: 'prog-1',
        allocation_pct: 75,
        gross_amount: 15_000,
      },
      {
        id: 'p2',
        period_start: '2026-10-16',
        period_end: '2026-10-31',
        employee_ref: 'Jordan Rivera (Director)',
        function_type: 'management',
        program_id: null,
        allocation_pct: 25,
        gross_amount: 5_000,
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
  card: payrollCard.card,
  page: 'finances',
  visibility,
  orgKey: 'org-1',
  collapse: vi.fn(),
  open: vi.fn(),
});

describe('payrollExpanded', () => {
  it('builds payroll dossier split and omits staff lens in summary visibility', () => {
    const full = renderHook(() => usePayrollExpanded(makeCtx('full')), { wrapper: wrap() });
    expect(full.result.current.items.length).toBe(1);
    expect(full.result.current.lens?.chips.length).toBe(2);

    const summary = renderHook(() => usePayrollExpanded(makeCtx('summary')), { wrapper: wrap() });
    expect(summary.result.current.lens).toBeUndefined();
    expect(summary.result.current.detail?.actions).toEqual([]);
  });
});
