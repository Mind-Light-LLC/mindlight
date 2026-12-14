import { describe, expect, it, beforeEach, vi } from 'vitest';

/**
 * grantEligibilityDecisions reads and writes the `grant_eligibility_decisions`
 * table under the user session (RLS, org-scoped). These tests assert the read
 * filter/order shaping and normalization, the signed-out short-circuits, the
 * empty-array no-op, the error pass-through, and the delete-then-insert seams.
 * Mirrors grantRequirements.test.ts.
 */

const state: {
  userId: string | null;
  rows: unknown;
  error: { message: string } | null;
  table: string | null;
  eqCalls: Array<[string, string]>;
  orderCalls: Array<[string, boolean]>;
  inserted: Record<string, unknown>[] | null;
  deleted: boolean;
} = {
  userId: 'me',
  rows: [],
  error: null,
  table: null,
  eqCalls: [],
  orderCalls: [],
  inserted: null,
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
    insert: (values: Record<string, unknown>[]) => {
      state.inserted = values;
      return builder;
    },
    delete: () => {
      state.deleted = true;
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
  listDecisionsForApplication,
  bulkInsertDecisions,
  deleteDecisionsForApplication,
  type EligibilityDecisionInsert,
} from './grantEligibilityDecisions';

beforeEach(() => {
  state.userId = 'me';
  state.rows = [];
  state.error = null;
  state.table = null;
  state.eqCalls = [];
  state.orderCalls = [];
  state.inserted = null;
  state.deleted = false;
});

function insertRow(): EligibilityDecisionInsert {
  return {
    application_id: 'app1',
    nonprofit_id: 'org1',
    criterion_label: '501(c)(3) status required',
    status: 'pass',
    method: 'deterministic',
  };
}

describe('grantEligibilityDecisions reads', () => {
  it('filters by application and orders by order_index, normalizing rows', async () => {
    state.rows = [
      { id: 'd1', application_id: 'app1', criterion_label: 'A', status: 'pass', method: 'model' },
      { id: 'bad', application_id: 'app1', criterion_label: '' },
    ];
    const res = await listDecisionsForApplication('app1');
    expect(state.table).toBe('grant_eligibility_decisions');
    expect(state.eqCalls).toContainEqual(['application_id', 'app1']);
    expect(state.orderCalls).toContainEqual(['order_index', true]);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].criterionLabel).toBe('A');
    expect(res.error).toBeNull();
  });

  it('returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listDecisionsForApplication('app1');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('returns empty without querying when no application id', async () => {
    const res = await listDecisionsForApplication('');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('passes a read error through', async () => {
    state.error = { message: 'boom' };
    const res = await listDecisionsForApplication('app1');
    expect(res.error).toEqual({ message: 'boom' });
  });
});

describe('grantEligibilityDecisions bulkInsert', () => {
  it('inserts the rows under the user session', async () => {
    const res = await bulkInsertDecisions([insertRow()]);
    expect(state.table).toBe('grant_eligibility_decisions');
    expect(state.inserted).toHaveLength(1);
    expect(res.error).toBeNull();
  });

  it('is a no-op on an empty array', async () => {
    const res = await bulkInsertDecisions([]);
    expect(state.inserted).toBeNull();
    expect(state.table).toBeNull();
    expect(res.error).toBeNull();
  });

  it('is a no-op when signed out', async () => {
    state.userId = null;
    const res = await bulkInsertDecisions([insertRow()]);
    expect(state.inserted).toBeNull();
    expect(state.table).toBeNull();
    expect(res.error).toBeNull();
  });

  it('surfaces the error shape on a failing insert', async () => {
    state.error = { message: 'denied' };
    const res = await bulkInsertDecisions([insertRow()]);
    expect(res.error).toEqual({ message: 'denied' });
  });
});

describe('grantEligibilityDecisions deleteForApplication', () => {
  it('deletes the rows for the application by id', async () => {
    const res = await deleteDecisionsForApplication('app1');
    expect(state.table).toBe('grant_eligibility_decisions');
    expect(state.deleted).toBe(true);
    expect(state.eqCalls).toContainEqual(['application_id', 'app1']);
    expect(res.error).toBeNull();
  });

  it('is a no-op when signed out', async () => {
    state.userId = null;
    const res = await deleteDecisionsForApplication('app1');
    expect(state.deleted).toBe(false);
    expect(state.table).toBeNull();
    expect(res.error).toBeNull();
  });
});
