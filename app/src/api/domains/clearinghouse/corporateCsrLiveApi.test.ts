import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  CorporateEmployeeRosterRow,
  CorporateMatchRequestRow,
  CorporatePayoutBatchRow,
} from './corporateCsrLiveTypes';

interface MockResponse {
  data: unknown;
  error: { message: string } | null;
}

const calls: { table: string; op: string; args: unknown[] }[] = [];
const tableResponses = new Map<string, MockResponse[]>();
let mockUser: { id: string } | null = { id: 'controller-1' };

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
    in: (...a: unknown[]) => record('in', ...a),
    is: (...a: unknown[]) => record('is', ...a),
    order: (...a: unknown[]) => record('order', ...a),
    limit: (...a: unknown[]) => (record('limit', ...a), Promise.resolve(nextResponse(table))),
    single: () => (record('single'), Promise.resolve(nextResponse(table))),
    maybeSingle: () => (record('maybeSingle'), Promise.resolve(nextResponse(table))),
  });
  return chain;
}

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: (table: string) => makeChain(table),
      auth: {
        getUser: () => Promise.resolve({ data: { user: mockUser }, error: null }),
      },
    },
  },
}));

const {
  approveCorporatePayoutBatch,
  buildControllerGlCloseExport,
  logEmployeeVolunteerHours,
  stageCorporatePayoutBatch,
  submitEveryOrgAutoMatch,
  submitExternalReceiptMatch,
  upsertCorporateEmployee,
} = await import('./corporateCsrLiveApi');

const baseEmployee: CorporateEmployeeRosterRow = {
  id: 'emp-1',
  corporate_principal_id: 'corp-1',
  tenant_id: 'corp-1',
  employee_email: 'maya@acme.org',
  display_name: 'Maya Lin',
  department: 'Engineering',
  annual_match_cap_cents: 500000,
  matched_ytd_cents: 450000,
  vto_allowance_hours: 16,
  vto_used_hours: 10,
  is_active: true,
  slack_user_id: 'U123',
  created_at: '2026-01-10T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  deleted_at: null,
};

const basePolicy = {
  id: 'pol-1',
  principal_id: 'corp-1',
  annual_pool_cents: 15000000,
  deployed_cents: 5000000,
  match_ratio: 1,
  per_employee_cap_cents: 500000,
  cover_processing_fees: true,
  require_ca_ab488_verified: true,
};

beforeEach(() => {
  calls.length = 0;
  tableResponses.clear();
  mockUser = { id: 'controller-1' };
});

describe('corporateCsrLiveApi', () => {
  it('upserts an employee roster record keyed by corporate_principal_id and employee_email', async () => {
    queueResponse('corporate_employee_roster', baseEmployee);
    const res = await upsertCorporateEmployee({
      corporatePrincipalId: 'corp-1',
      employeeEmail: 'MAYA@acme.org',
      displayName: 'Maya Lin',
      department: 'Engineering',
      annualMatchCapCents: 500000,
    });
    expect(res.error).toBeNull();
    expect(res.data?.employee_email).toBe('maya@acme.org');
    const upsertCall = calls.find((c) => c.op === 'upsert');
    expect(upsertCall?.args[1]).toEqual({ onConflict: 'corporate_principal_id,employee_email' });
  });

  it('enforces per-employee annual cap on Every.org auto-match and supports clamping', async () => {
    queueResponse('corporate_employee_roster', baseEmployee);
    queueResponse('corporate_csr_policies', basePolicy);
    const denied = await submitEveryOrgAutoMatch({
      corporatePrincipalId: 'corp-1',
      employeeId: 'emp-1',
      recipientName: 'Oakland Food Pantry',
      recipientEin: '94-1234567',
      everyOrgChargeId: 'ev_chg_1',
      employeeGiftCents: 80000,
      ab488Verified: true,
    });
    expect(denied.data).toBeNull();
    expect(denied.error?.message).toMatch(/exceeds employee remaining annual cap/i);

    queueResponse('corporate_employee_roster', baseEmployee);
    queueResponse('corporate_csr_policies', basePolicy);
    queueResponse('corporate_match_requests', {
      id: 'match-1',
      requested_match_cents: 50000,
      fee_coverage_cents: 1000,
      status: 'staged',
    });
    queueResponse('corporate_employee_roster', { ...baseEmployee, matched_ytd_cents: 500000 });

    const clamped = await submitEveryOrgAutoMatch({
      corporatePrincipalId: 'corp-1',
      employeeId: 'emp-1',
      recipientName: 'Oakland Food Pantry',
      recipientEin: '94-1234567',
      everyOrgChargeId: 'ev_chg_2',
      employeeGiftCents: 80000,
      ab488Verified: true,
      clampToEmployeeCap: true,
    });
    expect(clamped.error).toBeNull();
    expect(clamped.data?.requested_match_cents).toBe(50000);
    const insertArg = calls.find((c) => c.table === 'corporate_match_requests' && c.op === 'insert')
      ?.args[0] as Record<string, unknown>;
    expect(insertArg.requested_match_cents).toBe(50000);
    expect(insertArg.fee_coverage_cents).toBe(1000);
  });

  it('holds external receipt match when AB 488 is unverified', async () => {
    queueResponse('corporate_employee_roster', { ...baseEmployee, matched_ytd_cents: 0 });
    queueResponse('corporate_csr_policies', basePolicy);
    queueResponse('corporate_match_requests', {
      id: 'match-2',
      status: 'held_delinquent',
      ab488_verified: false,
    });
    queueResponse('corporate_employee_roster', { ...baseEmployee, matched_ytd_cents: 25000 });

    const res = await submitExternalReceiptMatch({
      corporatePrincipalId: 'corp-1',
      employeeId: 'emp-1',
      recipientName: 'Unverified Charity',
      recipientEin: '94-7654321',
      receiptStoragePath: 'receipts/2026/r1.pdf',
      employeeGiftCents: 25000,
      ab488Verified: false,
      quidProQuoZero: true,
    });
    expect(res.error).toBeNull();
    const insertArg = calls.find((c) => c.table === 'corporate_match_requests' && c.op === 'insert')
      ?.args[0] as Record<string, unknown>;
    expect(insertArg.status).toBe('held_delinquent');
  });

  it('stages payout batch only when all charities pass AB 488 and OFAC, then requires controller approval', async () => {
    queueResponse('corporate_match_requests', [
      {
        id: 'm1',
        recipient_name: 'Bad Org',
        recipient_ein: '94-1111111',
        requested_match_cents: 10000,
        fee_coverage_cents: 200,
        ab488_verified: false,
        ofac_cleared: true,
      },
    ]);
    const blocked = await stageCorporatePayoutBatch({
      corporatePrincipalId: 'corp-1',
      batchLabel: 'Dec Batch #12',
      fiscalYear: 2026,
      fiscalQuarter: 'Q4',
      matchRequestIds: ['m1'],
    });
    expect(blocked.error?.message).toMatch(/AB 488 or OFAC/i);

    queueResponse('corporate_match_requests', [
      {
        id: 'm2',
        recipient_name: 'Oakland Pantry',
        recipient_ein: '94-1234567',
        requested_match_cents: 100000,
        fee_coverage_cents: 2000,
        ab488_verified: true,
        ofac_cleared: true,
      },
    ]);
    queueResponse('corporate_payout_batches', {
      id: 'batch-12',
      status: 'awaiting_controller',
      total_match_cents: 100000,
      total_fee_coverage_cents: 2000,
      charity_count: 1,
      request_count: 1,
    });
    const staged = await stageCorporatePayoutBatch({
      corporatePrincipalId: 'corp-1',
      batchLabel: 'Dec Batch #12',
      fiscalYear: 2026,
      fiscalQuarter: 'Q4',
      matchRequestIds: ['m2'],
    });
    expect(staged.error).toBeNull();
    expect(staged.data?.status).toBe('awaiting_controller');

    queueResponse('corporate_payout_batches', staged.data);
    queueResponse('corporate_payout_batches', {
      ...staged.data,
      status: 'approved',
      controller_approved_by: 'controller-1',
    });
    const approved = await approveCorporatePayoutBatch({ batchId: 'batch-12' });
    expect(approved.error).toBeNull();
    expect(approved.data?.status).toBe('approved');
    expect(approved.data?.controller_approved_by).toBe('controller-1');
  });

  it('enforces VTO balance and stages Dollars-for-Doers grant on volunteer logs', async () => {
    queueResponse('corporate_employee_roster', baseEmployee);
    const overVto = await logEmployeeVolunteerHours({
      corporatePrincipalId: 'corp-1',
      employeeId: 'emp-1',
      nonprofitName: 'Oakland Pantry',
      hoursLogged: 8,
      vtoHoursClaimed: 8,
    });
    expect(overVto.error?.message).toMatch(/exceeds remaining VTO balance/i);

    queueResponse('corporate_employee_roster', baseEmployee);
    queueResponse('corporate_volunteer_logs', {
      id: 'vlog-1',
      hours_logged: 4,
      vto_hours_claimed: 4,
      staged_grant_cents: 10000,
      status: 'grant_staged',
    });
    queueResponse('corporate_employee_roster', { ...baseEmployee, vto_used_hours: 14 });
    const logged = await logEmployeeVolunteerHours({
      corporatePrincipalId: 'corp-1',
      employeeId: 'emp-1',
      nonprofitName: 'Oakland Pantry',
      hoursLogged: 4,
      vtoHoursClaimed: 4,
      stageDollarsForDoers: true,
      dollarsForDoersRateCents: 2500,
    });
    expect(logged.error).toBeNull();
    expect(logged.data?.staged_grant_cents).toBe(10000);
  });

  it('builds a balanced controller GL close CSV and IRS Pub 1771 substantiation audit', () => {
    const batch: CorporatePayoutBatchRow = {
      id: 'batch-11',
      corporate_principal_id: 'corp-1',
      batch_label: 'Nov Batch #11',
      fiscal_year: 2026,
      fiscal_quarter: 'Q4',
      total_match_cents: 100000,
      total_fee_coverage_cents: 2000,
      charity_count: 2,
      request_count: 2,
      status: 'settled',
      controller_approved_by: 'controller-1',
      controller_approved_at: '2026-11-30T18:00:00Z',
      ach_settled_at: '2026-12-01T18:00:00Z',
      created_at: '2026-11-28T00:00:00Z',
      updated_at: '2026-12-01T18:00:00Z',
      deleted_at: null,
    };
    const reqs: CorporateMatchRequestRow[] = [
      {
        id: 'req-1',
        corporate_principal_id: 'corp-1',
        employee_id: 'emp-1',
        nonprofit_id: 'np-1',
        recipient_name: 'Oakland Pantry',
        recipient_ein: '94-1234567',
        ntee_code: 'K31',
        source: 'every_org_auto',
        every_org_charge_id: 'chg-1',
        receipt_storage_path: null,
        employee_gift_cents: 60000,
        requested_match_cents: 60000,
        fee_coverage_cents: 1200,
        fiscal_year: 2026,
        status: 'paid',
        ab488_verified: true,
        ofac_cleared: true,
        irs_pub1771_compliant: true,
        quid_pro_quo_zero: true,
        payout_batch_id: 'batch-11',
        submitted_at: '2026-11-15T10:00:00Z',
        updated_at: '2026-12-01T18:00:00Z',
        deleted_at: null,
      },
      {
        id: 'req-2',
        corporate_principal_id: 'corp-1',
        employee_id: 'emp-1',
        nonprofit_id: 'np-2',
        recipient_name: 'Bay Literacy Lab',
        recipient_ein: '94-7654321',
        ntee_code: 'B20',
        source: 'external_receipt',
        every_org_charge_id: null,
        receipt_storage_path: 'receipts/r2.pdf',
        employee_gift_cents: 40000,
        requested_match_cents: 40000,
        fee_coverage_cents: 800,
        fiscal_year: 2026,
        status: 'paid',
        ab488_verified: true,
        ofac_cleared: true,
        irs_pub1771_compliant: false,
        quid_pro_quo_zero: false,
        payout_batch_id: 'batch-11',
        submitted_at: '2026-11-20T10:00:00Z',
        updated_at: '2026-12-01T18:00:00Z',
        deleted_at: null,
      },
    ];

    const closePack = buildControllerGlCloseExport({
      corporateName: 'Acme Corp',
      fiscalYear: 2026,
      fiscalQuarter: 'Q4',
      batches: [batch],
      matchRequests: reqs,
      employees: [baseEmployee],
    });
    expect(closePack.isBalanced).toBe(true);
    expect(closePack.totalDebitsCents).toBe(102000);
    expect(closePack.totalCreditsCents).toBe(102000);
    expect(closePack.csvContent).toContain('6420,Charitable Contributions,Engineering,94-1234567');
    expect(closePack.pub1771Audit.totalReceipts).toBe(2);
    expect(closePack.pub1771Audit.compliantCount).toBe(1);
    expect(closePack.pub1771Audit.missingDisclosureCount).toBe(1);
    expect(closePack.pub1771Audit.allCompliant).toBe(false);
  });
});
