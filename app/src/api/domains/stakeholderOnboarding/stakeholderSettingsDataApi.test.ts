import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockApi = vi.hoisted(() => ({
  get: vi.fn(),
  list: vi.fn(),
  update: vi.fn(),
  updateWhere: vi.fn(),
}));

vi.mock('../../client', () => ({
  api: mockApi,
  default: mockApi,
}));

import {
  loadStakeholderSettingsBundle,
  revokeBilateralGrantFromSettings,
  updateChannelAndMcpScopes,
  updateStakeholderProfileSettings,
  upsertCorporateMatchingRules,
} from './stakeholderSettingsDataApi';
import type { RoleDoorKind } from './types';

function stubPrincipal(id: string, kind: RoleDoorKind, name: string) {
  return {
    id,
    principal_kind: kind,
    display_name: name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    linked_nonprofit_id: null,
    ein: null,
    domain: 'mindlight.studio',
    metadata: {},
    created_by: 'u1',
  };
}

function stubMembership(id: string, principalId: string, userId: string) {
  return {
    id,
    principal_id: principalId,
    user_id: userId,
    role_tier: 'owner',
    title: 'Lead',
    is_default: true,
    status: 'active',
  };
}

describe('stakeholderSettingsDataApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads and persists profile, CSR matching rules, MCP channel scopes, and grant revocations', async () => {
    mockApi.get.mockResolvedValueOnce({
      data: stubPrincipal('prin-corp-1', 'corporate', 'Acme Cloud'),
      error: null,
    });
    mockApi.list
      .mockResolvedValueOnce({
        data: [stubMembership('m1', 'prin-corp-1', 'user-corp-1')],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [stubMembership('m1', 'prin-corp-1', 'user-corp-1')],
        error: null,
      })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({
        data: [
          {
            principal_id: 'prin-corp-1',
            annual_pool_cents: 50000000,
            deployed_cents: 0,
            match_ratio: 1,
            per_employee_cap_cents: 200000,
            team_grant_auto_limit_cents: 250000,
            cover_processing_fees: true,
            require_ca_ab488_verified: true,
            slack_team_id: 'T0ACME',
            mcp_enabled: true,
          },
        ],
        error: null,
      });

    const bundle = await loadStakeholderSettingsBundle({
      principalId: 'prin-corp-1',
      userId: 'user-corp-1',
    });
    expect(bundle.error).toBeNull();
    expect(bundle.data?.csrPolicy?.annual_pool_cents).toBe(50000000);
    expect(bundle.data?.navGroups).toHaveLength(6);

    const badRules = await upsertCorporateMatchingRules({
      principalId: 'prin-corp-1',
      annualPoolCents: -100,
      matchRatio: 1,
      perEmployeeCapCents: 200000,
      teamGrantAutoLimitCents: 250000,
      coverProcessingFees: true,
      requireCaAb488Verified: true,
    });
    expect(badRules.error?.message).toContain('non-negative');

    mockApi.updateWhere.mockResolvedValueOnce({ error: null });
    mockApi.update.mockResolvedValueOnce({
      data: stubPrincipal('prin-corp-1', 'corporate', 'Acme Cloud'),
      error: null,
    });
    const mcpRes = await updateChannelAndMcpScopes({
      principalId: 'prin-corp-1',
      principalKind: 'corporate',
      slackTeamId: 'T0ACMECLOUD',
      mcpEnabled: true,
      allowedMcpScopes: ['csr:matching_grants', 'csr:matching_grants'],
    });
    expect(mcpRes.error).toBeNull();

    mockApi.update.mockResolvedValueOnce({
      data: stubPrincipal('prin-corp-1', 'corporate', 'Acme Cloud Impact'),
      error: null,
    });
    expect(
      (
        await updateStakeholderProfileSettings({
          principalId: 'prin-corp-1',
          displayName: 'Acme Cloud Impact',
          domain: 'mindlight.studio',
        })
      ).error,
    ).toBeNull();

    mockApi.updateWhere.mockResolvedValueOnce({ error: null });
    expect(
      (
        await revokeBilateralGrantFromSettings({
          grantId: 'grant-1',
          grantorNonprofitId: 'mind-light-test-nonprofit',
        })
      ).error,
    ).toBeNull();
  });
});
