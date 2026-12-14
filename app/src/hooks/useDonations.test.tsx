import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// ── Mock dependencies ──────────────────────────────────────────────────────
vi.mock('../api', () => ({
  financialsApi: {
    listAllDonations: vi.fn(),
  },
}));

vi.mock('../lib/financial', () => ({
  calculateDonationStats: vi.fn(() => ({
    totalYTD: 0,
    totalThisMonth: 0,
    donorCount: 0,
    avgDonation: 0,
    pendingAmount: 0,
  })),
}));

vi.mock('../lib/queryKeys', () => ({
  queryKeys: {
    donations: {
      list: (id) => ['donations', 'list', id],
    },
  },
}));

import { financialsApi } from '../api';
import { calculateDonationStats } from '../lib/financial';
import { useDonations } from './useDonations';

// ── Fixtures ───────────────────────────────────────────────────────────────
const MOCK_DONATIONS = [
  {
    id: 'd-1',
    amount: 100,
    created_at: '2026-02-10',
    status: 'completed',
    donor_email: 'a@b.com',
    is_recurring: false,
  },
  {
    id: 'd-2',
    amount: 250,
    created_at: '2026-01-20',
    status: 'completed',
    donor_email: 'c@d.com',
    is_recurring: true,
  },
  {
    id: 'd-3',
    amount: 50,
    created_at: '2026-02-15',
    status: 'pending',
    donor_email: 'e@f.com',
    is_recurring: false,
  },
];

const createWrapper = () => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

// ── Tests ──────────────────────────────────────────────────────────────────
describe('useDonations', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns loading state initially', () => {
    financialsApi.listAllDonations.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useDonations('np-1'), {
      wrapper: createWrapper(),
    });

    expect(result.current.loading).toBe(true);
    expect(result.current.donations).toEqual([]);
  });

  it('fetches and returns donations on success', async () => {
    financialsApi.listAllDonations.mockResolvedValue({ data: MOCK_DONATIONS, error: null });
    calculateDonationStats.mockReturnValue({
      totalYTD: 400,
      totalThisMonth: 150,
      donorCount: 3,
      avgDonation: 133.33,
      pendingAmount: 50,
    });

    const { result } = renderHook(() => useDonations('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.donations).toEqual(MOCK_DONATIONS);
    expect(result.current.hasData).toBe(true);
    expect(result.current.isEmpty).toBe(false);
    expect(result.current.stats.totalYTD).toBe(400);
    expect(result.current.stats.donorCount).toBe(3);
  });

  it('passes nonprofitId to API', async () => {
    financialsApi.listAllDonations.mockResolvedValue({ data: [], error: null });

    renderHook(() => useDonations('np-42'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(financialsApi.listAllDonations).toHaveBeenCalledWith('np-42'));
  });

  it('does not fetch when nonprofitId is falsy', () => {
    const { result } = renderHook(() => useDonations(null), {
      wrapper: createWrapper(),
    });

    expect(financialsApi.listAllDonations).not.toHaveBeenCalled();
    expect(result.current.donations).toEqual([]);
  });

  it('returns empty state for empty API response', async () => {
    financialsApi.listAllDonations.mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useDonations('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.donations).toEqual([]);
    expect(result.current.hasData).toBe(false);
    expect(result.current.isEmpty).toBe(true);
  });

  it('returns empty state for null API response', async () => {
    financialsApi.listAllDonations.mockResolvedValue({ data: null, error: null });

    const { result } = renderHook(() => useDonations('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.donations).toEqual([]);
    expect(result.current.hasData).toBe(false);
  });

  it('handles API error gracefully', async () => {
    financialsApi.listAllDonations.mockResolvedValue({
      data: null,
      error: new Error('Permission denied'),
    });

    const { result } = renderHook(() => useDonations('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 3000 });

    expect(result.current.error).toBeDefined();
  });

  it('exposes refetch function', async () => {
    financialsApi.listAllDonations.mockResolvedValue({ data: MOCK_DONATIONS, error: null });

    const { result } = renderHook(() => useDonations('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(typeof result.current.refetch).toBe('function');
  });

  it('calls calculateDonationStats with fetched donations', async () => {
    financialsApi.listAllDonations.mockResolvedValue({ data: MOCK_DONATIONS, error: null });

    const { result } = renderHook(() => useDonations('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(calculateDonationStats).toHaveBeenCalledWith(MOCK_DONATIONS);
  });
});
