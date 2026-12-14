import { describe, expect, it, beforeEach, vi } from 'vitest';

/**
 * grantSubmissions reads and records the `grant_submissions` table under the user
 * session (RLS, org-scoped, full CRUD). These tests assert the read filter / order
 * shaping (newest-first) and normalization, the signed-out short-circuits, the
 * insert seam (actor_id stamped from the session, not the caller), and the error
 * pass-through. No service-role path is exercised.
 */

const state: {
  userId: string | null;
  rows: unknown;
  single: unknown;
  error: { message: string } | null;
  table: string | null;
  eqCalls: Array<[string, string]>;
  orderCalls: Array<[string, boolean]>;
  inserted: Record<string, unknown> | null;
} = {
  userId: 'me',
  rows: [],
  single: null,
  error: null,
  table: null,
  eqCalls: [],
  orderCalls: [],
  inserted: null,
};

vi.mock('../../client', () => {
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
    single: () => Promise.resolve({ data: state.single, error: state.error }),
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
  listSubmissionsForApplication,
  recordSubmission,
  type SubmissionInsert,
} from './grantSubmissions';

beforeEach(() => {
  state.userId = 'me';
  state.rows = [];
  state.single = null;
  state.error = null;
  state.table = null;
  state.eqCalls = [];
  state.orderCalls = [];
  state.inserted = null;
});

function insertRow(): SubmissionInsert {
  return {
    application_id: 'app1',
    nonprofit_id: 'org1',
    method: 'portal',
    package_hash: 'abcd1234',
    confirmation_number: 'CONF-9',
  };
}

describe('grantSubmissions reads', () => {
  it('filters by application and orders newest-first, normalizing rows', async () => {
    state.rows = [
      { id: 's1', application_id: 'app1', package_hash: 'h1', method: 'portal' },
      { id: 'bad', application_id: 'app1' }, // no package_hash → dropped
    ];
    const res = await listSubmissionsForApplication('app1');
    expect(state.table).toBe('grant_submissions');
    expect(state.eqCalls).toContainEqual(['application_id', 'app1']);
    expect(state.orderCalls).toContainEqual(['submitted_at', false]);
    expect(state.orderCalls).toContainEqual(['order_index', false]);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].method).toBe('portal');
    expect(res.error).toBeNull();
  });

  it('returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listSubmissionsForApplication('app1');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('returns empty without querying when no application id', async () => {
    const res = await listSubmissionsForApplication('');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('passes a read error through', async () => {
    state.error = { message: 'boom' };
    const res = await listSubmissionsForApplication('app1');
    expect(res.error).toEqual({ message: 'boom' });
  });
});

describe('grantSubmissions record', () => {
  it('records one submission and stamps actor_id from the session', async () => {
    state.single = {
      id: 's1',
      application_id: 'app1',
      method: 'portal',
      package_hash: 'abcd1234',
      confirmation_number: 'CONF-9',
    };
    const res = await recordSubmission(insertRow());
    expect(state.table).toBe('grant_submissions');
    expect(state.inserted).toMatchObject({
      application_id: 'app1',
      nonprofit_id: 'org1',
      method: 'portal',
      package_hash: 'abcd1234',
      confirmation_number: 'CONF-9',
      actor_id: 'me',
    });
    expect(res.data?.id).toBe('s1');
    expect(res.error).toBeNull();
  });

  it('is a no-op returning null data when signed out', async () => {
    state.userId = null;
    const res = await recordSubmission(insertRow());
    expect(state.inserted).toBeNull();
    expect(state.table).toBeNull();
    expect(res.data).toBeNull();
    expect(res.error).toBeNull();
  });

  it('surfaces the error shape on a failing insert', async () => {
    state.error = { message: 'denied' };
    const res = await recordSubmission(insertRow());
    expect(res.error).toEqual({ message: 'denied' });
  });
});
