/**
 * Pins the one rule of the route meta side channel: a fallback never replaces
 * a page's own record for the same route, and everything else is last-write-wins.
 */
import { describe, it, expect } from 'vitest';
import { publishRouteMeta, type RouteMetaRecord, type RouteMetaTarget } from './routeMetaChannel';

const record = (overrides: Partial<RouteMetaRecord> = {}): Omit<RouteMetaRecord, 'route'> => ({
  title: 'Mind Light',
  description: 'The operating system for nonprofit organizations.',
  canonical: 'https://www.mindlight.studio/nonprofit/rivertown-youth-collective',
  ogImage: 'https://www.mindlight.studio/og-image.png',
  noindex: false,
  schemas: [],
  fallback: true,
  ...overrides,
});

const ORG = record({
  title: 'Rivertown Youth Collective | Mind Light',
  schemas: [{ '@type': 'NGO', name: 'Rivertown Youth Collective' }],
  fallback: false,
});

describe('publishRouteMeta', () => {
  it('a fallback never replaces the page record for the same route', () => {
    const target: RouteMetaTarget = {};
    expect(publishRouteMeta(target, record(), '/nonprofit/rivertown-youth-collective')).toBe(true);
    expect(publishRouteMeta(target, ORG, '/nonprofit/rivertown-youth-collective')).toBe(true);
    // The shell re-renders and publishes its default again.
    expect(publishRouteMeta(target, record(), '/nonprofit/rivertown-youth-collective')).toBe(false);
    expect(target.__ROUTE_META__?.title).toBe('Rivertown Youth Collective | Mind Light');
    expect(target.__ROUTE_META__?.schemas.some((s) => s['@type'] === 'NGO')).toBe(true);
  });

  it('a fallback for a new route replaces the previous route record', () => {
    const target: RouteMetaTarget = {};
    publishRouteMeta(target, ORG, '/nonprofit/rivertown-youth-collective');
    expect(
      publishRouteMeta(
        target,
        record({ canonical: 'https://www.mindlight.studio/pricing' }),
        '/pricing',
      ),
    ).toBe(true);
    expect(target.__ROUTE_META__?.route).toBe('/pricing');
    expect(target.__ROUTE_META__?.fallback).toBe(true);
  });

  it('a page record always wins, over a fallback and over an older page record', () => {
    const target: RouteMetaTarget = {};
    publishRouteMeta(target, record(), '/nonprofit/x');
    expect(publishRouteMeta(target, ORG, '/nonprofit/x')).toBe(true);
    const updated = { ...ORG, title: 'Rivertown Youth Collective, renamed | Mind Light' };
    expect(publishRouteMeta(target, updated, '/nonprofit/x')).toBe(true);
    expect(target.__ROUTE_META__?.title).toBe('Rivertown Youth Collective, renamed | Mind Light');
  });
});
