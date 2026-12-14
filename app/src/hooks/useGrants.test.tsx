import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// ── Mock API ───────────────────────────────────────────────────────────────
vi.mock('../api', () => ({
  grantsApi: {
    list: vi.fn(),
    listApplicationsEnriched: vi.fn(),
    update: vi.fn(),
  },
}));

// The real helpers, with calculateGrantStats spied so a test can pin its output.
vi.mock('../lib/financial', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/financial')>();
  return { ...actual, calculateGrantStats: vi.fn(actual.calculateGrantStats) };
});

vi.mock('../lib/queryKeys', () => ({
  queryKeys: {
    grants: {
      list: (id) => ['grants', 'list', id],
      applications: (id) => ['grants', 'applications', id],
    },
  },
}));

vi.mock('./useCascadeMutation', () => ({
  useCascadeMutation: vi.fn(({ mutationFn }) => ({
    mutate: vi.fn((args) => mutationFn(args)),
    mutateAsync: vi.fn((args) => mutationFn(args)),
    isLoading: false,
  })),
}));

import { grantsApi } from '../api';
import { calculateGrantStats } from '../lib/financial';
import { useGrants } from './useGrants';

const actualFinancial =
  await vi.importActual<typeof import('../lib/financial')>('../lib/financial');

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
    calculateGrantStats.mockImplementation(actualFinancial.calculateGrantStats);
    grantsApi.listApplicationsEnriched.mockResolvedValue({ data: [], error: null });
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

// ═══════════════════════════════════════════════════════════════════════════
// FIN-4b: the stats read the table real orgs actually use
// ═══════════════════════════════════════════════════════════════════════════
//
// REAL SHAPE (prod, 2026-09-24, smoke org excluded): nonprofit_grants has 0
// rows for every real org. The pipeline lives in nonprofit_grant_applications:
// statuses 'saved' and 'in_progress', amount_requested including 0 ("not
// entered"), amount_awarded NULL, grant_opportunity_id NULL. Finance overview
// and Money In read these stats, so they printed 0 for every real org.

const realApplication = (status: string, amountRequested: number) => ({
  id: crypto.randomUUID(),
  nonprofit_id: 'org_real',
  grant_opportunity_id: null,
  grant_opportunity: null,
  status,
  amount_requested: amountRequested,
  amount_awarded: null,
  submitted_date: null,
  decision_date: null,
  program_id: null,
  created_at: '2026-08-05T00:00:00+00:00',
});

describe('useGrants over real application rows (FIN-4b)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calculateGrantStats.mockImplementation(actualFinancial.calculateGrantStats);
  });

  it('counts applications in the pipeline when nonprofit_grants is empty', async () => {
    grantsApi.list.mockResolvedValue({ data: [], error: null });
    grantsApi.listApplicationsEnriched.mockResolvedValue({
      data: [
        realApplication('in_progress', 150000),
        realApplication('in_progress', 250000),
        realApplication('saved', 60000),
        realApplication('saved', 0),
      ],
      error: null,
    });

    const { result } = renderHook(() => useGrants('org_real'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.stats).toMatchObject({
      pipelineCount: 4,
      totalRequested: 460000,
      // saved and in_progress are not yet waiting on a funder, and nothing is awarded.
      pendingCount: 0,
      totalPending: 0,
      awardedCount: 0,
      totalAwarded: 0,
    });
    expect(grantsApi.listApplicationsEnriched).toHaveBeenCalledWith('org_real');
    // `grants` stays the nonprofit_grants rows, because `update` writes there.
    expect(result.current.grants).toEqual([]);
  });

  it('counts an awarded application once after record_awarded_grant copied it', async () => {
    grantsApi.list.mockResolvedValue({
      data: [{ id: 'g1', status: 'awarded', amount_requested: 90000, program_id: 'p1' }],
      error: null,
    });
    grantsApi.listApplicationsEnriched.mockResolvedValue({
      data: [
        { ...realApplication('awarded', 100000), amount_awarded: 90000, program_id: 'p1' },
        realApplication('in_review', 40000),
      ],
      error: null,
    });

    const { result } = renderHook(() => useGrants('org_real'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.stats).toMatchObject({
      pipelineCount: 2,
      awardedCount: 1,
      totalAwarded: 90000,
      pendingCount: 1,
      totalPending: 40000,
    });
  });

  it('surfaces an error when the applications read fails', async () => {
    grantsApi.list.mockResolvedValue({ data: [], error: null });
    grantsApi.listApplicationsEnriched.mockResolvedValue({
      data: null,
      error: new Error('applications read failed'),
    });

    const { result } = renderHook(() => useGrants('org_real'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.error).toBe('applications read failed'));
  });
});
