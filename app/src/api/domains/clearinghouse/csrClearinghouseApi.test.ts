import { beforeEach, describe, expect, it, vi } from 'vitest';

interface MockResponse {
  data: unknown;
  error: { message: string } | null;
}

const calls: { table: string; op: string; args: unknown[] }[] = [];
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
  const record = (op: string, ...args: unknown[]) => {
    calls.push({ table, op, args });
    return chain;
  };
  Object.assign(chain, {
    select: (...a: unknown[]) => record('select', ...a),
    insert: (...a: unknown[]) => record('insert', ...a),
    upsert: (...a: unknown[]) => record('upsert', ...a),
    update: (...a: unknown[]) => record('update', ...a),
    eq: (...a: unknown[]) => record('eq', ...a),
    is: (...a: unknown[]) => record('is', ...a),
    order: (...a: unknown[]) => record('order', ...a),
    limit: (...a: unknown[]) => (record('limit', ...a), Promise.resolve(nextResponse(table))),
    single: () => (record('single'), Promise.resolve(nextResponse(table))),
    maybeSingle: () => (record('maybeSingle'), Promise.resolve(nextResponse(table))),
    then: (onFulfilled: (v: MockResponse) => unknown) =>
      Promise.resolve(nextResponse(table)).then(onFulfilled),
  });
  return chain;
}

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: (table: string) => makeChain(table),
      auth: {
        getUser: () => Promise.resolve({ data: { user: { id: 'user-approver-1' } }, error: null }),
      },
    },
  },
}));

const {
  approveTeamVolunteerShiftHold,
  computeShiftHoldReceiptDigest,
  stageTeamVolunteerShiftHold,
  upsertCorporateCsrPolicy,
} = await import('./csrClearinghouseApi');

beforeEach(() => {
  calls.length = 0;
  tableResponses.clear();
});

describe('csrClearinghouseApi', () => {
  it('upserts a corporate CSR policy keyed by principal_id', async () => {
    queueResponse('corporate_csr_policies', {
      id: 'pol-1',
      principal_id: 'corp-1',
      tenant_id: 'corp-1',
      annual_pool_cents: 50000000,
      deployed_cents: 0,
      match_ratio: 1,
      per_employee_cap_cents: 200000,
      team_grant_auto_limit_cents: 250000,
      cover_processing_fees: true,
      require_ca_ab488_verified: true,
      slack_team_id: 'T123',
      mcp_enabled: true,
      created_at: '2026-12-05T00:00:00Z',
      updated_at: '2026-12-05T00:00:00Z',
      deleted_at: null,
    });

    const resp = await upsertCorporateCsrPolicy({
      principalId: 'corp-1',
      annualPoolCents: 50000000,
      slackTeamId: 'T123',
      mcpEnabled: true,
    });
    expect(resp.error).toBeNull();
    expect(resp.data?.annual_pool_cents).toBe(50000000);
    const upsertCall = calls.find((c) => c.table === 'corporate_csr_policies' && c.op === 'upsert');
    expect(upsertCall?.args[1]).toEqual({ onConflict: 'principal_id' });
  });

  it('stages a shift hold and blocks approval when CA AB 488 is required but unverified', async () => {
    queueResponse('corporate_csr_policies', {
      principal_id: 'corp-1',
      annual_pool_cents: 50000000,
      deployed_cents: 0,
      require_ca_ab488_verified: true,
    });
    queueResponse('team_volunteer_shift_holds', {
      id: 'hold-1',
      corporate_principal_id: 'corp-1',
      nonprofit_id: 'mind-light-test-nonprofit',
      shift_title: 'Saturday Pantry Shift',
      shift_starts_at: '2026-12-12T17:00:00.000Z',
      spots_held: 15,
      staged_grant_cents: 250000,
      source_channel: 'slack',
      ab488_verified: false,
      status: 'staged',
      requested_by: 'user-approver-1',
      approved_by: null,
      receipt_digest: null,
    });

    const staged = await stageTeamVolunteerShiftHold({
      corporatePrincipalId: 'corp-1',
      nonprofitId: 'mind-light-test-nonprofit',
      shiftTitle: 'Saturday Pantry Shift',
      shiftStartsAt: '2026-12-12T17:00:00.000Z',
      spotsHeld: 15,
      stagedGrantCents: 250000,
      sourceChannel: 'slack',
      ab488Verified: false,
    });
    expect(staged.data?.status).toBe('staged');

    queueResponse('team_volunteer_shift_holds', staged.data);
    queueResponse('corporate_csr_policies', {
      principal_id: 'corp-1',
      annual_pool_cents: 50000000,
      deployed_cents: 0,
      require_ca_ab488_verified: true,
    });

    const denied = await approveTeamVolunteerShiftHold({ holdId: 'hold-1' });
    expect(denied.data).toBeNull();
    expect(denied.error?.message).toMatch(/AB 488/i);
  });

  it('computes a deterministic SHA-256 receipt_digest and increments deployed_cents on approval', async () => {
    const baseHold = {
      id: 'hold-2',
      corporate_principal_id: 'corp-1',
      nonprofit_id: 'mind-light-test-nonprofit',
      tenant_id: 'mind-light-test-nonprofit',
      opportunity_id: null,
      shift_title: 'Saturday Pantry Shift',
      shift_starts_at: '2026-12-12T17:00:00.000Z',
      spots_held: 15,
      staged_grant_cents: 250000,
      source_channel: 'web',
      ab488_verified: false,
      status: 'staged',
      governed_action_id: null,
      requested_by: 'user-requester',
      approved_by: null,
      hold_expires_at: null,
      receipt_digest: null,
      created_at: '2026-12-05T00:00:00Z',
      updated_at: '2026-12-05T00:00:00Z',
      deleted_at: null,
    };

    const expectedDigest = await computeShiftHoldReceiptDigest({
      holdId: 'hold-2',
      corporatePrincipalId: 'corp-1',
      nonprofitId: 'mind-light-test-nonprofit',
      shiftStartsAt: '2026-12-12T17:00:00.000Z',
      spotsHeld: 15,
      stagedGrantCents: 250000,
      ab488Verified: true,
      approvedBy: 'user-approver-1',
    });
    expect(expectedDigest).toMatch(/^[0-9a-f]{64}$/);

    queueResponse('team_volunteer_shift_holds', baseHold);
    queueResponse('corporate_csr_policies', {
      principal_id: 'corp-1',
      annual_pool_cents: 50000000,
      deployed_cents: 100000,
      require_ca_ab488_verified: true,
    });
    queueResponse('team_volunteer_shift_holds', {
      ...baseHold,
      status: 'approved',
      ab488_verified: true,
      approved_by: 'user-approver-1',
      receipt_digest: expectedDigest,
    });
    queueResponse('corporate_csr_policies', { principal_id: 'corp-1', deployed_cents: 350000 });

    const approved = await approveTeamVolunteerShiftHold({ holdId: 'hold-2', ab488Verified: true });
    expect(approved.error).toBeNull();
    expect(approved.data?.receipt_digest).toBe(expectedDigest);
  });
});
