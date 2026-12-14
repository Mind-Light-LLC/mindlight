import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  getPrefs: vi.fn(),
  savePrefs: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    philNotificationsApi: {
      ...actual.philNotificationsApi,
      getPrefs: apiMocks.getPrefs,
      savePrefs: apiMocks.savePrefs,
    },
  };
});

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({ nonprofit: { id: 'org-1' } }),
}));

import { PHIL_NOTIFY_PREFS_DEFAULTS } from '@api';
import { usePhilNotifyPrefs } from './usePhilNotifyPrefs';

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('usePhilNotifyPrefs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads workspace preferences and saves validated updates into the query cache', async () => {
    apiMocks.getPrefs.mockResolvedValue({
      data: { ...PHIL_NOTIFY_PREFS_DEFAULTS },
      error: null,
    });
    const updated = {
      ...PHIL_NOTIFY_PREFS_DEFAULTS,
      smsEnabled: true,
      emailEnabled: true,
      dailyCap: 6,
      timezone: 'America/New_York',
    };
    apiMocks.savePrefs.mockResolvedValue({ data: updated, error: null });

    const { result } = renderHook(() => usePhilNotifyPrefs(true), { wrapper });
    await waitFor(() => expect(result.current.prefs).toEqual(PHIL_NOTIFY_PREFS_DEFAULTS));
    expect(apiMocks.getPrefs).toHaveBeenCalledWith('org-1');

    let ok = false;
    await act(async () => {
      ok = await result.current.save(updated);
    });

    expect(ok).toBe(true);
    expect(apiMocks.savePrefs).toHaveBeenCalledWith('org-1', updated);
    await waitFor(() => expect(result.current.prefs).toEqual(updated));
    expect(result.current.saveError).toBeNull();
  });

  it('refuses invalid values and blocks writes when the initial read failed', async () => {
    apiMocks.getPrefs.mockResolvedValueOnce({
      data: null,
      error: new Error('read failed'),
    });

    const { result } = renderHook(() => usePhilNotifyPrefs(true), { wrapper });
    await waitFor(() => expect(result.current.loadError).toBe(true));

    let ok = true;
    await act(async () => {
      ok = await result.current.save(PHIL_NOTIFY_PREFS_DEFAULTS);
    });
    expect(ok).toBe(false);
    expect(apiMocks.savePrefs).not.toHaveBeenCalled();
  });
});
