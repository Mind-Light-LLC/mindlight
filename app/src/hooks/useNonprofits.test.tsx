import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// ── Mock dependencies ──────────────────────────────────────────────────────
vi.mock('../api', () => ({
  fetchNonprofitMapPage: vi.fn(() => Promise.resolve([])),
  fetchTotalNonprofitCount: vi.fn(() => Promise.resolve(0)),
  listCuratedHomepageNonprofits: vi.fn(() => Promise.resolve([])),
  NONPROFIT_MAP_PAGE_SIZE: 500,
  getNonprofitById: vi.fn(),
  hasCachedNonprofits: vi.fn(() => false),
  getCachedNonprofits: vi.fn(() => []),
}));

vi.mock('../data/dev_test_nonprofit', () => ({
  isDevelopment: false,
  PUBLIC_TEST_NONPROFIT_ID: 'test-np-id',
}));

vi.mock('../lib/connectionResilience', () => ({
  useConnectionStatus: vi.fn(() => 'online'),
  ConnectionStatus: { ONLINE: 'online', OFFLINE: 'offline' },
}));

vi.mock('../lib/realtime', () => ({
  closeRealtimeChannel: vi.fn(),
  isRealtimeAvailable: vi.fn(() => true),
  openRealtimeChannel: vi.fn(() => null),
}));

vi.mock('../utils/formatters', () => ({
  formatEIN: vi.fn((ein) => ein || ''),
}));

import {
  fetchNonprofitMapPage,
  fetchTotalNonprofitCount,
  getNonprofitById,
  hasCachedNonprofits,
  getCachedNonprofits,
} from '@api';
import { openRealtimeChannel } from '@lib/realtime';
import {
  useNonprofit,
  useProgressiveNonprofits,
  useRefreshNonprofits,
  useCacheStatus,
  QUERY_KEYS,
} from './useNonprofits';

// ── Test Helpers ───────────────────────────────────────────────────────────
const createWrapper = () => {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

// ── Fixtures ───────────────────────────────────────────────────────────────
const RAW_NONPROFIT = {
  id: 'np-1',
  name: 'Test Org',
  category: 'Education',
  description: 'A test nonprofit',
  latitude: 34.0522,
  longitude: -118.2437,
  status: 'active',
  logo_url: 'https://testorg.com/logo.png',
  website_url: 'https://testorg.com',
  donation_url: null,
  video_url: null,
  instagram_url: null,
  twitter_url: null,
  linkedin_url: null,
  social_accounts: {},
  ein: '123456789',
  address: '123 Main St',
  location: '123 Main St',
  owner_id: 'user-1',
  is_verified: true,
  is_pending_claim: false,
  pending_owner_id: null,
  plan_type: 'free',
  subscription_status: 'inactive',
  founded_year: 2020,
  review: null,
  issue: 'Education gap',
  solution: 'Tutoring',
  contact_email: 'test@testorg.com',
  contact_phone: '555-0123',
  email: 'test@testorg.com',
  phone: '555-0123',
  gallery_images: [],
  mission_images: [],
  hero_image_url: null,
  is_priority: false,
  random_weight: null,
  impact_item_name: 'Book',
  impact_item_cost: 10,
  quality_tier: 'gold',
  quality_score: 80,
  trust_score: 90,
  discovery_tags: ['education'],
  ai_impact_summary: null,
  executive_director_name: 'Jane Doe',
  executive_director_image_url: null,
  executive_director_quote: null,
  executive_director_email: null,
  revenue: 100000,
  expenses: 80000,
  assets: 50000,
  liabilities: 10000,
  county: 'Los Angeles',
  subsection: '501(c)(3)',
  stripe_account_id: null,
  charges_enabled: false,
};

// ── QUERY_KEYS tests ───────────────────────────────────────────────────────
describe('QUERY_KEYS', () => {
  it('returns correct nonprofits key', () => {
    expect(QUERY_KEYS.nonprofits).toEqual(['nonprofits']);
  });

  it('returns correct nonprofit detail key', () => {
    expect(QUERY_KEYS.nonprofit('np-1')).toEqual(['nonprofit', 'np-1']);
  });
});

// ── useProgressiveNonprofits tests ─────────────────────────────────────────
// AppContent route-gates this hook via `shell.needsNonprofitDirectory`: the
// directory sweep only runs where the giving map renders it. These tests pin
// the `enabled` contract that gating relies on.
describe('useProgressiveNonprofits', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hasCachedNonprofits.mockReturnValue(false);
    getCachedNonprofits.mockReturnValue([]);
  });

  it('fetches the directory when enabled (default)', async () => {
    fetchNonprofitMapPage.mockResolvedValue([RAW_NONPROFIT]);

    const { result } = renderHook(() => useProgressiveNonprofits(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isComplete).toBe(true));

    expect(fetchNonprofitMapPage).toHaveBeenCalled();
    expect(result.current.data.length).toBeGreaterThan(0);
  });

  it('disabled: no fetch fires, no realtime connects, data is a stable empty array', async () => {
    const { result, rerender } = renderHook(() => useProgressiveNonprofits({ enabled: false }), {
      wrapper: createWrapper(),
    });

    // Give any wrongly-scheduled fetch a chance to start before asserting.
    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(fetchNonprofitMapPage).not.toHaveBeenCalled();
    expect(fetchTotalNonprofitCount).not.toHaveBeenCalled();
    expect(openRealtimeChannel).not.toHaveBeenCalled();
    expect(result.current.data).toEqual([]);
    expect(result.current.isLoading).toBe(false);

    // Stable identity: a fresh [] per render would churn downstream memo
    // consumers of the directory data.
    const firstIdentity = result.current.data;
    rerender();
    expect(result.current.data).toBe(firstIdentity);
  });

  it('fires the fetch when enabled flips true after mount (navigation to /map)', async () => {
    fetchNonprofitMapPage.mockResolvedValue([RAW_NONPROFIT]);

    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useProgressiveNonprofits({ enabled }),
      { wrapper: createWrapper(), initialProps: { enabled: false } },
    );

    expect(fetchNonprofitMapPage).not.toHaveBeenCalled();

    rerender({ enabled: true });

    await waitFor(() => expect(fetchNonprofitMapPage).toHaveBeenCalled());
    await waitFor(() => expect(result.current.data.length).toBeGreaterThan(0));
  });

  it('keeps realtime attached when disabled but enableLiveRealtime is true (usePublicMapFeed back-compat)', async () => {
    renderHook(() => useProgressiveNonprofits({ enabled: false, enableLiveRealtime: true }), {
      wrapper: createWrapper(),
    });

    await waitFor(() =>
      expect(openRealtimeChannel).toHaveBeenCalledWith('nonprofits-realtime-map'),
    );
    expect(fetchNonprofitMapPage).not.toHaveBeenCalled();
  });
});

// ── useNonprofit tests ─────────────────────────────────────────────────────
describe('useNonprofit', () => {
  beforeEach(() => vi.clearAllMocks());

  it('fetches a single nonprofit by ID', async () => {
    getNonprofitById.mockResolvedValue(RAW_NONPROFIT);

    const { result } = renderHook(() => useNonprofit('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(getNonprofitById).toHaveBeenCalledWith('np-1');
    expect(result.current.data).toBeDefined();
    expect(result.current.data.id).toBe('np-1');
    expect(result.current.data.name).toBe('Test Org');
  });

  it('does not fetch when id is falsy', () => {
    const { result } = renderHook(() => useNonprofit(null), {
      wrapper: createWrapper(),
    });

    expect(getNonprofitById).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false); // disabled query
  });

  it('transforms nonprofit data correctly', async () => {
    getNonprofitById.mockResolvedValue(RAW_NONPROFIT);

    const { result } = renderHook(() => useNonprofit('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const np = result.current.data;
    expect(np.coordinates).toEqual([34.0522, -118.2437]);
    expect(np.is_claimed).toBe(true);
    expect(np.isVerified).toBe(true);
    expect(np.logoUrl).toBe('https://testorg.com/logo.png');
    expect(np.executiveDirector.name).toBe('Jane Doe');
  });

  it('filters blocked logo patterns', async () => {
    getNonprofitById.mockResolvedValue({
      ...RAW_NONPROFIT,
      logo_url: 'https://facebook.com/logo.png',
    });

    const { result } = renderHook(() => useNonprofit('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.data.logoUrl).toBeNull();
  });
});

// ── useRefreshNonprofits tests ─────────────────────────────────────────────
describe('useRefreshNonprofits', () => {
  it('returns an invalidate function', () => {
    const { result } = renderHook(() => useRefreshNonprofits(), {
      wrapper: createWrapper(),
    });

    expect(typeof result.current).toBe('function');
  });
});

// ── useCacheStatus tests ───────────────────────────────────────────────────
describe('useCacheStatus', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns cache status and getter', () => {
    hasCachedNonprofits.mockReturnValue(true);

    const { result } = renderHook(() => useCacheStatus());

    expect(result.current.hasCachedData).toBe(true);
    expect(typeof result.current.getCachedData).toBe('function');
  });

  it('returns false when no cache', () => {
    hasCachedNonprofits.mockReturnValue(false);

    const { result } = renderHook(() => useCacheStatus());

    expect(result.current.hasCachedData).toBe(false);
  });
});
