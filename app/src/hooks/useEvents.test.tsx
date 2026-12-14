import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { useAllEvents } from './useEvents';
import { eventsApi } from '@api';
import { DASHBOARD_ENTITY_CREATED_EVENT } from '@api/domains/entityCreation';

vi.mock('@api', () => ({
  eventsApi: {
    listGlobal: vi.fn(),
  },
}));

const createWrapper = () => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

describe('useAllEvents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    eventsApi.listGlobal.mockResolvedValue({ data: [], error: null });
  });

  it('returns empty state when no data exists', async () => {
    const { result } = renderHook(() => useAllEvents(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.loading).toBe(false);
    expect(result.current.events).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('maps event data with fallback coordinates and logo correctly', async () => {
    const mockData = [
      {
        id: '1',
        title: 'Community Picnic',
        category: 'Community',
        image_url: 'pic.jpg',
        latitude: 34,
        longitude: -118,
      },
      {
        id: '2',
        title: 'Gala',
        nonprofits: {
          location: { lat: 40, lng: -73 },
          logo_url: 'logo.jpg',
          category: 'Fundraiser',
        },
      },
    ];

    eventsApi.listGlobal.mockResolvedValue({ data: mockData, error: null });

    const { result } = renderHook(() => useAllEvents(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    const events = result.current.events;
    expect(events.length).toBe(2);

    // Item 1: uses direct coordinates
    expect(events[0].name).toBe('Community Picnic');
    expect(events[0].latitude).toBe(34);
    expect(events[0].longitude).toBe(-118);
    expect(events[0].logo_url).toBe('pic.jpg');
    expect(events[0].category).toBe('Community');
    expect(events[0].is_event).toBe(true);

    // Item 2: uses fallback from nonprofits object
    expect(events[1].name).toBe('Gala');
    expect(events[1].latitude).toBe(40);
    expect(events[1].longitude).toBe(-73);
    expect(events[1].logo_url).toBe('logo.jpg');
    expect(events[1].category).toBe('Fundraiser');
    expect(events[1].is_event).toBe(true);
  });

  it('handles api error correctly', async () => {
    eventsApi.listGlobal.mockResolvedValue({ data: null, error: { message: 'Network error' } });

    const { result } = renderHook(() => useAllEvents(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.events).toEqual([]);
    expect(result.current.error).toBe('Network error');
  });

  it('refetches when a dashboard event is created', async () => {
    eventsApi.listGlobal.mockResolvedValueOnce({ data: [], error: null }).mockResolvedValueOnce({
      data: [{ id: 'e2', title: 'Fresh Event', latitude: 34, longitude: -118 }],
      error: null,
    });

    const { result } = renderHook(() => useAllEvents(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(eventsApi.listGlobal).toHaveBeenCalledTimes(1);

    window.dispatchEvent(
      new CustomEvent(DASHBOARD_ENTITY_CREATED_EVENT, {
        detail: { entityType: 'event', nonprofitId: 'np-1', recordId: 'e2' },
      }),
    );

    await waitFor(() => expect(eventsApi.listGlobal).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    expect(result.current.events[0].name).toBe('Fresh Event');
  });
});
