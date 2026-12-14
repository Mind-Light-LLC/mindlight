import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The feed is strictly read-side: these tests pin the table, filters, order,
 * and caps of each query, the typed error path (never a silent empty), and
 * the row passthrough.
 */

const h = vi.hoisted(() => {
  const state = {
    response: { data: [] as unknown[], error: null as { message?: string } | null },
    teamResponse: {
      data: { id: 'tm-1' } as { id?: string } | null,
      error: null as { message?: string } | null,
    },
    includeGetSession: true,
    userId: 'user-1' as string | null,
    sessionError: null as Error | null,
  };
  const getSession = vi.fn(async () => ({
    data: { session: state.userId ? { user: { id: state.userId } } : null },
    error: state.sessionError,
  }));
  const getUser = vi.fn(async () => ({
    data: { user: state.userId ? { id: state.userId } : null },
    error: null,
  }));
  const maybeSingle = vi.fn(async () => state.teamResponse);
  const limit = vi.fn((n: number) => {
    if (n === 1) {
      return { maybeSingle };
    }
    return Promise.resolve(state.response);
  });
  const order = vi.fn(() => ({ limit }));
  const inFilter = vi.fn(() => ({ order }));
  const eq3 = vi.fn(() => ({ limit }));
  const eq2 = vi.fn(() => ({ eq: eq3 }));
  const eq = vi.fn(() => ({ in: inFilter, order, eq: eq2 }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return {
    state,
    getSession,
    getUser,
    maybeSingle,
    limit,
    order,
    inFilter,
    eq,
    eq2,
    eq3,
    select,
    from,
  };
});

vi.mock('@lib/supabaseClient', () => ({
  supabase: {
    get auth() {
      if (!h.state.includeGetSession) {
        return { getUser: h.getUser };
      }
      return { getSession: h.getSession, getUser: h.getUser };
    },
    from: h.from,
  },
}));

import { AGENT_WORK_ITEM_STATUSES, agentTaskFeed, loadViewerTeamMemberId } from './agentTaskFeed';

describe('agentTaskFeed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.state.response = { data: [], error: null };
    h.state.teamResponse = { data: { id: 'tm-1' }, error: null };
    h.state.includeGetSession = true;
    h.state.userId = 'user-1';
    h.state.sessionError = null;
  });

  it('lists work items in the surfaced statuses, recent-first, capped at 100', async () => {
    const row = { id: 'wi-1', status: 'pending_approval' };
    h.state.response = { data: [row], error: null };

    const result = await agentTaskFeed.listAgentWorkItems('org-1');

    expect(h.from).toHaveBeenCalledWith('phil_work_items');
    expect(h.eq).toHaveBeenCalledWith('nonprofit_id', 'org-1');
    expect(h.inFilter).toHaveBeenCalledWith('status', [...AGENT_WORK_ITEM_STATUSES]);
    expect(h.order).toHaveBeenCalledWith('updated_at', { ascending: false });
    expect(h.limit).toHaveBeenCalledWith(100);
    expect(result.data).toEqual([row]);
    expect(result.error).toBeNull();
  });

  it('never widens the caps past the module limits', async () => {
    await agentTaskFeed.listAgentWorkItems('org-1', { limit: 5000 });
    expect(h.limit).toHaveBeenCalledWith(100);
    await agentTaskFeed.listAgentJobs('org-1', { limit: 5000 });
    expect(h.limit).toHaveBeenLastCalledWith(50);
  });

  it('lists jobs for the nonprofit without a status filter, capped at 50', async () => {
    await agentTaskFeed.listAgentJobs('org-1');
    expect(h.from).toHaveBeenCalledWith('phil_jobs');
    expect(h.eq).toHaveBeenCalledWith('nonprofit_id', 'org-1');
    expect(h.inFilter).not.toHaveBeenCalled();
    expect(h.order).toHaveBeenCalledWith('updated_at', { ascending: false });
    expect(h.limit).toHaveBeenCalledWith(50);
  });

  it('returns a typed error instead of a silent empty result', async () => {
    h.state.response = { data: [], error: { message: 'permission denied' } };
    const items = await agentTaskFeed.listAgentWorkItems('org-1');
    expect(items.error).toBeInstanceOf(Error);
    expect(items.error?.message).toBe('permission denied');

    h.state.response = { data: [], error: {} };
    const jobs = await agentTaskFeed.listAgentJobs('org-1');
    expect(jobs.error?.message).toBe('Could not load agent jobs.');
  });
});

describe('loadViewerTeamMemberId', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.state.teamResponse = { data: { id: 'tm-1' }, error: null };
    h.state.includeGetSession = true;
    h.state.userId = 'user-1';
    h.state.sessionError = null;
  });

  it('resolves the active team member id via getSession without calling getUser', async () => {
    const teamMemberId = await loadViewerTeamMemberId('org-1');

    expect(teamMemberId).toBe('tm-1');
    expect(h.getSession).toHaveBeenCalledTimes(1);
    expect(h.getUser).not.toHaveBeenCalled();
    expect(h.from).toHaveBeenCalledWith('nonprofit_team');
    expect(h.eq).toHaveBeenCalledWith('nonprofit_id', 'org-1');
    expect(h.eq2).toHaveBeenCalledWith('profile_id', 'user-1');
    expect(h.eq3).toHaveBeenCalledWith('status', 'active');
  });

  it('returns null without querying nonprofit_team when signed out or errored', async () => {
    h.state.userId = null;
    await expect(loadViewerTeamMemberId('org-1')).resolves.toBeNull();
    expect(h.from).not.toHaveBeenCalled();
    expect(h.getUser).not.toHaveBeenCalled();

    h.state.userId = 'user-1';
    h.state.sessionError = new Error('expired');
    await expect(loadViewerTeamMemberId('org-1')).resolves.toBeNull();
    expect(h.from).not.toHaveBeenCalled();
  });

  it('falls back to getUser when getSession is omitted on a test stub', async () => {
    h.state.includeGetSession = false;

    const teamMemberId = await loadViewerTeamMemberId('org-1');

    expect(teamMemberId).toBe('tm-1');
    expect(h.getSession).not.toHaveBeenCalled();
    expect(h.getUser).toHaveBeenCalledTimes(1);
  });
});
