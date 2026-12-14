import { describe, it, expect, vi, beforeEach } from 'vitest';
import { teamApi } from './team';

vi.mock('../client', () => ({
  default: {
    list: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    invoke: vi.fn(),
    updateWhere: vi.fn(),
    registerSchema: vi.fn(),
    query: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

describe('teamApi', () => {
  beforeEach(() => vi.clearAllMocks());

  it('list fetches team members with profile join, ordered by order_index', async () => {
    api.list.mockResolvedValueOnce({ data: [], error: null });
    await teamApi.list('np-1');
    // Orders by the table's own order_index, not the joined view's full_name
    // (which made PostgREST throw and crashed the roster, issue #322).
    expect(api.list).toHaveBeenCalledWith(
      'nonprofit_team',
      { nonprofit_id: 'np-1' },
      {
        select: '*, profiles:profiles_public(*)',
        orderBy: 'order_index',
        ascending: true,
      },
    );
  });

  it('invites fetches pending invitations', async () => {
    api.list.mockResolvedValueOnce({ data: [], error: null });
    await teamApi.invites('np-1');
    expect(api.list).toHaveBeenCalledWith('nonprofit_invitations', {
      nonprofit_id: 'np-1',
      status: 'pending',
    });
  });

  it('updateMember calls api.update', async () => {
    api.update.mockResolvedValueOnce({ data: {}, error: null });
    await teamApi.updateMember('m1', { role: 'admin' });
    expect(api.update).toHaveBeenCalledWith('nonprofit_team', 'm1', { role: 'admin' });
  });

  it('removeMember calls api.delete', async () => {
    api.delete.mockResolvedValueOnce({ error: null });
    await teamApi.removeMember('m1');
    expect(api.delete).toHaveBeenCalledWith('nonprofit_team', 'm1');
  });

  it('sendInvitation invokes edge function', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await teamApi.sendInvitation({ email: 'test@test.com', role: 'member' });
    expect(api.invoke).toHaveBeenCalledWith('send-team-invitation', {
      email: 'test@test.com',
      role: 'member',
    });
  });

  it('verifyVolunteerLog calls updateWhere', async () => {
    api.updateWhere.mockResolvedValueOnce({ data: {}, error: null });
    await teamApi.verifyVolunteerLog('log1');
    expect(api.updateWhere).toHaveBeenCalledWith(
      'volunteer_logs',
      { id: 'log1' },
      { status: 'verified' },
    );
  });

  it('createManagedUser invokes edge function', async () => {
    api.invoke.mockResolvedValueOnce({ data: { userId: 'u1' }, error: null });
    await teamApi.createManagedUser({ name: 'John', email: 'john@test.com' });
    expect(api.invoke).toHaveBeenCalledWith('create-managed-user', {
      name: 'John',
      email: 'john@test.com',
    });
  });

  describe('listVolunteers', () => {
    const makeChain = () => {
      const chain: any = {};
      for (const m of ['select', 'eq', 'in']) chain[m] = vi.fn(() => chain);
      return chain;
    };

    it('batches the profiles_public lookup instead of an embedded join', async () => {
      // nonprofit_volunteers.user_id has no FK, so the old
      // profiles:user_id(...) embed made PostgREST reject the whole query.
      const volsChain = makeChain();
      const profilesChain = makeChain();
      api.query
        .mockImplementationOnce(async (_table: string, builder: any) => {
          builder(volsChain);
          return {
            data: [
              { id: 'v1', user_id: 'u1', status: 'active', email: 'ada@np.org' },
              { id: 'v2', user_id: 'u2', status: 'active', email: null },
              { id: 'v3', user_id: 'u1', status: 'pending', email: 'ada@np.org' },
              { id: 'v4', user_id: null, status: 'pending', email: 'new@np.org' },
            ],
            error: null,
          };
        })
        .mockImplementationOnce(async (_table: string, builder: any) => {
          builder(profilesChain);
          return {
            data: [{ id: 'u1', full_name: 'Ada Lovelace', avatar_url: 'a.png' }],
            error: null,
          };
        });

      const { data, error } = await teamApi.listVolunteers('np-1');

      expect(error).toBeNull();
      expect(api.query.mock.calls[0][0]).toBe('nonprofit_volunteers');
      expect(volsChain.select).toHaveBeenCalledWith(
        'id, user_id, status, allowed_tabs, created_at, email',
      );
      expect(volsChain.eq).toHaveBeenCalledWith('nonprofit_id', 'np-1');
      expect(api.query.mock.calls[1][0]).toBe('profiles_public');
      // Deduped ids, null user_ids dropped
      expect(profilesChain.in).toHaveBeenCalledWith('id', ['u1', 'u2']);

      // Matched profile stitched on, volunteer-row email fills the email slot
      expect(data[0].profiles).toEqual({
        full_name: 'Ada Lovelace',
        avatar_url: 'a.png',
        email: 'ada@np.org',
      });
      // No profiles_public row (invited but never signed up) -> null profile
      expect(data[1].profiles).toBeNull();
      expect(data[2].profiles).toEqual({
        full_name: 'Ada Lovelace',
        avatar_url: 'a.png',
        email: 'ada@np.org',
      });
      expect(data[3].profiles).toBeNull();
    });

    it('skips the profile lookup when no volunteer has a usable user_id', async () => {
      api.query.mockResolvedValueOnce({
        data: [{ id: 'v1', user_id: null, status: 'pending', email: 'new@np.org' }],
        error: null,
      });
      const { data, error } = await teamApi.listVolunteers('np-1');
      expect(error).toBeNull();
      expect(api.query).toHaveBeenCalledTimes(1);
      expect(data).toEqual([
        { id: 'v1', user_id: null, status: 'pending', email: 'new@np.org', profiles: null },
      ]);
    });

    it('returns the error without a profile lookup when the volunteers query fails', async () => {
      const boom = new Error('rls denied');
      api.query.mockResolvedValueOnce({ data: [], error: boom });
      const { data, error } = await teamApi.listVolunteers('np-1');
      expect(error).toBe(boom);
      expect(data).toEqual([]);
      expect(api.query).toHaveBeenCalledTimes(1);
    });
  });
});
