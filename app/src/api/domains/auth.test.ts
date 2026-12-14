import { beforeEach, describe, expect, it, vi } from 'vitest';

const authMocks = vi.hoisted(() => ({
  includeGetSession: true,
  getSession: vi.fn(async () => ({
    data: { session: { user: { id: 'session-u1' } } },
    error: null as Error | null,
  })),
  getUser: vi.fn(async () => ({
    data: { user: { id: 'server-u1' } },
    error: null as Error | null,
  })),
}));

vi.mock('@lib/supabaseClient', () => ({
  supabase: {
    get auth() {
      if (!authMocks.includeGetSession) {
        return { getUser: authMocks.getUser };
      }
      return {
        getSession: authMocks.getSession,
        getUser: authMocks.getUser,
      };
    },
  },
}));
vi.mock('@api/domains/email', () => ({ emailApi: {} }));
vi.mock('@api/client', () => ({ api: { invoke: vi.fn(), auditLog: vi.fn() } }));
vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));
vi.mock('@lib/auth/authHelpers', () => ({
  isObfuscatedExistingUserSignUp: vi.fn(),
  translateError: (e: unknown) => String(e),
  withRetry: (fn: () => unknown) => fn(),
}));

import { getSessionUserAuth } from './auth';

describe('getSessionUserAuth', () => {
  beforeEach(() => {
    authMocks.includeGetSession = true;
    authMocks.getSession.mockReset();
    authMocks.getUser.mockReset();
    authMocks.getSession.mockResolvedValue({
      data: { session: { user: { id: 'session-u1' } } },
      error: null,
    });
    authMocks.getUser.mockResolvedValue({
      data: { user: { id: 'server-u1' } },
      error: null,
    });
  });

  it('resolves the user from getSession without calling getUser', async () => {
    const res = await getSessionUserAuth();

    expect(res).toEqual({
      data: { user: { id: 'session-u1' } },
      error: null,
    });
    expect(authMocks.getSession).toHaveBeenCalledTimes(1);
    expect(authMocks.getUser).not.toHaveBeenCalled();
  });

  it('returns null user and forwards error when signed out or errored', async () => {
    const err = new Error('bad session');
    authMocks.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: err,
    });

    const res = await getSessionUserAuth();

    expect(res).toEqual({
      data: { user: null },
      error: err,
    });
    expect(authMocks.getUser).not.toHaveBeenCalled();
  });

  it('falls back to getUser when a test stub omits getSession', async () => {
    authMocks.includeGetSession = false;

    const res = await getSessionUserAuth();

    expect(res).toEqual({
      data: { user: { id: 'server-u1' } },
      error: null,
    });
    expect(authMocks.getSession).not.toHaveBeenCalled();
    expect(authMocks.getUser).toHaveBeenCalledTimes(1);
  });
});
