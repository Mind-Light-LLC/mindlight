import { describe, expect, it } from 'vitest';
import { buildPublicAppRoutes } from './buildPublicAppRoutes';
import { buildShowcaseAndUtilityRoutes } from './showcaseAndUtilityRoutes';

describe('buildShowcaseAndUtilityRoutes', () => {
  it('mounts utility routes and /packet/:token before the catch-all NotFound route', () => {
    const routes = buildShowcaseAndUtilityRoutes();
    const checkInIdx = routes.findIndex((route) => route.path === '/checkin/:token');
    const packetIdx = routes.findIndex((route) => route.path === '/packet/:token');
    const catchAllIdx = routes.findIndex((route) => route.path === '*');

    expect(checkInIdx).toBeGreaterThanOrEqual(0);
    expect(packetIdx).toBeGreaterThanOrEqual(0);
    expect(catchAllIdx).toBeGreaterThan(checkInIdx);
    expect(catchAllIdx).toBeGreaterThan(packetIdx);
    expect(routes.some((route) => route.path === '/one-pager')).toBe(false);
    expect(routes.some((route) => route.path === '/presentation')).toBe(false);
    expect(routes.some((route) => route.path === '/teamguide6789!')).toBe(false);
    expect(routes.some((route) => route.path === '/preview/safety-net')).toBe(false);
  });

  it('keeps public /packet/:token unparked in buildPublicAppRoutes', () => {
    const publicRoutes = buildPublicAppRoutes();
    const packetRoute = publicRoutes.find((route) => route.path === '/packet/:token');
    expect(packetRoute).toBeDefined();
  });
});
