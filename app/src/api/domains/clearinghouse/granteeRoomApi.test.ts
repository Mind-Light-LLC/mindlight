import { beforeEach, describe, expect, it, vi } from 'vitest';

interface MockResponse {
  data: unknown;
  error: { message: string } | null;
}

const tableResponses = new Map<string, MockResponse[]>();

function queueResponse(table: string, data: unknown, error: { message: string } | null = null) {
  const existing = tableResponses.get(table) ?? [];
  existing.push({ data, error });
  tableResponses.set(table, existing);
}

function nextResponse(table: string): MockResponse {
  return tableResponses.get(table)?.shift() ?? { data: null, error: null };
}

function makeChain(table: string) {
  const chain: Record<string, unknown> = {};
  Object.assign(chain, {
    select: () => chain,
    insert: () => chain,
    eq: () => chain,
    in: () => chain,
    is: () => chain,
    order: () => chain,
    limit: () => Promise.resolve(nextResponse(table)),
    single: () => Promise.resolve(nextResponse(table)),
    maybeSingle: () => Promise.resolve(nextResponse(table)),
    then: (onFulfilled: (v: MockResponse) => unknown) =>
      Promise.resolve(nextResponse(table)).then(onFulfilled),
  });
  return chain;
}

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: (table: string) => makeChain(table),
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u-1' } }, error: null }) },
    },
  },
}));

const { createFoundationGrantRfp, projectGranteeRoom } = await import('./granteeRoomApi');

beforeEach(() => {
  tableResponses.clear();
});

describe('granteeRoomApi', () => {
  it('validates RFP award bounds and projects read-only Grantee Room over bilateral grant', async () => {
    const badRfp = await createFoundationGrantRfp({
      foundationPrincipalId: 'found-1',
      title: 'Community Resilience RFP',
      minAwardCents: 5000000,
      maxAwardCents: 1000000,
    });
    expect(badRfp.data).toBeNull();
    expect(badRfp.error?.message).toMatch(/minAwardCents cannot exceed maxAwardCents/);

    queueResponse('bilateral_workspace_grants', null);
    const refused = await projectGranteeRoom('found-1', 'mind-light-test-nonprofit');
    expect(refused.data).toBeNull();
    expect(refused.error?.message).toMatch(/No active foundation grantee room grant/);

    queueResponse('bilateral_workspace_grants', {
      id: 'grant-1',
      grantor_nonprofit_id: 'mind-light-test-nonprofit',
      grantee_principal_id: 'found-1',
      relationship_kind: 'foundation_grantee_room',
      granted_scopes: ['assertions:read', 'financials:summary'],
      status: 'active',
      expires_at: null,
    });
    queueResponse('org_assertions', [
      {
        id: 'assert-1',
        field_key: 'mission_statement',
        entity_domain: 'org_record',
        value_scalar: 'Community food access',
        value_structured: {},
        confidence: 0.99,
        verification_level: 'verified',
        observed_at: '2026-12-01T00:00:00Z',
        source_system: 'mindlight',
      },
    ]);
    queueResponse('nonprofits', {
      id: 'mind-light-test-nonprofit',
      name: 'Oak Street Community Services',
      ein: '94-1234567',
      fiscal_year: 2026,
      annual_revenue: 1850000,
      annual_expenses: 1720000,
      net_assets: 640000,
    });
    queueResponse('nonprofit_funds', [
      { id: 'f-1', balance: 125000, restriction_type: 'purpose_restricted', status: 'active' },
      { id: 'f-2', balance: 80000, restriction_type: 'unrestricted', status: 'active' },
    ]);

    const room = await projectGranteeRoom('found-1', 'mind-light-test-nonprofit');
    expect(room.error).toBeNull();
    expect(room.data?.assertions).toHaveLength(1);
    expect(room.data?.financial_summary?.restricted_funds_cents).toBe(12500000);
    expect(room.data?.financial_summary?.unrestricted_funds_cents).toBe(8000000);
  });
});
