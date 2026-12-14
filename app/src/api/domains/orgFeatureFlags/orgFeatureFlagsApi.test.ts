import { beforeEach, describe, expect, it, vi } from 'vitest';

// listOrgFeatureFlags against a recording fake of the supabase client.

interface Call {
  table: string;
  columns: string;
  filters: Array<[string, string, unknown]>;
}

const state: {
  calls: Call[];
  result: { data: unknown; error: { message: string } | null } | Error;
} = { calls: [], result: { data: [], error: null } };

vi.mock('../../client', () => {
  function query(call: Call) {
    const done = () =>
      state.result instanceof Error ? Promise.reject(state.result) : Promise.resolve(state.result);
    const q = {
      eq: (c: string, v: unknown) => (call.filters.push(['eq', c, v]), q),
      is: (c: string, v: unknown) => (call.filters.push(['is', c, v]), q),
      limit: (n: number) => (call.filters.push(['limit', 'rows', n]), q),
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => done().then(ok, bad),
    };
    return q;
  }
  return {
    api: {
      supabase: {
        from: (table: string) => ({
          select: (columns: string) => {
            const call: Call = { table, columns, filters: [] };
            state.calls.push(call);
            return query(call);
          },
        }),
      },
    },
  };
});

import { listOrgFeatureFlags } from './orgFeatureFlagsApi';

describe('listOrgFeatureFlags', () => {
  beforeEach(() => {
    state.calls = [];
    state.result = { data: [], error: null };
  });

  it('reads the live rows of one organization, bounded', async () => {
    state.result = {
      data: [
        { flag_key: 'tasks.task_bank', enabled: true },
        { flag_key: 'billing.plan_tiers', enabled: 'yes' },
      ],
      error: null,
    };
    const result = await listOrgFeatureFlags('org-a');
    expect(result).toEqual({ data: [{ flag_key: 'tasks.task_bank', enabled: true }], error: null });
    expect(state.calls).toEqual([
      {
        table: 'org_feature_flags',
        columns: 'flag_key, enabled',
        filters: [
          ['eq', 'nonprofit_id', 'org-a'],
          ['is', 'deleted_at', null],
          ['limit', 'rows', 200],
        ],
      },
    ]);
  });

  it('returns the database error and no rows', async () => {
    state.result = { data: null, error: { message: 'permission denied' } };
    const result = await listOrgFeatureFlags('org-a');
    expect(result.data).toEqual([]);
    expect(result.error?.message).toBe('permission denied');
  });

  it('returns a thrown error instead of throwing', async () => {
    state.result = new Error('network down');
    const result = await listOrgFeatureFlags('org-a');
    expect(result.data).toEqual([]);
    expect(result.error?.message).toBe('network down');
  });

  it('treats an unexpected shape as an error', async () => {
    state.result = { data: { flag_key: 'tasks.task_bank' }, error: null };
    const result = await listOrgFeatureFlags('org-a');
    expect(result.data).toEqual([]);
    expect(result.error).not.toBeNull();
  });

  it('does not query without an organization', async () => {
    expect(await listOrgFeatureFlags('')).toEqual({ data: [], error: null });
    expect(state.calls).toEqual([]);
  });
});
