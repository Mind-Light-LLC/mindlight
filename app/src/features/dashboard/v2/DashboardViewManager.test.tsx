import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, beforeEach, vi } from 'vitest';

/**
 * The mount matrix: given a tab id, which workspace body renders, and do the
 * access gates fire.
 *
 * WHY THIS EXISTS. DashboardViewManager routes every workspace in the product
 * through one hand-written switch, and until now had NO test of its own
 * (NonprofitDashboardV2.test mocks it wholesale). The workspace-descriptor
 * refactor replaces that switch with a registry, so this file is the harness
 * that proves the replacement dispatches identically. Nothing below asserts on
 * what a workspace RENDERS, only on which one is chosen: the bodies are mocked
 * so this stays a routing test and the real views keep their own suites.
 *
 * The four special routes are the ones a naive registry would silently drop,
 * so each is pinned explicitly: home aliases, `settings:<panel>`,
 * `grants:<applicationId>`, and `programs:workspace:<programId>`.
 */

// Real parser, not a hand-copied one: the prefix is `programs:workspace:` and a
// mock that guessed `programs:<id>` would pass while production broke.
import { buildProgramWorkspaceTabId } from '@lib/programWorkspace.constants';

// vi.hoisted, because vi.mock factories are lifted above ordinary top-level
// consts and would hit `stub` in its temporal dead zone.
const { stub } = vi.hoisted(() => ({
  stub: (testId: string) =>
    function Stub(props: Record<string, unknown>) {
      return <div data-testid={testId} data-props={JSON.stringify(props ?? {})} />;
    },
}));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...rest }: any) => {
      const { initial, animate, exit, transition, whileTap, layoutId, ...safe } = rest;
      return <div {...safe}>{children}</div>;
    },
  },
}));

vi.mock('@components/ui/workspace', () => ({
  WorkspaceTabTransition: ({ children }: any) => <>{children}</>,
}));

vi.mock('@components/ui/ViewErrorBoundary', () => ({
  default: ({ children }: any) => <>{children}</>,
}));

vi.mock('./views/LockedView', () => ({ default: stub('locked-view') }));
vi.mock('./views/video-projects/VideoProjectsView', () => ({ default: stub('client-portal') }));
vi.mock('./views/platform-admin/PlatformAdminView', () => ({ default: stub('platform-admin') }));

// Home resolves after a real delay so the pending-state test below can catch
// the Suspense fallback on the first render. Every other body resolves at once.
vi.mock('@features/home', async () => {
  await new Promise((resolve) => setTimeout(resolve, 40));
  return { HomeView: stub('home') };
});
vi.mock('@features/grants', () => ({ GrantsView: stub('grants') }));
vi.mock('@features/settings', () => ({ SettingsView: stub('settings') }));
vi.mock('@features/campaigns', () => ({ CampaignsView: stub('campaigns') }));
vi.mock('@features/financials', () => ({ FinancialsView: stub('financials') }));
vi.mock('@features/team', () => ({
  TeamView: stub('team'),
  TeamChatView: stub('team-chat'),
}));
vi.mock('@features/events', () => ({ EventsView: stub('events') }));
vi.mock('@features/donors', () => ({ DonorsView: stub('donors') }));
vi.mock('@features/map', () => ({ DiscoveryMapWorkspaceView: stub('discovery-map') }));
vi.mock('@features/verification', () => ({ VerificationView: stub('verification') }));

// Phil supplies BOTH a body and the accent lookup the manager uses for the
// entrance wash, so one mock has to carry both.
vi.mock('@features/phil', () => {
  const NAV_ITEMS = [
    { id: 'home', label: 'Home' },
    { id: 'client-portal', label: 'Video Projects', requiredCapability: 'video_client' },
  ];
  return {
    PhilView: stub('phil'),
    accentForTab: () => '#D4AF37',
    NAV_ITEMS,
    // DashboardFrame/constants re-exports all three from this barrel.
    FEATURED_SERVICES: NAV_ITEMS,
    WORKSPACE_NAV_ITEMS: [],
  };
});

vi.mock('@features/programs', () => ({
  ProgramsView: stub('programs'),
}));

const workspaceState: { allowedTabs: string[] | null } = { allowedTabs: null };
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ allowedTabs: workspaceState.allowedTabs }),
}));

import { DashboardViewManager } from './DashboardViewManager';

const NONPROFIT = { id: 'np-1', name: 'Test Org', plan_type: 'free', owner_id: 'u-1' };

function renderTab(activeTab: string, overrides: Record<string, unknown> = {}) {
  return render(
    <DashboardViewManager
      activeTab={activeTab}
      setActiveTab={vi.fn()}
      nonprofit={NONPROFIT}
      // Deliberately NOT an @example / @test address: the capability gate
      // bypasses any email containing either word (see the bypass test below),
      // so a fixture using one would make every gate assertion vacuous.
      user={{ id: 'u-1', email: 'director@riverside.org' }}
      profile={{ user_type: 'nonprofit_admin', capabilities: [] }}
      team={[{ profile_id: 'u-1', role: 'member' }]}
      events={[]}
      donations={[]}
      volunteers={[]}
      rsvps={[]}
      tickets={[]}
      onRefresh={vi.fn()}
      setSelectedEventId={vi.fn()}
      selectedEventId={null}
      handleEventPhotoUpload={vi.fn()}
      navigate={vi.fn()}
      initialLandingTab="home"
      onOpenFiles={vi.fn()}
      {...overrides}
    />,
  );
}

const propsOf = (testId: string) =>
  JSON.parse(screen.getByTestId(testId).getAttribute('data-props') || '{}');

/** Wait for a lazy body to mount, then read the props it received. */
const propsAfterMount = async (testId: string) => {
  await screen.findByTestId(testId);
  return propsOf(testId);
};

beforeEach(() => {
  workspaceState.allowedTabs = null;
});

describe('DashboardViewManager — pending body', () => {
  // Pinned because the fallback used to be `null`: every workspace switch
  // painted a blank frame until the lazy chunk arrived, which read as the tab
  // having nothing to show. A body-shaped skeleton is the honest pending state.
  //
  // First in the file on purpose. React.lazy caches a resolved chunk at module
  // scope, so only the FIRST render of a body ever suspends; a later test would
  // find Home already resolved and pass for the wrong reason (or fail to see a
  // fallback at all). The Home mock above delays so this first render pends.
  it('renders a calm status region without shimmer skeleton bars while a lazy body is pending', async () => {
    renderTab('home');
    const pending = screen.getByRole('status', { name: /Loading Home/ });
    expect(pending).toHaveAttribute('aria-busy', 'true');
    expect(pending.closest('[data-surface-state]')).toHaveAttribute(
      'data-surface-state',
      'loading',
    );
    expect(pending.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(screen.queryByTestId('home')).toBeNull();

    expect(await screen.findByTestId('home')).toBeTruthy();
    expect(screen.queryByRole('status', { name: /Loading Home/ })).toBeNull();
  });
});

describe('DashboardViewManager — mount matrix', () => {
  it.each([
    ['home', 'home'],
    ['campaigns', 'campaigns'],
    ['programs', 'programs'],
    ['donors', 'donors'],
    ['client-portal', 'client-portal'],
    ['platform-admin', 'platform-admin'],
    ['financials', 'financials'],
    ['events', 'events'],
    ['discovery-map', 'discovery-map'],
    ['verification', 'verification'],
    ['team', 'team'],
    // Team Chat is its own workspace since 2026-11-16, served by the team barrel.
    ['team-chat', 'team-chat'],
    ['phil', 'phil'],
  ])('routes %s to its own workspace body', async (tabId, testId) => {
    // Viewed as a platform admin so every access gate passes: this block tests
    // DISPATCH only. Denial is covered on its own below, and mixing the two
    // would mean a routing regression could hide behind a gate.
    renderTab(tabId, { profile: { user_type: 'platform_admin', capabilities: [] } });
    // findBy, not getBy: bodies are React.lazy behind Suspense now, which is a
    // correctness requirement rather than an optimisation (a static registry
    // import would recreate the boot cycle), so every mount is asynchronous.
    expect(await screen.findByTestId(testId)).toBeTruthy();
  });

  it('falls back to a not-found panel for an unknown tab', () => {
    renderTab('does-not-exist');
    expect(screen.getByText('Module Not Found')).toBeTruthy();
  });
});

describe('DashboardViewManager — parameterised routes', () => {
  it('routes bare settings with no panel preselected', async () => {
    renderTab('settings');
    expect((await propsAfterMount('settings')).initialPanel).toBeUndefined();
  });

  it('threads the panel out of settings:<panel>', async () => {
    renderTab('settings:integrations');
    expect((await propsAfterMount('settings')).initialPanel).toBe('integrations');
  });

  it('passes the whole tab string to Grants so deep links hydrate', async () => {
    renderTab('grants:app-42');
    expect((await propsAfterMount('grants')).routeTabId).toBe('grants:app-42');
  });

  it('routes bare grants to the portfolio', async () => {
    renderTab('grants');
    expect((await propsAfterMount('grants')).routeTabId).toBe('grants');
  });

  // D1.5b: a `<workspace>:<subTab>` address reaches EVERY body as routeTabId,
  // which is what lets Phil's `team:directory` land on Staffing instead of chat.
  it.each([
    ['team:directory', 'team'],
    ['donors:segments', 'donors'],
    ['events:calendar', 'events'],
    ['discovery-map:public-profile', 'discovery-map'],
    ['programs:templates', 'programs'],
    ['financials:spending:inbox', 'financials'],
  ])('threads %s to its body as routeTabId', async (tabId, testId) => {
    renderTab(tabId, { profile: { user_type: 'platform_admin', capabilities: [] } });
    expect((await propsAfterMount(testId)).routeTabId).toBe(tabId);
  });

  it('routes a program-scoped tab to Programs with the full routeTabId', async () => {
    const scopedTab = buildProgramWorkspaceTabId('prog-7');
    renderTab(scopedTab);
    expect((await propsAfterMount('programs')).routeTabId).toBe(scopedTab);
  });

  it('routes bare programs to the Programs workspace', async () => {
    renderTab('programs');
    expect(await screen.findByTestId('programs')).toBeTruthy();
  });
});

describe('DashboardViewManager — access gates', () => {
  it('locks a tab outside the member allowlist', () => {
    workspaceState.allowedTabs = ['home', 'phil'];
    renderTab('financials');
    expect(screen.getByTestId('locked-view')).toBeTruthy();
    expect(screen.queryByTestId('financials')).toBeNull();
  });

  it('allows a tab inside the allowlist', async () => {
    workspaceState.allowedTabs = ['home', 'financials'];
    renderTab('financials');
    expect(await screen.findByTestId('financials')).toBeTruthy();
  });

  it('locks a capability-gated tab the viewer lacks', () => {
    renderTab('client-portal');
    expect(screen.getByTestId('locked-view')).toBeTruthy();
  });

  it('opens a capability-gated tab when the viewer holds the capability', async () => {
    renderTab('client-portal', {
      profile: { user_type: 'member', capabilities: ['video_client'] },
    });
    // Awaited like every other body assertion. A synchronous getBy passes here
    // ONLY because an earlier test already resolved this lazy chunk, which
    // makes it order-dependent and green for the wrong reason.
    expect(await screen.findByTestId('client-portal')).toBeTruthy();
  });

  it('lets org leadership bypass the capability gate', async () => {
    renderTab('client-portal', { team: [{ profile_id: 'u-1', role: 'founder' }] });
    expect(await screen.findByTestId('client-portal')).toBeTruthy();
  });

  it('lets a platform admin bypass the capability gate', async () => {
    renderTab('client-portal', { profile: { user_type: 'platform_admin', capabilities: [] } });
    expect(await screen.findByTestId('client-portal')).toBeTruthy();
  });

  // The allowlist is checked BEFORE capabilities, so a tab that fails both
  // reports the allowlist denial. A registry that reordered them would change
  // which back-link the locked view offers.
  it('checks the allowlist before the capability gate', () => {
    workspaceState.allowedTabs = ['home'];
    renderTab('client-portal');
    expect(propsOf('locked-view').tabId).toBe('client-portal');
  });

  /**
   * Test and QA accounts bypass the capability gate so CI and demo runs can
   * reach gated tabs. Narrowed 2026-08-04 from a bare substring match: see
   * `@lib/auth/isTestAccount` for why "greatestlakes.org" used to qualify.
   */
  it('bypasses the capability gate for reserved test domains and QA tags', async () => {
    renderTab('client-portal', { user: { id: 'u-1', email: 'someone@example.org' } });
    expect(await screen.findByTestId('client-portal')).toBeTruthy();

    renderTab('client-portal', { user: { id: 'u-1', email: 'qa+test@realorg.com' } });
    expect((await screen.findAllByTestId('client-portal')).length).toBeGreaterThan(0);
  });

  it('does NOT bypass for a real org whose address merely contains "test"', () => {
    renderTab('client-portal', { user: { id: 'u-1', email: 'info@greatestlakes.org' } });
    expect(screen.getByTestId('locked-view')).toBeTruthy();
    expect(screen.queryByTestId('client-portal')).toBeNull();
  });
});
