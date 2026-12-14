import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useConnectorRows } from './useConnectorRows';
import { integrationsApi } from '@api';

vi.mock('@api', () => ({
  integrationsApi: {
    listConnectorRows: vi.fn(),
  },
}));

const listConnectorRows = integrationsApi.listConnectorRows as ReturnType<typeof vi.fn>;

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

describe('useConnectorRows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listConnectorRows.mockResolvedValue({
      data: [
        { provider: 'quickbooks', status: 'connected' },
        { provider: 'bloomerang', status: 'pending' },
      ],
      error: null,
    });
  });

  it('derives books and donor-platform truth from the rows', async () => {
    const { result } = renderHook(() => useConnectorRows('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));

    expect(result.current.quickbooksConnected).toBe(true);
    // A pending donor platform is not a connected one.
    expect(result.current.donorPlatformConnected).toBe(false);
    expect(listConnectorRows).toHaveBeenCalledWith('np-1');
  });

  it('counts a degraded donor platform as connected', async () => {
    listConnectorRows.mockResolvedValue({
      data: [{ provider: 'little_green_light', status: 'degraded' }],
      error: null,
    });
    const { result } = renderHook(() => useConnectorRows('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.donorPlatformConnected).toBe(true));
    expect(result.current.quickbooksConnected).toBe(false);
  });

  it('reports no rows on a failed read, as the effect version did', async () => {
    listConnectorRows.mockResolvedValue({ data: null, error: { message: 'nope' } });
    const { result } = renderHook(() => useConnectorRows('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(listConnectorRows).toHaveBeenCalledTimes(1));
    expect(result.current.rows).toEqual([]);
    expect(result.current.quickbooksConnected).toBe(false);
  });

  it('issues nothing without an org', () => {
    const { result } = renderHook(() => useConnectorRows(null), { wrapper: createWrapper() });
    expect(result.current.rows).toEqual([]);
    expect(listConnectorRows).not.toHaveBeenCalled();
  });

  // D1.8e: the rows are cached per org.
  it('serves a second mount for the same org from the cache (one read)', async () => {
    const wrapper = createWrapper();
    const first = renderHook(() => useConnectorRows('np-1'), { wrapper });
    await waitFor(() => expect(first.result.current.rows).toHaveLength(2));
    first.unmount();

    const second = renderHook(() => useConnectorRows('np-1'), { wrapper });
    expect(second.result.current.quickbooksConnected).toBe(true);
    expect(listConnectorRows).toHaveBeenCalledTimes(1);
  });
});
