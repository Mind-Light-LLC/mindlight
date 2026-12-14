import { describe, expect, it, vi, beforeEach } from 'vitest';

/**
 * grantMilestones reads and writes the `grant_application_milestones` table under
 * the user session (RLS, org-scoped). These tests assert the read filter/order
 * shaping, the signed-out short-circuits, the error pass-through, and each write
 * seam: create stamps created_by + source, update patches only the given fields,
 * and remove deletes by id.
 */

const state: {
  userId: string | null;
  includeGetSession: boolean;
  getSessionCalls: number;
  getUserCalls: number;
  rows: unknown;
  single: unknown;
  error: { message: string } | null;
  table: string | null;
  eqCalls: Array<[string, string]>;
  orderCalls: Array<[string, boolean]>;
  inserted: Record<string, unknown> | null;
  updated: Record<string, unknown> | null;
  deleted: boolean;
} = {
  userId: 'me',
  includeGetSession: true,
  getSessionCalls: 0,
  getUserCalls: 0,
  rows: [],
  single: null,
  error: null,
  table: null,
  eqCalls: [],
  orderCalls: [],
  inserted: null,
  updated: null,
  deleted: false,
};

vi.mock('../client', () => {
  const builder = {
    select: () => builder,
    eq: (column: string, value: string) => {
      state.eqCalls.push([column, value]);
      return builder;
    },
    order: (column: string, options: { ascending: boolean }) => {
      state.orderCalls.push([column, options.ascending]);
      return builder;
    },
    insert: (values: Record<string, unknown>) => {
      state.inserted = values;
      return builder;
    },
    update: (values: Record<string, unknown>) => {
      state.updated = values;
      return builder;
    },
    delete: () => {
      state.deleted = true;
      return builder;
    },
    single: () => Promise.resolve({ data: state.single, error: state.error }),
    then: (resolve: (value: { data: unknown; error: { message: string } | null }) => unknown) =>
      resolve({ data: state.rows, error: state.error }),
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
  listMilestonesForApplication,
  createMilestone,
  updateMilestone,
  removeMilestone,
  type GrantApplicationMilestone,
} from './grantMilestones';

beforeEach(() => {
  state.userId = 'me';
  state.includeGetSession = true;
  state.getSessionCalls = 0;
  state.getUserCalls = 0;
  state.rows = [];
  state.single = null;
  state.error = null;
  state.table = null;
  state.eqCalls = [];
  state.orderCalls = [];
  state.inserted = null;
  state.updated = null;
  state.deleted = false;
});

function row(overrides: Partial<GrantApplicationMilestone> = {}): GrantApplicationMilestone {
  return {
    id: 'm1',
    nonprofit_id: 'org',
    application_id: 'app1',
    title: 'Draft narrative',
    description: null,
    due_date: '2026-07-01',
    owner_profile_id: null,
    status: 'pending',
    source: 'human',
    work_item_id: null,
    sort_order: 0,
    created_by: 'me',
    created_at: '2026-06-01T00:00:00Z',
    updated_at: '2026-06-01T00:00:00Z',
    ...overrides,
  };
}

describe('grantMilestones reads', () => {
  it('listForApplication filters by application and orders by sort_order then due_date', async () => {
    state.rows = [row()];
    const res = await listMilestonesForApplication('app1');
    expect(state.getSessionCalls).toBe(1);
    expect(state.getUserCalls).toBe(0);
    expect(state.table).toBe('grant_application_milestones');
    expect(state.eqCalls).toContainEqual(['application_id', 'app1']);
    expect(state.orderCalls).toContainEqual(['sort_order', true]);
    expect(state.orderCalls).toContainEqual(['due_date', true]);
    expect(res.data).toHaveLength(1);
    expect(res.error).toBeNull();
  });

  it('falls back to getUser when getSession is absent on a test stub', async () => {
    state.includeGetSession = false;
    state.rows = [row()];
    const res = await listMilestonesForApplication('app1');
    expect(state.getSessionCalls).toBe(0);
    expect(state.getUserCalls).toBe(1);
    expect(res.data).toHaveLength(1);
  });

  it('returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listMilestonesForApplication('app1');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('returns empty without querying when no application id', async () => {
    const res = await listMilestonesForApplication('');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('passes a read error through', async () => {
    state.error = { message: 'boom' };
    const res = await listMilestonesForApplication('app1');
    expect(res.error).toEqual({ message: 'boom' });
  });
});

describe('grantMilestones create', () => {
  it('inserts with created_by set to the viewer and source human', async () => {
    state.single = row({ id: 'new' });
    const res = await createMilestone({
      nonprofit_id: 'org',
      application_id: 'app1',
      title: 'Draft narrative',
    });
    expect(state.table).toBe('grant_application_milestones');
    expect(state.inserted).toMatchObject({
      nonprofit_id: 'org',
      application_id: 'app1',
      title: 'Draft narrative',
      created_by: 'me',
      source: 'human',
    });
    expect(res.data?.id).toBe('new');
    expect(res.error).toBeNull();
  });

  it('defaults optional fields (description/due_date/owner null, sort_order 0)', async () => {
    state.single = row();
    await createMilestone({ nonprofit_id: 'org', application_id: 'app1', title: 'T' });
    expect(state.inserted).toMatchObject({
      description: null,
      due_date: null,
      owner_profile_id: null,
      sort_order: 0,
    });
  });

  it('does not insert when signed out', async () => {
    state.userId = null;
    const res = await createMilestone({ nonprofit_id: 'org', application_id: 'app1', title: 'T' });
    expect(state.inserted).toBeNull();
    expect(state.table).toBeNull();
    expect(res.error).not.toBeNull();
  });

  it('passes an insert error through', async () => {
    state.error = { message: 'denied' };
    const res = await createMilestone({ nonprofit_id: 'org', application_id: 'app1', title: 'T' });
    expect(res.error).toEqual({ message: 'denied' });
  });
});

describe('grantMilestones update', () => {
  it('patches only the supplied fields and targets the row id', async () => {
    state.single = row({ status: 'done' });
    const res = await updateMilestone('m1', { status: 'done', title: 'New title' });
    expect(state.updated).toEqual({ status: 'done', title: 'New title' });
    expect(state.eqCalls).toContainEqual(['id', 'm1']);
    expect(res.data?.status).toBe('done');
    expect(res.error).toBeNull();
  });

  it('keeps a null owner assignment distinct from an absent one', async () => {
    state.single = row();
    await updateMilestone('m1', { owner_profile_id: null });
    expect(state.updated).toEqual({ owner_profile_id: null });
  });

  it('does not update when signed out', async () => {
    state.userId = null;
    const res = await updateMilestone('m1', { status: 'done' });
    expect(state.updated).toBeNull();
    expect(res.error).not.toBeNull();
  });
});

describe('grantMilestones remove', () => {
  it('deletes the row by id', async () => {
    const res = await removeMilestone('m1');
    expect(state.table).toBe('grant_application_milestones');
    expect(state.deleted).toBe(true);
    expect(state.eqCalls).toContainEqual(['id', 'm1']);
    expect(res.error).toBeNull();
  });

  it('does not delete when signed out', async () => {
    state.userId = null;
    const res = await removeMilestone('m1');
    expect(state.deleted).toBe(false);
    expect(res.error).not.toBeNull();
  });
});
