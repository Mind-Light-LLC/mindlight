import { describe, expect, it, beforeEach, vi } from 'vitest';

/**
 * grantApprovals reads and appends the `grant_approval_events` table under the user
 * session (RLS, org-scoped, append-only). These tests assert the read
 * filter/order shaping and normalization, the signed-out short-circuits, the
 * insert seam, and the error pass-through. No service-role path is exercised.
 */

const state: {
  userId: string | null;
  rows: unknown;
  error: { message: string } | null;
  table: string | null;
  eqCalls: Array<[string, string]>;
  orderCalls: Array<[string, boolean]>;
  inserted: Record<string, unknown>[] | null;
} = {
  userId: 'me',
  rows: [],
  error: null,
  table: null,
  eqCalls: [],
  orderCalls: [],
  inserted: null,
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
    insert: (values: Record<string, unknown>[]) => {
      state.inserted = values;
      return builder;
    },
    then: (resolve: (value: { data: unknown; error: { message: string } | null }) => unknown) =>
      resolve({ data: state.rows, error: state.error }),
  };
  return {
    api: {
      supabase: {
        auth: {
          getUser: async () => ({ data: { user: state.userId ? { id: state.userId } : null } }),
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
  listApprovalsForApplication,
  recordApprovalEvent,
  type ApprovalEventInsert,
} from './grantApprovals';

beforeEach(() => {
  state.userId = 'me';
  state.rows = [];
  state.error = null;
  state.table = null;
  state.eqCalls = [];
  state.orderCalls = [];
  state.inserted = null;
});

function insertRow(): ApprovalEventInsert {
  return {
    application_id: 'app1',
    nonprofit_id: 'org1',
    reviewer_role: 'finance',
    decision: 'approved',
    actor_id: 'user-1',
  };
}

describe('grantApprovals reads', () => {
  it('filters by application and orders by created_at then order_index, normalizing rows', async () => {
    state.rows = [
      {
        id: 'e1',
        application_id: 'app1',
        reviewer_role: 'finance',
        decision: 'approved',
        actor_id: 'u1',
      },
      { id: 'bad', application_id: 'app1' },
    ];
    const res = await listApprovalsForApplication('app1');
    expect(state.table).toBe('grant_approval_events');
    expect(state.eqCalls).toContainEqual(['application_id', 'app1']);
    expect(state.orderCalls).toContainEqual(['created_at', true]);
    expect(state.orderCalls).toContainEqual(['order_index', true]);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].reviewerRole).toBe('finance');
    expect(res.error).toBeNull();
  });

  it('returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listApprovalsForApplication('app1');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('returns empty without querying when no application id', async () => {
    const res = await listApprovalsForApplication('');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('passes a read error through', async () => {
    state.error = { message: 'boom' };
    const res = await listApprovalsForApplication('app1');
    expect(res.error).toEqual({ message: 'boom' });
  });
});

describe('grantApprovals recordEvent', () => {
  it('appends one event under the user session', async () => {
    const res = await recordApprovalEvent(insertRow());
    expect(state.table).toBe('grant_approval_events');
    expect(state.inserted).toHaveLength(1);
    expect(state.inserted?.[0]).toMatchObject({ reviewer_role: 'finance', decision: 'approved' });
    expect(res.error).toBeNull();
  });

  it('is a no-op when signed out', async () => {
    state.userId = null;
    const res = await recordApprovalEvent(insertRow());
    expect(state.inserted).toBeNull();
    expect(state.table).toBeNull();
    expect(res.error).toBeNull();
  });

  it('surfaces the error shape on a failing insert', async () => {
    state.error = { message: 'denied' };
    const res = await recordApprovalEvent(insertRow());
    expect(res.error).toEqual({ message: 'denied' });
  });
});
