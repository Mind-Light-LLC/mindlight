import { describe, expect, it } from 'vitest';
import { isValidElement } from 'react';
import { buildLegalEventsMarketingRoutes } from './legalEventsMarketingRoutes';
import { buildPublicAppRoutes } from './buildPublicAppRoutes';

describe('buildLegalEventsMarketingRoutes', () => {
  it('keeps the /security-assurance alias in the route file for when /security returns', () => {
    const routes = buildLegalEventsMarketingRoutes();
    const stub = routes.find((route) => route.path === '/security-assurance');
    const canonical = routes.find((route) => route.path === '/security');
    expect(canonical).toBeDefined();
    expect(stub).toBeDefined();
    expect(isValidElement(stub?.element)).toBe(true);
    const element = stub?.element as { props?: { to?: string; replace?: boolean } };
    expect(element.props?.to).toBe('/security');
    expect(element.props?.replace).toBe(true);
  });

  it.each(['/trust', '/beta-access', '/request-demo'])(
    'no longer declares removed parked route %s',
    (path) => {
      expect(buildPublicAppRoutes().find((r) => r.path === path)).toBeUndefined();
    },
  );

  it.each([
    '/terms',
    '/privacy',
    '/privacy-policy',
    '/disclaimer',
    '/sms',
    '/status',
    '/developers',
    '/developers/errors',
    '/f/:formId',
    '/security',
    '/security-assurance',
    '/guide',
    '/resources/blog',
    '/resources/blog/:slug',
  ])('still serves %s', (path) => {
    const route = buildPublicAppRoutes().find((r) => r.path === path);
    expect(route).toBeDefined();
    expect(isValidElement(route?.element)).toBe(true);
  });
});
