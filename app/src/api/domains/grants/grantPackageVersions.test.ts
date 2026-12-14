import { describe, expect, it, beforeEach, vi } from 'vitest';

/**
 * grantPackageVersions reads and locks the `grant_package_versions` table under the
 * user session (RLS, org-scoped, append-only). These tests assert the read filter /
 * order shaping (version desc, newest-first) and normalization, the signed-out
 * short-circuits, the lock seam (next version computed from existing rows, locked_by
 * stamped from the session, not the caller), and the insert-error / collision path.
 * No service-role path is exercised.
 */

const state: {
  userId: string | null;
  rows: unknown;
  single: unknown;
  error: { message: string } | null;
  insertError: { message: string } | null;
  table: string | null;
  eqCalls: Array<[string, string]>;
  orderCalls: Array<[string, boolean]>;
  inserted: Record<string, unknown> | null;
} = {
  userId: 'me',
  rows: [],
  single: null,
  error: null,
  insertError: null,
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
    single: () => Promise.resolve({ data: state.single, error: state.insertError }),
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
  listVersionsForApplication,
  lockVersion,
  type LockVersionInput,
} from './grantPackageVersions';

beforeEach(() => {
  state.userId = 'me';
  state.rows = [];
  state.single = null;
  state.error = null;
  state.insertError = null;
  state.table = null;
  state.eqCalls = [];
  state.orderCalls = [];
  state.inserted = null;
});

function lockInput(): LockVersionInput {
  return {
    application_id: 'app1',
    nonprofit_id: 'org1',
    package_hash: 'abcd1234',
    answers_snapshot: { q1: 'a' },
    approval_summary: { readiness: 'approved' },
  };
}

describe('grantPackageVersions reads', () => {
  it('filters by application and orders version desc, normalizing rows', async () => {
    state.rows = [
      { id: 'v2', application_id: 'app1', version: 2, package_hash: 'h2' },
      { id: 'bad', application_id: 'app1' }, // no version / package_hash → dropped
    ];
    const res = await listVersionsForApplication('app1');
    expect(state.table).toBe('grant_package_versions');
    expect(state.eqCalls).toContainEqual(['application_id', 'app1']);
    expect(state.orderCalls).toContainEqual(['version', false]);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].version).toBe(2);
    expect(res.error).toBeNull();
  });

  it('returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listVersionsForApplication('app1');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('returns empty without querying when no application id', async () => {
    const res = await listVersionsForApplication('');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('passes a read error through', async () => {
    state.error = { message: 'boom' };
    const res = await listVersionsForApplication('app1');
    expect(res.error).toEqual({ message: 'boom' });
  });
});

describe('grantPackageVersions lock', () => {
  it('computes the next version from existing rows and stamps locked_by', async () => {
    state.rows = [
      { id: 'v1', application_id: 'app1', version: 1, package_hash: 'h1' },
      { id: 'v2', application_id: 'app1', version: 2, package_hash: 'h2' },
    ];
    state.single = {
      id: 'v3',
      application_id: 'app1',
      version: 3,
      package_hash: 'abcd1234',
      locked_by: 'me',
    };
    const res = await lockVersion(lockInput());
    expect(state.inserted).toMatchObject({
      application_id: 'app1',
      nonprofit_id: 'org1',
      version: 3,
      package_hash: 'abcd1234',
      locked_by: 'me',
    });
    expect(res.data?.version).toBe(3);
    expect(res.error).toBeNull();
  });

  it('locks version 1 when there are no existing versions', async () => {
    state.rows = [];
    state.single = {
      id: 'v1',
      application_id: 'app1',
      version: 1,
      package_hash: 'abcd1234',
      locked_by: 'me',
    };
    const res = await lockVersion(lockInput());
    expect(state.inserted).toMatchObject({ version: 1 });
    expect(res.data?.version).toBe(1);
  });

  it('is a no-op returning null data when signed out', async () => {
    state.userId = null;
    const res = await lockVersion(lockInput());
    expect(state.inserted).toBeNull();
    expect(state.table).toBeNull();
    expect(res.data).toBeNull();
    expect(res.error).toBeNull();
  });

  it('surfaces the error shape on a failing insert (collision path)', async () => {
    state.insertError = { message: 'duplicate key value violates unique constraint' };
    const res = await lockVersion(lockInput());
    expect(res.error).toEqual({
      message: 'duplicate key value violates unique constraint',
    });
    expect(res.data).toBeNull();
  });
});
