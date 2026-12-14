import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// ── Mock API ───────────────────────────────────────────────────────────────
vi.mock('@api', () => ({
  grantsApi: {
    list: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('@lib/financial', () => ({
  calculateGrantStats: vi.fn(() => ({
    totalAwarded: 0,
    totalRequested: 0,
    successRate: 0,
    pipeline: {},
  })),
}));

vi.mock('@lib/queryKeys', () => ({
  queryKeys: {
    grants: {
      list: (id) => ['grants', 'list', id],
    },
  },
}));

vi.mock('@hooks/useCascadeMutation', () => ({
  useCascadeMutation: vi.fn(({ mutationFn }) => ({
    mutate: vi.fn((args) => mutationFn(args)),
    mutateAsync: vi.fn((args) => mutationFn(args)),
    isLoading: false,
  })),
}));

import { grantsApi } from '@api';
import { calculateGrantStats } from '@lib/financial';
import { useGrants } from './useGrants';

// ═══════════════════════════════════════════════════════════════════════════
// useGrants HOOK — UNIT TESTS
// ═══════════════════════════════════════════════════════════════════════════

const createWrapper = () => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

const MOCK_GRANTS = [
  {
    id: 'g1',
    funder_name: 'Ford Foundation',
    amount_requested: 50000,
    amount_awarded: 50000,
    status: 'awarded',
  },
  {
    id: 'g2',
    funder_name: 'Gates Foundation',
    amount_requested: 100000,
    amount_awarded: 0,
    status: 'submitted',
  },
  {
    id: 'g3',
    funder_name: 'Local Fund',
    amount_requested: 25000,
    amount_awarded: 0,
    status: 'in_progress',
  },
];

describe('useGrants', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns loading state initially', () => {
    grantsApi.list.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useGrants('np-1'), {
      wrapper: createWrapper(),
    });

    expect(result.current.loading).toBe(true);
    expect(result.current.grants).toEqual([]);
    expect(result.current.hasData).toBe(false);
  });

  it('fetches and returns grants on success', async () => {
    grantsApi.list.mockResolvedValue({ data: MOCK_GRANTS, error: null });
    calculateGrantStats.mockReturnValue({
      totalAwarded: 50000,
      totalRequested: 175000,
      successRate: 50,
    });

    const { result } = renderHook(() => useGrants('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.grants).toEqual(MOCK_GRANTS);
    expect(result.current.hasData).toBe(true);
    expect(result.current.isEmpty).toBe(false);
    expect(result.current.error).toBeUndefined();
    expect(result.current.stats).toEqual({
      totalAwarded: 50000,
      totalRequested: 175000,
      successRate: 50,
    });
  });

  it('returns empty grants when API returns empty array', async () => {
    grantsApi.list.mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useGrants('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.grants).toEqual([]);
    expect(result.current.hasData).toBe(false);
    expect(result.current.isEmpty).toBe(true);
  });

  it('returns empty grants when API returns null data', async () => {
    grantsApi.list.mockResolvedValue({ data: null, error: null });

    const { result } = renderHook(() => useGrants('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.grants).toEqual([]);
    expect(result.current.hasData).toBe(false);
  });

  it('does not fetch when nonprofitId is falsy', () => {
    const { result } = renderHook(() => useGrants(null), {
      wrapper: createWrapper(),
    });

    expect(grantsApi.list).not.toHaveBeenCalled();
    expect(result.current.grants).toEqual([]);
  });

  it('throws and surfaces error when API returns an error', async () => {
    grantsApi.list.mockResolvedValue({ data: null, error: new Error('DB connection failed') });

    const { result } = renderHook(() => useGrants('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 3000 });
    // Error should be surfaced
    expect(result.current.error).toBeDefined();
  });

  it('passes correct nonprofitId to the API', async () => {
    grantsApi.list.mockResolvedValue({ data: [], error: null });

    renderHook(() => useGrants('np-42'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(grantsApi.list).toHaveBeenCalledWith('np-42'));
  });

  it('exposes a refetch function', async () => {
    grantsApi.list.mockResolvedValue({ data: MOCK_GRANTS, error: null });

    const { result } = renderHook(() => useGrants('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(typeof result.current.refetch).toBe('function');
  });

  it('exposes an update function from cascade mutation', async () => {
    grantsApi.list.mockResolvedValue({ data: MOCK_GRANTS, error: null });

    const { result } = renderHook(() => useGrants('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(typeof result.current.update).toBe('function');
  });
});
