import { isReplaySafePublicMarketingRoute } from '@lib/monitoringActions';

export type RouteShellMeta = {
  showGlobalNav: boolean;
  showFooter: boolean;
  isDashboardPage: boolean;
  enableNonprofitLiveRealtime: boolean;
  /**
   * True only on pure public marketing and trust/legal pages where PostHog
   * Session Replay can unmask static page copy without any donor/case PII risk.
   */
  replaySafeMarketingPage?: boolean;
  /**
   * The design partner announcement strip above the nav. Homepage only on
   * purpose: it is an interruption, and it earns that on the one page a visitor
   * arrives at without an errand. Widen by adding pathnames here, not by
   * rendering the bar from a page.
   */
  showAnnouncementBar: boolean;
  /**
   * Whether AppContent's shell-level nonprofit directory query
   * (`useProgressiveNonprofits`) may fetch on this route. Map routes only, per
   * the 2026-08-12 product contract: NO org rows load until the visitor opens
   * the giving map (measured 1.0 MB of JSON for 58 orgs, and the org count is
   * about to grow 100x). Surfaces that genuinely render the directory
   * elsewhere (the flag-off cosmic Homepage, the workspace Live Map subtab)
   * call `useProgressiveNonprofits` themselves at their own mount points, so
   * they still fetch without the shell paying for every route.
   */
  needsNonprofitDirectory: boolean;
};

export type RouteShellMetaOptions = {
  /** Strip marketing chrome for `/donate/...` iframe embeds (`?embed=1`). */
  embedGivingChromeStrip?: boolean;
};

/**
 * Centralizes which routes get marketing chrome (nav, footer) and which need dashboard-only behavior.
 * Must stay in sync with product expectations for auth and immersive routes.
 */
export function getRouteShellMeta(
  pathname: string,
  options?: RouteShellMetaOptions,
): RouteShellMeta {
  const isHomepage = pathname === '/';
  const isSolutionLandingPage =
    pathname === '/docs' ||
    pathname === '/solutions/nonprofits' ||
    pathname === '/solutions/funders' ||
    pathname === '/solutions/communities';
  const isQuotePage = pathname === '/quote';
  const isLoggedOutPage = pathname === '/logged-out';
  const isDashboardPage =
    pathname.startsWith('/manage/') ||
    pathname.startsWith('/dashboard') ||
    pathname === '/dashboard-v2';
  const isPresentationPage = pathname === '/presentation';
  const isBillingPage = pathname === '/billing';
  const isTicketingPage = pathname.startsWith('/tickets');
  const isEventExperiencePage = pathname.startsWith('/event/');
  const isMapPage = pathname === '/map' || pathname === '/donormap';
  const isLoginPage = pathname === '/login' || pathname === '/verify-phone';
  const isCreateAccountPage = pathname === '/create-account';
  const isWorkspaceVerificationPage = pathname.startsWith('/workspace-verification');
  const isAccessPendingPage = pathname === '/access-pending';
  const isAccessHelpPage =
    pathname === '/access-help' || pathname === '/access-retry' || pathname === '/no-workspace';
  const isClaimPage = pathname === '/claim';
  const isOnboardingChainPage = pathname === '/onboarding';
  /**
   * The guest photo drop, `/send/:token`.
   *
   * Chromeless because of WHO opens it: a volunteer or a program lead with no
   * account, on a phone, standing where the photograph was taken. The marketing
   * nav offers them a product tour and a sign-in they do not have, and on a
   * 375pt screen it covers the one heading that tells them whose library this
   * is. The page carries its own identity (the organization's name and mark,
   * from the token) and needs nothing else.
   */
  const isGuestCapturePage = pathname.startsWith('/send/');
  /**
   * The public door check-in scanner, `/checkin/:token`.
   *
   * Same reason as the guest photo drop above, and the same person: a volunteer
   * with no account, on a phone, standing at the door of a live event doing one
   * job. The nav offers them a product tour and a sign-in they do not have, and
   * at 375pt it sits over the scanner card. The page carries its own identity
   * already, the organization's name in the eyebrow, resolved from the token.
   *
   * This route was the last `TicketingShell` surface still wearing marketing
   * chrome: `/tickets` and `/tickets/:orderId` render the same shell and have
   * been chromeless via `isTicketingPage` all along, so the door scanner was
   * the inconsistency rather than the decision. `TicketingShell` is a
   * self-contained `100vh` surface with its own background and padding and no
   * offset for a nav, which is why the chrome also left a marketing footer
   * hanging below a full-viewport scanner.
   */
  const isDoorCheckInPage = pathname.startsWith('/checkin/');
  const isBeneficiaryVerifyPage = pathname.startsWith('/verify/eligibility/');
  /**
   * Dev-only template previews for the visual loop, `/__previews/*`
   * (features/design-previews). They render a workspace template on the scene
   * ground; marketing chrome over them is not what any workspace shows.
   */
  const isTemplatePreviewPage = pathname.startsWith('/__previews/');
  const enableNonprofitLiveRealtime = false;
  // The route table is static: no route element consumes org rows, and every
  // real directory consumer (DiscoveryMapShell on /map, cosmic Homepage,
  // workspace Live Map) runs its own useProgressiveNonprofits. AppContent's
  // shell query exists purely as a warm start on map routes: it kicks off the
  // fetch at route entry, before the lazy-loaded map chunk arrives.
  const needsNonprofitDirectory = isMapPage;

  let showGlobalNav =
    !isHomepage &&
    !isSolutionLandingPage &&
    !isDashboardPage &&
    !isLoginPage &&
    !isCreateAccountPage &&
    !isWorkspaceVerificationPage &&
    !isAccessPendingPage &&
    !isAccessHelpPage &&
    !isLoggedOutPage &&
    !isClaimPage &&
    !isOnboardingChainPage &&
    !isQuotePage &&
    !isPresentationPage &&
    !isBillingPage &&
    !isTicketingPage &&
    !isEventExperiencePage &&
    !isGuestCapturePage &&
    !isDoorCheckInPage &&
    !isBeneficiaryVerifyPage &&
    !isTemplatePreviewPage &&
    !isMapPage;

  let showFooter =
    !isHomepage &&
    !isSolutionLandingPage &&
    !isDashboardPage &&
    !isLoginPage &&
    !isCreateAccountPage &&
    !isOnboardingChainPage &&
    !isWorkspaceVerificationPage &&
    !isLoggedOutPage &&
    !isQuotePage &&
    !isPresentationPage &&
    !isBillingPage &&
    !isTicketingPage &&
    !isEventExperiencePage &&
    !isGuestCapturePage &&
    !isDoorCheckInPage &&
    !isBeneficiaryVerifyPage &&
    !isTemplatePreviewPage &&
    !isMapPage;

  if (options?.embedGivingChromeStrip) {
    showGlobalNav = false;
    showFooter = false;
  }

  // Homepage-only announcement strip: V8 homepage renders its own fixed top nav
  // positioned below --ml-announcement-offset when this strip is visible.
  const showAnnouncementBar = isHomepage && !options?.embedGivingChromeStrip;

  return {
    showGlobalNav,
    showFooter,
    isDashboardPage,
    enableNonprofitLiveRealtime,
    showAnnouncementBar,
    needsNonprofitDirectory,
    replaySafeMarketingPage:
      !options?.embedGivingChromeStrip && isReplaySafePublicMarketingRoute(pathname),
  };
}
