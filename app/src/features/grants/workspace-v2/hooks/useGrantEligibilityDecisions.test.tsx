import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * useGrantEligibilityDecisions reads one application's eligibility decisions
 * through `@api` under RLS. These tests mock `@api` and assert the loaded rows,
 * the disabled state when there is no application id, and the surfaced error.
 */

vi.mock('@api', () => ({
  grantEligibilityDecisionsApi: {
    listForApplication: vi.fn(),
  },
}));

vi.mock('@lib/queryKeys', () => ({
  queryKeys: {
    grants: {
      eligibilityDecisions: (id: string) => ['grants', 'eligibility-decisions', id],
    },
  },
}));

import { grantEligibilityDecisionsApi } from '@api';
import { useGrantEligibilityDecisions } from './useGrantEligibilityDecisions';

const mockApi = grantEligibilityDecisionsApi as unknown as {
  listForApplication: ReturnType<typeof vi.fn>;
};

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  mockApi.listForApplication.mockResolvedValue({
    data: [{ id: 'd1', criterionLabel: 'A', status: 'pass', method: 'model' }],
    error: null,
  });
});

describe('useGrantEligibilityDecisions', () => {
  it('reads the decisions for the application', async () => {
    const { result } = renderHook(() => useGrantEligibilityDecisions('app1'), {
      wrapper: createWrapper(),
    });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).toHaveBeenCalledWith('app1');
    expect(result.current.decisions).toEqual([
      { id: 'd1', criterionLabel: 'A', status: 'pass', method: 'model' },
    ]);
    expect(result.current.error).toBeNull();
  });

  it('does not query when there is no application id', async () => {
    const { result } = renderHook(() => useGrantEligibilityDecisions(null), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).not.toHaveBeenCalled();
    expect(result.current.decisions).toEqual([]);
  });

  it('surfaces a read error message', async () => {
    mockApi.listForApplication.mockResolvedValue({ data: [], error: { message: 'denied' } });
    const { result } = renderHook(() => useGrantEligibilityDecisions('app1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.error).toBe('denied'));
  });
});
