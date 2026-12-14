import { describe, expect, it, vi, beforeEach } from 'vitest';

/**
 * donorSegments is org-scoped CRUD over `donor_segments`, run entirely under the
 * user session (RLS by nonprofit_team membership). These tests assert the query
 * shaping (org filter, newest-first order, created_by pinned to auth.uid()),
 * input guards (trim + required fields), and the signed-out short-circuits. No
 * service-role path exists to test.
 */

const state: {
  userId: string | null;
  rows: unknown;
  singleRow: unknown;
  insertError: { message: string } | null;
  deleteError: { message: string } | null;
  table: string | null;
  eqCalls: Array<[string, string]>;
  orderCalls: Array<[string, boolean]>;
  insertValues: Record<string, unknown> | null;
} = {
  userId: 'me',
  rows: [],
  singleRow: null,
  insertError: null,
  deleteError: null,
  table: null,
  eqCalls: [],
  orderCalls: [],
  insertValues: null,
};

vi.mock('../client', () => {
  const selectBuilder = {
    eq: (column: string, value: string) => {
      state.eqCalls.push([column, value]);
      return selectBuilder;
    },
    order: (column: string, options: { ascending: boolean }) => {
      state.orderCalls.push([column, options.ascending]);
      return Promise.resolve({ data: state.rows, error: null });
    },
  };
  const insertBuilder = {
    select: () => ({
      single: () => Promise.resolve({ data: state.singleRow, error: state.insertError }),
    }),
  };
  const deleteBuilder = {
    eq: (column: string, value: string) => {
      state.eqCalls.push([column, value]);
      return Promise.resolve({ error: state.deleteError });
    },
  };
  const table = {
    select: () => selectBuilder,
    insert: (values: Record<string, unknown>) => {
      state.insertValues = values;
      return insertBuilder;
    },
    delete: () => deleteBuilder,
  };
  return {
    api: {
      supabase: {
        auth: {
          getUser: async () => ({ data: { user: state.userId ? { id: state.userId } : null } }),
        },
        from: (t: string) => {
          state.table = t;
          return table;
        },
      },
    },
  };
});

import { createDonorSegment, deleteDonorSegment, listDonorSegments } from './donorSegments';

beforeEach(() => {
  state.userId = 'me';
  state.rows = [];
  state.singleRow = null;
  state.insertError = null;
  state.deleteError = null;
  state.table = null;
  state.eqCalls = [];
  state.orderCalls = [];
  state.insertValues = null;
});

describe('listDonorSegments', () => {
  it('filters by org and orders by created_at newest-first', async () => {
    state.rows = [
      {
        id: 's1',
        nonprofit_id: 'org',
        name: 'Major Donors',
        definition: { filters: { amountRange: [1000, null] }, count: 12 },
        created_by: 'me',
        created_at: '2026-07-08T00:00:00Z',
        updated_at: '2026-07-08T00:00:00Z',
      },
    ];
    const res = await listDonorSegments('org');
    expect(state.table).toBe('donor_segments');
    expect(state.eqCalls).toContainEqual(['nonprofit_id', 'org']);
    expect(state.orderCalls).toContainEqual(['created_at', false]);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].name).toBe('Major Donors');
    expect(res.error).toBeNull();
  });

  it('returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listDonorSegments('org');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('returns empty without querying when no nonprofit id', async () => {
    const res = await listDonorSegments('');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });
});

describe('createDonorSegment', () => {
  it('inserts with created_by pinned to auth.uid(), a trimmed name, and the definition', async () => {
    state.singleRow = {
      id: 's9',
      nonprofit_id: 'org',
      name: 'Lapsed',
      definition: { filters: { recencyDays: [365, null] }, count: 4 },
      created_by: 'me',
      created_at: '2026-07-08T01:00:00Z',
      updated_at: '2026-07-08T01:00:00Z',
    };
    const res = await createDonorSegment({
      nonprofit_id: 'org',
      name: '  Lapsed  ',
      definition: { filters: { recencyDays: [365, null] }, count: 4 },
    });
    expect(state.table).toBe('donor_segments');
    expect(state.insertValues).toMatchObject({
      nonprofit_id: 'org',
      name: 'Lapsed',
      created_by: 'me',
    });
    expect(state.insertValues?.definition).toEqual({
      filters: { recencyDays: [365, null] },
      count: 4,
    });
    expect(res.data?.id).toBe('s9');
    expect(res.error).toBeNull();
  });

  it('returns an error without inserting when signed out', async () => {
    state.userId = null;
    const res = await createDonorSegment({ nonprofit_id: 'org', name: 'X', definition: {} });
    expect(res.data).toBeNull();
    expect(res.error?.message).toMatch(/signed in/i);
    expect(state.insertValues).toBeNull();
  });

  it('returns an error without inserting when the name is blank', async () => {
    const res = await createDonorSegment({ nonprofit_id: 'org', name: '   ', definition: {} });
    expect(res.data).toBeNull();
    expect(res.error).not.toBeNull();
    expect(state.insertValues).toBeNull();
  });

  it('returns an error without inserting when the nonprofit id is missing', async () => {
    const res = await createDonorSegment({ nonprofit_id: '', name: 'X', definition: {} });
    expect(res.data).toBeNull();
    expect(res.error).not.toBeNull();
    expect(state.insertValues).toBeNull();
  });
});

describe('deleteDonorSegment', () => {
  it('deletes by id under the user session', async () => {
    const res = await deleteDonorSegment('s1');
    expect(state.table).toBe('donor_segments');
    expect(state.eqCalls).toContainEqual(['id', 's1']);
    expect(res.error).toBeNull();
  });

  it('returns an error without deleting when signed out', async () => {
    state.userId = null;
    const res = await deleteDonorSegment('s1');
    expect(res.error?.message).toMatch(/signed in/i);
    expect(state.table).toBeNull();
  });

  it('returns an error without deleting when no id', async () => {
    const res = await deleteDonorSegment('');
    expect(res.error).not.toBeNull();
    expect(state.table).toBeNull();
  });
});
