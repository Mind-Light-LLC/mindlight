/**
 * useGrantMilestones (Wave 2) — unit tests
 */
import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('@api', () => ({
  grantsApi: {
    listMilestones: vi.fn(),
  },
}));

import { useGrantMilestones } from './useGrantMilestones';
import { grantsApi } from '@api';

const mockGrantsApi = grantsApi as { listMilestones: ReturnType<typeof vi.fn> };

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
};

const makeMilestone = (overrides?: Partial<Record<string, unknown>>) => ({
  id: 'ms-1',
  application_id: 'app-1',
  nonprofit_id: 'np-1',
  order_index: 0,
  title: 'Submit LOI',
  kind: 'submission',
  due_date: '2026-09-01',
  status: 'open',
  source: 'nofo',
  source_context: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

describe('useGrantMilestones', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns milestones in order on happy path', async () => {
    const milestones = [
      makeMilestone({ id: 'ms-1', order_index: 0 }),
      makeMilestone({ id: 'ms-2', order_index: 1, title: 'Final Report' }),
    ];
    mockGrantsApi.listMilestones.mockResolvedValue({ data: milestones, error: null });

    const { result } = renderHook(() => useGrantMilestones('app-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.milestones).toHaveLength(2);
    expect(result.current.milestones[0].id).toBe('ms-1');
    expect(result.current.error).toBeNull();
  });

  it('surfaces error on fetch failure', async () => {
    mockGrantsApi.listMilestones.mockResolvedValue({
      data: null,
      error: { message: 'Row not found' },
    });

    const { result } = renderHook(() => useGrantMilestones('app-err'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Row not found');
    expect(result.current.milestones).toHaveLength(0);
  });
});
