import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// ── Mock cascadeMap ────────────────────────────────────────────────────────
vi.mock('../lib/cascadeMap', () => ({
  CASCADE_MAP: {
    grants: (npId: string) => [['financials'], ['dashboard', npId]],
    donations: (npId: string) => [['campaigns', 'list', npId]],
  },
}));

import { useCascadeMutation } from './useCascadeMutation';

// ── Helpers ────────────────────────────────────────────────────────────────
const createWrapper = () => {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return {
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: qc }, children),
    queryClient: qc,
  };
};

// ── Tests ──────────────────────────────────────────────────────────────────
describe('useCascadeMutation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('calls the mutation function', async () => {
    const mutationFn = vi.fn().mockResolvedValue({ id: 'g1', status: 'awarded' });
    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () =>
        useCascadeMutation({
          mutationFn,
          domain: 'grants',
          nonprofitId: 'np-1',
        }),
      { wrapper },
    );

    await act(async () => {
      result.current.mutate({ id: 'g1', data: { status: 'awarded' } });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mutationFn).toHaveBeenCalledWith(
      { id: 'g1', data: { status: 'awarded' } },
      expect.anything(), // TanStack Query mutation context
    );
  });

  it('invalidates primary keys on success', async () => {
    const mutationFn = vi.fn().mockResolvedValue({});
    const { wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(
      () =>
        useCascadeMutation({
          mutationFn,
          domain: 'grants',
          nonprofitId: 'np-1',
          primaryKeys: [['grants', 'list', 'np-1']],
        }),
      { wrapper },
    );

    await act(async () => {
      result.current.mutate(undefined);
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    // Should have been called for primary key + cascade keys
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['grants', 'list', 'np-1'] }),
    );
  });

  it('invalidates cascade keys from CASCADE_MAP', async () => {
    const mutationFn = vi.fn().mockResolvedValue({});
    const { wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(
      () =>
        useCascadeMutation({
          mutationFn,
          domain: 'grants',
          nonprofitId: 'np-1',
        }),
      { wrapper },
    );

    await act(async () => {
      result.current.mutate(undefined);
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    // Cascade keys: ['financials'] and ['dashboard', 'np-1']
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['financials'] }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['dashboard', 'np-1'] }),
    );
  });

  it('calls onCascade callback on success (not on error)', async () => {
    const onCascade = vi.fn();
    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () =>
        useCascadeMutation({
          mutationFn: vi.fn().mockResolvedValue({ result: 'ok' }),
          domain: 'grants',
          nonprofitId: 'np-1',
          onCascade,
        }),
      { wrapper },
    );

    await act(async () => {
      result.current.mutate(undefined);
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(onCascade).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'grants',
        nonprofitId: 'np-1',
        mutationData: { result: 'ok' },
      }),
    );
  });

  it('does NOT call onCascade on mutation error', async () => {
    const onCascade = vi.fn();
    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () =>
        useCascadeMutation({
          mutationFn: vi.fn().mockRejectedValue(new Error('fail')),
          domain: 'grants',
          nonprofitId: 'np-1',
          onCascade,
        }),
      { wrapper },
    );

    await act(async () => {
      result.current.mutate(undefined);
    });

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(onCascade).not.toHaveBeenCalled();
  });

  it('calls user-provided onSettled', async () => {
    const onSettled = vi.fn();
    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () =>
        useCascadeMutation({
          mutationFn: vi.fn().mockResolvedValue('data'),
          domain: 'grants',
          nonprofitId: 'np-1',
          onSettled,
        }),
      { wrapper },
    );

    await act(async () => {
      result.current.mutate(undefined);
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(onSettled).toHaveBeenCalledWith('data', null, undefined, undefined);
  });
});
