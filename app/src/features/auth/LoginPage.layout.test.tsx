import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  signInWithOtp: vi.fn<LoginEntrySubmitDeps['signInWithOtp']>(),
  verifyOtp: vi.fn(async () => null),
  clearAuthError: vi.fn(),
  lookupSsoDomain: vi.fn<SsoEntryDeps['lookupSsoDomain']>(),
  signInWithSso: vi.fn<SsoEntryDeps['signInWithSso']>(),
  signInWithGoogleOAuth: vi.fn(async () => null),
  getAalLevel: vi.fn<() => Promise<{ nextLevel?: string; currentLevel?: string }>>(),
  listMfaFactors: vi.fn(async () => []),
  verifyMfa: vi.fn(async () => null),
  signOut: vi.fn(async () => null),
}));
const profile = vi.hoisted(() => ({
  profileLoading: false,
  fetchProfile: vi.fn(async () => null),
}));

vi.mock('@contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@contexts/UserProfileContext', () => ({ useProfile: () => profile }));
vi.mock('@api', () => ({
  onboardingRecoveryApi: { loadActiveRun: vi.fn(async () => ({ data: null })) },
}));
vi.mock('@/lib/auth/devPasswordLogin', () => ({
  isDevPasswordLoginEnabled: () => false,
  shouldSkipMfaForDev: () => false,
}));
vi.mock('./login/BrandShowcase', () => ({ default: () => <div>Decorative showcase</div> }));
vi.mock('./login/LoginWorkspaceShowcase', () => ({
  default: () => <div>Workspace showcase</div>,
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

const page = (initialEntry = '/login') => (
  <MemoryRouter initialEntries={[initialEntry]}>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/create-account" element={<p>Account creation destination</p>} />
      <Route path="/onboarding" element={<p>Onboarding account destination</p>} />
      <Route path="/dashboard" element={<p>Workspace dashboard destination</p>} />
    </Routes>
  </MemoryRouter>
);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  auth.authProviderActive = true;
  auth.authError = null;
  auth.user = null;
  auth.signInWithOtp.mockReset().mockResolvedValue(null);
  auth.lookupSsoDomain.mockReset().mockResolvedValue({
    ssoAvailable: false,
    ssoRequired: false,
    providerKind: null,
  });
  auth.signInWithSso.mockReset().mockResolvedValue(null);
  auth.getAalLevel.mockReset().mockResolvedValue({ currentLevel: 'aal1', nextLevel: 'aal1' });
});

describe('LoginPage presentation preserves the sign-in flow', () => {
  it('keeps work email, one primary action and account navigation keyboard operable', async () => {
    const user = userEvent.setup();
    render(page());
    expect(screen.getByLabelText('Work email address')).toHaveAttribute('type', 'email');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
    const create = screen.getByRole('button', { name: /Create an account/i });
    create.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Account creation destination')).toBeInTheDocument();
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('retains the email and pending request through a parent render', async () => {
    const pending = deferred<null>();
    auth.signInWithOtp.mockReturnValueOnce(pending.promise);
    const user = userEvent.setup();
    const view = render(page());
    const email = screen.getByLabelText('Work email address');
    await user.type(email, 'staff@mindlight.studio');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(auth.signInWithOtp).toHaveBeenCalledOnce());
    const continuing = screen.getByRole('button', { name: 'Continuing...' });
    expect(continuing).toBeDisabled();
    view.rerender(page());
    expect(screen.getByLabelText('Work email address')).toHaveValue('staff@mindlight.studio');
    await user.click(continuing);
    expect(auth.signInWithOtp).toHaveBeenCalledOnce();
    expect(screen.queryByText('Check your email')).not.toBeInTheDocument();
    await act(async () => pending.resolve(null));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
  });

  it('exposes one truthful error, preserves the address and allows a successful retry', async () => {
    auth.signInWithOtp.mockResolvedValueOnce({
      error: { message: 'Sign-in could not be started.' },
    });
    const user = userEvent.setup();
    render(page());
    await user.type(screen.getByLabelText('Work email address'), 'staff@mindlight.studio');
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-in could not be started.');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByLabelText('Work email address')).toHaveValue('staff@mindlight.studio');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(auth.signInWithOtp).toHaveBeenCalledTimes(2);
    expect(auth.signInWithOtp).toHaveBeenLastCalledWith({
      email: 'staff@mindlight.studio',
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/login` },
    });
  });

  it('retains partial OTP entry and the return-to-email action through a parent render', async () => {
    const user = userEvent.setup();
    const view = render(page());
    await user.type(screen.getByLabelText('Work email address'), 'staff@mindlight.studio');
    await user.keyboard('{Enter}');
    await screen.findByRole('heading', { name: 'Check your email' });
    const digits = screen.getAllByRole('textbox');
    fireEvent.change(digits[0], { target: { value: '1' } });
    fireEvent.change(digits[1], { target: { value: '2' } });
    view.rerender(page());
    expect(screen.getAllByRole('textbox')[0]).toHaveValue('1');
    expect(screen.getAllByRole('textbox')[1]).toHaveValue('2');
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Use a different email' }));
    expect(await screen.findByLabelText('Work email address')).toHaveValue(
      'staff@mindlight.studio',
    );
    expect(auth.signInWithOtp).toHaveBeenCalledOnce();
  });

  it('keeps the resolved organization provider as the single primary sign-in action', async () => {
    auth.lookupSsoDomain.mockResolvedValue({
      ssoAvailable: true,
      ssoRequired: true,
      providerKind: 'google_workspace',
    });
    const user = userEvent.setup();
    render(page());
    await user.type(screen.getByLabelText('Work email address'), 'staff@mindlight.studio');
    await user.tab();
    const continueWithProvider = await screen.findByRole('button', {
      name: 'Continue with Google Workspace',
    });
    await user.click(continueWithProvider);
    await waitFor(() => expect(auth.signInWithSso).toHaveBeenCalledOnce());
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('retains the MFA gate and its editable partial code', async () => {
    auth.user = { id: 'synthetic-staff', email: 'staff@mindlight.studio' };
    auth.getAalLevel.mockResolvedValue({ currentLevel: 'aal1', nextLevel: 'aal2' });
    const view = render(page());
    await screen.findByRole('heading', { name: 'Two-Factor Authentication' });
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: '7' } });
    view.rerender(page());
    expect(screen.getAllByRole('textbox')[0]).toHaveValue('7');
    expect(auth.verifyMfa).not.toHaveBeenCalled();
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('preserves the disconnected-provider branch without exposing a login form', () => {
    auth.authProviderActive = false;
    render(page());
    expect(screen.queryByLabelText('Work email address')).not.toBeInTheDocument();
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('prompts for email on /login?prompt=email even when a user session already exists', async () => {
    auth.user = { id: 'existing-session', email: 'existing@mindlight.studio' };
    const user = userEvent.setup();
    render(page('/login?prompt=email'));
    const emailInput = screen.getByLabelText('Work email address');
    expect(emailInput).toBeInTheDocument();
    expect(screen.queryByText('Workspace dashboard destination')).not.toBeInTheDocument();

    await user.type(emailInput, 'existing@mindlight.studio');
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'existing@mindlight.studio',
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/login` },
    });
  });

  it('starts Google OAuth when clicking Continue with Google', async () => {
    const user = userEvent.setup();
    render(page());
    const googleBtn = screen.getByRole('button', { name: 'Continue with Google' });
    await user.click(googleBtn);
    await waitFor(() =>
      expect(auth.signInWithGoogleOAuth).toHaveBeenCalledWith({ redirectPath: '/login' }),
    );
  });

  it('routes to /onboarding to open an account when the entered email has no account', async () => {
    auth.signInWithOtp.mockResolvedValueOnce({
      error: { message: 'Signups not allowed for otp', code: 'otp_disabled' },
    });
    const user = userEvent.setup();
    render(page('/login?prompt=email'));
    await user.type(screen.getByLabelText('Work email address'), 'newleader@nonprofit.org');
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Onboarding account destination')).toBeInTheDocument();
  });
});
