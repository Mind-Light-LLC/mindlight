import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@api', () => ({ campaignsApi: { derivedTotals: vi.fn() } }));
vi.mock('@hooks/usePledges', () => ({ usePledges: vi.fn() }));
vi.mock('../../hooks/useCampaigns', () => ({ useCampaigns: vi.fn() }));

import { campaignsApi } from '@api';
import { usePledges } from '@hooks/usePledges';
import { useCampaigns } from '../../hooks/useCampaigns';
import {
  CampaignsPageDataProvider,
  CampaignsPageDataValue,
  useCampaignsPageData,
} from './CampaignsPageDataProvider';
import { campaignsPageFixture } from './campaignsPageData';

type Campaigns = ReturnType<typeof useCampaigns>;
type Pledges = ReturnType<typeof usePledges>;
type ProviderProps = React.ComponentProps<typeof CampaignsPageDataProvider>;

const ROWS = [
  { id: 'c-new', name: 'Winter Appeal', status: 'draft' },
  { id: 'c-live', name: 'Stage Door', status: 'active', goal: 1000 },
  { id: 'derived-0', name: 'General Fund', isGenerated: true },
];
const PLEDGES = [{ id: 'p1', campaign: 'Stage Door', status: 'active', total_amount: 400 }];
const TOTALS = [{ campaign_id: 'c-live', raised_derived: 250, gifts_count: 3 }];
const refetch = vi.fn();

const campaignsOf = (overrides: Partial<Campaigns> = {}) =>
  ({ campaigns: ROWS, loading: false, error: null, refetch, ...overrides }) as unknown as Campaigns;
const pledgesOf = (overrides: Partial<Pledges> = {}) =>
  ({ pledges: PLEDGES, loading: false, error: '', ...overrides }) as unknown as Pledges;
const totalsResult = (data: unknown, error: Error | null = null) => ({ data, error }) as never;

function renderPage(props: Partial<ProviderProps> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>
      <CampaignsPageDataProvider nonprofitId="np-1" {...props}>
        {children}
      </CampaignsPageDataProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useCampaignsPageData(), { wrapper });
}

describe('CampaignsPageDataProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCampaigns).mockReturnValue(campaignsOf());
    vi.mocked(usePledges).mockReturnValue(pledgesOf());
    vi.mocked(campaignsApi.derivedTotals).mockResolvedValue(totalsResult(TOTALS));
  });

  it('reads once through the hooks of today and hands cards one typed value', async () => {
    const { result } = renderPage();
    expect(result.current.reads.giftTotals.state).toBe('loading');
    await waitFor(() => expect(result.current.reads.giftTotals.state).toBe('ready'));

    expect(useCampaigns).toHaveBeenCalledWith('np-1', 'free');
    expect(usePledges).toHaveBeenCalledWith('np-1');
    expect(vi.mocked(campaignsApi.derivedTotals).mock.calls).toEqual([['np-1']]);

    const page = result.current;
    // The campaign today's hook invents from a gift label is not one the cards show.
    expect(page.campaigns.map((campaign) => campaign.id)).toEqual(['c-new', 'c-live']);
    expect(page.campaign?.id).toBe('c-live');
    expect(page.giftTotals).toEqual({ 'c-live': { received: 250, gifts: 3 } });
    expect(page.pledges).toBe(PLEDGES);
    expect([page.prospects, page.phaseId]).toEqual([null, null]);
    expect([page.reads.campaigns.state, page.reads.pledges.state]).toEqual(['ready', 'ready']);
  });

  it('shows the campaign it is asked for, and passes the plan to the campaigns hook', () => {
    const { result } = renderPage({ campaignId: 'c-new', planType: 'pro' });
    expect(result.current.campaign?.id).toBe('c-new');
    expect(useCampaigns).toHaveBeenCalledWith('np-1', 'pro');
  });

  it('gives each read its own state, so a failure is never an empty result', async () => {
    vi.mocked(useCampaigns).mockReturnValue(campaignsOf({ campaigns: [], loading: true }));
    vi.mocked(usePledges).mockReturnValue(pledgesOf({ pledges: [], error: 'Pledges are down' }));
    const gone = totalsResult(null, new Error('View is gone'));
    vi.mocked(campaignsApi.derivedTotals).mockResolvedValue(gone);
    const { result } = renderPage();
    await waitFor(() => expect(result.current.reads.giftTotals.state).toBe('failed'));

    expect(result.current.reads).toEqual({
      campaigns: { state: 'loading', error: null },
      pledges: { state: 'failed', error: 'Pledges are down' },
      giftTotals: { state: 'failed', error: 'View is gone' },
    });
    expect([result.current.giftTotals, result.current.campaign]).toEqual([{}, null]);
  });

  it('says campaigns could not load, and retries campaigns and gift totals together', async () => {
    vi.mocked(useCampaigns).mockReturnValue(campaignsOf({ error: 'Network down' }));
    const { result } = renderPage();
    expect(result.current.reads.campaigns).toEqual({ state: 'failed', error: 'Network down' });
    await waitFor(() => expect(result.current.reads.giftTotals.state).toBe('ready'));
    result.current.retry();
    expect(refetch).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(campaignsApi.derivedTotals).toHaveBeenCalledTimes(2));
  });

  it('hands cards a value built elsewhere, a fixture or a preview', () => {
    const value = campaignsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <CampaignsPageDataValue value={value}>{children}</CampaignsPageDataValue>
    );
    expect(renderHook(() => useCampaignsPageData(), { wrapper }).result.current).toBe(value);
  });
});
