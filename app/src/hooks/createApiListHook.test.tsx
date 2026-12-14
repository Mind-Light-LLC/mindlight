import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createApiListHook,
  type ApiListErrorLike,
  type ApiListHookState,
  type ApiListResponse,
  type CreateApiListHookOptions,
} from './createApiListHook';

interface SampleItem {
  id: string;
  label: string;
}

const createWrapper = () => {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

describe('createApiListHook', () => {
  it('loads rows from an @api { data, error } envelope and exposes queryKey + refetch', async () => {
    const fetcher = vi.fn(async (_scope: string): Promise<ApiListResponse<SampleItem>> => ({
      data: [{ id: '1', label: 'Alpha' }],
      error: null,
    }));

    const options: CreateApiListHookOptions<SampleItem> = {
      queryKey: (id) => ['samples', id],
      fetcher,
      staleTime: 60_000,
    };
    const useSampleList = createApiListHook(options);

    const { result } = renderHook((): ApiListHookState<SampleItem> => useSampleList('scope-1'), {
      wrapper: createWrapper(),
    });

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetcher).toHaveBeenCalledWith('scope-1');
    expect(result.current.items).toEqual([{ id: '1', label: 'Alpha' }]);
    expect(result.current.error).toBeNull();
    expect(result.current.queryKey).toEqual(['samples', 'scope-1']);

    fetcher.mockResolvedValueOnce({
      data: [
        { id: '1', label: 'Alpha' },
        { id: '2', label: 'Beta' },
      ],
      error: null,
    });
    act(() => {
      result.current.refetch();
    });
    await waitFor(() => expect(result.current.items).toHaveLength(2));
  });

  it('supports direct array fetchers, workspaceTable query keys, and null envelope data', async () => {
    const directFetcher = vi.fn(async (orgId: string): Promise<ReadonlyArray<SampleItem>> => [
      { id: orgId, label: 'Direct' },
    ]);
    const useDirectList = createApiListHook<SampleItem>({
      workspaceTable: 'nonprofit_grant_applications',
      fetcher: directFetcher,
    });

    const { result } = renderHook(() => useDirectList('org-9'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toEqual([{ id: 'org-9', label: 'Direct' }]);
    expect(result.current.queryKey).toEqual(['workspace', 'org-9', 'grantApplications']);

    const nullDataHook = createApiListHook<SampleItem>({
      queryKey: (orgId) => ['null-data', orgId],
      fetcher: async () => ({ data: null, error: null }),
    });
    const { result: emptyResult } = renderHook(() => nullDataHook('org-9'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(emptyResult.current.loading).toBe(false));
    expect(emptyResult.current.items).toEqual([]);
  });

  it('skips querying when scope is null, undefined, empty string, or rejected by isEnabled', async () => {
    const fetcher = vi.fn(async () => ({
      data: [{ id: '1', label: 'Should not load' }],
      error: null,
    }));
    const useScopedList = createApiListHook<SampleItem>({
      queryKey: (id) => ['scoped', id],
      fetcher,
      idleQueryKey: ['scoped', 'idle'],
    });

    const { result: nullResult } = renderHook(() => useScopedList(null), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(nullResult.current.loading).toBe(false));
    expect(nullResult.current.items).toEqual([]);
    expect(nullResult.current.queryKey).toEqual(['scoped', 'idle']);

    const { result: emptyStringResult } = renderHook(() => useScopedList(''), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(emptyStringResult.current.loading).toBe(false));
    expect(fetcher).not.toHaveBeenCalled();

    const useStructuredScope = createApiListHook<SampleItem, { orgId: string; ready: boolean }>({
      queryKey: (s) => ['structured', s.orgId],
      fetcher: async () => ({ data: [{ id: '2', label: 'Ready' }], error: null }),
      isEnabled: (s) => Boolean(s.orgId) && s.ready,
    });
    const { result: gatedResult } = renderHook(
      () => useStructuredScope({ orgId: 'org-1', ready: false }),
      { wrapper: createWrapper() },
    );
    await waitFor(() => expect(gatedResult.current.loading).toBe(false));
    expect(gatedResult.current.items).toEqual([]);
  });

  it('surfaces object, string, and Error envelope failures cleanly', async () => {
    const objectError: ApiListErrorLike = { message: 'RLS policy denied read' };
    const useObjectErrorList = createApiListHook<SampleItem>({
      queryKey: (id) => ['err-obj', id],
      fetcher: async () => ({ data: [], error: objectError }),
    });
    const { result: r1 } = renderHook(() => useObjectErrorList('app-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(r1.current.error).toBe('RLS policy denied read'));

    const useStringErrorList = createApiListHook<SampleItem>({
      queryKey: (id) => ['err-str', id],
      fetcher: async () => ({ data: [], error: 'Network timeout' }),
    });
    const { result: r2 } = renderHook(() => useStringErrorList('app-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(r2.current.error).toBe('Network timeout'));

    const useErrorInstanceList = createApiListHook<SampleItem>({
      queryKey: (id) => ['err-inst', id],
      fetcher: async () => ({ data: [], error: new Error('Boom') }),
    });
    const { result: r3 } = renderHook(() => useErrorInstanceList('app-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(r3.current.error).toBe('Boom'));
  });
});
