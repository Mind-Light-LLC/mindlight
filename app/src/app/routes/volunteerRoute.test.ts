/**
 * The address the workspace hands out is served by the router.
 *
 * This is the exact defect T082 was opened against, stated as a test: the
 * Promote subtab printed `mindlight.studio/volunteer/<slug>` on a card and
 * offered a QR and an embed of it, while no `/volunteer/` route existed at all.
 * Nothing in the repo would have said a word, because the two halves never
 * referred to each other.
 *
 * So this asserts the composition rather than either half: the URL builder the
 * workspace calls, matched against the real route table with react-router's own
 * matcher. A rename on either side fails here.
 */
import { describe, it, expect } from 'vitest';
import { matchRoutes } from 'react-router';
import { buildPublicAppRoutes } from './buildPublicAppRoutes';
import { buildVolunteerSignupPath, volunteerEmbedUrl } from '@features/volunteer-public';

describe('the public volunteer page', () => {
  const routes = buildPublicAppRoutes().map((r) => ({ path: r.path }));

  it('serves the path the workspace prints', () => {
    const matches = matchRoutes(routes, buildVolunteerSignupPath('all-peoples-community-center'));
    expect(matches?.[0]?.route.path).toBe('/volunteer/:orgRef');
  });

  it('resolves an organization id in the same slot as a slug', () => {
    const matches = matchRoutes(routes, buildVolunteerSignupPath('np_12345'));
    expect(matches?.[0]?.params.orgRef).toBe('np_12345');
  });

  it('serves the embed variant, which is the snippet nonprofits paste', () => {
    const { pathname, search } = new URL(volunteerEmbedUrl('all-peoples'));
    const matches = matchRoutes(routes, { pathname, search });
    expect(matches?.[0]?.route.path).toBe('/volunteer/:orgRef');
    expect(search).toBe('?embed=1');
  });

  it('is a real element and not a redirect', () => {
    const route = buildPublicAppRoutes().find((r) => r.path === '/volunteer/:orgRef');
    const element = route?.element as { type?: { name?: string } } | undefined;
    expect(element).toBeTruthy();
    expect(element?.type?.name).not.toBe('Navigate');
  });

  it('does not shadow the wildcard for an unknown top-level path', () => {
    // /volunteer with no ref is NOT this route; it must fall through to 404
    // rather than render an org page with an empty reference.
    const matches = matchRoutes(routes, '/volunteer');
    expect(matches?.[0]?.route.path).toBe('*');
  });
});
