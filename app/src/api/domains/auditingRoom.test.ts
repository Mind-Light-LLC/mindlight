import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@api/client', () => ({ default: { query: vi.fn(), create: vi.fn(), update: vi.fn() } }));

import api from '@api/client';
import {
  getAuditingRoomOverview,
  type AuditingRoomOptions,
  type AuditingRoomOverview,
} from './auditingRoom';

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
const HASH = 'e'.repeat(64);
const HH1 = '11111111-1111-4111-8111-111111111111';
const HH2 = '22222222-2222-4222-8222-222222222222';

const rawHh1 = {
  id: HH1,
  nonprofit_id: 'np-1',
  display_name: 'Maria Delgado',
  head_person_id: 'p-1',
  declared_size: 4,
  city: 'Oakland',
  state: 'CA',
  postal_code: '94601',
  restricted: false,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-20T00:00:00Z',
};

const rawHh2 = { ...rawHh1, id: HH2, display_name: 'Luis Morales' };

const rawConsent = {
  id: 'con-1',
  person_id: 'p-1',
  household_id: HH1,
  consent_kind: 'income_verification',
  scope: 'Eligibility check',
  method: 'verify_link',
  consent_text_version: 'v1',
  granted_at: '2026-11-10T00:00:00Z',
  expires_at: null,
  revoked_at: null,
};

const rawReceiptGood = {
  id: 'rec-1',
  nonprofit_id: 'np-1',
  household_id: HH1,
  applicant_person_id: 'p-1',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  consent_id: 'con-1',
  income_band: 'Under 50% AMI',
  income_basis: 'ami',
  income_percent: 42,
  household_size: 4,
  assurance_tier: 1,
  source: 'bank',
  receipt_hash: HASH,
  status: 'approved',
  approved_by: 'u-elig',
  approved_at: '2026-11-12T00:00:00Z',
  expires_at: '2026-12-03T00:00:00Z',
  revoked_at: null,
  decision_reason: null,
  created_by: 'u-worker',
  created_at: '2026-11-12T00:00:00Z',
  updated_at: '2026-11-12T00:00:00Z',
};

const rawChecklistDone = {
  id: 'chk-1',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  person_id: 'p-1',
  item_key: 'lease_copy',
  label: 'Lease copy',
  required: true,
  status: 'done',
  due_on: null,
  consent_id: 'con-1',
  receipt_id: 'rec-1',
  completed_at: '2026-11-15T00:00:00Z',
};

const rawPaidGood = {
  id: 'req-good',
  nonprofit_id: 'np-1',
  household_id: HH1,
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
  status: 'paid',
  requested_by: 'u-worker',
  approved_by: 'u-finance',
  approved_at: '2026-11-20T00:00:00Z',
  paid_at: '2026-11-21T00:00:00Z',
  decision_reason: null,
  created_at: '2026-11-19T00:00:00Z',
  updated_at: '2026-11-21T00:00:00Z',
};

const rawPaidBroken = {
  ...rawPaidGood,
  id: 'req-broken',
  household_id: HH2,
  receipt_id: null,
  fund_id: null,
  amount_cents: 50000,
  approved_by: 'u-worker',
};

beforeEach(() => {
  query.mockReset();
  for (const key of Object.keys(calls)) delete calls[key];
});

describe('auditingRoom overview reads', () => {
  it('refuses blank nonprofit ids and assembles masked outside-auditor overview', async () => {
    expect((await getAuditingRoomOverview(' ')).error?.code).toBe('invalid_input');

    answer(
      { data: [rawPaidGood, rawPaidBroken], error: null },
      { data: [rawReceiptGood], error: null },
      { data: [rawConsent], error: null },
      { data: [rawChecklistDone], error: null },
      { data: [rawHh1, rawHh2], error: null },
    );

    const opts: AuditingRoomOptions = {
      limit: 80,
      outsideAuditor: true,
      sampledHouseholdIds: [HH1],
      now: NOW,
    };
    const res = await getAuditingRoomOverview('np-1', opts);
    expect(res.error).toBeNull();
    const overview: AuditingRoomOverview | null = res.data;
    expect(overview?.expiringProofsIn14Days).toBe(1);
    expect(overview?.plannedFormats).toHaveLength(3);
    expect(overview?.inspectorBundleCsv).toContain('Delgado (11111111)');
    expect(overview?.inspectorBundleCsv).toContain('M. (22222222)');
    expect(calls.assistance_requests).toContainEqual(['limit', [80]]);
    expect(calls.eligibility_receipts).toContainEqual(['limit', [80]]);
    expect(calls.resident_consents).toContainEqual(['limit', [80]]);
  });

  it('propagates database failures cleanly', async () => {
    answer(
      { data: [], error: { code: '42501', message: 'x' } },
      { data: [], error: null },
      { data: [], error: null },
      { data: [], error: null },
      { data: [], error: null },
    );
    expect((await getAuditingRoomOverview('np-1')).error?.code).toBe('forbidden');
  });
});
