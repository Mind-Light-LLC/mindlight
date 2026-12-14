import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('@api', () => ({
  grantsApi: { listApplicationsEnriched: vi.fn() },
  teamApi: { list: vi.fn() },
  memberTasksApi: { listForNonprofit: vi.fn() },
}));

vi.mock('@lib/queryKeys', () => ({
  queryKeys: {
    grants: { applications: (id: string) => ['grants', 'applications', id] },
    team: { list: (id: string) => ['team', 'list', id] },
  },
}));

import { grantsApi, teamApi, memberTasksApi } from '@api';
import { usePortfolioData } from './usePortfolioData';

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

describe('usePortfolioData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (grantsApi.listApplicationsEnriched as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: [{ id: 'app1' }],
      error: null,
    });
    (teamApi.list as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: [{ id: 'm1', profile_id: 'p1' }],
      error: null,
    });
    (memberTasksApi.listForNonprofit as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: [{ id: 't1' }],
      error: null,
    });
  });

  it('does not query when there is no nonprofit id', () => {
    const { result } = renderHook(() => usePortfolioData(null), { wrapper: createWrapper() });
    expect(grantsApi.listApplicationsEnriched).not.toHaveBeenCalled();
    expect(teamApi.list).not.toHaveBeenCalled();
    expect(memberTasksApi.listForNonprofit).not.toHaveBeenCalled();
    expect(result.current.applications).toEqual([]);
  });

  it('reads applications, roster, and member tasks through @api', async () => {
    const { result } = renderHook(() => usePortfolioData('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(grantsApi.listApplicationsEnriched).toHaveBeenCalledWith('np-1');
    expect(teamApi.list).toHaveBeenCalledWith('np-1');
    expect(memberTasksApi.listForNonprofit).toHaveBeenCalledWith('np-1');
    expect(result.current.applications).toHaveLength(1);
    expect(result.current.roster).toHaveLength(1);
    expect(result.current.memberTasks).toHaveLength(1);
    expect(result.current.error).toBeNull();
  });

  it('surfaces an error from any source', async () => {
    (grantsApi.listApplicationsEnriched as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: null,
      error: new Error('apps failed'),
    });
    const { result } = renderHook(() => usePortfolioData('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('apps failed');
  });

  it('keeps the applications and roster failures apart', async () => {
    // Consumers act differently on the two: no grants to show vs. grants that
    // cannot be attributed to anyone. One folded string cannot express that.
    (teamApi.list as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: null,
      error: new Error('roster failed'),
    });
    const { result } = renderHook(() => usePortfolioData('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.rosterError).toBe('roster failed');
    expect(result.current.applicationsError).toBeNull();
    expect(result.current.error).toBe('roster failed');
    // The applications read succeeded, so those rows are real.
    expect(result.current.applications).toHaveLength(1);
  });

  it('reports the applications failure on its own field too', async () => {
    (grantsApi.listApplicationsEnriched as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: null,
      error: new Error('apps failed'),
    });
    const { result } = renderHook(() => usePortfolioData('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.applicationsError).toBe('apps failed');
    expect(result.current.rosterError).toBeNull();
  });

  it('tolerates non-array data shapes', async () => {
    (grantsApi.listApplicationsEnriched as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: null,
      error: null,
    });
    const { result } = renderHook(() => usePortfolioData('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.applications).toEqual([]);
  });
});
