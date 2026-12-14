import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { LoginEntrySubmitDeps } from './login/hooks/useLoginEntrySubmit';
import type { SsoEntryDeps } from './login/hooks/useSsoEntry';
import LoginPage from './LoginPage';

const auth = vi.hoisted(() => ({
  authProviderActive: true,
  user: null as { id: string; email: string } | null,
  authError: null as string | null,
  signIn: vi.fn<NonNullable<LoginEntrySubmitDeps['signIn']>>(async () => null),
  signInWithOtp: vi.fn<LoginEntrySubmitDeps['signInWithOtp']>(),
  verifyOtp: vi.fn(async () => null),
  clearAuthError: vi.fn(),
  lookupSsoDomain: vi.fn<SsoEntryDeps['lookupSsoDomain']>(),
  signInWithSso: vi.fn<SsoEntryDeps['signInWithSso']>(),
  getAalLevel: vi.fn<() => Promise<{ nextLevel?: string; currentLevel?: string }>>(),
  listMfaFactors: vi.fn(async () => []),
  verifyMfa: vi.fn(async () => null),
  signOut: vi.fn(async () => null),
}));

const profile = vi.hoisted(() => ({
  profileLoading: false,
  fetchProfile: vi.fn(async () => ({
    id: 'existing-session',
    user_type: 'nonprofit_admin',
    nonprofit_id: 'np-1',
    workspaceAccess: {
      accessState: 'active_admin',
      identityType: 'nonprofit_admin',
      nonprofitId: 'np-1',
      memberships: [{ nonprofitId: 'np-1', role: 'owner', source: 'admin' }],
    },
  })),
}));

const devFlags = vi.hoisted(() => ({
  devPasswordEnabled: false,
  skipMfa: false,
}));

vi.mock('@contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@contexts/UserProfileContext', () => ({ useProfile: () => profile }));
vi.mock('@api', () => ({
  onboardingRecoveryApi: { loadActiveRun: vi.fn(async () => ({ data: null })) },
}));
vi.mock('@/lib/auth/devPasswordLogin', () => ({
  isDevPasswordLoginEnabled: () => devFlags.devPasswordEnabled,
  shouldSkipMfaForDev: () => devFlags.skipMfa,
}));
vi.mock('./login/BrandShowcase', () => ({ default: () => <div>Decorative showcase</div> }));

function renderLogin(initialEntry = '/login?prompt=email') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard/:id" element={<p>Workspace dashboard np-1</p>} />
        <Route path="/dashboard" element={<p>Workspace dashboard root</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('LoginPage workspace navigation after ?prompt=email sign-in', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    devFlags.devPasswordEnabled = false;
    devFlags.skipMfa = false;
    auth.authProviderActive = true;
    auth.authError = null;
    auth.user = { id: 'existing-session', email: 'dpujara@mindlight.studio' };
    auth.signIn.mockReset().mockResolvedValue(null);
    auth.signInWithOtp.mockReset().mockResolvedValue(null);
    auth.verifyOtp.mockReset().mockResolvedValue(null);
    auth.lookupSsoDomain.mockReset().mockResolvedValue({
      ssoAvailable: false,
      ssoRequired: false,
      providerKind: null,
    });
    auth.getAalLevel.mockReset().mockResolvedValue({ currentLevel: 'aal1', nextLevel: 'aal1' });
  });

  it('navigates to the user workspace after OTP verification even when the same session existed at mount', async () => {
    const user = userEvent.setup();
    renderLogin('/login?prompt=email');

    const emailInput = screen.getByLabelText('Work email address');
    await user.type(emailInput, 'dpujara@mindlight.studio');
    await user.keyboard('{Enter}');

    await screen.findByRole('heading', { name: 'Check your email' });
    const digits = screen.getAllByRole('textbox');
    for (let i = 0; i < 6; i += 1) {
      fireEvent.change(digits[i], { target: { value: String(i + 1) } });
    }

    await waitFor(() =>
      expect(auth.verifyOtp).toHaveBeenCalledWith('dpujara@mindlight.studio', '123456', 'email'),
    );
    expect(await screen.findByText('Workspace dashboard np-1')).toBeInTheDocument();
  });

  it('navigates to the user workspace after dev password sign-in on /login?prompt=email', async () => {
    devFlags.devPasswordEnabled = true;
    devFlags.skipMfa = true;
    const user = userEvent.setup();
    renderLogin('/login?prompt=email');

    await user.type(screen.getByLabelText('Work email address'), 'dpujara@mindlight.studio');
    await user.type(screen.getByPlaceholderText('Enter your password'), 'secret-pass');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(auth.signIn).toHaveBeenCalledWith('dpujara@mindlight.studio', 'secret-pass'),
    );
    expect(await screen.findByText('Workspace dashboard np-1')).toBeInTheDocument();
  });
});
