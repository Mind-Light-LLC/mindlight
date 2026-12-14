import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * useGrantRequirements reads one application's extracted requirements through `@api`
 * under RLS. These tests mock `@api` and assert the loaded rows, the disabled state
 * when there is no application id, and the surfaced error message.
 */

vi.mock('@api', () => ({
  grantRequirementsApi: {
    listForApplication: vi.fn(),
  },
}));

vi.mock('@lib/queryKeys', () => ({
  queryKeys: {
    grants: { requirements: (id: string) => ['grants', 'requirements', id] },
  },
}));

import { grantRequirementsApi } from '@api';
import { useGrantRequirements } from './useGrantRequirements';

const mockApi = grantRequirementsApi as unknown as {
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
    data: [{ id: 'r1', kind: 'deadline', label: 'Deadline A' }],
    error: null,
  });
});

describe('useGrantRequirements', () => {
  it('reads the requirements for the application', async () => {
    const { result } = renderHook(() => useGrantRequirements('app1'), {
      wrapper: createWrapper(),
    });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).toHaveBeenCalledWith('app1');
    expect(result.current.requirements).toEqual([
      { id: 'r1', kind: 'deadline', label: 'Deadline A' },
    ]);
    expect(result.current.error).toBeNull();
  });

  it('does not query when there is no application id', async () => {
    const { result } = renderHook(() => useGrantRequirements(null), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).not.toHaveBeenCalled();
    expect(result.current.requirements).toEqual([]);
  });

  it('surfaces a read error message', async () => {
    mockApi.listForApplication.mockResolvedValue({ data: [], error: { message: 'denied' } });
    const { result } = renderHook(() => useGrantRequirements('app1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.error).toBe('denied'));
  });
});
