import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  setRead: vi.fn().mockResolvedValue({ error: null }),
  markAllRead: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('@api', () => ({ philNotificationsApi: api }));
const workspace = vi.hoisted(() => ({
  value: { nonprofit: { id: 'org-1' }, user: { id: 'u-1' } } as {
    nonprofit: { id: string } | null;
    user: { id: string } | null;
  },
}));
vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => workspace.value,
}));

import { usePhilInbox } from './usePhilInbox';

const notice = (id: string, readAt: string | null) => ({
  id,
  sourceKind: 'task_run',
  title: id,
  body: null,
  urgency: 'info',
  linkPath: null,
  readAt,
  createdAt: '2026-10-19T12:00:00Z',
  sms: null,
  email: null,
});

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  workspace.value = { nonprofit: { id: 'org-1' }, user: { id: 'u-1' } };
  api.list.mockReset();
});

describe('usePhilInbox', () => {
  it('reads this workspace and counts what is unread', async () => {
    api.list.mockResolvedValue({ data: [notice('a', null), notice('b', 'x')], error: null });
    const { result } = renderHook(() => usePhilInbox(), { wrapper });
    expect(result.current.ready).toBe(false);
    await waitFor(() => expect(result.current.notices).toHaveLength(2));
    expect(api.list).toHaveBeenCalledWith('org-1');
    expect(result.current.unread).toBe(1);
    expect(result.current.ready).toBe(true);
    expect(result.current.scope).toBe('org-1');
  });

  it('reads nothing without a signed-in person, as on the landing page embed', () => {
    workspace.value = { nonprofit: { id: 'org-1' }, user: null };
    const { result } = renderHook(() => usePhilInbox(), { wrapper });
    expect(api.list).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ ready: false, scope: '', loading: false });
  });

  it('writes read state through the API and then trusts the server answer', async () => {
    api.list.mockResolvedValueOnce({ data: [notice('a', null)], error: null });
    const { result } = renderHook(() => usePhilInbox(), { wrapper });
    await waitFor(() => expect(result.current.unread).toBe(1));
    api.list.mockResolvedValue({ data: [notice('a', '2026-10-19T12:05:00Z')], error: null });
    await act(() => result.current.setRead('a', true));
    expect(api.setRead).toHaveBeenCalledWith('a', true);
    await waitFor(() => expect(result.current.unread).toBe(0));
    await act(() => result.current.markAllRead());
    expect(api.markAllRead).toHaveBeenCalledWith('org-1');
  });

  it('reports a failed read as an error, not as an empty inbox', async () => {
    api.list.mockResolvedValue({ data: [], error: new Error('denied') });
    const { result } = renderHook(() => usePhilInbox(), { wrapper });
    await waitFor(() => expect(result.current.error).toBe(true));
  });
});
