import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResolveOrSeedShadowPrincipalInput } from './types';

interface Call {
  table: string;
  op: 'select' | 'insert';
  values?: Record<string, unknown>;
  columns?: string;
  filters: Array<[string, string, unknown]>;
}
type Result = { data: unknown; error: { message?: string; code?: string } | null };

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
  ensureNonprofitPrincipal,
  listMyPrincipalMemberships,
  resolveOrSeedShadowPrincipal,
} from './index';

const TS = '2026-12-09T18:00:00Z';
const shadowFoundationRow = {
  id: 'p-shadow-found',
  principal_kind: 'foundation',
  display_name: 'Bay Area Civic Foundation',
  legal_name: 'Bay Area Civic Foundation Inc.',
  slug: null,
  linked_nonprofit_id: null,
  ein: '94-3910422',
  domain: 'baycivic.org',
  jurisdiction_code: 'US-CA',
  verification_tier: 'unclaimed_shadow',
  vetting_snapshot: {},
  metadata: { seeded_as: 'shadow_counterparty' },
  created_by: 'user-1',
  created_at: TS,
  updated_at: TS,
};

beforeEach(() => {
  state.calls = [];
  state.rpcCalls = [];
  state.results = [];
  state.rpcResults = [];
  state.userId = 'user-1';
});

describe('universal principal bridge & shadow registry', () => {
  it('ensures nonprofit principal via RPC and trims nonprofit id', async () => {
    state.rpcResults.push({ data: 'p-np-uuid', error: null });
    const res = await ensureNonprofitPrincipal('  mind-light-test-nonprofit  ');
    expect(res).toEqual({ data: 'p-np-uuid', error: null });
    expect(state.rpcCalls).toEqual([
      { fn: 'ensure_nonprofit_principal', args: { p_nonprofit_id: 'mind-light-test-nonprofit' } },
    ]);
  });

  it('falls back to existing linked principal lookup if RPC is not yet deployed', async () => {
    state.rpcResults.push({
      data: null,
      error: {
        code: 'PGRST202',
        message: 'Could not find the function ensure_nonprofit_principal',
      },
    });
    state.results.push({
      data: [
        {
          id: 'p-linked-legacy',
          principal_kind: 'nonprofit',
          display_name: 'Mind Light Test Nonprofit',
          slug: null,
          linked_nonprofit_id: 'mind-light-test-nonprofit',
          ein: null,
          domain: null,
          metadata: {},
          created_by: 'user-1',
          created_at: TS,
          updated_at: TS,
        },
      ],
      error: null,
    });
    const res = await ensureNonprofitPrincipal('mind-light-test-nonprofit');
    expect(res).toEqual({ data: 'p-linked-legacy', error: null });
    expect(state.calls[0].filters[0]).toEqual([
      'eq',
      'linked_nonprofit_id',
      'mind-light-test-nonprofit',
    ]);
  });

  it('rejects blank nonprofit ids, signed-out users, and permission errors on ensureNonprofitPrincipal', async () => {
    expect((await ensureNonprofitPrincipal('   ')).error?.message).toBe('Nonprofit id is required');
    state.userId = null;
    expect((await ensureNonprofitPrincipal('np-1')).error?.message).toBe('Sign in to continue');
    state.userId = 'user-1';
    state.rpcResults.push({
      data: null,
      error: { code: '42501', message: 'ensure_nonprofit_principal: nonprofit admin required' },
    });
    expect((await ensureNonprofitPrincipal('np-1')).error?.message).toContain(
      'nonprofit admin required',
    );
  });

  it('resolves existing shadow principal by normalized EIN or domain without inserting', async () => {
    state.results.push({ data: [shadowFoundationRow], error: null });
    const byEin = await resolveOrSeedShadowPrincipal({
      principalKind: 'foundation',
      displayName: 'Bay Area Civic Foundation',
      ein: '943910422',
    });
    expect(byEin.error).toBeNull();
    expect(byEin.data?.id).toBe('p-shadow-found');
    expect(state.calls).toHaveLength(1);
    expect(state.calls[0].op).toBe('select');
    expect(state.calls[0].filters[0]).toEqual(['eq', 'ein', '94-3910422']);

    state.calls = [];
    state.results.push({ data: [], error: null }, { data: [shadowFoundationRow], error: null });
    const byDomain = await resolveOrSeedShadowPrincipal({
      principalKind: 'foundation',
      displayName: 'Bay Area Civic Foundation',
      ein: '12-3456789',
      domain: 'https://www.BayCivic.org/grants',
    });
    expect(byDomain.error).toBeNull();
    expect(byDomain.data?.id).toBe('p-shadow-found');
    expect(state.calls).toHaveLength(2);
    expect(state.calls[1].filters).toContainEqual(['eq', 'domain', 'baycivic.org']);
  });

  it('seeds a new unclaimed_shadow principal without creating an owner membership row', async () => {
    state.results.push({ data: [], error: null }, { data: shadowFoundationRow, error: null });
    const seeded = await resolveOrSeedShadowPrincipal({
      principalKind: 'foundation',
      displayName: '  Bay Area Civic Foundation  ',
      legalName: 'Bay Area Civic Foundation Inc.',
      domain: 'https://baycivic.org',
    });
    expect(seeded.error).toBeNull();
    expect(seeded.data?.verificationTier).toBe('unclaimed_shadow');
    expect(seeded.data?.jurisdictionCode).toBe('US-CA');
    expect(state.calls).toHaveLength(2);
    expect(state.calls[1].table).toBe('stakeholder_principals');
    expect(state.calls[1].op).toBe('insert');
    expect(state.calls[1].values).toMatchObject({
      principal_kind: 'foundation',
      display_name: 'Bay Area Civic Foundation',
      legal_name: 'Bay Area Civic Foundation Inc.',
      linked_nonprofit_id: null,
      domain: 'baycivic.org',
      jurisdiction_code: 'US-CA',
      verification_tier: 'unclaimed_shadow',
      created_by: 'user-1',
    });
  });

  it('validates shadow principal inputs and falls back gracefully when reading pre-migration memberships', async () => {
    const invalidKind = {
      principalKind: 'donor',
      displayName: 'Jane Doe',
    } as unknown as ResolveOrSeedShadowPrincipalInput;
    expect((await resolveOrSeedShadowPrincipal(invalidKind)).error?.message).toContain(
      'nonprofit, foundation, or corporate',
    );
    expect(
      (
        await resolveOrSeedShadowPrincipal({
          principalKind: 'corporate',
          displayName: 'Acme Corp',
          ein: '1234',
        })
      ).error?.message,
    ).toBe('EIN must match XX-XXXXXXX');

    state.results.push(
      { data: null, error: { code: '42703', message: 'column verification_tier does not exist' } },
      {
        data: [
          {
            id: 'm-legacy',
            principal_id: 'p-legacy',
            user_id: 'user-1',
            role_tier: 'owner',
            title: null,
            is_default: true,
            status: 'active',
            created_at: TS,
            principal: {
              id: 'p-legacy',
              principal_kind: 'foundation',
              display_name: 'Legacy Foundation',
              slug: null,
              linked_nonprofit_id: null,
              ein: null,
              domain: null,
              metadata: {},
              created_by: 'user-1',
              created_at: TS,
              updated_at: TS,
            },
          },
        ],
        error: null,
      },
    );
    const memberships = await listMyPrincipalMemberships();
    expect(memberships.error).toBeNull();
    expect(memberships.data[0].principal?.verificationTier).toBe('claimed_unverified');
    expect(memberships.data[0].principal?.jurisdictionCode).toBe('US-CA');
  });
});
