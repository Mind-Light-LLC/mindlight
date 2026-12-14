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
    is: () => chain,
    maybeSingle: () => Promise.resolve(nextResponse(table)),
    single: () => Promise.resolve(nextResponse(table)),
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

const { checkBeneficiaryPassMcc, evaluatePassMccAuthorization, stageBeneficiaryPassAllowance } =
  await import('./passAllowanceApi');

beforeEach(() => {
  tableResponses.clear();
});

describe('passAllowanceApi', () => {
  it('enforces zero-PII staging rules and MCC category bounds', async () => {
    const piiAttempt = await stageBeneficiaryPassAllowance({
      beneficiaryPrincipalId: 'ben-1',
      sponsoringNonprofitId: 'mind-light-test-nonprofit',
      programLabel: 'Client 123-45-6789 grocery card',
      allowanceCents: 15000,
    });
    expect(piiAttempt.data).toBeNull();
    expect(piiAttempt.error?.message).toMatch(/Zero-PII violation/);

    const activeAllowance = {
      pass_status: 'active' as const,
      allowed_mcc_categories: ['grocery', 'transit'],
      remaining_cents: 15000,
      expires_at: '2027-01-01T00:00:00Z',
      zero_pii_attestation: true,
    };

    const okGrocery = evaluatePassMccAuthorization(
      activeAllowance,
      { mccCategory: '5411', requestedCents: 4500 },
      '2026-12-05T12:00:00Z',
    );
    expect(okGrocery.allowed).toBe(true);
    expect(okGrocery.normalized_mcc_category).toBe('grocery');
    expect(okGrocery.remaining_cents_after).toBe(10500);

    const blockedMcc = evaluatePassMccAuthorization(
      activeAllowance,
      { mccCategory: 'entertainment', requestedCents: 2000 },
      '2026-12-05T12:00:00Z',
    );
    expect(blockedMcc.allowed).toBe(false);
    expect(blockedMcc.reason_code).toBe('MCC_CATEGORY_BLOCKED');

    queueResponse('beneficiary_pass_allowances', {
      id: 'pass-1',
      beneficiary_principal_id: 'ben-1',
      sponsoring_nonprofit_id: 'mind-light-test-nonprofit',
      tenant_id: 'mind-light-test-nonprofit',
      program_label: 'Emergency Pantry Stipend',
      ...activeAllowance,
      allowance_cents: 15000,
      created_at: '2026-12-05T00:00:00Z',
      updated_at: '2026-12-05T00:00:00Z',
      deleted_at: null,
    });

    const dbCheck = await checkBeneficiaryPassMcc('pass-1', {
      mccCategory: 'transit',
      requestedCents: 3000,
    });
    expect(dbCheck.error).toBeNull();
    expect(dbCheck.data?.allowed).toBe(true);
    expect(dbCheck.data?.remaining_cents_after).toBe(12000);
  });
});
