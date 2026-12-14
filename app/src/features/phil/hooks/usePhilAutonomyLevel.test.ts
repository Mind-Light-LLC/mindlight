import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePhilAutonomyLevel } from './usePhilAutonomyLevel';

const fetchPhilAutonomyLevel = vi.hoisted(() => vi.fn());
vi.mock('@api', () => ({
  DEFAULT_PHIL_AUTONOMY_LEVEL: 'ask',
  fetchPhilAutonomyLevel,
}));

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  fetchPhilAutonomyLevel.mockReset();
});

describe('usePhilAutonomyLevel', () => {
  it('reads the workspace level when enabled', async () => {
    fetchPhilAutonomyLevel.mockResolvedValue('full');
    const { result } = renderHook(() => usePhilAutonomyLevel('np-1', true), { wrapper });
    expect(result.current).toBe('ask');
    await waitFor(() => expect(result.current).toBe('full'));
    expect(fetchPhilAutonomyLevel).toHaveBeenCalledWith('np-1');
  });

  it('makes no read and reports ask when disabled', () => {
    const { result } = renderHook(() => usePhilAutonomyLevel('np-1', false), { wrapper });
    expect(result.current).toBe('ask');
    expect(fetchPhilAutonomyLevel).not.toHaveBeenCalled();
  });

  it('reports ask without an organization', () => {
    const { result } = renderHook(() => usePhilAutonomyLevel(null), { wrapper });
    expect(result.current).toBe('ask');
    expect(fetchPhilAutonomyLevel).not.toHaveBeenCalled();
  });

  it('reports ask without a query client rather than reading', () => {
    const { result } = renderHook(() => usePhilAutonomyLevel('np-1'));
    expect(result.current).toBe('ask');
    expect(fetchPhilAutonomyLevel).not.toHaveBeenCalled();
  });

  it('falls back to ask when the read fails', async () => {
    fetchPhilAutonomyLevel.mockRejectedValue(new Error('network'));
    const { result } = renderHook(() => usePhilAutonomyLevel('np-1'), { wrapper });
    await waitFor(() => expect(fetchPhilAutonomyLevel).toHaveBeenCalled());
    expect(result.current).toBe('ask');
  });
});
