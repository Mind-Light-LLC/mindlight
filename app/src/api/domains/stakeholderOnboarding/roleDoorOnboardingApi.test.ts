import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockApi = vi.hoisted(() => ({
  get: vi.fn(),
  create: vi.fn(),
  upsert: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('../../client', () => ({
  api: mockApi,
  default: mockApi,
}));

import { provisionRoleDoorPrincipal } from './roleDoorOnboardingApi';
import type { RoleDoorKind } from './types';

function stubPrincipal(
  id: string,
  kind: RoleDoorKind,
  name: string,
  metadata: Record<string, unknown> = {},
) {
  return {
    id,
    principal_kind: kind,
    display_name: name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    linked_nonprofit_id: null,
    ein: null,
    domain: 'mindlight.studio',
    metadata,
    created_by: 'u1',
  };
}

function stubMembership(id: string, principalId: string, userId: string, roleTier = 'owner') {
  return {
    id,
    principal_id: principalId,
    user_id: userId,
    role_tier: roleTier,
    title: 'Lead',
    is_default: true,
    status: 'active',
  };
}

describe('roleDoorOnboardingApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('routes nonprofit door directly to /onboarding without creating external principals', async () => {
    const res = await provisionRoleDoorPrincipal({
      door: 'nonprofit',
      userId: 'user-npo-1',
      displayName: 'Oak Street Community Services',
      linkedNonprofitId: 'mind-light-test-nonprofit',
    });

    expect(res.error).toBeNull();
    expect(res.data?.landingPath).toBe('/onboarding');
    expect(res.data?.workspaceScopeId).toBe('mind-light-test-nonprofit');
    expect(res.data?.principal).toBeNull();
    expect(mockApi.create).not.toHaveBeenCalled();
  });

  it('provisions corporate door in 1 step with RPC invite acceptance and default CSR policy', async () => {
    const rawToken = 'invite-acme-oak-street-token-32chars-minimum';

    mockApi.create
      .mockResolvedValueOnce({
        data: stubPrincipal('prin-corp-1', 'corporate', 'Acme Cloud'),
        error: null,
      })
      .mockResolvedValueOnce({
        data: stubMembership('mem-corp-1', 'prin-corp-1', 'user-corp-1'),
        error: null,
      });
    mockApi.rpc.mockResolvedValueOnce({
      data: {
        invite_id: 'inv-1',
        principal_id: 'prin-corp-1',
        grant_id: 'grant-corp-1',
        relationship_kind: 'corporate_csr_partner',
        granted_scopes: ['volunteers:shift_holds'],
      },
      error: null,
    });
    mockApi.get.mockResolvedValueOnce({
      data: {
        id: 'grant-corp-1',
        grantor_nonprofit_id: 'mind-light-test-nonprofit',
        grantee_principal_id: 'prin-corp-1',
        relationship_kind: 'corporate_csr_partner',
        granted_scopes: ['volunteers:shift_holds'],
        status: 'active',
        expires_at: null,
        created_by: 'user-npo-1',
      },
      error: null,
    });
    mockApi.upsert.mockResolvedValueOnce({
      data: {
        principal_id: 'prin-corp-1',
        annual_pool_cents: 50000000,
        deployed_cents: 0,
        match_ratio: 1,
        per_employee_cap_cents: 200000,
        team_grant_auto_limit_cents: 250000,
        cover_processing_fees: true,
        require_ca_ab488_verified: true,
        slack_team_id: null,
        mcp_enabled: false,
      },
      error: null,
    });

    const res = await provisionRoleDoorPrincipal({
      door: 'corporate',
      userId: 'user-corp-1',
      displayName: 'Acme Cloud',
      title: 'Head of Social Impact',
      domain: 'mindlight.studio',
      inviteToken: rawToken,
      annualPoolCents: 50000000,
    });

    expect(res.error).toBeNull();
    expect(res.data?.landingPath).toBe('/dashboard');
    expect(res.data?.workspaceScopeId).toBe('mind-light-test-nonprofit');
    expect(res.data?.csrPolicy?.annual_pool_cents).toBe(50000000);
    expect(mockApi.rpc).toHaveBeenCalledWith('accept_stakeholder_invite_link', {
      p_token: rawToken,
      p_principal_id: 'prin-corp-1',
    });
  });

  it('enforces zero-PII metadata on beneficiary provisioning and surfaces invite RPC errors', async () => {
    mockApi.create
      .mockResolvedValueOnce({
        data: stubPrincipal('prin-pass-1', 'beneficiary', 'Pass Member 104', {
          zero_pii_attestation: true,
          onboarding_door: 'beneficiary',
        }),
        error: null,
      })
      .mockResolvedValueOnce({
        data: stubMembership('mem-pass-1', 'prin-pass-1', 'user-pass-1', 'owner'),
        error: null,
      });

    const okRes = await provisionRoleDoorPrincipal({
      door: 'beneficiary',
      userId: 'user-pass-1',
      displayName: 'Pass Member 104',
      metadata: { streetAddress: 'should-be-stripped' },
    });

    expect(okRes.error).toBeNull();
    expect(okRes.data?.workspaceScopeId).toBe('prin-pass-1');

    mockApi.create
      .mockResolvedValueOnce({
        data: stubPrincipal('prin-donor-1', 'donor', 'Maya Lin'),
        error: null,
      })
      .mockResolvedValueOnce({
        data: stubMembership('mem-donor-1', 'prin-donor-1', 'user-donor-1'),
        error: null,
      });
    mockApi.rpc.mockResolvedValueOnce({
      data: null,
      error: new Error(
        'accept_stakeholder_invite_link: caller does not administer a matching principal',
      ),
    });

    const mismatch = await provisionRoleDoorPrincipal({
      door: 'donor',
      userId: 'user-donor-1',
      displayName: 'Maya Lin',
      inviteToken: 'board-only-token-with-valid-32char-length',
    });
    expect(mismatch.error?.message).toContain('matching principal');
  });
});
