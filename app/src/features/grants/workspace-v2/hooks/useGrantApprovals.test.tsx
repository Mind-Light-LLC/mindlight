import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * useGrantApprovals reads one application's approval events through `@api` under
 * RLS and appends new events. These tests mock `@api` and assert the loaded rows,
 * the disabled state when there is no application id, the surfaced error, and that
 * a recorded event invalidates the approvals cache.
 */

vi.mock('@api', () => ({
  grantApprovalsApi: {
    listForApplication: vi.fn(),
    recordEvent: vi.fn(),
  },
  grantAuditEventsApi: {
    recordEvent: vi.fn(),
  },
}));

vi.mock('@lib/queryKeys', () => ({
  queryKeys: {
    grants: {
      approvals: (id: string) => ['grants', 'approvals', id],
    },
  },
}));

import { grantApprovalsApi, grantAuditEventsApi } from '@api';
import { useGrantApprovals } from './useGrantApprovals';

const mockApi = grantApprovalsApi as unknown as {
  listForApplication: ReturnType<typeof vi.fn>;
  recordEvent: ReturnType<typeof vi.fn>;
};

const mockAudit = grantAuditEventsApi as unknown as {
  recordEvent: ReturnType<typeof vi.fn>;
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
    data: [{ id: 'e1', reviewerRole: 'finance', decision: 'approved' }],
    error: null,
  });
  mockApi.recordEvent.mockResolvedValue({ error: null });
  mockAudit.recordEvent.mockResolvedValue({ error: null });
});

describe('useGrantApprovals', () => {
  it('reads the events for the application', async () => {
    const { result } = renderHook(() => useGrantApprovals('app1'), {
      wrapper: createWrapper(),
    });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).toHaveBeenCalledWith('app1');
    expect(result.current.events).toEqual([
      { id: 'e1', reviewerRole: 'finance', decision: 'approved' },
    ]);
    expect(result.current.error).toBeNull();
  });

  it('does not query when there is no application id', async () => {
    const { result } = renderHook(() => useGrantApprovals(null), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).not.toHaveBeenCalled();
    expect(result.current.events).toEqual([]);
  });

  it('surfaces a read error message', async () => {
    mockApi.listForApplication.mockResolvedValue({ data: [], error: { message: 'denied' } });
    const { result } = renderHook(() => useGrantApprovals('app1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.error).toBe('denied'));
  });

  it('records an event and refetches the approvals cache', async () => {
    const { result } = renderHook(() => useGrantApprovals('app1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    mockApi.listForApplication.mockClear();
    await act(async () => {
      await result.current.recordEvent({
        application_id: 'app1',
        nonprofit_id: 'org1',
        reviewer_role: 'finance',
        decision: 'approved',
        actor_id: 'user-1',
      });
    });
    expect(mockApi.recordEvent).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(mockApi.listForApplication).toHaveBeenCalled());
  });

  it('emits an approval audit event with the role, decision, and actor', async () => {
    const { result } = renderHook(() => useGrantApprovals('app1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.recordEvent({
        application_id: 'app1',
        nonprofit_id: 'org1',
        reviewer_role: 'finance',
        decision: 'approved',
        actor_id: 'user-1',
      });
    });
    expect(mockAudit.recordEvent).toHaveBeenCalledTimes(1);
    expect(mockAudit.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        application_id: 'app1',
        nonprofit_id: 'org1',
        event_type: 'approval',
        actor_id: 'user-1',
        detail: { reviewer_role: 'finance', decision: 'approved' },
      }),
    );
  });

  it('does not surface an audit-emit failure as a sign-off error', async () => {
    mockAudit.recordEvent.mockRejectedValue(new Error('audit down'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { result } = renderHook(() => useGrantApprovals('app1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    let resolved = false;
    await act(async () => {
      await result.current.recordEvent({
        application_id: 'app1',
        nonprofit_id: 'org1',
        reviewer_role: 'finance',
        decision: 'approved',
        actor_id: 'user-1',
      });
      resolved = true;
    });
    expect(resolved).toBe(true);
    expect(mockApi.recordEvent).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
