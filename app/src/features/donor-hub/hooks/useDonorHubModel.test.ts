import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDonorHubModel } from './useDonorHubModel';

interface RecordedChain {
  calls: Array<{ method: string; args: unknown[] }>;
  select: (...args: unknown[]) => RecordedChain;
  eq: (...args: unknown[]) => RecordedChain;
  order: (...args: unknown[]) => RecordedChain;
}

const makeChain = (): RecordedChain => {
  const chain: RecordedChain = {
    calls: [],
    select: (...args: unknown[]) => {
      chain.calls.push({ method: 'select', args });
      return chain;
    },
    eq: (...args: unknown[]) => {
      chain.calls.push({ method: 'eq', args });
      return chain;
    },
    order: (...args: unknown[]) => {
      chain.calls.push({ method: 'order', args });
      return chain;
    },
  };
  return chain;
};

const h = vi.hoisted(() => ({
  user: { id: 'user-1' } as { id: string } | null,
  listDonorDonations: vi.fn(),
  queryVolunteerLogs: vi.fn(),
  queryRsvps: vi.fn(),
  merge: vi.fn(),
  savedRefetch: vi.fn(),
  savedRows: [] as unknown[],
  savedLoading: false,
}));

vi.mock('@api', () => ({
  financialsApi: {
    listDonorDonations: h.listDonorDonations,
    queryVolunteerLogs: h.queryVolunteerLogs,
  },
  eventsApi: { queryRsvps: h.queryRsvps },
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: h.user }),
}));

vi.mock('@hooks/useSavedNonprofits', () => ({
  useSavedNonprofits: () => ({
    savedRows: h.savedRows,
    isLoading: h.savedLoading,
    refetch: h.savedRefetch,
  }),
}));

vi.mock('@lib/auth/mergeLocalFavorites', () => ({
  mergeLocalFavoritesToProfile: h.merge,
}));

const FUTURE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const PAST = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

describe('useDonorHubModel', () => {
  let volunteerChain: RecordedChain;
  let rsvpChain: RecordedChain;

  beforeEach(() => {
    h.user = { id: 'user-1' };
    h.savedRows = [];
    h.savedLoading = false;
    h.listDonorDonations.mockReset().mockResolvedValue({ data: [], error: null });
    volunteerChain = makeChain();
    h.queryVolunteerLogs
      .mockReset()
      .mockImplementation(async (builder: (q: RecordedChain) => RecordedChain) => {
        builder(volunteerChain);
        return { data: [], error: null };
      });
    rsvpChain = makeChain();
    h.queryRsvps
      .mockReset()
      .mockImplementation(async (builder: (q: RecordedChain) => RecordedChain) => {
        builder(rsvpChain);
        return { data: [], error: null };
      });
    h.merge.mockReset().mockResolvedValue(undefined);
    h.savedRefetch.mockReset().mockResolvedValue(undefined);
  });

  it('fetches donations, volunteer logs, and rsvps scoped to the signed-in user only', async () => {
    renderHook(() => useDonorHubModel());

    await waitFor(() => expect(h.listDonorDonations).toHaveBeenCalledTimes(1));
    expect(h.listDonorDonations).toHaveBeenCalledWith('user-1');

    expect(volunteerChain.calls).toEqual(
      expect.arrayContaining([
        { method: 'select', args: ['*, nonprofits:nonprofits_public(name, logo_url)'] },
        { method: 'eq', args: ['profile_id', 'user-1'] },
        { method: 'order', args: ['created_at', { ascending: false }] },
      ]),
    );
    expect(rsvpChain.calls).toEqual(
      expect.arrayContaining([{ method: 'eq', args: ['profile_id', 'user-1'] }]),
    );
  });

  it('runs the favorites merge exactly once per mount, keyed to the signed-in user', async () => {
    const { rerender } = renderHook(() => useDonorHubModel());

    await waitFor(() => expect(h.merge).toHaveBeenCalledTimes(1));
    expect(h.merge).toHaveBeenCalledWith('user-1');

    rerender();
    rerender();
    expect(h.merge).toHaveBeenCalledTimes(1);
  });

  it('refetches the saved query when favoritesUpdated fires (same-session map toggles)', async () => {
    renderHook(() => useDonorHubModel());
    await waitFor(() => expect(h.listDonorDonations).toHaveBeenCalled());

    h.savedRefetch.mockClear();
    act(() => {
      window.dispatchEvent(new Event('favoritesUpdated'));
    });
    expect(h.savedRefetch).toHaveBeenCalledTimes(1);
  });

  it('computes completedTotal from completed rows only', async () => {
    h.listDonorDonations.mockResolvedValue({
      data: [
        { id: 'd-1', status: 'completed', amount: 25 },
        { id: 'd-2', status: 'pending', amount: 100 },
        { id: 'd-3', status: 'refunded', amount: 40 },
      ],
      error: null,
    });

    const { result } = renderHook(() => useDonorHubModel());

    await waitFor(() => expect(result.current.donations).toHaveLength(3));
    expect(result.current.completedTotal).toBe(25);
  });

  it('filters upcoming events to future dates with a resolvable event and parses hours defensively', async () => {
    h.queryRsvps.mockImplementation(async (builder: (q: RecordedChain) => RecordedChain) => {
      builder(rsvpChain);
      return {
        data: [
          {
            event_id: 'e-1',
            status: 'going',
            nonprofit_events: {
              id: 'e-1',
              title: 'Future',
              event_date: FUTURE,
              location: null,
              nonprofits: null,
            },
          },
          {
            event_id: 'e-2',
            status: 'going',
            nonprofit_events: {
              id: 'e-2',
              title: 'Past',
              event_date: PAST,
              location: null,
              nonprofits: null,
            },
          },
          { event_id: 'e-3', status: 'going', nonprofit_events: null },
        ],
        error: null,
      };
    });
    h.queryVolunteerLogs.mockImplementation(
      async (builder: (q: RecordedChain) => RecordedChain) => {
        builder(volunteerChain);
        return {
          data: [
            { id: 'v-1', hours: '2.5', nonprofits: null },
            { id: 'v-2', hours: 'not-a-number', nonprofits: null },
            { id: 'v-3', hours: 3, nonprofits: null },
          ],
          error: null,
        };
      },
    );

    const { result } = renderHook(() => useDonorHubModel());

    await waitFor(() => expect(result.current.upcomingEvents).toHaveLength(1));
    expect(result.current.upcomingEvents[0]?.event_id).toBe('e-1');
    await waitFor(() => expect(result.current.totalHours).toBe(5.5));
  });

  it('returns an inert empty model when signed out (no reads, no merge)', async () => {
    h.user = null;

    const { result } = renderHook(() => useDonorHubModel());

    expect(result.current.user).toBeNull();
    expect(result.current.donations).toEqual([]);
    expect(result.current.savedOrgs).toEqual([]);
    expect(result.current.completedTotal).toBe(0);
    expect(h.listDonorDonations).not.toHaveBeenCalled();
    expect(h.queryVolunteerLogs).not.toHaveBeenCalled();
    expect(h.queryRsvps).not.toHaveBeenCalled();
    expect(h.merge).not.toHaveBeenCalled();
  });
});
