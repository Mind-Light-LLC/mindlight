import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * useOrgGrantAuditEvents reads the whole org's audit events through `@api` under RLS.
 * These tests mock `@api` and assert the loaded rows, the disabled state when there
 * is no nonprofit id, and the surfaced error.
 */

vi.mock('@api', () => ({
  grantAuditEventsApi: {
    listForOrg: vi.fn(),
  },
}));

vi.mock('@lib/queryKeys', () => ({
  queryKeys: {
    grants: {
      orgAudit: (id: string) => ['grants', 'org-audit', id],
    },
  },
}));

import { grantAuditEventsApi } from '@api';
import { useOrgGrantAuditEvents } from './useOrgGrantAuditEvents';

const mockApi = grantAuditEventsApi as unknown as {
  listForOrg: ReturnType<typeof vi.fn>;
};

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  mockApi.listForOrg.mockResolvedValue({
    data: [{ id: 'e1', applicationId: 'app1', eventType: 'ingestion', summary: 'Parsed NOFO' }],
    error: null,
  });
});

describe('useOrgGrantAuditEvents', () => {
  it('reads the events for the organization', async () => {
    const { result } = renderHook(() => useOrgGrantAuditEvents('org1'), {
      wrapper: createWrapper(),
    });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForOrg).toHaveBeenCalledWith('org1');
    expect(result.current.events).toHaveLength(1);
    expect(result.current.error).toBeNull();
  });

  it('does not query when there is no nonprofit id', async () => {
    const { result } = renderHook(() => useOrgGrantAuditEvents(null), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForOrg).not.toHaveBeenCalled();
    expect(result.current.events).toEqual([]);
  });

  it('does not query when the nonprofit id is empty', async () => {
    const { result } = renderHook(() => useOrgGrantAuditEvents(''), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForOrg).not.toHaveBeenCalled();
    expect(result.current.events).toEqual([]);
  });

  it('surfaces a read error message', async () => {
    mockApi.listForOrg.mockResolvedValue({ data: [], error: { message: 'denied' } });
    const { result } = renderHook(() => useOrgGrantAuditEvents('org1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.error).toBe('denied'));
  });
});
