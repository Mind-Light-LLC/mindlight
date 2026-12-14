import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RouteShellMeta } from '@/app/shell/routeShell';

let shouldSuspend = true;
const neverResolves = new Promise<void>(() => {});

vi.mock('@features/auth', () => ({ AuthNavigationBridge: () => null }));
vi.mock('@components/ui/layout/ConnectionStatusIndicator', () => ({ default: () => null }));
vi.mock('@components/ui/layout/MobileRestriction', () => ({
  default: () => <div data-testid="mobile-restriction-gate">Desktop Required</div>,
}));
vi.mock('@components/ui/Notification', () => ({ default: () => null }));
vi.mock('@components/ui/CookieConsentBanner', () => ({ default: () => null }));
vi.mock('@components/ui/ScrollToTop', () => ({ default: () => null }));
vi.mock('@components/ui/RouteMetaProvider', () => ({ default: () => null }));
vi.mock('@components/ui/layout/Navbar', () => ({ default: () => null }));
vi.mock('@components/ui/layout/Footer', () => ({ default: () => null }));
vi.mock('@features/design-partner', () => ({
  ANNOUNCEMENT_BAR_HEIGHT: 40,
  DesignPartnerAnnouncementBar: () => null,
  useAnnouncementDismissal: () => ({ visible: false, dismiss: vi.fn() }),
}));
vi.mock('@/app/routes/SentryAppRoutes', () => ({
  SentryAppRoutes: () => {
    if (shouldSuspend) {
      throw neverResolves;
    }
    return <div data-testid="routed-page">Ready</div>;
  },
}));

import { AppShell } from './AppShell';

const makeShell = (isDashboardPage: boolean): RouteShellMeta => ({
  isDashboardPage,
  isMinimalShellRoute: isDashboardPage,
  showAnnouncementBar: false,
  showGlobalNav: !isDashboardPage,
  showFooter: !isDashboardPage,
});

describe('AppShell Suspense fallback', () => {
  it('renders a warm scene-aligned fallback on dashboard reloads without legacy black/gold splash', () => {
    shouldSuspend = true;
    render(
      <AppShell
        shell={makeShell(true)}
        device={{ isMobile: false }}
        isMobileBypassed={false}
        toast={{ message: '', type: 'info', isOpen: false }}
        onToastClose={vi.fn()}
        routes={[]}
      />,
    );

    const frame = screen.getByTestId('app-shell-frame');
    expect(frame.style.background).toBe('var(--ml-color-bg-app, #faf8f4)');
    const status = screen.getByRole('status', { name: 'Loading' });
    expect(status).toHaveAttribute('data-testid', 'app-shell-suspense-fallback');
    expect(status.style.background).toBe('var(--ml-color-bg-app, #faf8f4)');
    expect(status.style.minHeight).toBe('100vh');
    expect(status.style.width).toBe('100%');
    expect(screen.getByText('LOADING...')).toHaveClass('sr-only');
  });

  it('renders the warm Morning-light fallback on public routes and dark fallback only on map routes', () => {
    shouldSuspend = true;
    const { rerender } = render(
      <AppShell
        shell={makeShell(false)}
        device={{ isMobile: false }}
        isMobileBypassed={false}
        toast={{ message: '', type: 'info', isOpen: false }}
        onToastClose={vi.fn()}
        routes={[]}
      />,
    );

    const frame = screen.getByTestId('app-shell-frame');
    expect(frame.style.background).toBe('');
    expect(frame).not.toHaveAttribute('data-ph-safe');
    const status = screen.getByRole('status', { name: 'Loading' });
    expect(status.style.background).toBe('var(--ml-color-bg-app, #faf8f4)');

    rerender(
      <AppShell
        shell={{ ...makeShell(false), needsNonprofitDirectory: true }}
        device={{ isMobile: false }}
        isMobileBypassed={false}
        toast={{ message: '', type: 'info', isOpen: false }}
        onToastClose={vi.fn()}
        routes={[]}
      />,
    );
    expect(screen.getByRole('status', { name: 'Loading' }).style.background).toBe(
      'var(--ml-color-bg-app, #0c1017)',
    );
  });

  it('sets data-ph-safe on app-shell-frame only when replaySafeMarketingPage is true', () => {
    shouldSuspend = true;
    render(
      <AppShell
        shell={{ ...makeShell(false), replaySafeMarketingPage: true }}
        device={{ isMobile: false }}
        isMobileBypassed={false}
        toast={{ message: '', type: 'info', isOpen: false }}
        onToastClose={vi.fn()}
        routes={[]}
      />,
    );
    expect(screen.getByTestId('app-shell-frame')).toHaveAttribute('data-ph-safe', '');
  });
});

describe('AppShell MobileRestriction stakeholder exemptions (VS-020)', () => {
  it('exempts donor, board, and beneficiary hats from MobileRestriction on mobile dashboard routes', () => {
    shouldSuspend = false;
    for (const kind of ['donor', 'board', 'beneficiary'] as const) {
      const { unmount } = render(
        <AppShell
          shell={makeShell(true)}
          device={{ isMobile: true }}
          isMobileBypassed={false}
          activePrincipalKind={kind}
          toast={{ message: '', type: 'info', isOpen: false }}
          onToastClose={vi.fn()}
          routes={[]}
        />,
      );
      expect(screen.queryByTestId('mobile-restriction-gate')).toBeNull();
      unmount();
    }
  });

  it('keeps MobileRestriction active for nonprofit, foundation, corporate, and null hats on mobile', () => {
    shouldSuspend = false;
    for (const kind of ['nonprofit', 'foundation', 'corporate', null] as const) {
      const { unmount } = render(
        <AppShell
          shell={makeShell(true)}
          device={{ isMobile: true }}
          isMobileBypassed={false}
          activePrincipalKind={kind}
          toast={{ message: '', type: 'info', isOpen: false }}
          onToastClose={vi.fn()}
          routes={[]}
        />,
      );
      expect(screen.getByTestId('mobile-restriction-gate')).toBeInTheDocument();
      unmount();
    }
  });
});
