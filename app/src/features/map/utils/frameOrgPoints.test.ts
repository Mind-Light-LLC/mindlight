import { describe, expect, it } from 'vitest';
import {
  frameOrgPoints,
  zoomCeilingForScale,
  zoomForSpread,
  type OrgFramePoint,
} from './frameOrgPoints';

const HQ_COORDS = { latitude: 34.1478, longitude: -118.1445 };

const location = (
  over: { latitude?: number | null; longitude?: number | null } = {},
): OrgFramePoint => ({
  pin: {
    latitude: over.latitude !== undefined ? over.latitude : 34.152,
    longitude: over.longitude !== undefined ? over.longitude : -118.131,
  },
});

const points = (locations: OrgFramePoint[]): OrgFramePoint[] => [{ pin: HQ_COORDS }, ...locations];

/**
 * Points for the given sites and NOTHING else. The org carries no coordinates,
 * so no headquarters pin joins the set and each test frames exactly the
 * longitudes it names.
 */
const sitePoints = (locations: OrgFramePoint[]): OrgFramePoint[] => locations;

describe('frameOrgPoints', () => {
  it('centres on the footprint and zooms out as it spreads', () => {
    const tight = frameOrgPoints(points([location()]));
    const wide = frameOrgPoints(points([location({ latitude: 40.7128, longitude: -74.006 })]));

    expect(tight?.center[0]).toBeCloseTo(-118.1378, 3);
    expect(wide?.zoom).toBeLessThan(tight?.zoom ?? 0);
  });

  it('returns null when there is nothing to frame', () => {
    expect(frameOrgPoints([])).toBeNull();
  });
});

/*
 * A plain min/max over longitudes is wrong the moment a footprint crosses the
 * antimeridian: Tokyo (139) and Los Angeles (-118) average to 10.5 degrees,
 * which is Algeria, framed 257 degrees wide. Both numbers are wrong and neither
 * is obviously wrong from the code.
 */
describe('frameOrgPoints across the antimeridian', () => {
  it('takes the short way round rather than averaging through Africa', () => {
    const frame = frameOrgPoints(
      sitePoints([
        location({ latitude: 35.68, longitude: 139.69 }),
        location({ latitude: 34.05, longitude: -118.24 }),
      ]),
    );

    // 139.69 east to -118.24 is 102 degrees across the Pacific, centred at
    // -169.275. Going the other way is 258 degrees centred at 10.7, which is
    // Algeria: both the centre and the width would be wrong.
    expect(frame?.center[0]).toBeCloseTo(-169.275, 2);
  });

  it('still frames an ordinary footprint the obvious way', () => {
    const frame = frameOrgPoints(
      sitePoints([
        location({ latitude: 34, longitude: -120 }),
        location({ latitude: 34, longitude: -116 }),
      ]),
    );

    expect(frame?.center[0]).toBeCloseTo(-118, 6);
  });

  it('puts a single pin exactly where it is', () => {
    const frame = frameOrgPoints(sitePoints([location({ latitude: 34.152, longitude: -118.131 })]));
    expect(frame?.center[0]).toBeCloseTo(-118.131, 6);
    expect(frame?.center[1]).toBeCloseTo(34.152, 6);
  });
});

/*
 * The half of "fitted to their nonprofit" that pins cannot tell you. Most orgs
 * never record a site in every country they work in, so framing on pins alone
 * opened a global charity at street zoom over its one head office.
 */
describe('the operating-scale ceiling', () => {
  it('opens a global organization on the world, not on its one recorded office', () => {
    const local = frameOrgPoints(points([]), { operatingScale: 'local' });
    const global = frameOrgPoints(points([]), { operatingScale: 'global' });

    expect(local?.zoom).toBe(10.75);
    expect(global?.zoom).toBe(1.55);
    expect(global?.center).toEqual(local?.center);
  });

  it('treats international as global, the same as the donor map does', () => {
    expect(zoomCeilingForScale('international')).toBe(zoomCeilingForScale('global'));
  });

  it('is a ceiling and never a floor, so a measured footprint still wins', () => {
    // Pins spanning a continent already frame wider than the national preset.
    const measured = frameOrgPoints(points([location({ latitude: 40.7128, longitude: -74.006 })]), {
      operatingScale: 'national',
    });

    // Pasadena to New York is a 44 degree spread, which frames at 1.8, already
    // wider than the 3.6 the "national" label would have allowed.
    expect(measured?.zoom).toBe(zoomForSpread(44));
    expect(measured?.zoom).toBeLessThan(3.6);
  });

  it('leaves the pins in charge when the scale is unset or unrecognised', () => {
    expect(zoomCeilingForScale(null)).toBeNull();
    expect(zoomCeilingForScale('')).toBeNull();
    expect(zoomCeilingForScale('citywide')).toBeNull();
    expect(frameOrgPoints(points([]), { operatingScale: 'citywide' })?.zoom).toBe(12.5);
  });
});
