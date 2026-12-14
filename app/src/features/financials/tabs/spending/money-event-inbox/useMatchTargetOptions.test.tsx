import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMatchTargetOptions } from './useMatchTargetOptions';

const api = vi.hoisted(() => ({
  programs: vi.fn(),
  invoices: vi.fn(),
  overhead: vi.fn(),
  payroll: vi.fn(),
  requests: vi.fn(),
}));

vi.mock('@api', () => ({
  programsApi: { list: api.programs },
  financialsApi: {
    listInvoices: api.invoices,
    listRecurringExpenses: api.overhead,
    listPayrollAllocations: api.payroll,
    listExpenseRequests: api.requests,
  },
}));

const ok = { data: [], error: null };

describe('useMatchTargetOptions', () => {
  beforeEach(() => {
    api.programs.mockResolvedValue({ data: [{ id: 'p1', name: 'Pantry' }], error: null });
    api.invoices.mockResolvedValue(ok);
    api.overhead.mockResolvedValue(ok);
    api.payroll.mockResolvedValue(ok);
    api.requests.mockResolvedValue(ok);
  });

  it('returns programs when every list read succeeds', async () => {
    const { result } = renderHook(() => useMatchTargetOptions('org-1'));
    await waitFor(() => expect(result.current.programs).toEqual([{ id: 'p1', name: 'Pantry' }]));
    expect(result.current.error).toBeNull();
  });

  it('returns an error and empty lists when a read fails, so empty copy is illegal', async () => {
    api.programs.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    const { result } = renderHook(() => useMatchTargetOptions('org-1'));
    await waitFor(() => expect(result.current.error).toBe('permission denied'));
    expect(result.current.programs).toEqual([]);
    expect(result.current.invoices).toEqual([]);
    expect(result.current.overhead).toEqual([]);
  });

  it('returns an error when a list read throws', async () => {
    api.invoices.mockRejectedValue(new Error('network'));
    const { result } = renderHook(() => useMatchTargetOptions('org-1'));
    await waitFor(() =>
      expect(result.current.error).toBe('The lists used to code a bank line could not be loaded.'),
    );
    expect(result.current.programs).toEqual([]);
  });
});
