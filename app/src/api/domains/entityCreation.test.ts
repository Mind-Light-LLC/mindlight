import { beforeEach, describe, expect, it, vi } from 'vitest';

const authState: {
  includeGetSession: boolean;
  getSessionResult: {
    data: { session: { user?: { id?: string } | null } | null };
    error: Error | null;
  };
  getUserResult: {
    data: { user: { id?: string } | null };
    error: Error | null;
  };
  getSessionCalls: number;
  getUserCalls: number;
} = {
  includeGetSession: true,
  getSessionResult: { data: { session: { user: { id: 'session-user-1' } } }, error: null },
  getUserResult: { data: { user: { id: 'fallback-user-1' } }, error: null },
  getSessionCalls: 0,
  getUserCalls: 0,
};

vi.mock('@api/client', () => ({
  default: {
    get supabase() {
      const getUser = async () => {
        authState.getUserCalls += 1;
        return authState.getUserResult;
      };
      if (!authState.includeGetSession) {
        return { auth: { getUser } };
      }
      return {
        auth: {
          getSession: async () => {
            authState.getSessionCalls += 1;
            return authState.getSessionResult;
          },
          getUser,
        },
      };
    },
  },
}));

import { getCurrentUserId, withCurrentUserAsCreator } from './entityCreation';

describe('entityCreation session user resolution', () => {
  beforeEach(() => {
    authState.includeGetSession = true;
    authState.getSessionResult = {
      data: { session: { user: { id: 'session-user-1' } } },
      error: null,
    };
    authState.getUserResult = { data: { user: { id: 'fallback-user-1' } }, error: null };
    authState.getSessionCalls = 0;
    authState.getUserCalls = 0;
  });

  it('reads the signed-in user id from getSession without calling getUser', async () => {
    const userId = await getCurrentUserId();

    expect(userId).toBe('session-user-1');
    expect(authState.getSessionCalls).toBe(1);
    expect(authState.getUserCalls).toBe(0);
  });

  it('returns null when signed out without falling back to getUser', async () => {
    authState.getSessionResult = { data: { session: null }, error: null };

    const userId = await getCurrentUserId();

    expect(userId).toBeNull();
    expect(authState.getSessionCalls).toBe(1);
    expect(authState.getUserCalls).toBe(0);
  });

  it('returns null when getSession returns an error', async () => {
    authState.getSessionResult = {
      data: { session: { user: { id: 'session-user-1' } } },
      error: new Error('session expired'),
    };

    const userId = await getCurrentUserId();

    expect(userId).toBeNull();
    expect(authState.getSessionCalls).toBe(1);
    expect(authState.getUserCalls).toBe(0);
  });

  it('falls back to getUser when a test stub omits getSession', async () => {
    authState.includeGetSession = false;

    const userId = await getCurrentUserId();

    expect(userId).toBe('fallback-user-1');
    expect(authState.getSessionCalls).toBe(0);
    expect(authState.getUserCalls).toBe(1);
  });

  it('stamps created_by from the cached session user unless already provided', async () => {
    const stamped = await withCurrentUserAsCreator({ title: 'Spring Gala' });
    expect(stamped).toEqual({ title: 'Spring Gala', created_by: 'session-user-1' });
    expect(authState.getUserCalls).toBe(0);

    const explicit = await withCurrentUserAsCreator({
      title: 'Spring Gala',
      created_by: 'explicit-user',
    });
    expect(explicit).toEqual({ title: 'Spring Gala', created_by: 'explicit-user' });
  });
});
