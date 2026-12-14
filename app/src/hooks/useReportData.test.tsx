import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import useReportData from './useReportData';
import originalApi from '@api/client';

interface MockedApi {
  supabase: {
    from: ReturnType<typeof vi.fn>;
  };
  batch: ReturnType<typeof vi.fn>;
}

const api = originalApi as unknown as MockedApi;

vi.mock('@api/client', () => {
  const qb = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    then: vi.fn(),
  };

  return {
    default: {
      supabase: {
        from: vi.fn(() => qb),
      },
      batch: vi.fn(),
      registerSchema: vi.fn(),
    },
  };
});

vi.mock('@api', () => ({
  listMarketingMaterials: vi.fn().mockResolvedValue({ data: [] }),
}));

describe('useReportData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('returns empty init state without a nonprofitId', () => {
    const { result } = renderHook(() => useReportData(null));
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBeNull();
    expect(api.batch).not.toHaveBeenCalled();
  });

  it('fetches donations, grants, team, and financial_transactions and sums expense magnitudes', async () => {
    const mockDonations = {
      data: [
        { id: 1, amount: 100, status: 'completed', donor_email: 'a@test.com' },
        { id: 2, amount: 50, status: 'completed', donor_email: 'b@test.com' },
        { id: 3, amount: 200, status: 'failed', donor_email: 'a@test.com' },
      ],
    };
    const mockGrants = { data: [{ id: 1, name: 'Google Grant' }] };
    const mockTeam = { data: [{ id: 1, user_id: 'u1' }] };
    const mockTransactions = {
      data: [
        { id: 't1', amount: -125.5, transaction_type: 'expense' },
        { id: 't2', amount: 40, transaction_type: 'expense' },
        { id: 't3', amount: 500, transaction_type: 'income' },
      ],
    };

    api.batch.mockResolvedValue([mockDonations, mockGrants, mockTeam, mockTransactions]);

    const { result } = renderHook(() => useReportData('np-1'));

    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(api.batch).toHaveBeenCalled();
    expect(api.supabase.from).toHaveBeenCalledWith('nonprofit_grant_applications');
    expect(api.supabase.from).toHaveBeenCalledWith('financial_transactions');
    expect(api.supabase.from).not.toHaveBeenCalledWith('nonprofit_grants');
    expect(result.current.data).not.toBeNull();

    const { donations, transactions, grants, team, stats } = result.current.data!;

    expect(donations.length).toBe(3);
    expect(transactions.length).toBe(3);
    expect(grants.length).toBe(1);
    expect(team.length).toBe(1);

    expect(stats.totalRevenue).toBe(150);
    expect(stats.totalExpenses).toBe(165.5);
    expect(stats.donorCount).toBe(2);
  });

  it('handles errors during fetch gracefully', async () => {
    api.batch.mockRejectedValue(new Error('Network failure'));

    const { result } = renderHook(() => useReportData('np-1'));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data).toBeNull();
    expect(result.current.error).toEqual(new Error('Network failure'));
    expect(console.error).toHaveBeenCalled();
  });
});
