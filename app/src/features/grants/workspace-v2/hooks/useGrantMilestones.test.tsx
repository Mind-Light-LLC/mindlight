import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * useGrantMilestones reads one application's milestones and exposes create,
 * update, and remove mutations that invalidate the cache. These tests mock `@api`
 * and assert the read shape, the disabled-when-no-application behavior, and that
 * each mutation calls the matching API seam with the threaded org scope.
 */

vi.mock('@api', () => ({
  grantMilestonesApi: {
    listForApplication: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
}));

vi.mock('@lib/queryKeys', () => ({
  queryKeys: {
    grants: { milestones: (id: string) => ['grants', 'milestones', id] },
  },
}));

import { grantMilestonesApi } from '@api';
import { useGrantMilestones } from './useGrantMilestones';

const mockApi = grantMilestonesApi as unknown as {
  listForApplication: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
};

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  mockApi.listForApplication.mockResolvedValue({ data: [{ id: 'm1' }], error: null });
  mockApi.create.mockResolvedValue({ data: { id: 'new' }, error: null });
  mockApi.update.mockResolvedValue({ data: { id: 'm1' }, error: null });
  mockApi.remove.mockResolvedValue({ error: null });
});

describe('useGrantMilestones', () => {
  it('reads the milestones for the application', async () => {
    const { result } = renderHook(() => useGrantMilestones('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).toHaveBeenCalledWith('app1');
    expect(result.current.milestones).toEqual([{ id: 'm1' }]);
    expect(result.current.error).toBeNull();
  });

  it('does not query when there is no application id', async () => {
    const { result } = renderHook(() => useGrantMilestones(null, 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).not.toHaveBeenCalled();
    expect(result.current.milestones).toEqual([]);
  });

  it('surfaces a read error message', async () => {
    mockApi.listForApplication.mockResolvedValue({ data: [], error: { message: 'denied' } });
    const { result } = renderHook(() => useGrantMilestones('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.error).toBe('denied'));
  });

  it('create forwards title and org scope to the API', async () => {
    const { result } = renderHook(() => useGrantMilestones('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await act(async () => {
      await result.current.create({ title: 'Submit budget', due_date: '2026-08-01' });
    });
    expect(mockApi.create).toHaveBeenCalledWith({
      nonprofit_id: 'org',
      application_id: 'app1',
      title: 'Submit budget',
      due_date: '2026-08-01',
      owner_profile_id: null,
      sort_order: undefined,
    });
  });

  it('create rejects when there is no org in scope', async () => {
    const { result } = renderHook(() => useGrantMilestones('app1', null), {
      wrapper: createWrapper(),
    });
    await expect(result.current.create({ title: 'x' })).rejects.toThrow(/organization/i);
    expect(mockApi.create).not.toHaveBeenCalled();
  });

  it('update patches the row by id', async () => {
    const { result } = renderHook(() => useGrantMilestones('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await act(async () => {
      await result.current.update('m1', { status: 'done' });
    });
    expect(mockApi.update).toHaveBeenCalledWith('m1', { status: 'done' });
  });

  it('remove deletes the row by id', async () => {
    const { result } = renderHook(() => useGrantMilestones('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await act(async () => {
      await result.current.remove('m1');
    });
    expect(mockApi.remove).toHaveBeenCalledWith('m1');
  });

  it('reorder writes sort_order for each changed milestone', async () => {
    const { result } = renderHook(() => useGrantMilestones('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await act(async () => {
      await result.current.reorder([
        { id: 'm2', sort_order: 0 },
        { id: 'm1', sort_order: 1 },
      ]);
    });
    expect(mockApi.update).toHaveBeenCalledWith('m2', { sort_order: 0 });
    expect(mockApi.update).toHaveBeenCalledWith('m1', { sort_order: 1 });
    expect(mockApi.update).toHaveBeenCalledTimes(2);
  });

  it('reorder throws when an update fails', async () => {
    mockApi.update.mockResolvedValueOnce({ data: null, error: { message: 'denied' } });
    const { result } = renderHook(() => useGrantMilestones('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await expect(result.current.reorder([{ id: 'm1', sort_order: 1 }])).rejects.toThrow(/denied/i);
  });
});
