import { describe, expect, it } from 'vitest';
import { getRouteShellMeta } from './routeShell';

/**
 * `needsNonprofitDirectory` gates AppContent's shell-level directory sweep
 * (megabytes of org rows). Product contract 2026-08-12: no org rows load until
 * the visitor opens the giving map, so the flag is true on map routes only.
 */
describe('getRouteShellMeta needsNonprofitDirectory', () => {
  it('enables the directory query on the giving map routes', () => {
    expect(getRouteShellMeta('/map').needsNonprofitDirectory).toBe(true);
    expect(getRouteShellMeta('/donormap').needsNonprofitDirectory).toBe(true);
  });

  it.each([
    '/',
    '/login',
    '/verify-phone',
    '/create-account',
    '/pricing',
    '/work',
    '/contact',
    '/waitlist',
    '/quote',
    '/onboarding',
    '/dashboard',
    '/dashboard-v2',
    '/manage/some-org',
    '/nonprofit/some-id',
    '/giving/overview',
    '/donate/some-org/some-campaign',
    '/billing',
    '/tickets',
    '/event/abc/check-in',
    '/design-partner',
  ])('keeps the directory query idle on %s', (pathname) => {
    expect(getRouteShellMeta(pathname).needsNonprofitDirectory).toBe(false);
  });

  it('ignores the embed chrome strip option: the flag follows the route alone', () => {
    expect(
      getRouteShellMeta('/donate/org/campaign', { embedGivingChromeStrip: true })
        .needsNonprofitDirectory,
    ).toBe(false);
    expect(
      getRouteShellMeta('/map', { embedGivingChromeStrip: true }).needsNonprofitDirectory,
    ).toBe(true);
  });

  it('never pairs live realtime with a disabled directory (AppContent invariant)', () => {
    // AppContent computes `enableLiveRealtime && needsNonprofitDirectory`; this
    // documents that no current route asks for realtime without the directory.
    for (const pathname of ['/', '/map', '/donormap', '/login', '/dashboard']) {
      const meta = getRouteShellMeta(pathname);
      if (meta.enableNonprofitLiveRealtime) {
        expect(meta.needsNonprofitDirectory).toBe(true);
      }
    }
  });

  it('lets the V8 homepage render its own scroll-spy navbar and closing footer while keeping the announcement strip', () => {
    const meta = getRouteShellMeta('/');
    expect(meta.showGlobalNav).toBe(false);
    expect(meta.showFooter).toBe(false);
    expect(meta.showAnnouncementBar).toBe(true);
    const verifyMeta = getRouteShellMeta('/verify-phone');
    expect(verifyMeta.showGlobalNav).toBe(false);
    expect(verifyMeta.showFooter).toBe(false);
    expect(getRouteShellMeta('/pricing').showGlobalNav).toBe(true);
    expect(getRouteShellMeta('/work').showFooter).toBe(true);
  });

  it('gives the guest photo drop no marketing chrome', () => {
    // Measured at 375pt on the release preview before this landed: the global
    // nav sat over the card and covered the heading that names the
    // organization, which is the one thing a volunteer checks before handing
    // over a photograph. The nav also offers them a sign-in they do not have.
    const meta = getRouteShellMeta('/send/some-token');
    expect(meta.showGlobalNav).toBe(false);
    expect(meta.showFooter).toBe(false);
    expect(meta.needsNonprofitDirectory).toBe(false);
  });

  it('gives the beneficiary phone approval link no marketing chrome', () => {
    const meta = getRouteShellMeta('/verify/eligibility/mlv_demo_123');
    expect(meta.showGlobalNav).toBe(false);
    expect(meta.showFooter).toBe(false);
    expect(meta.needsNonprofitDirectory).toBe(false);
  });

  it('does not strip chrome from every path that merely starts with send', () => {
    // Anchored on the trailing slash, so a future marketing page at `/sending`
    // or `/send-us-a-film` keeps the site around it.
    expect(getRouteShellMeta('/sending').showGlobalNav).toBe(true);
  });

  it('gives the public door check-in scanner no marketing chrome', () => {
    // Same surface class as the guest photo drop above: no account, a phone,
    // one job, standing at the door of a live event.
    //
    // Measured at 375pt on the release preview before this landed: the nav is
    // position:fixed and 80pt tall, and it covered 18 of the 23pt "Event guest
    // scanner" heading, so 78% of the only line naming the event was behind it.
    // The footer added 2379pt below a shell that is already minHeight:100vh,
    // making the document 3190pt for a page whose whole job fits on one screen:
    // a volunteer scrolling for the manual-search field fell into marketing.
    // After: no nav, no footer, document exactly 812pt.
    const meta = getRouteShellMeta('/checkin/some-token');
    expect(meta.showGlobalNav).toBe(false);
    expect(meta.showFooter).toBe(false);
    expect(meta.needsNonprofitDirectory).toBe(false);
  });

  it('renders the dev-only template previews without marketing chrome', () => {
    // The visual loop judges a workspace template on its scene ground; the
    // fixed marketing nav covered the preview's heading at every width.
    const meta = getRouteShellMeta('/__previews/widgets');
    expect(meta.showGlobalNav).toBe(false);
    expect(meta.showFooter).toBe(false);
  });

  it('keeps every TicketingShell route chromeless together', () => {
    // `/checkin/:token` was the last one still wearing chrome while its
    // siblings rendered the same self-contained 100vh shell without it. Pinned
    // so the door scanner cannot drift back out of the set on its own.
    for (const pathname of ['/tickets', '/tickets/order-1', '/checkin/some-token']) {
      const meta = getRouteShellMeta(pathname);
      expect(meta.showGlobalNav, pathname).toBe(false);
      expect(meta.showFooter, pathname).toBe(false);
    }
  });

  it('does not strip chrome from every path that merely starts with checkin', () => {
    // Anchored on the trailing slash, exactly like `/send/`, so a future
    // marketing page at `/checkins` or `/checkin-help` keeps the site.
    expect(getRouteShellMeta('/checkins').showGlobalNav).toBe(true);
    expect(getRouteShellMeta('/checkin-help').showGlobalNav).toBe(true);
  });

  it('strips marketing nav and footer on standalone /billing so its own top bar renders cleanly', () => {
    const meta = getRouteShellMeta('/billing');
    expect(meta.showGlobalNav).toBe(false);
    expect(meta.showFooter).toBe(false);
    expect(meta.isDashboardPage).toBe(false);
    expect(meta.showAnnouncementBar).toBe(false);
    expect(meta.needsNonprofitDirectory).toBe(false);
  });

  it('marks only pure public marketing routes as replaySafeMarketingPage', () => {
    expect(getRouteShellMeta('/').replaySafeMarketingPage).toBe(true);
    expect(getRouteShellMeta('/pricing').replaySafeMarketingPage).toBe(true);
    expect(getRouteShellMeta('/solutions/grants').replaySafeMarketingPage).toBe(true);
    expect(getRouteShellMeta('/dashboard').replaySafeMarketingPage).toBe(false);
    expect(getRouteShellMeta('/donate/org/campaign').replaySafeMarketingPage).toBe(false);
    expect(getRouteShellMeta('/volunteer/org').replaySafeMarketingPage).toBe(false);
    expect(getRouteShellMeta('/workspace-verification/np-1').replaySafeMarketingPage).toBe(false);
    expect(getRouteShellMeta('/', { embedGivingChromeStrip: true }).replaySafeMarketingPage).toBe(
      false,
    );
  });
});
