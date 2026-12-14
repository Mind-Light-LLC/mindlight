import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const authState = vi.hoisted(() => ({
  user: null as { id?: string; email?: string } | null,
  loading: false,
  signOut: vi.fn(),
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
}));

const provisionPrincipalMock = vi.hoisted(() => vi.fn());
const provisionNonprofitEinMock = vi.hoisted(() => vi.fn());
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
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));

vi.mock('@api', async () => {
  const actual = await vi.importActual<typeof import('@api')>('@api');
  return {
    ...actual,
    provisionRoleDoorPrincipal: (...args: unknown[]) => provisionPrincipalMock(...args),
    adminApi: {
      ...actual.adminApi,
      createAccountProvisionFromEin: (...args: unknown[]) => provisionNonprofitEinMock(...args),
    },
    legalAssentApi: {
      ...actual.legalAssentApi,
      recordSignupAssent: (...args: unknown[]) => recordSignupAssentMock(...args),
    },
  };
});

import CreateAccountPage from './CreateAccountPage';

function DashboardProbe() {
  const loc = useLocation();
  return <div data-testid="landed-dashboard">{`DASHBOARD:${loc.pathname}`}</div>;
}

function renderOnboarding() {
  return render(
    <MemoryRouter initialEntries={['/create-account']}>
      <Routes>
        <Route path="/create-account" element={<CreateAccountPage />} />
        <Route path="/dashboard" element={<DashboardProbe />} />
        <Route path="/dashboard/:id" element={<DashboardProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function completeStep2SignIn(email: string, phone: string, userId: string) {
  authState.signInWithOtp.mockResolvedValueOnce({ data: {}, error: null });
  authState.verifyOtp.mockImplementationOnce(async () => {
    authState.user = { id: userId, email };
    return { data: { user: { id: userId, email } }, error: null };
  });

  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: phone } });
  fireEvent.click(screen.getByTestId('stakeholder-assent-checkbox'));
  fireEvent.click(screen.getByTestId('stakeholder-send-otp-btn'));

  const otpInput = await screen.findByLabelText(/6-digit verification code sent to/i);
  fireEvent.change(otpInput, { target: { value: '482910' } });
  fireEvent.click(screen.getByTestId('stakeholder-verify-otp-btn'));

  await waitFor(() => {
    expect(authState.verifyOtp).toHaveBeenCalledWith(email, '482910', 'email');
    expect(recordSignupAssentMock).toHaveBeenCalledWith(userId, 'stakeholder-role-door');
  });
}

describe('CreateAccountPage end-to-end multi-persona onboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    authState.user = null;
    authState.loading = false;
    recordSignupAssentMock.mockResolvedValue({ data: true, error: null });
    refreshMembershipsMock.mockResolvedValue(undefined);
    fetchProfileMock.mockResolvedValue(null);
  });

  it('1. Nonprofit ED: Step 1 -> Step 2 (email + phone OTP) -> Step 3 (EIN & position) -> Opening -> /dashboard/:id', async () => {
    provisionNonprofitEinMock.mockResolvedValueOnce({
      data: { nonprofitId: 'np-oakland-harvest', dashboardPath: '/dashboard/np-oakland-harvest' },
      error: null,
    });

    renderOnboarding();
    fireEvent.click(screen.getByTestId('relationship-nonprofit'));
    await completeStep2SignIn('elena.vega@oaklandharvest.org', '5105550191', 'user-np-1');

    expect(await screen.findByTestId('nonprofit-verification-step')).toBeInTheDocument();
    expect(window.sessionStorage.getItem('ml_signup_contact_phone')).toBe('+15105550191');

    fireEvent.change(screen.getByLabelText('Nonprofit organization'), {
      target: { value: 'Oakland Harvest Collective' },
    });
    fireEvent.change(screen.getByLabelText('EIN (Tax ID)'), { target: { value: '94-3318920' } });
    fireEvent.change(screen.getByLabelText('Street address'), {
      target: { value: '1420 Telegraph Ave' },
    });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Oakland' } });
    fireEvent.click(screen.getByRole('button', { name: 'Executive Director / CEO' }));
    fireEvent.click(screen.getByTestId('verify-org-confirm-checkbox'));
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));

    await waitFor(() => {
      expect(provisionNonprofitEinMock).toHaveBeenCalledWith({
        ein: '943318920',
        workEmail: 'elena.vega@oaklandharvest.org',
        organizationName: 'Oakland Harvest Collective',
        fullName: 'elena.vega',
        positionTitle: 'Executive Director / CEO',
      });
    });

    expect(await screen.findByTestId('workspace-opening-screen')).toBeInTheDocument();
    expect(await screen.findByTestId('landed-dashboard', {}, { timeout: 2500 })).toHaveTextContent(
      'DASHBOARD:/dashboard/np-oakland-harvest',
    );
  });

  it('2. Corporate CSR: Step 1 -> Step 2 -> Step 3 (company details, size, matching pool, position) -> /dashboard', async () => {
    provisionPrincipalMock.mockResolvedValueOnce({
      data: { landingPath: '/dashboard' },
      error: null,
    });

    renderOnboarding();
    fireEvent.click(screen.getByTestId('relationship-company'));
    await completeStep2SignIn('marcus.chen@solsticebio.com', '4155550142', 'user-corp-2');

    expect(await screen.findByLabelText(/Industry \/ Sector/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Company or social impact team name/i), {
      target: { value: 'Solstice Bio Impact' },
    });
    fireEvent.change(screen.getByLabelText(/Company website/i), {
      target: { value: 'https://solsticebio.com' },
    });
    fireEvent.change(screen.getByLabelText(/Industry \/ Sector/i), {
      target: { value: 'Biotechnology' },
    });
    fireEvent.change(screen.getByLabelText(/Annual matching pool in USD/i), {
      target: { value: '75,000' },
    });
    fireEvent.click(screen.getByRole('button', { name: '251-1,000 employees' }));
    fireEvent.click(screen.getByRole('button', { name: 'ESG / Sustainability Lead' }));
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));

    await waitFor(() => {
      expect(provisionPrincipalMock).toHaveBeenCalledWith(
        expect.objectContaining({
          door: 'corporate',
          userId: 'user-corp-2',
          displayName: 'Solstice Bio Impact',
          annualPoolCents: 7_500_000,
          title: 'ESG / Sustainability Lead',
          metadata: expect.objectContaining({
            industry: 'Biotechnology',
            companySize: '251-1,000 employees',
            website: 'https://solsticebio.com',
          }),
        }),
      );
    });

    expect(await screen.findByTestId('landed-dashboard', {}, { timeout: 2500 })).toHaveTextContent(
      'DASHBOARD:/dashboard',
    );
  });

  it('3. Foundation Program Officer: Step 1 -> Step 2 -> Step 3 (EIN + position) -> /dashboard', async () => {
    provisionPrincipalMock.mockResolvedValueOnce({
      data: { landingPath: '/dashboard' },
      error: null,
    });

    renderOnboarding();
    fireEvent.click(screen.getByTestId('relationship-foundation'));
    await completeStep2SignIn('priya.nair@bayresilience.org', '6505550188', 'user-fnd-3');

    fireEvent.change(await screen.findByLabelText(/Foundation or grantmaking fund/i), {
      target: { value: 'Bay Resilience Fund' },
    });
    fireEvent.change(screen.getByLabelText('EIN (Tax ID)'), { target: { value: '94-8821044' } });
    fireEvent.click(screen.getByRole('button', { name: 'Program Officer' }));
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));

    await waitFor(() => {
      expect(provisionPrincipalMock).toHaveBeenCalledWith(
        expect.objectContaining({
          door: 'foundation',
          userId: 'user-fnd-3',
          displayName: 'Bay Resilience Fund',
          ein: '94-8821044',
          title: 'Program Officer',
        }),
      );
    });

    expect(await screen.findByTestId('landed-dashboard', {}, { timeout: 2500 })).toHaveTextContent(
      'DASHBOARD:/dashboard',
    );
  });

  it('4. Donor & Volunteer (both): Step 1 -> Step 2 -> Step 3 (Give + Volunteer) -> /dashboard', async () => {
    provisionPrincipalMock.mockResolvedValueOnce({
      data: { landingPath: '/dashboard' },
      error: null,
    });

    renderOnboarding();
    fireEvent.click(screen.getByTestId('relationship-give'));
    await completeStep2SignIn('jordan.brooks@gmail.com', '4085550177', 'user-donor-4');

    fireEvent.change(await screen.findByLabelText(/Your name or household giving ledger/i), {
      target: { value: 'Jordan Brooks' },
    });
    fireEvent.click(screen.getByTestId('stakeholder-participation-volunteer'));
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));

    await waitFor(() => {
      expect(provisionPrincipalMock).toHaveBeenCalledWith(
        expect.objectContaining({
          door: 'donor',
          userId: 'user-donor-4',
          displayName: 'Jordan Brooks',
          metadata: { participation: ['donor', 'volunteer'] },
        }),
      );
    });

    expect(await screen.findByTestId('landed-dashboard', {}, { timeout: 2500 })).toHaveTextContent(
      'DASHBOARD:/dashboard',
    );
  });

  it('5. Community Support / Beneficiary: Step 1 -> Step 2 -> Step 3 -> /dashboard', async () => {
    provisionPrincipalMock.mockResolvedValueOnce({
      data: { landingPath: '/dashboard' },
      error: null,
    });

    renderOnboarding();
    fireEvent.click(screen.getByTestId('relationship-receive'));
    await completeStep2SignIn('sam.rivera@example.com', '5105550163', 'user-ben-5');

    fireEvent.change(await screen.findByLabelText(/Your name or preferred label/i), {
      target: { value: 'Sam Rivera' },
    });
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));

    await waitFor(() => {
      expect(provisionPrincipalMock).toHaveBeenCalledWith(
        expect.objectContaining({
          door: 'beneficiary',
          userId: 'user-ben-5',
          displayName: 'Sam Rivera',
        }),
      );
    });

    expect(await screen.findByTestId('landed-dashboard', {}, { timeout: 2500 })).toHaveTextContent(
      'DASHBOARD:/dashboard',
    );
  });
});
