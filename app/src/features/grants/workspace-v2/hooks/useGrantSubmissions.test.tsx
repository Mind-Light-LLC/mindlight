import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * useGrantSubmissions reads one application's submissions and exposes a record
 * mutation that invalidates the cache. These tests mock `@api` and assert the read
 * shape, the disabled-when-no-application behavior, the record path (threaded org
 * scope, cache invalidation on success), and a record error surfaced.
 */

vi.mock('@api', () => ({
  grantSubmissionsApi: {
    listForApplication: vi.fn(),
    record: vi.fn(),
  },
}));

vi.mock('@lib/queryKeys', () => ({
  queryKeys: {
    grants: { submissions: (id: string) => ['grants', 'submissions', id] },
  },
}));

import { grantSubmissionsApi } from '@api';
import { useGrantSubmissions } from './useGrantSubmissions';

const mockApi = grantSubmissionsApi as unknown as {
  listForApplication: ReturnType<typeof vi.fn>;
  record: ReturnType<typeof vi.fn>;
};

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  mockApi.listForApplication.mockResolvedValue({ data: [], error: null });
  mockApi.record.mockResolvedValue({ data: { id: 'new' }, error: null });
});

describe('useGrantSubmissions', () => {
  it('reports loading then empty', async () => {
    const { result } = renderHook(() => useGrantSubmissions('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).toHaveBeenCalledWith('app1');
    expect(result.current.submissions).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('does not query when there is no application id', async () => {
    const { result } = renderHook(() => useGrantSubmissions(null, 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).not.toHaveBeenCalled();
    expect(result.current.submissions).toEqual([]);
  });

  it('reads a populated list', async () => {
    mockApi.listForApplication.mockResolvedValue({
      data: [{ id: 's1', method: 'portal' }],
      error: null,
    });
    const { result } = renderHook(() => useGrantSubmissions('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.submissions).toHaveLength(1));
  });

  it('records a submission and invalidates the cache', async () => {
    const { result } = renderHook(() => useGrantSubmissions('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    mockApi.listForApplication.mockClear();
    await act(async () => {
      await result.current.record({ method: 'portal', package_hash: 'abcd1234' });
    });
    expect(mockApi.record).toHaveBeenCalledWith(
      expect.objectContaining({
        application_id: 'app1',
        nonprofit_id: 'org',
        method: 'portal',
        package_hash: 'abcd1234',
      }),
    );
    // Cache invalidation refetches the list.
    await waitFor(() => expect(mockApi.listForApplication).toHaveBeenCalled());
  });

  it('surfaces a record error', async () => {
    mockApi.record.mockResolvedValue({ data: null, error: { message: 'denied' } });
    const { result } = renderHook(() => useGrantSubmissions('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await expect(result.current.record({ method: 'portal', package_hash: 'h' })).rejects.toThrow(
      'denied',
    );
  });

  it('throws when recording without an organization in scope', async () => {
    const { result } = renderHook(() => useGrantSubmissions('app1', null), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await expect(result.current.record({ method: 'portal', package_hash: 'h' })).rejects.toThrow(
      'No organization in scope',
    );
  });
});
