import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ budgets: vi.fn(), lines: vi.fn(), programs: vi.fn() }));
vi.mock('@api', () => ({
  financialsApi: {
    listBudgets: (...args: unknown[]) => api.budgets(...args),
    listBudgetLineItems: (...args: unknown[]) => api.lines(...args),
  },
  programsApi: { list: (...args: unknown[]) => api.programs(...args) },
}));

import { useActiveBudget, useRereadActiveBudget } from './budgetsRead';

const wrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
};
const BUDGET = { id: 'b1', name: '2027 budget', status: 'active', fiscal_year: 2027 };
const PERIOD = { period_start: '2026-07-01', period_end: '2027-06-30', total_amount: '90000' };
const LINE = { id: 'l1', program_id: 'p1', category: null, planned_amount: '90000' };

beforeEach(() => {
  vi.clearAllMocks();
  api.budgets.mockResolvedValue({ data: [{ ...BUDGET, ...PERIOD }], error: null });
  api.lines.mockResolvedValue({ data: [LINE], error: null });
  const programs = [{ id: 'p1', name: ' After School ' }, { name: 'No id' }];
  api.programs.mockResolvedValue({ data: { programs }, error: null });
});

describe('useActiveBudget', () => {
  it('reads the active budget with its period, its line items and the programs', async () => {
    const { result } = renderHook(() => useActiveBudget('org-1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(api.budgets).toHaveBeenCalledWith({ nonprofit_id: 'org-1', status: 'active' });
    expect(api.lines).toHaveBeenCalledWith('b1');
    const dates = { periodStart: '2026-07-01', periodEnd: '2027-06-30', totalAmount: 90000 };
    expect(result.current.value).toEqual({
      budget: { id: 'b1', name: '2027 budget', status: 'active', fiscalYear: 2027, ...dates },
      lines: [{ id: 'l1', programId: 'p1', category: null, plannedAmount: 90000 }],
      programs: [{ id: 'p1', name: 'After School' }],
    });
  });

  it('holds no budget, and reads no line items, before one is started', async () => {
    api.budgets.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useActiveBudget('org-1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.value).toMatchObject({ budget: null, lines: [] });
    expect(api.lines).not.toHaveBeenCalled();
  });

  it('reports a failed read as an error, never as an empty plan, and reads again on retry', async () => {
    api.programs.mockResolvedValueOnce({ data: { programs: [] }, error: { message: 'denied' } });
    const { result } = renderHook(() => useActiveBudget('org-1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.value).toBeNull();
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('reads nothing without an organization, and again when the plan may have changed', async () => {
    const none = renderHook(() => useActiveBudget(null), { wrapper: wrapper() });
    expect(none.result.current.status).toBe('loading');
    expect(api.budgets).not.toHaveBeenCalled();
    const { result } = renderHook(
      () => ({ read: useActiveBudget('org-1'), reread: useRereadActiveBudget('org-1') }),
      { wrapper: wrapper() },
    );
    await waitFor(() => expect(result.current.read.status).toBe('ready'));
    act(() => result.current.reread());
    await waitFor(() => expect(api.budgets).toHaveBeenCalledTimes(2));
  });
});
