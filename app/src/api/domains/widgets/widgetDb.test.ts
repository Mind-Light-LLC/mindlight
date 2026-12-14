import { beforeEach, describe, expect, it, vi } from 'vitest';

const state: {
  includeGetSession: boolean;
  userId: string | null;
  sessionError: Error | null;
  getSessionCalls: number;
  getUserCalls: number;
} = {
  includeGetSession: true,
  userId: 'widget-user-1',
  sessionError: null,
  getSessionCalls: 0,
  getUserCalls: 0,
};

vi.mock('../../client', () => ({
  api: {
    get supabase() {
      const getUser = async () => {
        state.getUserCalls += 1;
        return { data: { user: state.userId ? { id: state.userId } : null }, error: null };
      };
      if (!state.includeGetSession) {
        return { auth: { getUser } };
      }
      return {
        auth: {
          getSession: async () => {
            state.getSessionCalls += 1;
            return {
              data: {
                session: state.userId ? { user: { id: state.userId } } : null,
              },
              error: state.sessionError,
            };
          },
          getUser,
        },
      };
    },
  },
}));

import { currentUserId } from './widgetDb';

describe('widgetDb.currentUserId', () => {
  beforeEach(() => {
    state.includeGetSession = true;
    state.userId = 'widget-user-1';
    state.sessionError = null;
    state.getSessionCalls = 0;
    state.getUserCalls = 0;
  });

  it('uses getSession without calling getUser when both exist', async () => {
    await expect(currentUserId()).resolves.toBe('widget-user-1');
    expect(state.getSessionCalls).toBe(1);
    expect(state.getUserCalls).toBe(0);
  });

  it('returns null when signed out or when getSession returns an error', async () => {
    state.userId = null;
    await expect(currentUserId()).resolves.toBeNull();
    expect(state.getUserCalls).toBe(0);

    state.userId = 'widget-user-1';
    state.sessionError = new Error('expired');
    await expect(currentUserId()).resolves.toBeNull();
    expect(state.getUserCalls).toBe(0);
  });

  it('falls back to getUser when getSession is absent on a test stub', async () => {
    state.includeGetSession = false;
    await expect(currentUserId()).resolves.toBe('widget-user-1');
    expect(state.getSessionCalls).toBe(0);
    expect(state.getUserCalls).toBe(1);
  });
});
