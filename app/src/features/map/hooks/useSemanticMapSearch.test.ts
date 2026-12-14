import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DiscoveryNonprofit } from '../types';
import { useSemanticMapSearch } from './useSemanticMapSearch';
import { useDiscoveryMapModel } from './useDiscoveryMapModel';

const semanticSearch = vi.fn();

vi.mock('@api/domains/intelligence', () => ({
  intelligenceApi: {
    semanticSearch: (params: Record<string, unknown>) => semanticSearch(params),
  },
}));

vi.mock('../utils/geocoding', () => ({
  geocodePlace: vi.fn(async () => null),
}));

/** Two orgs whose names share nothing with the query; only a description does. */
const rows: DiscoveryNonprofit[] = [
  {
    id: 'pin-hunger',
    profileRouteNonprofitId: 'org-hunger',
    name: 'Harvest Table',
    description: 'We run a pantry and deliver groceries to families who cannot afford them.',
    latitude: 40.7,
    longitude: -74,
    mapItemType: 'nonprofit_hq',
  } as DiscoveryNonprofit,
  {
    id: 'pin-dogs',
    profileRouteNonprofitId: 'org-dogs',
    name: 'Paws Rescue',
    description: 'We foster and rehome abandoned dogs.',
    latitude: 40.8,
    longitude: -74.1,
    mapItemType: 'nonprofit_hq',
  } as DiscoveryNonprofit,
];

beforeEach(() => {
  vi.useFakeTimers();
  semanticSearch.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

/**
 * Runs the debounce timer AND the promise microtasks the response resolves on,
 * inside act() so React commits the resulting state before assertions. waitFor
 * cannot be used here: it polls on real time, which fake timers have frozen.
 */
async function flushDebounce() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
}

function setQuery(model: { updateFilter: (k: 'query', v: string) => void }, query: string) {
  act(() => {
    model.updateFilter('query', query);
  });
}

describe('useSemanticMapSearch', () => {
  it('does not call the network for a query too short to carry intent', async () => {
    renderHook(() => useSemanticMapSearch('fo'));
    await flushDebounce();
    expect(semanticSearch).not.toHaveBeenCalled();
  });

  it('debounces keystrokes into one call and sends the map action', async () => {
    semanticSearch.mockResolvedValue({ data: { matches: [] }, error: null });
    const { rerender } = renderHook(({ q }) => useSemanticMapSearch(q), {
      initialProps: { q: 'foo' },
    });
    act(() => rerender({ q: 'food' }));
    act(() => rerender({ q: 'food bank' }));
    await flushDebounce();
    expect(semanticSearch).toHaveBeenCalledTimes(1);
    expect(semanticSearch.mock.calls[0][0]).toMatchObject({
      action: 'map',
      query: 'food bank',
    });
  });

  it('scopes the call to the live viewport when a reader is registered', async () => {
    semanticSearch.mockResolvedValue({ data: { matches: [] }, error: null });
    const boundsRef = {
      current: () => ({ minLat: 40, maxLat: 41, minLng: -75, maxLng: -73 }),
    };
    renderHook(() => useSemanticMapSearch('food bank', { boundsRef }));
    await flushDebounce();
    expect(semanticSearch.mock.calls[0][0].bbox).toEqual({
      min_lat: 40,
      max_lat: 41,
      min_lng: -75,
      max_lng: -73,
    });
  });

  it('FALLBACK: an @api error resolves to failed rather than throwing', async () => {
    // @api never rejects, it resolves { data, error }. Awaiting without reading
    // `error` would report false success, so the hook destructures it.
    semanticSearch.mockResolvedValue({ data: null, error: new Error('boom') });
    const { result } = renderHook(() => useSemanticMapSearch('food bank'));
    await flushDebounce();
    expect(result.current.status).toBe('failed');
    expect(result.current.matches.size).toBe(0);
  });

  it('FALLBACK: a rejecting transport still lands on failed, not an unhandled rejection', async () => {
    semanticSearch.mockRejectedValue(new Error('network down'));
    const { result } = renderHook(() => useSemanticMapSearch('food bank'));
    await flushDebounce();
    expect(result.current.status).toBe('failed');
  });
});

describe('the model unions intent matches with substring matches', () => {
  it('surfaces an org whose DESCRIPTION matches though its name does not', async () => {
    semanticSearch.mockResolvedValue({
      data: { matches: [{ nonprofit_id: 'org-hunger', similarity: 0.74 }] },
      error: null,
    });

    const { result } = renderHook(() => useDiscoveryMapModel(rows));
    setQuery(result.current, 'feeding hungry families');
    await flushDebounce();

    // "Harvest Table" contains none of those words; only the vector match finds it.
    expect(result.current.filteredNonprofits.map((r) => r.id)).toEqual(['pin-hunger']);
  });

  it('keeps exact-name search working, which vectors are unreliable at', async () => {
    semanticSearch.mockResolvedValue({ data: { matches: [] }, error: null });

    const { result } = renderHook(() => useDiscoveryMapModel(rows));
    setQuery(result.current, 'Paws');
    await flushDebounce();

    expect(result.current.filteredNonprofits.map((r) => r.id)).toEqual(['pin-dogs']);
  });

  it('FALLBACK: search still filters by substring when the semantic call fails', async () => {
    semanticSearch.mockResolvedValue({
      data: null,
      error: new Error('Sovereign embedding service unavailable'),
    });

    const { result } = renderHook(() => useDiscoveryMapModel(rows));
    setQuery(result.current, 'dogs');
    await flushDebounce();

    // Search is degraded, never dead.
    expect(result.current.semanticStatus).toBe('failed');
    expect(result.current.filteredNonprofits.map((r) => r.id)).toEqual(['pin-dogs']);
  });

  it('exposes searchActive so the marker pipeline can lift its tier caps', () => {
    const { result } = renderHook(() => useDiscoveryMapModel(rows));
    expect(result.current.searchActive).toBe(false);
    setQuery(result.current, 'food bank');
    expect(result.current.searchActive).toBe(true);
  });
});
