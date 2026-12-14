/**
 * The Overview tab's second read wave, pinned to its one real dependency.
 *
 * `useProgramBudgets` mounts under Finance's default tab and issues three reads
 * at once, then the budget line items for the active budget. Before D1.8d that
 * fourth read waited on all three, so the slowest of programs and actuals set
 * its start time. It depends on the budgets read alone, and now chains on it
 * alone: this test resolves budgets while programs and actuals hang forever and
 * expects the line-items read to have gone out anyway.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { pending } = vi.hoisted(() => ({
  pending: () => new Promise<never>(() => {}),
}));

vi.mock('@api', () => ({
  financialsApi: {
    listBudgets: vi.fn(pending),
    listProgramBudgetVsActual: vi.fn(pending),
    listBudgetLineItems: vi.fn(pending),
  },
  programsApi: {
    list: vi.fn(pending),
  },
}));

import { financialsApi, programsApi } from '@api';
import { useProgramBudgets } from './useProgramBudgets';

const mocked = (fn: unknown) => fn as ReturnType<typeof vi.fn>;

describe('useProgramBudgets read chain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('issues programs, budgets and actuals together on mount', () => {
    renderHook(() => useProgramBudgets('np-1'));

    expect(programsApi.list).toHaveBeenCalledWith('np-1');
    expect(financialsApi.listBudgets).toHaveBeenCalledWith({
      nonprofit_id: 'np-1',
      status: 'active',
    });
    expect(financialsApi.listProgramBudgetVsActual).toHaveBeenCalledWith('np-1');
  });

  it('reads line items as soon as budgets resolve, without waiting on programs or actuals', async () => {
    mocked(financialsApi.listBudgets).mockResolvedValue({ data: [{ id: 'b-1' }], error: null });

    renderHook(() => useProgramBudgets('np-1'));

    await waitFor(() => expect(financialsApi.listBudgetLineItems).toHaveBeenCalledWith('b-1'));
    // The other two are still in flight; the chain did not wait on them.
    expect(programsApi.list).toHaveBeenCalledTimes(1);
    expect(financialsApi.listProgramBudgetVsActual).toHaveBeenCalledTimes(1);
  });

  it('skips the line-items read when no budget is active', async () => {
    mocked(financialsApi.listBudgets).mockResolvedValue({ data: [], error: null });
    mocked(programsApi.list).mockResolvedValue({ data: { programs: [] }, error: null });
    mocked(financialsApi.listProgramBudgetVsActual).mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useProgramBudgets('np-1'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(financialsApi.listBudgetLineItems).not.toHaveBeenCalled();
    expect(result.current.budgetId).toBeNull();
    expect(result.current.error).toBe(false);
  });

  it('joins planned and actual by program once every read lands', async () => {
    mocked(financialsApi.listBudgets).mockResolvedValue({ data: [{ id: 'b-1' }], error: null });
    mocked(financialsApi.listBudgetLineItems).mockResolvedValue({
      data: [{ id: 'li-1', program_id: 'p-1' }],
      error: null,
    });
    mocked(programsApi.list).mockResolvedValue({
      data: { programs: [{ id: 'p-1', name: 'Meals' }] },
      error: null,
    });
    mocked(financialsApi.listProgramBudgetVsActual).mockResolvedValue({
      data: [{ program_id: 'p-1', planned: 1000, actual: 250 }],
      error: null,
    });

    const { result } = renderHook(() => useProgramBudgets('np-1'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.budgetId).toBe('b-1');
    expect(result.current.rows).toEqual([
      {
        programId: 'p-1',
        programName: 'Meals',
        lineItemId: 'li-1',
        planned: 1000,
        actual: 250,
        variance: 750,
      },
    ]);
  });

  it('reports a failed line-items read by name', async () => {
    mocked(financialsApi.listBudgets).mockResolvedValue({ data: [{ id: 'b-1' }], error: null });
    mocked(financialsApi.listBudgetLineItems).mockResolvedValue({
      data: null,
      error: { message: 'nope' },
    });
    mocked(programsApi.list).mockResolvedValue({ data: { programs: [] }, error: null });
    mocked(financialsApi.listProgramBudgetVsActual).mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useProgramBudgets('np-1'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(true);
    expect(console.error).toHaveBeenCalledWith(
      '[useProgramBudgets]',
      expect.stringContaining('budget_line_items'),
    );
  });
});
