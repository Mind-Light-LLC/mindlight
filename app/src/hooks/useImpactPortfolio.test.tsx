import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

// ── Mock dependencies ──────────────────────────────────────────────────────
vi.mock('../api', () => ({
  impactApi: {
    getImpactScore: vi.fn(),
    getDonorDonations: vi.fn(),
    getDonorPipeline: vi.fn(),
    getDonorBadges: vi.fn(),
    getSavedNonprofits: vi.fn(),
    getDonorEvents: vi.fn(),
    getDonorTickets: vi.fn(),
    getDonorShares: vi.fn(),
  },
}));

import { impactApi } from '@api';
import { useImpactPortfolio } from './useImpactPortfolio';

// ── Fixtures ───────────────────────────────────────────────────────────────
const mockAllSuccess = () => {
  impactApi.getImpactScore.mockResolvedValue({ data: { score: 750, is_monthly_giver: true } });
  impactApi.getDonorDonations.mockResolvedValue({
    data: [
      {
        id: 'd1',
        amount: '100.00',
        nonprofit_id: 'np-1',
        created_at: '2026-02-01',
        nonprofits: { name: 'Org A' },
      },
      {
        id: 'd2',
        amount: '50.50',
        nonprofit_id: 'np-2',
        created_at: '2026-01-15',
        nonprofits: { name: 'Org B' },
      },
    ],
  });
  impactApi.getDonorPipeline.mockResolvedValue({
    data: [
      { id: 'p1', status: 'in_progress' },
      { id: 'p2', status: 'delivered' },
    ],
  });
  impactApi.getDonorBadges.mockResolvedValue({
    data: [
      {
        id: 'b1',
        badge_label: 'First Donation',
        description: 'Made first donation',
        earned_at: '2026-01-10',
      },
    ],
  });
  impactApi.getSavedNonprofits.mockResolvedValue({
    data: [{ id: 'sn-1', nonprofit_id: 'np-1' }],
  });
  impactApi.getDonorEvents.mockResolvedValue({
    data: [
      { id: 'ev1', created_at: '2026-02-10', nonprofit_events: { title: 'Gala', venue: 'Hall' } },
    ],
  });
  impactApi.getDonorTickets.mockResolvedValue({
    data: [{ id: 'tk1' }],
  });
  impactApi.getDonorShares.mockResolvedValue({
    data: [{ id: 'sh1', share_type: 'nonprofit', platform: 'twitter', shared_at: '2026-02-05' }],
  });
};

const mockAllEmpty = () => {
  impactApi.getImpactScore.mockResolvedValue({ data: null });
  impactApi.getDonorDonations.mockResolvedValue({ data: [] });
  impactApi.getDonorPipeline.mockResolvedValue({ data: [] });
  impactApi.getDonorBadges.mockResolvedValue({ data: [] });
  impactApi.getSavedNonprofits.mockResolvedValue({ data: [] });
  impactApi.getDonorEvents.mockResolvedValue({ data: [] });
  impactApi.getDonorTickets.mockResolvedValue({ data: [] });
  impactApi.getDonorShares.mockResolvedValue({ data: [] });
};

// ── Tests ──────────────────────────────────────────────────────────────────
describe('useImpactPortfolio', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns loading state initially', () => {
    // Never resolve
    impactApi.getImpactScore.mockReturnValue(new Promise(() => {}));
    impactApi.getDonorDonations.mockReturnValue(new Promise(() => {}));
    impactApi.getDonorPipeline.mockReturnValue(new Promise(() => {}));
    impactApi.getDonorBadges.mockReturnValue(new Promise(() => {}));
    impactApi.getSavedNonprofits.mockReturnValue(new Promise(() => {}));
    impactApi.getDonorEvents.mockReturnValue(new Promise(() => {}));
    impactApi.getDonorTickets.mockReturnValue(new Promise(() => {}));
    impactApi.getDonorShares.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useImpactPortfolio('profile-1'));

    expect(result.current.loading).toBe(true);
    expect(result.current.hasData).toBe(false);
  });

  it('fetches and returns all portfolio data on success', async () => {
    mockAllSuccess();

    const { result } = renderHook(() => useImpactPortfolio('profile-1'));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.hasData).toBe(true);
    expect(result.current.donations).toHaveLength(2);
    expect(result.current.pipeline).toHaveLength(2);
    expect(result.current.badges).toHaveLength(1);
    expect(result.current.savedOrgs).toHaveLength(1);
    expect(result.current.events).toHaveLength(1);
    expect(result.current.tickets).toHaveLength(1);
    expect(result.current.shares).toHaveLength(1);
    expect(result.current.impactScore).toEqual({ score: 750, is_monthly_giver: true });
    expect(result.current.error).toBeNull();
  });

  it('calls all impact API methods with profileId', async () => {
    mockAllEmpty();

    const { result } = renderHook(() => useImpactPortfolio('profile-42'));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(impactApi.getImpactScore).toHaveBeenCalledWith('profile-42');
    expect(impactApi.getDonorDonations).toHaveBeenCalledWith('profile-42');
    expect(impactApi.getDonorPipeline).toHaveBeenCalledWith('profile-42');
    expect(impactApi.getDonorBadges).toHaveBeenCalledWith('profile-42');
    expect(impactApi.getSavedNonprofits).toHaveBeenCalledWith('profile-42');
    expect(impactApi.getDonorEvents).toHaveBeenCalledWith('profile-42');
    expect(impactApi.getDonorTickets).toHaveBeenCalledWith('profile-42');
    expect(impactApi.getDonorShares).toHaveBeenCalledWith('profile-42');
  });

  it('does not fetch when profileId is falsy', async () => {
    const { result } = renderHook(() => useImpactPortfolio(null));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(impactApi.getImpactScore).not.toHaveBeenCalled();
  });

  it('handles empty data gracefully', async () => {
    mockAllEmpty();

    const { result } = renderHook(() => useImpactPortfolio('profile-1'));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.hasData).toBe(false);
    expect(result.current.isEmpty).toBe(true);
    expect(result.current.donations).toEqual([]);
    expect(result.current.badges).toEqual([]);
    expect(result.current.timeline).toEqual([]);
  });

  it('computes stats correctly', async () => {
    mockAllSuccess();

    const { result } = renderHook(() => useImpactPortfolio('profile-1'));

    await waitFor(() => expect(result.current.loading).toBe(false));

    const { stats } = result.current;
    expect(stats.totalDonated).toBe(150.5);
    expect(stats.donationCount).toBe(2);
    expect(stats.uniqueOrgs).toBe(2);
    expect(stats.totalEvents).toBe(2); // 1 event + 1 ticket
    expect(stats.badgeCount).toBe(1);
    expect(stats.shareCount).toBe(1);
    expect(stats.savedOrgCount).toBe(1);
    expect(stats.activePipelines).toBe(1);
    expect(stats.completedPipelines).toBe(1);
    expect(stats.score).toBe(750);
    expect(stats.isMonthlyGiver).toBe(true);
  });

  it('builds a chronological timeline', async () => {
    mockAllSuccess();

    const { result } = renderHook(() => useImpactPortfolio('profile-1'));

    await waitFor(() => expect(result.current.loading).toBe(false));

    const { timeline } = result.current;
    // 2 donations + 1 event + 1 badge + 1 share = 5 items
    expect(timeline).toHaveLength(5);

    // Should be sorted descending by date
    for (let i = 0; i < timeline.length - 1; i++) {
      expect(new Date(timeline[i].date).getTime()).toBeGreaterThanOrEqual(
        new Date(timeline[i + 1].date).getTime(),
      );
    }

    // Verify types present
    const types = timeline.map((t) => t.type);
    expect(types).toContain('donation');
    expect(types).toContain('event');
    expect(types).toContain('badge');
    expect(types).toContain('share');
  });

  it('handles partial API failures via Promise.allSettled', async () => {
    // Some succeed, some reject
    impactApi.getImpactScore.mockRejectedValue(new Error('Score API down'));
    impactApi.getDonorDonations.mockResolvedValue({
      data: [
        {
          id: 'd1',
          amount: '100',
          nonprofit_id: 'np-1',
          created_at: '2026-01-01',
          nonprofits: { name: 'Org A' },
        },
      ],
    });
    impactApi.getDonorPipeline.mockRejectedValue(new Error('Pipeline error'));
    impactApi.getDonorBadges.mockResolvedValue({ data: [] });
    impactApi.getSavedNonprofits.mockResolvedValue({ data: [] });
    impactApi.getDonorEvents.mockResolvedValue({ data: [] });
    impactApi.getDonorTickets.mockResolvedValue({ data: [] });
    impactApi.getDonorShares.mockResolvedValue({ data: [] });

    const { result } = renderHook(() => useImpactPortfolio('profile-1'));

    await waitFor(() => expect(result.current.loading).toBe(false));

    // Donations should still work even though score + pipeline failed
    expect(result.current.donations).toHaveLength(1);
    expect(result.current.hasData).toBe(true);
    expect(result.current.impactScore).toBeNull(); // failed
    expect(result.current.pipeline).toEqual([]); // failed
  });

  it('exposes a refetch function', async () => {
    mockAllEmpty();

    const { result } = renderHook(() => useImpactPortfolio('profile-1'));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(typeof result.current.refetch).toBe('function');

    // Call refetch
    mockAllSuccess();
    await act(async () => {
      await result.current.refetch();
    });

    // After refetch with success data
    expect(result.current.donations).toHaveLength(2);
  });
});
