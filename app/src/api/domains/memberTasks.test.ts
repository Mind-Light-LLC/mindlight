import { describe, expect, it, vi, beforeEach } from 'vitest';

/**
 * memberTasks is read-only: it resolves the viewer from the auth session and
 * filters `nonprofit_member_tasks` by org + role. These tests assert the filter
 * shaping and the signed-out short-circuit. There is no write path in scope.
 */

const state: {
  userId: string | null;
  includeGetSession: boolean;
  getSessionCalls: number;
  getUserCalls: number;
  rows: unknown;
  eqCalls: Array<[string, string]>;
  notCalls: Array<[string, string, null]>;
  table: string | null;
} = {
  userId: 'me',
  includeGetSession: true,
  getSessionCalls: 0,
  getUserCalls: 0,
  rows: [],
  eqCalls: [],
  notCalls: [],
  table: null,
};

vi.mock('../client', () => {
  const builder = {
    select: () => builder,
    eq: (column: string, value: string) => {
      state.eqCalls.push([column, value]);
      return builder;
    },
    not: (column: string, operator: string, value: null) => {
      state.notCalls.push([column, operator, value]);
      return builder;
    },
    order: () => Promise.resolve({ data: state.rows, error: null }),
  };
  return {
    api: {
      supabase: {
        get auth() {
          const getUser = async () => {
            state.getUserCalls += 1;
            return { data: { user: state.userId ? { id: state.userId } : null } };
          };
          if (!state.includeGetSession) {
            return { getUser };
          }
          return {
            getSession: async () => {
              state.getSessionCalls += 1;
              return {
                data: { session: state.userId ? { user: { id: state.userId } } : null },
                error: null,
              };
            },
            getUser,
          };
        },
        from: (table: string) => {
          state.table = table;
          return builder;
        },
      },
    },
  };
});

import {
  isOpenMemberTask,
  listMemberTaskDeadlinesForMe,
  listMemberTasksAssignedToMe,
  listMemberTasksForNonprofit,
  listMemberTasksPostedByMe,
  type NonprofitMemberTaskRow,
} from './memberTasks';

beforeEach(() => {
  state.userId = 'me';
  state.includeGetSession = true;
  state.getSessionCalls = 0;
  state.getUserCalls = 0;
  state.rows = [];
  state.eqCalls = [];
  state.notCalls = [];
  state.table = null;
});

describe('memberTasks (read-only)', () => {
  it('listAssignedToMe filters by org and the viewer as assignee', async () => {
    state.rows = [
      { id: 't1', nonprofit_id: 'org', assignee_profile_id: 'me', title: 'Do the thing' },
    ];
    const res = await listMemberTasksAssignedToMe('org');
    expect(state.getSessionCalls).toBe(1);
    expect(state.getUserCalls).toBe(0);
    expect(state.table).toBe('nonprofit_member_tasks');
    expect(state.eqCalls).toContainEqual(['nonprofit_id', 'org']);
    expect(state.eqCalls).toContainEqual(['assignee_profile_id', 'me']);
    expect(res.data).toHaveLength(1);
    expect(res.error).toBeNull();
  });

  it('falls back to getUser when getSession is absent on a test stub', async () => {
    state.includeGetSession = false;
    state.rows = [
      { id: 't1', nonprofit_id: 'org', assignee_profile_id: 'me', title: 'Do the thing' },
    ];
    const res = await listMemberTasksAssignedToMe('org');
    expect(state.getSessionCalls).toBe(0);
    expect(state.getUserCalls).toBe(1);
    expect(res.data).toHaveLength(1);
  });

  it('listPostedByMe filters by the viewer as assigner', async () => {
    state.rows = [];
    await listMemberTasksPostedByMe('org');
    expect(state.eqCalls).toContainEqual(['nonprofit_id', 'org']);
    expect(state.eqCalls).toContainEqual(['assigner_profile_id', 'me']);
  });

  it('returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listMemberTasksAssignedToMe('org');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('returns empty without querying when no nonprofit id', async () => {
    const res = await listMemberTasksAssignedToMe('');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('listDeadlinesForMe filters to the viewer as assignee and to dated rows', async () => {
    state.rows = [
      { id: 't1', nonprofit_id: 'org', assignee_profile_id: 'me', due_date: '2026-07-01' },
    ];
    const res = await listMemberTaskDeadlinesForMe('org');
    expect(state.table).toBe('nonprofit_member_tasks');
    expect(state.eqCalls).toContainEqual(['nonprofit_id', 'org']);
    expect(state.eqCalls).toContainEqual(['assignee_profile_id', 'me']);
    expect(state.notCalls).toContainEqual(['due_date', 'is', null]);
    expect(res.data).toHaveLength(1);
    expect(res.error).toBeNull();
  });

  it('listDeadlinesForMe returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listMemberTaskDeadlinesForMe('org');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('listForNonprofit filters by org only (org-wide read, no me-scope)', async () => {
    state.rows = [
      { id: 't1', nonprofit_id: 'org', assignee_profile_id: 'someone' },
      { id: 't2', nonprofit_id: 'org', assignee_profile_id: 'another' },
    ];
    const res = await listMemberTasksForNonprofit('org');
    expect(state.table).toBe('nonprofit_member_tasks');
    expect(state.eqCalls).toContainEqual(['nonprofit_id', 'org']);
    // org-wide: it does NOT filter by the viewer as assignee or assigner
    expect(state.eqCalls).not.toContainEqual(['assignee_profile_id', 'me']);
    expect(state.eqCalls).not.toContainEqual(['assigner_profile_id', 'me']);
    expect(res.data).toHaveLength(2);
    expect(res.error).toBeNull();
  });

  it('listForNonprofit returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listMemberTasksForNonprofit('org');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('listForNonprofit returns empty without querying when no nonprofit id', async () => {
    const res = await listMemberTasksForNonprofit('');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });
});

describe('isOpenMemberTask', () => {
  function row(status: string): NonprofitMemberTaskRow {
    return {
      id: 't',
      nonprofit_id: 'org',
      assigner_profile_id: 'a',
      assignee_profile_id: 'b',
      title: 'T',
      body: null,
      status,
      source: 'teammate',
      work_item_id: null,
      due_date: null,
      priority: 'medium',
      created_at: '2026-06-01T00:00:00Z',
      updated_at: '2026-06-01T00:00:00Z',
      completed_at: null,
    };
  }

  it('treats open and in_progress as open, everything else as closed', () => {
    expect(isOpenMemberTask(row('open'))).toBe(true);
    expect(isOpenMemberTask(row('in_progress'))).toBe(true);
    expect(isOpenMemberTask(row('done'))).toBe(false);
    expect(isOpenMemberTask(row('cancelled'))).toBe(false);
  });
});
