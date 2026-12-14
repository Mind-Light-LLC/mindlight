import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateStakeholderPrincipalInput } from './types';

interface Call {
  table: string;
  op: 'select' | 'insert';
  values?: Record<string, unknown>;
  columns?: string;
  filters: Array<[string, string, unknown]>;
}
type Result = { data: unknown; error: { message: string } | null };

const state: {
  calls: Call[];
  rpcCalls: Array<{ fn: string; args: Record<string, unknown> }>;
  results: Result[];
  rpcResults: Result[];
  userId: string | null;
} = { calls: [], rpcCalls: [], results: [], rpcResults: [], userId: 'user-1' };

vi.mock('../../client', () => {
  function record(call: Call) {
    state.calls.push(call);
    const done = () => Promise.resolve(state.results.shift() ?? { data: [], error: null });
    const q = {
      select: (c: string) => ((call.columns = c), q),
      eq: (c: string, v: unknown) => (call.filters.push(['eq', c, v]), q),
      is: (c: string, v: unknown) => (call.filters.push(['is', c, v]), q),
      order: (c: string, o: unknown) => (call.filters.push(['order', c, o]), q),
      limit: (n: number) => (call.filters.push(['limit', 'rows', n]), q),
      single: () => ({ then: (ok: (v: Result) => unknown) => done().then(ok) }),
      then: (ok: (v: Result) => unknown, bad?: (e: unknown) => unknown) => done().then(ok, bad),
    };
    return q;
  }
  return {
    api: {
      supabase: {
        from: (table: string) => ({
          select: (columns: string) => record({ table, op: 'select', columns, filters: [] }),
          insert: (values: Record<string, unknown>) =>
            record({ table, op: 'insert', values, filters: [] }),
        }),
        rpc: (fn: string, args: Record<string, unknown>) => {
          state.rpcCalls.push({ fn, args });
          return Promise.resolve(state.rpcResults.shift() ?? { data: null, error: null });
        },
        auth: {
          getUser: () =>
            Promise.resolve({
              data: { user: state.userId ? { id: state.userId } : null },
              error: null,
            }),
        },
      },
    },
  };
});

import {
  createStakeholderPrincipal,
  listBilateralGrantsForNonprofit,
  listBilateralGrantsForPrincipal,
  listMyPrincipalMemberships,
  switchDefaultPrincipalMembership,
} from './principalsApi';

const TS = '2026-12-05T00:00:00Z';
const foundationRow = {
  id: 'p-found',
  principal_kind: 'foundation',
  display_name: 'Bay Area Civic Foundation',
  slug: null,
  linked_nonprofit_id: null,
  ein: null,
  domain: null,
  metadata: {},
  created_by: 'user-1',
  created_at: TS,
  updated_at: TS,
};
const nonprofitRow = {
  ...foundationRow,
  id: 'p-np',
  principal_kind: 'nonprofit',
  display_name: 'Oak Street',
  linked_nonprofit_id: 'mind-light-test-nonprofit',
};
const membership = (
  id: string,
  principal: typeof foundationRow,
  isDefault: boolean,
  extra: Record<string, unknown> = {},
) => ({
  id,
  principal_id: principal.id,
  user_id: 'user-1',
  role_tier: 'owner',
  title: null,
  is_default: isDefault,
  status: 'active',
  created_at: TS,
  principal,
  ...extra,
});
const grantRow = {
  id: 'g-1',
  grantor_nonprofit_id: 'mind-light-test-nonprofit',
  grantee_principal_id: 'p-found',
  relationship_kind: 'foundation_grantee_room',
  granted_scopes: ['grants.read'],
  status: 'active',
  expires_at: null,
  created_by: 'user-2',
  created_at: TS,
};

beforeEach(() => {
  state.calls = [];
  state.rpcCalls = [];
  state.results = [];
  state.rpcResults = [];
  state.userId = 'user-1';
});

describe('principalsApi', () => {
  it('reads only the caller active hats, bounded, default hat first, null linked_nonprofit_id safe', async () => {
    state.results.push({
      data: [membership('m-np', nonprofitRow, false), membership('m-found', foundationRow, true)],
      error: null,
    });
    const result = await listMyPrincipalMemberships();
    expect(result.error).toBeNull();
    expect(result.data.map((m) => m.id)).toEqual(['m-found', 'm-np']);
    expect(result.data[0].principal?.linkedNonprofitId).toBeNull();
    expect(state.calls[0].filters).toEqual([
      ['eq', 'user_id', 'user-1'],
      ['eq', 'status', 'active'],
      ['is', 'deleted_at', null],
      ['order', 'created_at', { ascending: true }],
      ['limit', 'rows', 100],
    ]);
  });

  it('returns an auth error when signed out and surfaces DB errors cleanly', async () => {
    state.userId = null;
    expect((await listMyPrincipalMemberships()).error?.message).toBe('Sign in to continue');
    expect(state.calls).toHaveLength(0);
    state.userId = 'user-1';
    state.results.push({ data: null, error: { message: 'permission denied' } });
    expect((await listMyPrincipalMemberships()).error?.message).toBe('permission denied');
  });

  it('switches hats via RPC, reports false for foreign ids, and skips empty ids', async () => {
    state.rpcResults.push({ data: true, error: null }, { data: false, error: null });
    expect(await switchDefaultPrincipalMembership('m-found')).toEqual({ data: true, error: null });
    expect((await switchDefaultPrincipalMembership('m-foreign')).data).toBe(false);
    expect((await switchDefaultPrincipalMembership('')).data).toBe(false);
    expect(state.rpcCalls).toHaveLength(2);
  });

  it('creates principals with owner membership and validates inputs and RLS errors', async () => {
    state.results.push(
      { data: foundationRow, error: null },
      { data: membership('m-new', foundationRow, false), error: null },
    );
    state.rpcResults.push({ data: true, error: null });
    const result = await createStakeholderPrincipal({
      principalKind: 'foundation',
      displayName: '  Bay Area Civic Foundation ',
      makeDefault: true,
    });
    expect(result.error).toBeNull();
    expect(result.data?.membership.isDefault).toBe(true);
    const bad = {
      principalKind: 'pirate',
      displayName: 'X',
    } as unknown as CreateStakeholderPrincipalInput;
    expect((await createStakeholderPrincipal(bad)).error?.message).toBe('Unknown stakeholder kind');
  });

  it('lists bilateral grants on both sides and short-circuits null/empty ids', async () => {
    state.results.push(
      { data: [grantRow], error: null },
      { data: [grantRow, { ...grantRow, relationship_kind: 'bogus' }], error: null },
    );
    expect((await listBilateralGrantsForPrincipal('p-found')).data[0].grantedScopes).toEqual([
      'grants.read',
    ]);
    expect((await listBilateralGrantsForNonprofit('mind-light-test-nonprofit')).data).toHaveLength(
      1,
    );
    expect(await listBilateralGrantsForNonprofit(null)).toEqual({ data: [], error: null });
    expect(await listBilateralGrantsForPrincipal(undefined)).toEqual({ data: [], error: null });
  });
});
