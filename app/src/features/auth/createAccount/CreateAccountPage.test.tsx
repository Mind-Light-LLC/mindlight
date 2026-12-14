import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrincipalMembership } from '@api/domains/stakeholderPrincipals';
import CreateAccountPage from './CreateAccountPage';

const authState = vi.hoisted(() => ({
  user: null as { id?: string; email?: string } | null,
  loading: false,
  signOut: vi.fn(),
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
}));

const authSessionState = vi.hoisted(() => ({
  authProviderActive: true,
}));

const principalState = vi.hoisted(() => ({
  memberships: [] as PrincipalMembership[],
  switchPrincipal: vi.fn(),
  refreshMemberships: vi.fn(),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => authState,
  useAuthSession: () => authSessionState,
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: null, fetchProfile: vi.fn() }),
}));

vi.mock('@contexts/StakeholderPrincipalContext', async () => {
  const actual = await vi.importActual<typeof import('@contexts/StakeholderPrincipalContext')>(
    '@contexts/StakeholderPrincipalContext',
  );
  return {
    ...actual,
    useStakeholderPrincipal: () => ({
      ...actual.INERT_STAKEHOLDER_PRINCIPAL,
      memberships: principalState.memberships,
      switchPrincipal: principalState.switchPrincipal,
      refreshMemberships: principalState.refreshMemberships,
    }),
  };
});

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));

function Probe({ label }: { label: string }) {
  const { search } = useLocation();
  return (
    <div>
      {label}
      {search}
    </div>
  );
}

function renderAt(
  entry: string | { pathname: string; search?: string; state?: Record<string, unknown> },
) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/create-account" element={<CreateAccountPage />} />
        <Route path="/onboarding" element={<Probe label="ONBOARDING CHAIN" />} />
        <Route path="/dashboard" element={<Probe label="DASHBOARD" />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('CreateAccountPage', () => {
  beforeEach(() => {
    authState.user = null;
    authState.loading = false;
    authSessionState.authProviderActive = true;
    principalState.memberships = [];
    principalState.switchPrincipal.mockReset().mockResolvedValue(true);
    principalState.refreshMemberships.mockReset().mockResolvedValue(undefined);
    vi.clearAllMocks();
  });

  it('starts on Step 1 (Your role) before sign-in, then advances to Step 2 (Sign in) when a role is picked', () => {
    renderAt('/create-account');

    expect(screen.getByTestId('onboarding-step-role')).toHaveAttribute('data-step-state', 'active');
    expect(screen.getByTestId('relationship-question')).toBeInTheDocument();
    expect(screen.queryByTestId('stakeholder-google-btn')).toBeNull();

    fireEvent.click(screen.getByTestId('relationship-give'));

    expect(screen.getByTestId('onboarding-step-role')).toHaveAttribute('data-step-state', 'done');
    expect(screen.getByTestId('onboarding-step-signin')).toHaveAttribute(
      'data-step-state',
      'active',
    );
    expect(screen.getByTestId('stakeholder-google-btn')).toBeInTheDocument();
    expect(screen.getByLabelText(/Email address/i)).toHaveAttribute(
      'placeholder',
      'you@example.com',
    );
  });

  it('lets the user go back from Step 2 (Sign in) to Step 1 (Your role) via Back button or Change role', () => {
    renderAt('/create-account?type=beneficiary');

    expect(screen.getByTestId('onboarding-step-signin')).toHaveAttribute(
      'data-step-state',
      'active',
    );
    fireEvent.click(screen.getByTestId('onboarding-back-btn'));
    expect(screen.getByTestId('onboarding-step-role')).toHaveAttribute('data-step-state', 'active');
    expect(screen.getByTestId('relationship-question')).toBeInTheDocument();
  });

  it('walks a signed-in nonprofit through What we found verification and shows the smooth workspace opening screen', async () => {
    authState.user = { id: 'user-1', email: 'avery@example.org' };
    renderAt('/create-account');

    fireEvent.click(screen.getByTestId('relationship-nonprofit'));
    expect(screen.getByTestId('onboarding-step-workspace')).toHaveAttribute(
      'data-step-state',
      'active',
    );
    expect(screen.queryByTestId('stakeholder-role-door-picker')).toBeNull();
    expect(screen.getByTestId('nonprofit-verification-step')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /What we found about your nonprofit/i }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Nonprofit organization'), {
      target: { value: 'Narika Community Support' },
    });
    fireEvent.change(screen.getByLabelText(/Street address/i), {
      target: { value: '39155 Liberty St' },
    });
    fireEvent.change(screen.getByLabelText(/City/i), {
      target: { value: 'Fremont' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Board Member / Officer' }));
    fireEvent.click(screen.getByTestId('verify-org-confirm-checkbox'));
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));

    expect(await screen.findByTestId('workspace-opening-screen')).toBeInTheDocument();
    expect(screen.getByText(/Opening Narika Community Support/i)).toBeInTheDocument();
    expect(await screen.findByText(/DASHBOARD/, {}, { timeout: 2500 })).toBeInTheDocument();
  });

  it('shows existing workspaces and roles for a returning multi-workspace user and opens the chosen one', async () => {
    authState.user = { id: 'user-dishant', email: 'dpujara@mindlight.studio' };
    principalState.memberships = [
      {
        id: 'mem-np-1',
        principalId: 'prin-np-1',
        userId: 'user-dishant',
        roleTier: 'owner',
        isDefault: true,
        principal: {
          id: 'prin-np-1',
          principalKind: 'nonprofit',
          displayName: 'Mind Light Test Nonprofit',
          linkedNonprofitId: 'np-1',
        },
      } as PrincipalMembership,
      {
        id: 'mem-board-2',
        principalId: 'prin-board-2',
        userId: 'user-dishant',
        roleTier: 'member',
        isDefault: false,
        principal: {
          id: 'prin-board-2',
          principalKind: 'board',
          displayName: 'Narika Board',
          linkedNonprofitId: null,
        },
      } as PrincipalMembership,
    ];

    renderAt('/create-account');

    expect(screen.getByTestId('onboarding-step-workspace')).toHaveAttribute(
      'data-step-state',
      'active',
    );
    expect(screen.getByTestId('existing-workspaces-hub')).toBeInTheDocument();
    expect(screen.getByText('Mind Light Test Nonprofit')).toBeInTheDocument();
    expect(screen.getByText('Nonprofit · Owner')).toBeInTheDocument();
    expect(screen.getByText('Narika Board')).toBeInTheDocument();
    expect(screen.getByText('Board member · Member')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('open-membership-mem-board-2'));

    await waitFor(() => {
      expect(principalState.switchPrincipal).toHaveBeenCalledWith('mem-board-2');
    });
    expect(screen.getByTestId('workspace-opening-screen')).toBeInTheDocument();
    expect(await screen.findByText(/DASHBOARD/, {}, { timeout: 2500 })).toBeInTheDocument();
  });

  it('holds on a loading state instead of flashing Step 1 while the session resolves', () => {
    authState.loading = true;
    renderAt('/create-account');

    expect(screen.queryByTestId('relationship-question')).toBeNull();
    expect(screen.queryByTestId('stakeholder-google-btn')).toBeNull();
  });

  it('advances directly to Step 2 sign-in and pre-fills organization details when landingPick is passed', () => {
    renderAt({
      pathname: '/create-account',
      state: {
        landingPick: { ein: '94-1234567', name: 'Narika' },
      },
    });
    expect(screen.getByTestId('onboarding-step-signin')).toHaveAttribute(
      'data-step-state',
      'active',
    );
    expect(
      screen.getByRole('heading', { name: /Sign in as Nonprofit Organization/i }),
    ).toBeInTheDocument();
  });

  it('lets signed-in ?type=nonprofit toggle to the registry search panel and return to verification', () => {
    authState.user = { id: 'user-1', email: 'ed@narika.org' };
    renderAt('/create-account?type=nonprofit');
    expect(screen.getByTestId('nonprofit-verification-step')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('org-search-toggle-btn'));
    expect(screen.getByTestId('nonprofit-ein-claim-step')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('nonprofit-continue-ein-claim-btn'));
    expect(screen.getByTestId('nonprofit-verification-step')).toBeInTheDocument();
  });

  it('holds the redirect while ?newWorkspace=1 is still deciding on the session', () => {
    authState.loading = true;
    renderAt('/create-account?newWorkspace=1');
    expect(screen.getByText(/Preparing a fresh workspace signup/i)).toBeInTheDocument();
    expect(screen.queryByText(/ONBOARDING CHAIN/)).toBeNull();
  });
});
