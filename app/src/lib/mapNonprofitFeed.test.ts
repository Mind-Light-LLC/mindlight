import { describe, it, expect, vi, afterEach } from 'vitest';
import { isValidMapNonprofitRow, isMapWorldwideNonprofitsEnabled } from './mapNonprofitFeed';

describe('mapNonprofitFeed', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const baseRow = {
    name: 'Intl Org',
    status: 'active' as const,
    latitude: 51.5074,
    longitude: -0.1278,
  };

  it('rejects non-US coords when worldwide flag is explicitly false', () => {
    vi.stubEnv('VITE_MAP_WORLDWIDE_NONPROFITS', 'false');
    expect(isMapWorldwideNonprofitsEnabled()).toBe(false);
    expect(isValidMapNonprofitRow(baseRow)).toBe(false);
  });

  it('accepts non-US coords when worldwide flag is unset (default on)', () => {
    vi.stubEnv('VITE_MAP_WORLDWIDE_NONPROFITS', '');
    expect(isMapWorldwideNonprofitsEnabled()).toBe(true);
    expect(isValidMapNonprofitRow(baseRow)).toBe(true);
  });

  it('accepts non-US coords when worldwide flag is on', () => {
    vi.stubEnv('VITE_MAP_WORLDWIDE_NONPROFITS', 'true');
    expect(isMapWorldwideNonprofitsEnabled()).toBe(true);
    expect(isValidMapNonprofitRow(baseRow)).toBe(true);
  });

  it('still requires active status and name', () => {
    vi.stubEnv('VITE_MAP_WORLDWIDE_NONPROFITS', 'true');
    expect(isValidMapNonprofitRow({ ...baseRow, status: 'inactive' })).toBe(false);
    expect(isValidMapNonprofitRow({ ...baseRow, name: '' })).toBe(false);
  });
});
