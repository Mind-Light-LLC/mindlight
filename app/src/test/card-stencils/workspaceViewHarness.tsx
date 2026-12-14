import { Suspense, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, vi } from 'vitest';
import { ConfirmDialogProvider } from '@components/ui/ConfirmDialog';
import { ToastProvider } from '@components/ui/Toast';
import { WorkspaceDataProvider } from '@contexts/WorkspaceDataContext';
import {
  WorkspaceCardPage,
  createLocalCardLayoutStore,
  type CardPage,
  type cardRegistry,
} from '@features/widgets';
import { assertStencilInvariants } from './stencilTestHarness';

const GRID_PAGES = 'home,campaigns,events,team,memory,verification,grants,programs,donors,finances';
const DEFAULT_FLAGS: Record<string, boolean> = {
  ...Object.fromEntries(GRID_PAGES.split(',').map((w) => [`${w}.card_grid`, true])),
  'verification.eligibility_grid': false,
  'financials.disbursements': false,
};

const DEFAULT_STATE = {
  nonprofitId: 'np-e2e-1',
  nonprofitName: 'Oak Street Community Services',
  userId: 'user-e2e-1',
  userRole: 'executive_director' as string | null,
  isDemoMode: false,
  isFree: false,
  isWorkspaceReadOnly: false,
  showPremiumModuleExplainer: false,
};

type WorkspaceHarnessConfig = typeof DEFAULT_STATE & { flags: Record<string, boolean> };
const workspaceHarnessState: WorkspaceHarnessConfig = {
  ...DEFAULT_STATE,
  flags: { ...DEFAULT_FLAGS },
};

export function resetWorkspaceHarness(overrides: Partial<WorkspaceHarnessConfig> = {}): void {
  const { flags, ...rest } = overrides;
  Object.assign(workspaceHarnessState, {
    ...DEFAULT_STATE,
    ...rest,
    flags: { ...DEFAULT_FLAGS, ...flags },
  });
  window.localStorage.clear();
  window.sessionStorage.clear();
}

export function readHarnessFlag(key: string): boolean {
  return workspaceHarnessState.flags[key] === true;
}

export function buildWorkspaceContextValue() {
  const s = workspaceHarnessState;
  const leadership =
    s.userRole === 'executive_director' || s.userRole === 'founder' || s.userRole === 'admin';
  return {
    userRole: s.userRole,
    userCapabilities: [],
    isAdminOrFounder: leadership,
    isDemoMode: s.isDemoMode,
    isFree: s.isFree,
    isWorkspaceReadOnly: s.isWorkspaceReadOnly,
    showPremiumModuleExplainer: s.showPremiumModuleExplainer,
    hasCapability: () => leadership,
    setDashboardTab: vi.fn(),
    nonprofit: { id: s.nonprofitId, name: s.nonprofitName, plan_type: 'pro' },
  };
}

export function buildAuthContextValue() {
  return {
    user: {
      id: workspaceHarnessState.userId,
      email: 'director@mindlight.studio',
      email_confirmed_at: '2026-11-01T12:00:00Z',
    },
    loading: false,
    userType: 'nonprofit_admin',
    isNonprofitAdmin: true,
    isDonor: false,
    isPlatformAdmin: false,
    isVolunteer: false,
  };
}

export function buildProfileContextValue() {
  return {
    profile: {
      id: workspaceHarnessState.userId,
      full_name: 'Elena Martinez',
      email: 'director@mindlight.studio',
      user_type: 'nonprofit_admin',
      nonprofit_id: workspaceHarnessState.nonprofitId,
      phone_verified_at: '2026-11-02T12:00:00Z',
    },
    profileLoading: false,
    fetchProfile: vi.fn().mockResolvedValue(null),
    clearProfile: vi.fn(),
  };
}

const QUERY_OPTS = {
  queries: { retry: false, gcTime: 0, staleTime: Infinity },
  mutations: { retry: false },
};

function createHarnessQueryClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: QUERY_OPTS });
  const orgId = workspaceHarnessState.nonprofitId;
  if (orgId && orgId !== 'unclaimed-user-dashboard') {
    client.setQueryData(['workspace', orgId, 'orgFeatureFlags'], {
      flags: { ...workspaceHarnessState.flags },
      overrides: { ...workspaceHarnessState.flags },
    });
  }
  return client;
}

const EMPTY_LISTS = {
  events: [],
  donations: [],
  volunteers: [],
  invitations: [],
  rsvps: [],
  tickets: [],
};
const NP_BASE = { plan_type: 'pro', status: 'active', ein: '94-3210987' };

export function WorkspaceHarnessProviders({
  children,
  initialEntries = ['/'],
}: {
  readonly children: ReactNode;
  readonly initialEntries?: string[];
}) {
  const { nonprofitId: id, nonprofitName: name, userId, userRole } = workspaceHarnessState;
  const nonprofit = id
    ? { id, name, ...NP_BASE, verification_status: 'fully_verified', owner_id: userId }
    : null;
  return (
    <QueryClientProvider client={createHarnessQueryClient()}>
      <MemoryRouter initialEntries={initialEntries}>
        <ToastProvider>
          <ConfirmDialogProvider>
            <WorkspaceDataProvider
              nonprofit={nonprofit}
              user={{ id: userId, email: 'director@mindlight.studio' }}
              profile={{ user_type: 'nonprofit_admin' }}
              team={[{ profile_id: userId, role: userRole }]}
              {...EMPTY_LISTS}
              refresh={vi.fn()}
            >
              {children}
            </WorkspaceDataProvider>
          </ConfirmDialogProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

export function renderWorkspaceCardHost(
  registry: ReturnType<typeof cardRegistry>,
  defaults: Parameters<typeof WorkspaceCardPage>[0]['defaults'],
  orgKey: string,
  options: { readonly title?: string; readonly onBuildWithPhil?: () => void } = {},
) {
  const store = createLocalCardLayoutStore();
  function Host() {
    const [openCard, setOpenCard] = useState<string | null>(null);
    return (
      <Suspense fallback={null}>
        <WorkspaceCardPage
          registry={registry}
          defaults={defaults}
          store={store}
          orgKey={orgKey}
          viewer={{ tier: 0, role: 'founder' }}
          label="Workspace cards"
          title={options.title}
          openCard={openCard}
          onOpenCardChange={setOpenCard}
          onBuildWithPhil={options.onBuildWithPhil}
        />
      </Suspense>
    );
  }
  return render(<Host />);
}

const VALID_FRAME_STATES = new Set('loading,error,not-connected,empty,ready,stale'.split(','));

export function assertWorkspaceCardsHealthy(
  container: HTMLElement,
  expectedPages?: readonly CardPage[],
): { articles: number; stencils: number } {
  const articles = [...container.querySelectorAll<HTMLElement>('article[data-page]')];
  for (const article of articles) {
    const page = article.getAttribute('data-page') ?? '';
    expect(page.length).toBeGreaterThan(0);
    if (expectedPages && expectedPages.length > 0) {
      expect(expectedPages).toContain(page as CardPage);
    }
    const state = article.getAttribute('data-state') ?? '';
    expect(VALID_FRAME_STATES.has(state)).toBe(true);
    const text = article.textContent ?? '';
    expect(text).not.toContain('\u2014');
    expect(text).not.toMatch(/\bNaN\b|\bundefined\b/);
  }
  const stencils = assertStencilInvariants(container);
  return { articles: articles.length, stencils };
}
