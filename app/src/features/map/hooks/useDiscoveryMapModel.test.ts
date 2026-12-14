import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DiscoveryNonprofit } from '../types';
import type { DiscoveryPersonaLens } from '../utils/discoveryPersonaLens';
import { getDefaultDiscoveryFilters, useDiscoveryMapModel } from './useDiscoveryMapModel';

vi.mock('../utils/geocoding', () => ({
  geocodePlace: vi.fn(async (query: string) =>
    query.toLowerCase().includes('los angeles')
      ? { center: [-118.24, 34.05], zoom: 10.75, placeName: 'Los Angeles' }
      : null,
  ),
}));

describe('useDiscoveryMapModel', () => {
  it('hides event pins when showEvents is false', () => {
    const rows: DiscoveryNonprofit[] = [
      {
        id: 'hq-1',
        name: 'Alpha',
        latitude: 40,
        longitude: -100,
        mapItemType: 'nonprofit_hq',
      },
      {
        id: 'evt-1',
        name: 'Beta Gala',
        latitude: 41,
        longitude: -101,
        mapItemType: 'event',
      },
    ];

    const { result } = renderHook(() => useDiscoveryMapModel(rows));

    act(() => {
      result.current.updateFilter('showEvents', false);
    });

    expect(result.current.filteredNonprofits.map((r) => r.id)).toEqual(['hq-1']);
  });

  it('filters by cause and organization type', () => {
    const rows: DiscoveryNonprofit[] = [
      np({
        id: 'edu-1',
        name: 'Learning Lab',
        category: 'Education',
        latitude: 33.7,
        longitude: -117.9,
      }),
      np({
        id: 'animal-1',
        name: 'Rescue Ranch',
        category: 'Animal Welfare',
        latitude: 33.8,
        longitude: -117.8,
      }),
      np({
        id: 'uni-1',
        name: 'Coast University',
        ntee_code: 'B43',
        category: 'Education',
        latitude: 33.9,
        longitude: -117.7,
      }),
    ];

    const { result } = renderHook(() => useDiscoveryMapModel(rows));

    act(() => {
      result.current.updateFilter('category', 'Animal Welfare');
    });
    expect(result.current.filteredNonprofits.map((r) => r.id)).toEqual(['animal-1']);

    act(() => {
      result.current.updateFilter('category', 'all');
      result.current.updateFilter('type', 'University');
    });
    expect(result.current.filteredNonprofits.map((r) => r.id)).toEqual(['uni-1']);
  });

  it('flyToCoords sets a camera target with a changing key', () => {
    const { result } = renderHook(() => useDiscoveryMapModel([]));
    expect(result.current.flyTo).toBeNull();

    act(() => result.current.flyToCoords([-118.24, 34.05], 10));
    const first = result.current.flyTo;
    expect(first?.center).toEqual([-118.24, 34.05]);
    expect(first?.zoom).toBe(10);

    act(() => result.current.flyToCoords([-100, 40], 5));
    expect(result.current.flyTo?.key).not.toBe(first?.key);
  });

  it('flyToPlace geocodes then flies, returning the result', async () => {
    const { result } = renderHook(() => useDiscoveryMapModel([]));
    let resolved: unknown;
    await act(async () => {
      resolved = await result.current.flyToPlace('Los Angeles');
    });
    expect(resolved).toMatchObject({ placeName: 'Los Angeles' });
    expect(result.current.flyTo?.center).toEqual([-118.24, 34.05]);
    expect(result.current.flyTo?.zoom).toBe(10.75);
  });

  it('flyToPlace returns null and does not move when geocoding misses', async () => {
    const { result } = renderHook(() => useDiscoveryMapModel([]));
    let resolved: unknown = 'sentinel';
    await act(async () => {
      resolved = await result.current.flyToPlace('Atlantis');
    });
    expect(resolved).toBeNull();
    expect(result.current.flyTo).toBeNull();
  });
});

describe('useDiscoveryMapModel persona lens', () => {
  /** Today's shared defaults, pinned literally so donor zero-change is explicit. */
  const SHARED_DEFAULTS = {
    query: '',
    category: 'all',
    type: 'all',
    orgSize: 'all',
    partnerOnly: false,
    videoOnly: false,
    verifiedOnly: false,
    showNonprofitHq: true,
    showEvents: false,
    showCampaigns: true,
  };

  /** Mixed feed: verified/unverified, logo/no-logo, priority/non-priority. */
  const mixedRows = (): DiscoveryNonprofit[] => [
    np({
      id: 'v-logo-priority',
      name: 'Vega Trust',
      latitude: 40,
      longitude: -100,
      is_verified: true,
      logo_url: 'https://cdn.example/v.png',
      is_priority: true,
    }),
    np({
      id: 'u-logo',
      name: 'Umbra Works',
      latitude: 41,
      longitude: -101,
      logo_url: 'https://cdn.example/u.png',
    }),
    np({ id: 'v-plain', name: 'Verde Fund', latitude: 42, longitude: -102, is_verified: true }),
    np({ id: 'u-plain-z', name: 'Zinnia Aid', latitude: 43, longitude: -103 }),
    np({
      id: 'v-founding',
      name: 'Vanguard House',
      latitude: 44,
      longitude: -104,
      is_verified: true,
      quality_tier: 'founding_partner',
    }),
    np({ id: 'u-plain-a', name: 'Arbor Relief', latitude: 45, longitude: -105 }),
  ];

  it('getDefaultDiscoveryFilters differs from the shared defaults in verifiedOnly and nothing else', () => {
    expect(getDefaultDiscoveryFilters(null)).toEqual(SHARED_DEFAULTS);
    expect(getDefaultDiscoveryFilters(undefined)).toEqual(SHARED_DEFAULTS);
    expect(getDefaultDiscoveryFilters('funder')).toEqual({
      ...SHARED_DEFAULTS,
      verifiedOnly: true,
    });
  });

  it('funder lens at mount defaults verifiedOnly ON', () => {
    const { result } = renderHook(() =>
      useDiscoveryMapModel(mixedRows(), { personaLens: 'funder' }),
    );
    expect(result.current.filters.verifiedOnly).toBe(true);
    expect(result.current.filteredNonprofits.every((row) => row.is_verified)).toBe(true);
  });

  it("donor zero-change: absent lens keeps today's defaults", () => {
    const { result } = renderHook(() => useDiscoveryMapModel(mixedRows()));
    expect(result.current.filters).toEqual(SHARED_DEFAULTS);
  });

  it('applies the funder default exactly once when the lens resolves after mount', () => {
    const { result, rerender } = renderHook(
      ({ lens }: { lens: DiscoveryPersonaLens | null }) =>
        useDiscoveryMapModel(mixedRows(), { personaLens: lens }),
      { initialProps: { lens: null as DiscoveryPersonaLens | null } },
    );
    expect(result.current.filters.verifiedOnly).toBe(false);

    rerender({ lens: 'funder' });
    expect(result.current.filters.verifiedOnly).toBe(true);

    // The funder may turn it back off; later rerenders never re-apply the default.
    act(() => {
      result.current.updateFilter('verifiedOnly', false);
    });
    rerender({ lens: 'funder' });
    expect(result.current.filters.verifiedOnly).toBe(false);
  });

  it('suppresses the late default when the user toggled verifiedOnly first', () => {
    const { result, rerender } = renderHook(
      ({ lens }: { lens: DiscoveryPersonaLens | null }) =>
        useDiscoveryMapModel(mixedRows(), { personaLens: lens }),
      { initialProps: { lens: null as DiscoveryPersonaLens | null } },
    );
    act(() => {
      result.current.updateFilter('verifiedOnly', false);
    });
    rerender({ lens: 'funder' });
    expect(result.current.filters.verifiedOnly).toBe(false);
  });

  it('toggle-off under the funder lens surfaces unverified orgs (a default, not a restriction)', () => {
    const { result } = renderHook(() =>
      useDiscoveryMapModel(mixedRows(), { personaLens: 'funder' }),
    );
    act(() => {
      result.current.updateFilter('verifiedOnly', false);
    });
    const ids = result.current.filteredNonprofits.map((row) => row.id);
    expect(ids).toContain('u-logo');
    expect(ids).toContain('u-plain-z');
  });

  it('resetFilters restores lens-aware defaults and returns mode to Discover', () => {
    const funder = renderHook(() => useDiscoveryMapModel(mixedRows(), { personaLens: 'funder' }));
    act(() => {
      funder.result.current.updateFilter('verifiedOnly', false);
      funder.result.current.setDiscoveryMode('events');
    });
    act(() => {
      funder.result.current.resetFilters();
    });
    expect(funder.result.current.filters).toEqual({ ...SHARED_DEFAULTS, verifiedOnly: true });
    expect(funder.result.current.discoveryMode).toBe('discover');

    const donor = renderHook(() => useDiscoveryMapModel(mixedRows()));
    act(() => {
      donor.result.current.updateFilter('verifiedOnly', true);
      donor.result.current.setDiscoveryMode('events');
    });
    act(() => {
      donor.result.current.resetFilters();
    });
    expect(donor.result.current.filters).toEqual(SHARED_DEFAULTS);
    expect(donor.result.current.discoveryMode).toBe('discover');
  });

  it('marker ordering and priority inputs are persona-independent (score integrity)', () => {
    // Two models over one mixed feed, identical filter state set explicitly on
    // both. The lens may only move the verifiedOnly DEFAULT; it must never
    // reach compareDiscoveryMarkerPriority, getDiscoveryPartnerScore, or any
    // sort input, so the ordered id arrays must be deep-equal in BOTH states.
    const rows = mixedRows();
    const donor = renderHook(() => useDiscoveryMapModel(rows, { personaLens: null }));
    const funder = renderHook(() => useDiscoveryMapModel(rows, { personaLens: 'funder' }));

    act(() => {
      donor.result.current.updateFilter('verifiedOnly', true);
      funder.result.current.updateFilter('verifiedOnly', true);
    });
    const verifiedOnlyDonorIds = donor.result.current.filteredNonprofits.map((row) => row.id);
    const verifiedOnlyFunderIds = funder.result.current.filteredNonprofits.map((row) => row.id);
    expect(verifiedOnlyFunderIds).toEqual(verifiedOnlyDonorIds);
    expect(verifiedOnlyDonorIds.length).toBeGreaterThan(0);

    act(() => {
      donor.result.current.updateFilter('verifiedOnly', false);
      funder.result.current.updateFilter('verifiedOnly', false);
    });
    const fullDonorIds = donor.result.current.filteredNonprofits.map((row) => row.id);
    const fullFunderIds = funder.result.current.filteredNonprofits.map((row) => row.id);
    expect(fullFunderIds).toEqual(fullDonorIds);
    expect(fullDonorIds).toHaveLength(rows.length);
  });
});

function np(partial: Partial<DiscoveryNonprofit> & { id: string }): DiscoveryNonprofit {
  return partial as DiscoveryNonprofit;
}

describe('query-driven flyover (typed path)', () => {
  it('flies to a settled typed place query, once, and re-arms after clearing', async () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useDiscoveryMapModel([]));
      expect(result.current.flyTo).toBeNull();

      // Typed path: plain filter update, no applyPrompt involved.
      act(() => result.current.updateFilter('query', 'food banks in Los Angeles'));
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      const first = result.current.flyTo;
      expect(first?.center).toEqual([-118.24, 34.05]);

      // Typing more of the cause half keeps the same place: no second flight.
      act(() => result.current.updateFilter('query', 'food banks in Los Angeles helping teens'));
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(result.current.flyTo?.key).toBe(first?.key);

      // Clearing re-arms: retyping the same place flies again.
      act(() => result.current.updateFilter('query', ''));
      act(() => result.current.updateFilter('query', 'shelters in Los Angeles'));
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(result.current.flyTo?.key).not.toBe(first?.key);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never flies while the donor is still typing or for place-less queries', async () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useDiscoveryMapModel([]));

      act(() => result.current.updateFilter('query', 'food banks in Los Angeles'));
      await act(async () => {
        vi.advanceTimersByTime(400); // under the settle window
      });
      expect(result.current.flyTo).toBeNull();

      act(() => result.current.updateFilter('query', 'assistance with domestic abuse'));
      await act(async () => {
        vi.advanceTimersByTime(1600);
      });
      expect(result.current.flyTo).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('applyPrompt (bus path) gets the same flight through the shared owner', async () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useDiscoveryMapModel([]));
      act(() => result.current.applyPrompt('volunteering in Los Angeles'));
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(result.current.flyTo?.center).toEqual([-118.24, 34.05]);
    } finally {
      vi.useRealTimers();
    }
  });
});
