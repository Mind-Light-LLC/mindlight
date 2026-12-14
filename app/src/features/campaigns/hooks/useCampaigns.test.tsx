import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { useCampaigns } from './useCampaigns';
import { campaignsApi } from '@api';

vi.mock('@api', () => ({
  campaignsApi: {
    listOrdered: vi.fn(),
    fetchDonations: vi.fn(),
    fetchGrantApplications: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

// We use useCascadeMutation internally, mock it to just use mutationFn immediately
vi.mock('@hooks/useCascadeMutation', () => ({
  useCascadeMutation: ({ mutationFn }) => ({
    mutateAsync: mutationFn,
  }),
}));

const createWrapper = () => {
  // using a real query client here to test reactivity or just simple mock
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

describe('useCampaigns', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Setup default mocks for empty state
    campaignsApi.listOrdered.mockResolvedValue({ data: [], error: null });
    campaignsApi.fetchDonations.mockResolvedValue({ data: [], error: null });
    campaignsApi.fetchGrantApplications.mockResolvedValue({ data: [], error: null });
  });

  it('returns empty state when no data exists', async () => {
    const { result } = renderHook(() => useCampaigns('np-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.loading).toBe(false);
    expect(result.current.campaigns).toEqual([]);
    expect(result.current.metrics.totalRaised).toBe(0);
    expect(result.current.isEmpty).toBe(true);
    expect(result.current.hasData).toBe(false);
  });

  it('computes basic campaign metrics correctly', async () => {
    campaignsApi.listOrdered.mockResolvedValue({
      data: [
        {
          id: 'c-1',
          name: 'Annual Drive',
          status: 'active',
          end_date: null,
          program_id: 'program-1',
          program: { id: 'program-1', name: 'Youth Outreach' },
        },
      ],
      error: null,
    });
    campaignsApi.fetchDonations.mockResolvedValue({
      data: [{ id: 'd-1', amount: '100', campaign: 'Annual Drive', donor_id: 'dr-1' }],
      error: null,
    });

    const { result } = renderHook(() => useCampaigns('np-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.campaigns.length).toBe(1);
    expect(result.current.campaigns[0].raised).toBe(100);
    expect(result.current.campaigns[0].program_name).toBe('Youth Outreach');
    expect(result.current.metrics.totalRaised).toBe(100);
    expect(result.current.metrics.totalDonors).toBe(1);
  });

  it('enforces limit for free plan on createCampaign', async () => {
    // Pre-seed API response with 2 campaigns
    campaignsApi.listOrdered.mockResolvedValue({
      data: [
        { id: 'c-1', name: 'Drive 1', status: 'active' },
        { id: 'c-2', name: 'Drive 2', status: 'active' },
      ],
      error: null,
    });

    const qc = new QueryClient();
    qc.setQueryData(
      ['campaigns', 'list', 'np-1'],
      [
        { id: 'c-1', name: 'Drive 1', status: 'active' },
        { id: 'c-2', name: 'Drive 2', status: 'active' },
      ],
    );

    const wrapper = ({ children }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useCampaigns('np-1', 'free'), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));

    const res = await result.current.createCampaign({ name: 'Drive 3' });
    expect(res.error).toBe('LIMIT_REACHED');
  });

  it('calls campaignsApi.create on successful creation', async () => {
    campaignsApi.create.mockResolvedValue({ data: { id: 'c-1' }, error: null });

    const { result } = renderHook(() => useCampaigns('np-1', 'pro'), { wrapper: createWrapper() });

    const res = await result.current.createCampaign({ name: 'Drive 1' });
    expect(campaignsApi.create).toHaveBeenCalled();
    expect(res.data).toBeDefined();
  });

  it('updateCampaign calls campaignsApi.update', async () => {
    campaignsApi.update.mockResolvedValue({ data: { id: 'c-1' }, error: null });

    const { result } = renderHook(() => useCampaigns('np-1'), { wrapper: createWrapper() });

    await result.current.updateCampaign('c-1', { status: 'completed' });

    expect(campaignsApi.update).toHaveBeenCalledWith('c-1', { status: 'completed' });
  });

  it('deleteCampaign calls campaignsApi.delete', async () => {
    campaignsApi.delete.mockResolvedValue({ error: null });

    const { result } = renderHook(() => useCampaigns('np-1'), { wrapper: createWrapper() });

    await result.current.deleteCampaign('c-1');

    expect(campaignsApi.delete).toHaveBeenCalledWith('c-1');
  });
});
