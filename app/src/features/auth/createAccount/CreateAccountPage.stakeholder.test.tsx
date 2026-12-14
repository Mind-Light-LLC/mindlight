import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLE_DOOR_DESCRIPTORS } from '@api';

const authState = vi.hoisted(() => ({
  user: null as { id?: string; email?: string } | null,
  loading: false,
  signOut: vi.fn(),
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
}));

const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
}));

const provisionMock = vi.hoisted(() => vi.fn());
const recordSignupAssentMock = vi.hoisted(() => vi.fn());
const refreshMembershipsMock = vi.hoisted(() => vi.fn());
const fetchProfileMock = vi.hoisted(() => vi.fn());

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => authState,
  useAuthSession: () => ({ authProviderActive: true }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: null, fetchProfile: fetchProfileMock }),
}));

vi.mock('@contexts/StakeholderPrincipalContext', async () => {
  const actual = await vi.importActual<typeof import('@contexts/StakeholderPrincipalContext')>(
    '@contexts/StakeholderPrincipalContext',
  );
  return {
    ...actual,
    useStakeholderPrincipal: () => ({
      ...actual.INERT_STAKEHOLDER_PRINCIPAL,
      refreshMemberships: refreshMembershipsMock,
    }),
  };
});

vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMocks,
}));

vi.mock('@api', async () => {
  const actual = await vi.importActual<typeof import('@api')>('@api');
  return {
    ...actual,
    provisionRoleDoorPrincipal: (...args: unknown[]) => provisionMock(...args),
    legalAssentApi: {
      ...actual.legalAssentApi,
      recordSignupAssent: (...args: unknown[]) => recordSignupAssentMock(...args),
    },
  };
});

import CreateAccountPage from './CreateAccountPage';

function RouteProbe({ name }: { name: string }) {
  const loc = useLocation();
  return <div data-testid={`landed-${name}`}>{`${name}:${loc.pathname}${loc.search}`}</div>;
}

function renderCreateAccount(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/create-account" element={<CreateAccountPage />} />
        <Route path="/onboarding" element={<RouteProbe name="onboarding" />} />
        <Route path="/dashboard" element={<RouteProbe name="dashboard" />} />
        <Route path="/login" element={<RouteProbe name="login" />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('CreateAccountPage 6-stakeholder role doors and fast onboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    provisionMock.mockReset();
    authState.user = null;
    authState.loading = false;
    recordSignupAssentMock.mockResolvedValue({ data: true, error: null });
    refreshMembershipsMock.mockResolvedValue(undefined);
    fetchProfileMock.mockResolvedValue(null);
  });

  it('shows role-specific verification and multiple positions for corporate CSR without the 6-role picker', () => {
    authState.user = { id: 'user-nav-1', email: 'impact@pacificlabs.com' };
    renderCreateAccount('/create-account?type=corporate');

    expect(screen.queryByTestId('stakeholder-role-door-picker')).toBeNull();
    expect(
      screen.getByRole('heading', { name: /Tell us about your company and impact program/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Industry \/ Sector/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Head of CSR / Social Impact' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ESG / Sustainability Lead' })).toBeInTheDocument();
  });

  it('maps legacy ?type=funder to the foundation door via parseRoleDoorQuery', () => {
    renderCreateAccount('/create-account?type=funder');
    expect(
      screen.getByRole('heading', { name: /Sign in as Foundation & Grantmaker/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(ROLE_DOOR_DESCRIPTORS.foundation.summary)).toBeInTheDocument();
  });

  it('provisions an authenticated corporate CSR principal in 30 seconds with annual matching cap and routes straight to /dashboard', async () => {
    authState.user = { id: 'user-corp-1', email: 'impact@pacificlabs.com' };
    provisionMock.mockResolvedValueOnce({
      data: {
        door: 'corporate',
        bootstrapMode: 'fast_principal_provision',
        landingPath: '/dashboard',
        workspaceScopeId: 'prin-corp-1',
        targetNonprofitId: null,
        principal: {
          id: 'prin-corp-1',
          principal_kind: 'corporate',
          display_name: 'Pacific Labs Impact',
        },
        membership: { id: 'mem-corp-1', principal_id: 'prin-corp-1', user_id: 'user-corp-1' },
        bilateralGrant: null,
        csrPolicy: { principal_id: 'prin-corp-1', annual_pool_cents: 5_000_000 },
      },
      error: null,
    });

    renderCreateAccount('/create-account?type=corporate');

    fireEvent.change(screen.getByLabelText(/Company or social impact team name/i), {
      target: { value: 'Pacific Labs Impact' },
    });
    fireEvent.change(screen.getByLabelText(/Annual matching pool in USD/i), {
      target: { value: '50,000' },
    });
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));

    await waitFor(() => {
      expect(provisionMock).toHaveBeenCalledWith(
        expect.objectContaining({
          door: 'corporate',
          userId: 'user-corp-1',
          displayName: 'Pacific Labs Impact',
          inviteToken: null,
          annualPoolCents: 5_000_000,
          title: 'Head of CSR / Social Impact',
        }),
      );
    });

    expect(refreshMembershipsMock).toHaveBeenCalledTimes(1);
    expect(toastMocks.success).toHaveBeenCalled();
    expect(await screen.findByTestId('workspace-opening-screen')).toBeInTheDocument();
    expect(await screen.findByTestId('landed-dashboard', {}, { timeout: 2500 })).toHaveTextContent(
      'dashboard:/dashboard',
    );
    expect(screen.queryByTestId('landed-onboarding')).toBeNull();
  });

  it('completes email OTP verification, auto-attaches ?invite=<token>, provisions a board principal, and lands on /dashboard', async () => {
    const inviteToken = 'inv_9876543210abcdef9876543210abcdef9876';
    authState.signInWithOtp.mockResolvedValueOnce({ data: {}, error: null });
    authState.verifyOtp.mockResolvedValueOnce({
      data: { user: { id: 'user-board-1' } },
      error: null,
    });
    provisionMock.mockResolvedValueOnce({
      data: {
        door: 'board',
        bootstrapMode: 'fast_principal_provision',
        landingPath: '/dashboard',
        workspaceScopeId: 'np-narika',
        targetNonprofitId: 'np-narika',
        principal: { id: 'prin-board-1', principal_kind: 'board', display_name: 'Maya Lin' },
        membership: { id: 'mem-board-1', principal_id: 'prin-board-1', user_id: 'user-board-1' },
        bilateralGrant: { id: 'grant-1', grantor_nonprofit_id: 'np-narika' },
        csrPolicy: null,
      },
      error: null,
    });

    renderCreateAccount(`/create-account?type=board&invite=${inviteToken}`);

    expect(screen.getByRole('heading', { name: /Sign in as Board Member/i })).toBeInTheDocument();
    expect(screen.getByTestId('invite-link-detected-badge')).toHaveTextContent(
      'Partner invite attached',
    );

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'Maya.Lin@Board.org' },
    });
    fireEvent.click(screen.getByTestId('stakeholder-assent-checkbox'));
    fireEvent.click(screen.getByTestId('stakeholder-send-otp-btn'));

    await waitFor(() => {
      expect(authState.signInWithOtp).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'maya.lin@board.org',
        }),
      );
    });

    fireEvent.change(screen.getByLabelText(/6-digit verification code/i), {
      target: { value: '654321' },
    });
    fireEvent.click(screen.getByTestId('stakeholder-verify-otp-btn'));

    await waitFor(() => {
      expect(authState.verifyOtp).toHaveBeenCalledWith('maya.lin@board.org', '654321', 'email');
    });

    const nameInput = await screen.findByLabelText('Nonprofit organization');
    const inviteInput = screen.getByLabelText(/Partner invite token/i) as HTMLInputElement;
    expect(inviteInput.value).toBe(inviteToken);

    fireEvent.change(nameInput, { target: { value: 'Maya Lin' } });
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));

    await waitFor(() => {
      expect(provisionMock).toHaveBeenCalledWith(
        expect.objectContaining({
          door: 'board',
          userId: 'user-board-1',
          displayName: 'Maya Lin',
          inviteToken,
          annualPoolCents: undefined,
          title: 'Board Chair / President',
        }),
      );
    });

    expect(await screen.findByTestId('workspace-opening-screen')).toBeInTheDocument();
    expect(await screen.findByTestId('landed-dashboard', {}, { timeout: 2500 })).toHaveTextContent(
      'dashboard:/dashboard',
    );
  });

  it('sends someone who volunteers to the donor door with only volunteer chosen', async () => {
    authState.user = { id: 'user-vol-1', email: 'vol@example.org' };
    provisionMock.mockResolvedValueOnce({
      data: { landingPath: '/dashboard' },
      error: null,
    });

    renderCreateAccount('/create-account');
    fireEvent.click(screen.getByTestId('relationship-volunteer'));

    expect(screen.getByTestId('stakeholder-participation-volunteer')).toBeChecked();
    expect(screen.getByTestId('stakeholder-participation-donor')).not.toBeChecked();

    fireEvent.change(screen.getByLabelText(/Your name or household giving ledger/i), {
      target: { value: 'Avery Chen' },
    });
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));

    await waitFor(() => {
      expect(provisionMock).toHaveBeenCalledWith(
        expect.objectContaining({
          door: 'donor',
          userId: 'user-vol-1',
          metadata: { participation: ['volunteer'] },
        }),
      );
    });
  });

  it('surfaces provisioning errors with an alert and toast receipt without navigating away', async () => {
    authState.user = { id: 'user-ben-1', email: 'pass@holder.org' };
    provisionMock.mockResolvedValueOnce({
      data: null,
      error: new Error('Invite token must be between 32 and 256 characters.'),
    });

    renderCreateAccount('/create-account?type=beneficiary&invite=short-token');

    fireEvent.change(screen.getByLabelText(/Your name or preferred label/i), {
      target: { value: 'Community Support' },
    });
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Invite token must be between 32 and 256 characters.');
    expect(toastMocks.error).toHaveBeenCalledWith(
      'Invite token must be between 32 and 256 characters.',
    );
    expect(screen.queryByTestId('landed-dashboard')).toBeNull();
  });
});
