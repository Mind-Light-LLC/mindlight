/**
 * Regression cover for the sign-in storm.
 *
 * supabase-js re-emits `SIGNED_IN` on token refresh and on tab-focus
 * revalidation, so before the guard in AuthContext every open tab replayed the
 * full login cascade several times a minute (production PostHog showed ~19
 * `login_completed` events for a single login on 2026-07-30). These tests pin
 * the discrimination: a repeat `SIGNED_IN` for the same user is a
 * revalidation, and only a genuine change of user is a login.
 */
import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { AuthProvider } from './AuthContext';

const mocks = vi.hoisted(() => ({
  authCallback: null as null | ((event: string, session: unknown) => void),
  getSessionAuth: vi.fn(),
  refreshIdentityRpc: vi.fn(),
  auditLog: vi.fn(),
  identifyUser: vi.fn(),
  trackEvent: vi.fn(),
  resetUserIdentity: vi.fn(),
  fetchProfile: vi.fn(),
  clearProfile: vi.fn(),
  unsubscribe: vi.fn(),
}));

vi.mock('@api/domains/auth', () => ({
  isAuthConfigured: () => true,
  getSessionAuth: mocks.getSessionAuth,
  refreshSessionAuth: vi.fn(async () => ({ data: { session: null }, error: null })),
  onAuthStateChangeAuth: (callback: (event: string, session: unknown) => void) => {
    mocks.authCallback = callback;
    return { data: { subscription: { unsubscribe: mocks.unsubscribe } } };
  },
  refreshIdentityRpc: mocks.refreshIdentityRpc,
  signOutAuth: vi.fn(async () => ({ error: null })),
  signUpAuth: vi.fn(),
  signInAuth: vi.fn(),
  resetPasswordAuth: vi.fn(),
  signInWithOtpAuth: vi.fn(),
  signInWithGoogleOAuthAuth: vi.fn(),
  verifyOtpAuth: vi.fn(),
}));

vi.mock('@api/client', () => ({ api: { auditLog: mocks.auditLog } }));

vi.mock('@lib/monitoring', () => ({
  identifyUser: mocks.identifyUser,
  trackEvent: mocks.trackEvent,
  resetUserIdentity: mocks.resetUserIdentity,
  setMonitoringOrganization: vi.fn(),
}));

vi.mock('./UserProfileContext', () => ({
  useProfile: () => ({
    profile: null,
    fetchProfile: mocks.fetchProfile,
    clearProfile: mocks.clearProfile,
  }),
}));

const USER = {
  id: 'user-all-peoples',
  email: 'ed@allpeoples.example',
  app_metadata: { provider: 'email' },
};

const makeSession = (accessToken = 'token-1', user: Record<string, unknown> = USER) => ({
  access_token: accessToken,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user,
});

const loginCompletedCalls = () =>
  mocks.trackEvent.mock.calls.filter(([name]) => name === 'login_completed');

const loginAuditCalls = () =>
  mocks.auditLog.mock.calls.filter(([entry]) => entry?.action === 'login_success');

/** Mount the provider and settle the async `initializeAuth` pass. */
const mountProvider = async () => {
  await act(async () => {
    render(
      <AuthProvider>
        <div data-testid="child" />
      </AuthProvider>,
    );
  });
};

/** Deliver a Supabase auth event and flush the handler's async work. */
const emit = async (event: string, session: unknown) => {
  await act(async () => {
    mocks.authCallback?.(event, session);
  });
};

describe('AuthContext sign-in storm guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authCallback = null;
    mocks.getSessionAuth.mockResolvedValue({ data: { session: null }, error: null });
    mocks.refreshIdentityRpc.mockResolvedValue({ data: null, error: null });
  });

  it('treats a repeat SIGNED_IN for the same user as a revalidation', async () => {
    await mountProvider();

    await emit('SIGNED_IN', makeSession('token-1'));
    // Second cascade carries a fresh token, exactly as a tab-focus
    // revalidation does. Same user, so it is not a new login.
    await emit('SIGNED_IN', makeSession('token-2'));

    expect(loginCompletedCalls()).toHaveLength(1);
    expect(mocks.fetchProfile).toHaveBeenCalledTimes(1);
    expect(mocks.fetchProfile).toHaveBeenCalledWith(USER.id);
    expect(mocks.refreshIdentityRpc).toHaveBeenCalledTimes(1);
    expect(mocks.identifyUser).toHaveBeenCalledTimes(1);
    expect(loginAuditCalls()).toHaveLength(1);
  });

  it('holds the line across a burst of revalidations', async () => {
    await mountProvider();

    for (let i = 0; i < 6; i += 1) {
      await emit('SIGNED_IN', makeSession(`token-${i}`));
    }

    expect(loginCompletedCalls()).toHaveLength(1);
    expect(mocks.fetchProfile).toHaveBeenCalledTimes(1);
  });

  it('counts a real login again after SIGNED_OUT', async () => {
    await mountProvider();

    await emit('SIGNED_IN', makeSession('token-1'));
    await emit('SIGNED_OUT', null);
    await emit('SIGNED_IN', makeSession('token-3'));

    expect(loginCompletedCalls()).toHaveLength(2);
    expect(mocks.fetchProfile).toHaveBeenCalledTimes(2);
  });

  it('counts a SIGNED_IN for a different user as a login', async () => {
    await mountProvider();

    await emit('SIGNED_IN', makeSession('token-1'));
    await emit('SIGNED_IN', makeSession('token-4', { ...USER, id: 'user-other' }));

    expect(loginCompletedCalls()).toHaveLength(2);
    expect(mocks.fetchProfile).toHaveBeenNthCalledWith(2, 'user-other');
  });

  it('never runs the login path for TOKEN_REFRESHED', async () => {
    await mountProvider();

    await emit('SIGNED_IN', makeSession('token-1'));
    await emit('TOKEN_REFRESHED', makeSession('token-5'));
    // The refreshed token must not turn the next SIGNED_IN into a login.
    await emit('SIGNED_IN', makeSession('token-5'));

    expect(loginCompletedCalls()).toHaveLength(1);
    expect(mocks.fetchProfile).toHaveBeenCalledTimes(1);
    expect(mocks.refreshIdentityRpc).toHaveBeenCalledTimes(1);
  });

  it('does not re-run the cascade for the SIGNED_IN that follows a page load', async () => {
    // A reload with a live session: initializeAuth already fetched the profile,
    // and supabase-js then announces the restored session.
    mocks.getSessionAuth.mockResolvedValue({
      data: { session: makeSession('token-restored') },
      error: null,
    });

    await mountProvider();
    expect(mocks.fetchProfile).toHaveBeenCalledTimes(1);

    await emit('SIGNED_IN', makeSession('token-restored'));

    expect(loginCompletedCalls()).toHaveLength(0);
    expect(mocks.fetchProfile).toHaveBeenCalledTimes(1);
    expect(mocks.refreshIdentityRpc).not.toHaveBeenCalled();
  });
});
