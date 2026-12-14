import { describe, expect, it } from 'vitest';
import {
  parseCrisisEvent,
  parseCrisisResponders,
  resolveCrisisCamera,
  resolveGiveAction,
  type CrisisEvent,
  type CrisisResponder,
} from './crisisDiscovery';

const SOURCE = {
  title: 'Quake report',
  url: 'https://example.org/quake',
  publisher: 'example.org',
};

function eventPayload(overrides: Record<string, unknown> = {}) {
  return {
    event: {
      headline: 'M6.8 earthquake near Bucaramanga, Colombia',
      event_type: 'earthquake',
      place_label: 'Santander, Colombia',
      country_code: 'CO',
      occurred_on: '2026-08-11',
      bbox: { min_lat: 6.5, max_lat: 7.6, min_lng: -73.6, max_lng: -72.6 },
      center_lat: 7.1,
      center_lng: -73.1,
      sources: [SOURCE],
      ...overrides,
    },
  };
}

describe('parseCrisisEvent', () => {
  it('parses a resolved event', () => {
    const event = parseCrisisEvent(eventPayload());
    expect(event?.headline).toBe('M6.8 earthquake near Bucaramanga, Colombia');
    expect(event?.countryCode).toBe('CO');
    expect(event?.bbox).toEqual({ minLat: 6.5, maxLat: 7.6, minLng: -73.6, maxLng: -72.6 });
  });

  it('DROPS a headline with no source', () => {
    // The bubble states, on a donor-facing surface, that a disaster happened. An
    // unsourced claim is not rendered at all rather than rendered without attribution.
    expect(parseCrisisEvent(eventPayload({ sources: [] }))).toBeNull();
    expect(parseCrisisEvent(eventPayload({ sources: undefined }))).toBeNull();
  });

  it('drops sources that are not real http urls', () => {
    const event = parseCrisisEvent(
      eventPayload({
        sources: [{ title: 'x', url: 'javascript:alert(1)', publisher: 'x' }, SOURCE],
      }),
    );
    expect(event?.sources).toHaveLength(1);
    expect(event?.sources[0].url).toBe(SOURCE.url);
  });

  it('returns null for a no-event answer', () => {
    expect(parseCrisisEvent({ event: null, responders: [] })).toBeNull();
    expect(parseCrisisEvent({})).toBeNull();
    expect(parseCrisisEvent(null)).toBeNull();
  });

  it('drops an inverted bbox rather than trusting it', () => {
    const event = parseCrisisEvent(
      eventPayload({ bbox: { min_lat: 7.6, max_lat: 6.5, min_lng: -73.6, max_lng: -72.6 } }),
    );
    expect(event?.bbox).toBeNull();
  });
});

describe('parseCrisisResponders', () => {
  it('parses responders and their match reason', () => {
    const responders = parseCrisisResponders({
      responders: [
        {
          id: 'a',
          name: 'Relief One',
          match_reason: 'response_site',
          response_site_label: 'Bucaramanga field site',
        },
        { id: 'b', name: 'Relief Two', match_reason: 'mission_match' },
      ],
    });
    expect(responders).toHaveLength(2);
    expect(responders[0].matchReason).toBe('response_site');
    expect(responders[0].responseSiteLabel).toBe('Bucaramanga field site');
    expect(responders[1].matchReason).toBe('mission_match');
  });

  it('defaults an unknown match reason to the weaker claim', () => {
    // If the server ever sends something unexpected, the honest fallback is the
    // weaker statement, never the stronger "working in the affected area".
    const [r] = parseCrisisResponders({
      responders: [{ id: 'a', name: 'X', match_reason: 'wat' }],
    });
    expect(r.matchReason).toBe('mission_match');
  });

  it('skips rows missing an id or a name', () => {
    expect(parseCrisisResponders({ responders: [{ id: '', name: 'X' }, { id: 'a' }] })).toEqual([]);
  });

  it('never carries a script URL into the donate or website link', () => {
    // Both columns are org-written, and anon can rewrite them through nonprofits_public
    // (MAP-1), so a stored javascript: page must read as no page at all.
    const [row] = parseCrisisResponders({
      responders: [
        {
          id: 'a',
          name: 'Relief One',
          donation_url: 'javascript:alert(document.cookie)',
          website_url: ' JavaScript:alert(1)',
        },
      ],
    });
    expect(row.donationUrl).toBeNull();
    expect(row.websiteUrl).toBeNull();
    expect(resolveGiveAction(row)).toBe('profile');
  });

  it('keeps a real donate page exactly as stored', () => {
    const [row] = parseCrisisResponders({
      responders: [{ id: 'a', name: 'Relief One', donation_url: 'https://example.org/give' }],
    });
    expect(row.donationUrl).toBe('https://example.org/give');
    expect(resolveGiveAction(row)).toBe('extern');
  });
});

describe('resolveCrisisCamera', () => {
  const base = parseCrisisEvent(eventPayload()) as CrisisEvent;

  it('flies to the resolved center', () => {
    const camera = resolveCrisisCamera(base);
    expect(camera?.center).toEqual([-73.1, 7.1]);
  });

  it('falls back to the bbox centroid when no center is given', () => {
    const event = parseCrisisEvent(eventPayload({ center_lat: null, center_lng: null }));
    const camera = resolveCrisisCamera(event);
    expect(camera?.center[0]).toBeCloseTo(-73.1, 5);
    expect(camera?.center[1]).toBeCloseTo(7.05, 5);
  });

  it('zooms tighter for a small event and wider for a large one', () => {
    const town = parseCrisisEvent(
      eventPayload({ bbox: { min_lat: 7.0, max_lat: 7.2, min_lng: -73.2, max_lng: -73.0 } }),
    );
    const region = parseCrisisEvent(
      eventPayload({ bbox: { min_lat: -5, max_lat: 12, min_lng: -79, max_lng: -66 } }),
    );
    const townZoom = resolveCrisisCamera(town)?.zoom ?? 0;
    const regionZoom = resolveCrisisCamera(region)?.zoom ?? 0;
    expect(townZoom).toBeGreaterThan(regionZoom);
  });

  it('does NOT fly when there are no usable coordinates', () => {
    // Flying somewhere arbitrary is worse than not flying. The bubble still reads fine.
    const event = parseCrisisEvent(
      eventPayload({ center_lat: null, center_lng: null, bbox: null }),
    );
    expect(resolveCrisisCamera(event)).toBeNull();
    expect(resolveCrisisCamera(null)).toBeNull();
  });
});

describe('resolveGiveAction', () => {
  const base: CrisisResponder = {
    id: 'a',
    name: 'Relief One',
    description: null,
    category: null,
    city: null,
    state: null,
    country: null,
    logoUrl: null,
    websiteUrl: null,
    donationUrl: null,
    acceptsLiveDonations: false,
    matchReason: 'mission_match',
    responseSiteLabel: null,
  };

  it('offers our rail only when the four-part gate passed', () => {
    expect(resolveGiveAction({ ...base, acceptsLiveDonations: true })).toBe('live');
  });

  it('offers the org own donate page when we hold one', () => {
    expect(resolveGiveAction({ ...base, donationUrl: 'https://example.org/give' })).toBe('extern');
  });

  it('offers only the profile when we can honestly offer nothing else', () => {
    // This is today's real state for every organization in the corpus, so it is the
    // path that must not quietly imply a gift is possible.
    expect(resolveGiveAction(base)).toBe('profile');
  });

  it('prefers our rail over an external link when both exist', () => {
    expect(
      resolveGiveAction({ ...base, acceptsLiveDonations: true, donationUrl: 'https://x.org/give' }),
    ).toBe('live');
  });
});
