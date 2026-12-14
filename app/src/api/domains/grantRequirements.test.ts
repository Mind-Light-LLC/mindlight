import { describe, expect, it, beforeEach, vi } from 'vitest';

/**
 * grantRequirements reads and writes the `grant_extracted_requirements` table under
 * the user session (RLS, org-scoped). These tests assert the read filter/order
 * shaping and normalization, the signed-out short-circuits, the empty-array no-op,
 * the error pass-through, and the delete-then-insert seams. Mirrors
 * grantMilestones.test.ts.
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
  listRequirementsForApplication,
  bulkInsertRequirements,
  deleteRequirementsForApplication,
  type ExtractedRequirementInsert,
} from './grantRequirements';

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

function insertRow(): ExtractedRequirementInsert {
  return {
    application_id: 'app1',
    nonprofit_id: 'org1',
    kind: 'deadline',
    label: 'Application deadline',
    value: '2026-08-01',
  };
}

describe('grantRequirements reads', () => {
  it('filters by application and orders by kind then order_index, normalizing rows', async () => {
    state.rows = [
      { id: 'r1', application_id: 'app1', kind: 'deadline', label: 'Deadline A' },
      { id: 'bad', application_id: 'app1', kind: 'mystery', label: 'dropped' },
    ];
    const res = await listRequirementsForApplication('app1');
    expect(state.table).toBe('grant_extracted_requirements');
    expect(state.eqCalls).toContainEqual(['application_id', 'app1']);
    expect(state.orderCalls).toContainEqual(['kind', true]);
    expect(state.orderCalls).toContainEqual(['order_index', true]);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].label).toBe('Deadline A');
    expect(res.error).toBeNull();
  });

  it('returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listRequirementsForApplication('app1');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('returns empty without querying when no application id', async () => {
    const res = await listRequirementsForApplication('');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('passes a read error through', async () => {
    state.error = { message: 'boom' };
    const res = await listRequirementsForApplication('app1');
    expect(res.error).toEqual({ message: 'boom' });
  });
});

describe('grantRequirements bulkInsert', () => {
  it('inserts the rows under the user session', async () => {
    const res = await bulkInsertRequirements([insertRow()]);
    expect(state.table).toBe('grant_extracted_requirements');
    expect(state.inserted).toHaveLength(1);
    expect(res.error).toBeNull();
  });

  it('is a no-op on an empty array', async () => {
    const res = await bulkInsertRequirements([]);
    expect(state.inserted).toBeNull();
    expect(state.table).toBeNull();
    expect(res.error).toBeNull();
  });

  it('is a no-op when signed out', async () => {
    state.userId = null;
    const res = await bulkInsertRequirements([insertRow()]);
    expect(state.inserted).toBeNull();
    expect(state.table).toBeNull();
    expect(res.error).toBeNull();
  });

  it('surfaces the error shape on a failing insert', async () => {
    state.error = { message: 'denied' };
    const res = await bulkInsertRequirements([insertRow()]);
    expect(res.error).toEqual({ message: 'denied' });
  });
});

describe('grantRequirements deleteForApplication', () => {
  it('deletes the rows for the application by id', async () => {
    const res = await deleteRequirementsForApplication('app1');
    expect(state.table).toBe('grant_extracted_requirements');
    expect(state.deleted).toBe(true);
    expect(state.eqCalls).toContainEqual(['application_id', 'app1']);
    expect(res.error).toBeNull();
  });

  it('is a no-op when signed out', async () => {
    state.userId = null;
    const res = await deleteRequirementsForApplication('app1');
    expect(state.deleted).toBe(false);
    expect(state.table).toBeNull();
    expect(res.error).toBeNull();
  });
});
