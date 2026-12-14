import { beforeEach, describe, expect, it, vi } from 'vitest';

const state: {
  includeGetSession: boolean;
  userId: string | null;
  getSessionCalls: number;
  getUserCalls: number;
} = {
  includeGetSession: true,
  userId: 'phil-user-1',
  getSessionCalls: 0,
  getUserCalls: 0,
};

const getConversationById = vi.fn();

vi.mock('../../../api/client', () => ({
  default: {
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
              data: { session: state.userId ? { user: { id: state.userId } } : null },
              error: null,
            };
          },
          getUser,
        },
      };
    },
  },
}));

vi.mock('../../../api', () => ({
  intelligenceApi: {
    getConversationById: (...args: unknown[]) => getConversationById(...args),
  },
}));

import { loadHydratedPhilConversationMessages } from './loadHydratedPhilConversationMessages';

describe('loadHydratedPhilConversationMessages', () => {
  beforeEach(() => {
    state.includeGetSession = true;
    state.userId = 'phil-user-1';
    state.getSessionCalls = 0;
    state.getUserCalls = 0;
    getConversationById.mockReset();
  });

  it('resolves the user via getSession without calling getUser and hydrates messages', async () => {
    getConversationById.mockResolvedValue({
      data: {
        id: 'conv-42',
        messages: [{ role: 'user', content: 'Hello Phil' }],
      },
      error: null,
    });

    const res = await loadHydratedPhilConversationMessages('conv-42');

    expect(state.getSessionCalls).toBe(1);
    expect(state.getUserCalls).toBe(0);
    expect(getConversationById).toHaveBeenCalledWith('conv-42');
    expect(res.resolvedId).toBe('conv-42');
    expect(res.messages).toHaveLength(1);
  });

  it('short-circuits without reading the conversation when signed out', async () => {
    state.userId = null;

    const res = await loadHydratedPhilConversationMessages('conv-42');

    expect(res).toEqual({ resolvedId: '', messages: [] });
    expect(state.getSessionCalls).toBe(1);
    expect(state.getUserCalls).toBe(0);
    expect(getConversationById).not.toHaveBeenCalled();
  });

  it('falls back to getUser when getSession is omitted on a test stub', async () => {
    state.includeGetSession = false;
    getConversationById.mockResolvedValue({
      data: { id: 'conv-42', messages: [] },
      error: null,
    });

    const res = await loadHydratedPhilConversationMessages('conv-42');

    expect(res).toEqual({ resolvedId: 'conv-42', messages: [] });
    expect(state.getSessionCalls).toBe(0);
    expect(state.getUserCalls).toBe(1);
  });
});
