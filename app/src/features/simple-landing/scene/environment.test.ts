import { describe, expect, it } from 'vitest';
import { deriveLampOn, mapWeatherCode, solarPosition, type WeatherSnapshot } from './environment';

const LOS_ANGELES = { lat: 34.05, lon: -118.24 };
const CLEAR: WeatherSnapshot = { kind: 'clear', cloudCover: 0.1, windSpeed: 3 };

describe('mapWeatherCode', () => {
  it('maps WMO interpretation codes to scene weather', () => {
    expect(mapWeatherCode(0)).toBe('clear');
    expect(mapWeatherCode(2)).toBe('clouds');
    expect(mapWeatherCode(3)).toBe('overcast');
    expect(mapWeatherCode(45)).toBe('fog');
    expect(mapWeatherCode(63)).toBe('rain');
    expect(mapWeatherCode(81)).toBe('rain');
    expect(mapWeatherCode(75)).toBe('snow');
    expect(mapWeatherCode(96)).toBe('storm');
  });
});

describe('solarPosition', () => {
  it('puts the June sun high over Los Angeles at midday', () => {
    // 2026-06-21 20:00 UTC = 1pm PDT
    const { elevationDeg } = solarPosition(new Date('2026-06-21T20:00:00Z'), LOS_ANGELES);
    expect(elevationDeg).toBeGreaterThan(50);
  });

  it('puts the sun well below the horizon at 2am local', () => {
    // 2026-06-21 09:00 UTC = 2am PDT
    const { elevationDeg } = solarPosition(new Date('2026-06-21T09:00:00Z'), LOS_ANGELES);
    expect(elevationDeg).toBeLessThan(-10);
  });
});

describe('deriveLampOn', () => {
  it('keeps the lamp off on a clear afternoon', () => {
    expect(deriveLampOn({ elevationDeg: 40, azimuthDeg: 180 }, CLEAR)).toBe(false);
  });

  it('lights the lamp near dusk', () => {
    expect(deriveLampOn({ elevationDeg: 2, azimuthDeg: 270 }, CLEAR)).toBe(true);
  });

  it('lights the lamp in fog even at noon', () => {
    expect(deriveLampOn({ elevationDeg: 50, azimuthDeg: 180 }, { ...CLEAR, kind: 'fog' })).toBe(
      true,
    );
  });

  it('lights the lamp under near-total cloud cover', () => {
    expect(
      deriveLampOn({ elevationDeg: 50, azimuthDeg: 180 }, { ...CLEAR, cloudCover: 0.95 }),
    ).toBe(true);
  });
});
