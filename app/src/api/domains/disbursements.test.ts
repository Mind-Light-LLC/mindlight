import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@api/client', () => ({ default: { query: vi.fn(), create: vi.fn(), update: vi.fn() } }));

import api from '@api/client';
import {
  getDisbursementsOverview,
  listAssistanceRequests,
  listOrganizationChecklistItems,
  type DisbursementsOverview,
  type DisbursementsOverviewOptions,
  type EvaluatedAssistanceRequest,
} from './disbursements';

type Call = [string, unknown[]];
type Builder = (q: unknown) => unknown;

const query = vi.mocked(api.query);
const calls: Record<string, Call[]> = {};

function answer(...responses: Array<{ data: unknown; error: unknown }>) {
  for (const response of responses) {
    query.mockImplementationOnce(async (table: string, build: Builder) => {
      const recorded: Call[] = [];
      const chain: object = new Proxy(
        {},
        {
          get:
            (_target, name: string) =>
            (...args: unknown[]) => {
              recorded.push([name, args]);
              return chain;
            },
        },
      );
      build(chain);
      calls[table] = recorded;
      return { ...response, count: null, hasMore: false } as never;
    });
  }
}

const NOW = new Date('2026-11-26T12:00:00Z');
const HASH = 'd'.repeat(64);

const rawHousehold = {
  id: 'hh-1',
  nonprofit_id: 'np-1',
  display_name: 'Delgado',
  head_person_id: 'p-1',
  declared_size: 3,
  city: 'Oakland',
  state: 'CA',
  postal_code: '94601',
  restricted: false,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-20T00:00:00Z',
};

const rawReceipt = {
  id: 'rec-1',
  nonprofit_id: 'np-1',
  household_id: 'hh-1',
  applicant_person_id: 'p-1',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  consent_id: 'con-1',
  income_band: 'Under 50% AMI',
  income_basis: 'ami',
  income_percent: 42,
  household_size: 3,
  assurance_tier: 1,
  source: 'bank',
  receipt_hash: HASH,
  status: 'approved',
  approved_by: 'u-elig',
  approved_at: '2026-11-15T00:00:00Z',
  expires_at: '2027-05-15T00:00:00Z',
  revoked_at: null,
  decision_reason: null,
  created_by: 'u-worker',
  created_at: '2026-11-15T00:00:00Z',
  updated_at: '2026-11-15T00:00:00Z',
  households: { display_name: 'Delgado', restricted: false },
  nonprofit_programs: { name: 'Rent Relief' },
};

const rawRequestReady = {
  id: 'req-1',
  nonprofit_id: 'np-1',
  household_id: 'hh-1',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  receipt_id: 'rec-1',
  fund_id: 'fund-1',
  payee_kind: 'landlord',
  payee_name: 'Oak Properties',
  payee_vendor_id: 'ven-1',
  amount_cents: 150000,
  currency: 'USD',
  purpose: 'Rent',
  status: 'submitted',
  requested_by: 'u-worker',
  approved_by: null,
  approved_at: null,
  paid_at: null,
  decision_reason: null,
  created_at: '2026-11-25T10:00:00Z',
  updated_at: '2026-11-25T10:00:00Z',
  households: { display_name: 'Delgado', restricted: false },
  vendors: { w9_status: 'verified' },
  nonprofit_funds: {
    name: 'Rent Fund',
    expires_at: '2027-08-01T00:00:00Z',
    restriction_type: 'restricted',
    balance: 20000,
  },
};

const rawRequestBlocked = {
  ...rawRequestReady,
  id: 'req-2',
  receipt_id: null,
  amount_cents: 50000,
  vendors: { w9_status: 'missing' },
};

const rawChecklist = {
  id: 'chk-1',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  person_id: 'p-1',
  item_key: 'lease_copy',
  label: 'Lease copy',
  required: true,
  status: 'done',
  due_on: null,
  consent_id: null,
  receipt_id: 'rec-1',
  completed_at: '2026-11-16T00:00:00Z',
  nonprofit_programs: { name: 'Rent Relief' },
};

beforeEach(() => {
  query.mockReset();
  for (const key of Object.keys(calls)) delete calls[key];
});

describe('disbursements domain reads and overview', () => {
  it('refuses blank organization ids without calling the database', async () => {
    expect((await listAssistanceRequests('')).error?.code).toBe('invalid_input');
    expect((await listOrganizationChecklistItems(' ')).error?.code).toBe('invalid_input');
    expect((await getDisbursementsOverview('')).error?.code).toBe('invalid_input');
    expect(query).not.toHaveBeenCalled();
  });

  it('assembles bounded overview with Proof-Lock evaluations, staged counts, and clawback risk', async () => {
    answer(
      { data: [rawRequestReady, rawRequestBlocked], error: null },
      { data: [rawReceipt], error: null },
      { data: [rawChecklist], error: null },
      { data: [rawHousehold], error: null },
    );
    const opts: DisbursementsOverviewOptions = {
      limit: 100,
      actorUserId: 'u-finance',
      now: NOW,
    };
    const res = await getDisbursementsOverview('np-1', opts);
    expect(res.error).toBeNull();
    const overview: DisbursementsOverview | null = res.data;
    const firstEval: EvaluatedAssistanceRequest | undefined = overview?.evaluatedRequests[0];
    expect(firstEval?.proofLock.state).toBe('ready');
    expect(overview?.stagedCount).toBe(2);
    expect(overview?.stagedAmountCents).toBe(200000);
    expect(overview?.readyCount).toBe(1);
    expect(overview?.blockedCount).toBe(1);
    expect(overview?.clawbackRisk.paymentCount).toBe(2);
    expect(calls.assistance_requests).toContainEqual(['limit', [100]]);
    expect(calls.case_checklist_items).toContainEqual(['limit', [500]]);
  });

  it('propagates a failed table read as a whole', async () => {
    answer(
      { data: [rawRequestReady], error: null },
      { data: [], error: { code: '42501', message: 'x' } },
      { data: [], error: null },
      { data: [], error: null },
    );
    expect((await getDisbursementsOverview('np-1')).error?.code).toBe('forbidden');
  });
});
