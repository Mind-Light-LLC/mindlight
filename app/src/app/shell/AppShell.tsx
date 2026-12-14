import React, { Suspense, useState } from 'react';
import type { StakeholderPrincipalKind } from '@api/domains/stakeholderPrincipals';
import {
  isMobileExemptStakeholderKind,
  useStakeholderPrincipal,
} from '@contexts/StakeholderPrincipalContext';
import { AuthNavigationBridge } from '@features/auth';
import ConnectionStatusBanner from '@components/ui/layout/ConnectionStatusIndicator';
import MobileRestriction from '@components/ui/layout/MobileRestriction';
import Notification from '@components/ui/Notification';
import CookieConsentBanner from '@components/ui/CookieConsentBanner';
import ScrollToTop from '@components/ui/ScrollToTop';
import RouteMetaProvider from '@components/ui/RouteMetaProvider';
import Navbar from '@components/ui/layout/Navbar';
import Footer from '@components/ui/layout/Footer';
import {
  ANNOUNCEMENT_BAR_HEIGHT,
  DesignPartnerAnnouncementBar,
  useAnnouncementDismissal,
} from '@features/design-partner';
import { SentryAppRoutes } from '@/app/routes/SentryAppRoutes';
import type { PublicAppRoute } from '@/app/routes/types';
import type { RouteShellMeta } from '@/app/shell/routeShell';

type AppDevice = { isMobile: boolean };

type ToastShellState = { message: string; type: string; isOpen: boolean };

type ShellFrameStyle = React.CSSProperties & { '--ml-announcement-offset': string };

/** Page frame; publishes the announcement strip height so fixed page navs sit below it. */
function shellFrameStyle(announcementVisible: boolean, isDashboardPage: boolean): ShellFrameStyle {
  return {
    width: '100%',
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    overflowX: 'clip',
    ...(isDashboardPage ? { background: 'var(--ml-color-bg-app, #faf8f4)' } : {}),
    '--ml-announcement-offset': `${announcementVisible ? ANNOUNCEMENT_BAR_HEIGHT : 0}px`,
  };
}

export interface AppShellProps {
  shell: RouteShellMeta;
  device: AppDevice;
  isMobileBypassed: boolean;
  activePrincipalKind?: StakeholderPrincipalKind | null;
  toast: ToastShellState;
  onToastClose: () => void;
  routes: PublicAppRoute[];
}

export function AppShell({
  shell,
  device,
  isMobileBypassed,
  activePrincipalKind = null,
  toast,
  onToastClose,
  routes,
}: AppShellProps) {
  const [introComplete] = useState(true);
  const announcement = useAnnouncementDismissal(shell.showAnnouncementBar, device.isMobile);
  const stakeholderPrincipal = useStakeholderPrincipal();
  const effectivePrincipalKind = activePrincipalKind ?? stakeholderPrincipal.principalKind;
  const mobileGateExempt = isMobileExemptStakeholderKind(effectivePrincipalKind);

  return (
    <>
      <ConnectionStatusBanner />

      {device.isMobile && !isMobileBypassed && !mobileGateExempt && shell.isDashboardPage ? (
        <MobileRestriction />
      ) : null}

      <Notification {...toast} onClose={onToastClose} />

      <ScrollToTop />
      <RouteMetaProvider />
      <AuthNavigationBridge />

      {announcement.visible ? (
        <div data-ph-safe="">
          <DesignPartnerAnnouncementBar onDismiss={announcement.dismiss} />
        </div>
      ) : null}

      {shell.showGlobalNav ? (
        <div data-ph-safe="">
          <Navbar
            _introComplete={introComplete}
            sideOffset={0}
            topOffset={announcement.visible ? ANNOUNCEMENT_BAR_HEIGHT : 0}
          />
        </div>
      ) : null}

      <div
        data-testid="app-shell-frame"
        data-ph-safe={shell.replaySafeMarketingPage ? '' : undefined}
        style={shellFrameStyle(announcement.visible, shell.isDashboardPage)}
      >
        <Suspense
          fallback={
            <div
              role="status"
              aria-label="Loading"
              data-testid="app-shell-suspense-fallback"
              style={{
                minHeight: '100vh',
                width: '100%',
                background: shell.needsNonprofitDirectory
                  ? 'var(--ml-color-bg-app, #0c1017)'
                  : 'var(--ml-color-bg-app, #faf8f4)',
              }}
            >
              <span className="sr-only">LOADING...</span>
            </div>
          }
        >
          <SentryAppRoutes routes={routes} />
        </Suspense>

        {shell.showFooter ? (
          <div data-ph-safe="">
            <Footer />
          </div>
        ) : null}
      </div>

      <CookieConsentBanner />
    </>
  );
}
