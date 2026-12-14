import { beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetGeocodeCacheForTests, geocodeAddress, geocodePlace } from './geocoding';

const makeResponse = (body: unknown, ok = true): Response =>
  ({
    ok,
    json: async () => body,
  }) as Response;

const feature = (overrides: Record<string, unknown> = {}) => ({
  center: [-118.2437, 34.0522],
  place_name: 'Los Angeles, California, United States',
  place_type: ['place'],
  text: 'Los Angeles',
  ...overrides,
});

describe('geocodePlace', () => {
  beforeEach(() => {
    __resetGeocodeCacheForTests();
  });

  it('resolves a city to center, local-tier zoom, and place name', async () => {
    const fetchImpl = vi.fn(async () => makeResponse({ features: [feature()] }));

    const result = await geocodePlace('Los Angeles', { token: 'tok', fetchImpl });

    expect(result).toEqual({
      center: [-118.2437, 34.0522],
      zoom: 10.75,
      placeName: 'Los Angeles, California, United States',
      placeType: 'place',
      // A match that IS a city becomes its own city context.
      city: 'Los Angeles',
    });
    // Query is normalized (trimmed + lowercased) and URL-encoded.
    const calledUrl = fetchImpl.mock.calls[0]?.[0] as string;
    expect(calledUrl).toContain('mapbox.places/los%20angeles.json');
    expect(calledUrl).toContain('access_token=tok');
  });

  it('maps place types to density-tier zooms', async () => {
    const country = vi.fn(async () =>
      makeResponse({ features: [feature({ place_type: ['country'] })] }),
    );
    const region = vi.fn(async () =>
      makeResponse({ features: [feature({ place_type: ['region'] })] }),
    );

    expect((await geocodePlace('Japan', { token: 't', fetchImpl: country }))?.zoom).toBe(3.6);
    expect((await geocodePlace('Texas', { token: 't', fetchImpl: region }))?.zoom).toBe(5.4);
  });

  it('returns null for an empty query without fetching', async () => {
    const fetchImpl = vi.fn(async () => makeResponse({ features: [feature()] }));
    expect(await geocodePlace('   ', { token: 'tok', fetchImpl })).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('returns null when no token is available', async () => {
    const fetchImpl = vi.fn(async () => makeResponse({ features: [feature()] }));
    expect(await geocodePlace('Paris', { token: '', fetchImpl })).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('returns null and caches an empty match', async () => {
    const fetchImpl = vi.fn(async () => makeResponse({ features: [] }));
    expect(await geocodePlace('Nowhereville', { token: 'tok', fetchImpl })).toBeNull();
    // Second call hits the cache, not the network.
    expect(await geocodePlace('Nowhereville', { token: 'tok', fetchImpl })).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('caches successful results', async () => {
    const fetchImpl = vi.fn(async () => makeResponse({ features: [feature()] }));
    await geocodePlace('Los Angeles', { token: 'tok', fetchImpl });
    await geocodePlace('los angeles', { token: 'tok', fetchImpl }); // same normalized key
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('does not cache transient network errors', async () => {
    const failing = vi.fn(async () => {
      throw new Error('network');
    });
    expect(await geocodePlace('Berlin', { token: 'tok', fetchImpl: failing })).toBeNull();

    const ok = vi.fn(async () => makeResponse({ features: [feature({ place_name: 'Berlin' })] }));
    const retry = await geocodePlace('Berlin', { token: 'tok', fetchImpl: ok });
    expect(retry?.placeName).toBe('Berlin');
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it('returns null on a non-ok response', async () => {
    const fetchImpl = vi.fn(async () => makeResponse({}, false));
    expect(await geocodePlace('Mars', { token: 'tok', fetchImpl })).toBeNull();
  });
});

describe('geocodeAddress', () => {
  beforeEach(() => {
    __resetGeocodeCacheForTests();
  });

  const addressFeature = {
    center: [-118.1445, 34.1478],
    place_name: '123 Main St, Pasadena, California 91101, United States',
    place_type: ['address'],
    text: 'Main St',
    context: [
      { id: 'postcode.1', text: '91101' },
      { id: 'place.2', text: 'Pasadena' },
      { id: 'region.3', text: 'California', short_code: 'US-CA' },
      { id: 'country.4', text: 'United States', short_code: 'us' },
    ],
  };

  it('asks Mapbox for street-level matches and unpacks the address context', async () => {
    const fetchImpl = vi.fn(async () => makeResponse({ features: [addressFeature] }));

    const result = await geocodeAddress('123 Main St, Pasadena, CA', { token: 'tok', fetchImpl });

    expect(result?.center).toEqual([-118.1445, 34.1478]);
    expect(result?.placeType).toBe('address');
    expect(result?.city).toBe('Pasadena');
    expect(result?.state).toBe('CA');
    expect(result?.postalCode).toBe('91101');
    expect(result?.country).toBe('US');
    expect(fetchImpl.mock.calls[0]?.[0] as string).toContain('types=address,poi,');
  });

  it('keeps a separate cache entry from the place-only lookup', async () => {
    const addressFetch = vi.fn(async () => makeResponse({ features: [addressFeature] }));
    const placeFetch = vi.fn(async () => makeResponse({ features: [feature()] }));

    await geocodeAddress('pasadena', { token: 'tok', fetchImpl: addressFetch });
    await geocodePlace('pasadena', { token: 'tok', fetchImpl: placeFetch });

    expect(addressFetch).toHaveBeenCalledTimes(1);
    expect(placeFetch).toHaveBeenCalledTimes(1);
  });
});
