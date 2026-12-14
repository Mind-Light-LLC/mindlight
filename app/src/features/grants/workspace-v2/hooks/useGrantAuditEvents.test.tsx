import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * useGrantAuditEvents reads one application's audit events through `@api` under RLS.
 * These tests mock `@api` and assert the loaded rows, the disabled state when there
 * is no application id, and the surfaced error.
 */

vi.mock('@api', () => ({
  grantAuditEventsApi: {
    listForApplication: vi.fn(),
  },
}));

vi.mock('@lib/queryKeys', () => ({
  queryKeys: {
    grants: {
      audit: (id: string) => ['grants', 'audit', id],
    },
  },
}));

import { grantAuditEventsApi } from '@api';
import { useGrantAuditEvents } from './useGrantAuditEvents';

const mockApi = grantAuditEventsApi as unknown as {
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
    data: [{ id: 'e1', eventType: 'ingestion', summary: 'Parsed NOFO', actorId: null }],
    error: null,
  });
});

describe('useGrantAuditEvents', () => {
  it('reads the events for the application', async () => {
    const { result } = renderHook(() => useGrantAuditEvents('app1'), {
      wrapper: createWrapper(),
    });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).toHaveBeenCalledWith('app1');
    expect(result.current.events).toEqual([
      { id: 'e1', eventType: 'ingestion', summary: 'Parsed NOFO', actorId: null },
    ]);
    expect(result.current.error).toBeNull();
  });

  it('does not query when there is no application id', async () => {
    const { result } = renderHook(() => useGrantAuditEvents(null), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).not.toHaveBeenCalled();
    expect(result.current.events).toEqual([]);
  });

  it('surfaces a read error message', async () => {
    mockApi.listForApplication.mockResolvedValue({ data: [], error: { message: 'denied' } });
    const { result } = renderHook(() => useGrantAuditEvents('app1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.error).toBe('denied'));
  });
});
