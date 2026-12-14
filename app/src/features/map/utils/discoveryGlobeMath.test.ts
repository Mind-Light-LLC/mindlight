import { describe, expect, it } from 'vitest';
import { globeHorizonVisibilityFactor, isCoordinateVisibleOnGlobe } from './discoveryGlobeMath';

describe('isCoordinateVisibleOnGlobe', () => {
  const la = { lat: 34.0522, lng: -118.2437 };
  const ny = { lat: 40.7128, lng: -74.006 };
  const london = { lat: 51.5074, lng: -0.1278 };
  const tokyo = { lat: 35.6762, lng: 139.6503 };
  const sydney = { lat: -33.8688, lng: 151.2093 };

  it('identifies coordinates in absolute proximity (identical center) as visible', () => {
    expect(isCoordinateVisibleOnGlobe(la, la)).toBe(true);
    expect(isCoordinateVisibleOnGlobe(london, london)).toBe(true);
  });

  it('identifies regional/continental coordinates (LA vs NY) as visible', () => {
    // LA and New York are on the same continent, separation is well under 90 degrees (~35 degrees)
    expect(isCoordinateVisibleOnGlobe(la, ny)).toBe(true);
    expect(isCoordinateVisibleOnGlobe(ny, la)).toBe(true);
  });

  it('identifies transatlantic edge coordinates (LA vs London) as visible', () => {
    // LA and London have an angular separation of ~78.5 degrees, which is near the visible horizon edge
    expect(isCoordinateVisibleOnGlobe(la, london)).toBe(true);
  });

  it('identifies far pacific edge coordinates (LA vs Tokyo) as visible', () => {
    // LA and Tokyo have an angular separation of ~79 degrees, which is near the visible pacific horizon edge
    expect(isCoordinateVisibleOnGlobe(la, tokyo)).toBe(true);
  });

  it('identifies antipodal/backside coordinates (LA vs Sydney) as hidden', () => {
    // Sydney is strictly on the backside of the globe relative to LA (angular separation ~107 degrees)
    expect(isCoordinateVisibleOnGlobe(la, sydney)).toBe(false);
  });

  it('identifies backside coordinates (London vs Tokyo) as hidden', () => {
    // London and Tokyo have an angular separation of ~86 degrees, which is hidden behind the horizon
    expect(isCoordinateVisibleOnGlobe(london, tokyo)).toBe(false);
  });

  it('soft-fades horizon band before hard cutoff', () => {
    expect(globeHorizonVisibilityFactor(la, la)).toBe(1);
    expect(globeHorizonVisibilityFactor(la, sydney)).toBe(0);
    const mid = globeHorizonVisibilityFactor(la, tokyo);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
});
