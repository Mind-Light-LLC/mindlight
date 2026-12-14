import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Call {
  table: string;
  op: 'select' | 'insert';
  values?: Record<string, unknown>;
}
type Result = { data: unknown; error: { message: string } | null };

const state: {
  calls: Call[];
  rpcCalls: Array<{ fn: string; args: Record<string, unknown> }>;
  results: Result[];
  rpcResults: Result[];
} = { calls: [], rpcCalls: [], results: [], rpcResults: [] };

vi.mock('../../client', () => ({
  api: {
    supabase: {
      from: (table: string) => ({
        insert: (values: Record<string, unknown>) => {
          state.calls.push({ table, op: 'insert', values });
          const done = () => Promise.resolve(state.results.shift() ?? { data: null, error: null });
          const q = {
            select: () => q,
            single: () => ({ then: (ok: (v: Result) => unknown) => done().then(ok) }),
          };
          return q;
        },
      }),
      rpc: (fn: string, args: Record<string, unknown>) => {
        state.rpcCalls.push({ fn, args });
        return Promise.resolve(state.rpcResults.shift() ?? { data: null, error: null });
      },
      auth: {
        getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } }, error: null }),
      },
    },
  },
}));

import {
  acceptStakeholderInviteLink,
  buildStakeholderInviteUrl,
  generateStakeholderInviteToken,
  hashStakeholderInviteToken,
  issueStakeholderInviteLink,
} from './invitesApi';

beforeEach(() => {
  state.calls = [];
  state.rpcCalls = [];
  state.results = [];
  state.rpcResults = [];
});

describe('invitesApi', () => {
  it('hashes tokens with SHA-256 and issues mindlight.studio URLs without storing raw tokens', async () => {
    expect(await hashStakeholderInviteToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(generateStakeholderInviteToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    state.results.push({
      data: {
        id: 'i-1',
        token_hash: 'h'.repeat(64),
        issuer_nonprofit_id: 'mind-light-test-nonprofit',
        issuer_principal_id: null,
        target_principal_kind: 'foundation',
        relationship_kind: 'foundation_grantee_room',
        granted_scopes: ['grants.read'],
        invited_email: 'po@foundation.org',
        accepted_by: null,
        accepted_principal_id: null,
        accepted_at: null,
        expires_at: '2026-12-12T00:00:00Z',
        created_at: '2026-12-05T00:00:00Z',
      },
      error: null,
    });
    const issued = await issueStakeholderInviteLink({
      issuerNonprofitId: 'mind-light-test-nonprofit',
      targetPrincipalKind: 'foundation',
      relationshipKind: 'foundation_grantee_room',
      grantedScopes: ['grants.read', 'grants.read'],
      invitedEmail: ' PO@Foundation.org ',
    });
    const values = state.calls[0].values ?? {};
    expect(values.token_hash).toBe(
      createHash('sha256')
        .update(issued.data?.token ?? '')
        .digest('hex'),
    );
    expect(Object.values(values)).not.toContain(issued.data?.token);
    expect(issued.data?.inviteUrl).toBe(
      buildStakeholderInviteUrl(issued.data?.token ?? '', 'foundation'),
    );
    expect(issued.data?.inviteUrl.startsWith('https://mindlight.studio/join?')).toBe(true);
  });

  it('rejects invalid invite issuance shapes and accepts raw tokens via RPC', async () => {
    expect(
      (
        await issueStakeholderInviteLink({
          targetPrincipalKind: 'foundation',
          relationshipKind: 'foundation_grantee_room',
        })
      ).error,
    ).not.toBeNull();
    expect(
      (
        await issueStakeholderInviteLink({
          issuerNonprofitId: 'np',
          targetPrincipalKind: 'board',
          relationshipKind: 'principal_membership',
        })
      ).error,
    ).not.toBeNull();
    expect(state.calls).toHaveLength(0);

    const raw = generateStakeholderInviteToken();
    state.rpcResults.push({
      data: {
        invite_id: 'i-1',
        principal_id: 'p-found',
        grant_id: 'g-1',
        relationship_kind: 'foundation_grantee_room',
        granted_scopes: ['grants.read'],
        already_accepted: false,
      },
      error: null,
    });
    const accepted = await acceptStakeholderInviteLink({
      token: ` ${raw} `,
      principalId: 'p-found',
    });
    expect(state.rpcCalls[0]).toEqual({
      fn: 'accept_stakeholder_invite_link',
      args: { p_token: raw, p_principal_id: 'p-found' },
    });
    expect(accepted.data?.grantId).toBe('g-1');
    expect((await acceptStakeholderInviteLink({ token: 'short' })).error?.message).toBe(
      'This invite link is not valid',
    );
  });
});
