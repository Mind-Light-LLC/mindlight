import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@api/client', () => ({ default: { query: vi.fn(), create: vi.fn(), update: vi.fn() } }));
vi.mock('./entityCreation', () => ({ getCurrentUserId: vi.fn() }));

import api from '@api/client';
import { getCurrentUserId } from './entityCreation';
import {
  approveEligibilityReceipt,
  getVerificationOverview,
  listDocumentRequests,
  listEligibilityPasses,
  listEligibilityReceipts,
  listProgramIncomeLimits,
  listVerificationConsents,
  stageVerificationLinkRequest,
  type ApproveEligibilityReceiptInput,
  type StageVerificationLinkInput,
  type VerificationOverview,
} from './eligibilityVerification';

type Call = [string, unknown[]];
type Builder = (q: unknown) => unknown;

const query = vi.mocked(api.query);
const create = vi.mocked(api.create);
const update = vi.mocked(api.update);
const userId = vi.mocked(getCurrentUserId);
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
const HASH = 'b'.repeat(64);

const rawHousehold = {
  id: 'hh-1',
  nonprofit_id: 'np-1',
  display_name: 'Delgado',
  head_person_id: 'p-1',
  declared_size: 4,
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
  income_percent: 45,
  household_size: 4,
  assurance_tier: 1,
  source: 'bank',
  receipt_hash: HASH,
  status: 'approved',
  approved_by: 'u-approver',
  approved_at: '2026-11-20T12:00:00Z',
  expires_at: '2026-12-05T12:00:00Z',
  revoked_at: null,
  decision_reason: null,
  created_by: 'u-worker',
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T12:00:00Z',
  households: { display_name: 'Delgado', restricted: false },
  nonprofit_programs: { name: 'Rent Relief' },
};

const rawPass = {
  id: 'pass-1',
  nonprofit_id: 'np-1',
  household_id: 'hh-1',
  receipt_id: 'rec-1',
  serial: 'serial-1',
  platform: 'apple',
  status: 'issued',
  good_through: '2026-12-05',
  issued_by: 'u-approver',
  issued_at: '2026-11-20T12:10:00Z',
  revoked_at: null,
  revocation_reason: null,
  created_at: '2026-11-20T12:10:00Z',
  updated_at: '2026-11-20T12:10:00Z',
  households: { display_name: 'Delgado', restricted: false },
};

const rawConsent = {
  id: 'con-1',
  person_id: 'p-1',
  household_id: 'hh-1',
  consent_kind: 'wallet_pass',
  scope: 'Partner housing network',
  method: 'verify_link',
  consent_text_version: 'v1',
  granted_at: '2026-11-21T09:00:00Z',
  expires_at: null,
  revoked_at: null,
};

const rawDoc = {
  id: 'doc-1',
  nonprofit_id: 'np-1',
  person_id: 'p-1',
  household_id: 'hh-1',
  enrollment_id: 'enr-1',
  checklist_item_id: null,
  document_kind: 'income_verification',
  label: 'Verify income',
  status: 'requested',
  link_token_sha256: HASH,
  link_expires_at: '2026-12-01T00:00:00Z',
  storage_path: null,
  requested_by: 'u-worker',
  requested_at: '2026-11-25T12:00:00Z',
  received_at: null,
  decided_by: null,
  decided_at: null,
  decision_reason: null,
  created_at: '2026-11-25T12:00:00Z',
  updated_at: '2026-11-25T12:00:00Z',
};

const rawLimit = {
  id: 'lim-1',
  nonprofit_id: 'np-1',
  program_id: 'prog-1',
  income_basis: 'ami',
  max_percent: 50,
  household_size: 4,
  area_label: 'Oakland',
  proof_valid_days: 365,
  source_label: 'HUD',
  effective_from: '2026-01-01',
  effective_to: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  nonprofit_programs: { name: 'Rent Relief' },
};

beforeEach(() => {
  query.mockReset();
  create.mockReset();
  update.mockReset();
  userId.mockReset();
  for (const key of Object.keys(calls)) delete calls[key];
});

describe('eligibilityVerification reads and governed writes', () => {
  it('blocks self-approval and approves with a second named approver', async () => {
    userId.mockResolvedValueOnce('u-worker');
    answer({ data: { ...rawReceipt, status: 'pending', created_by: 'u-worker' }, error: null });
    const selfAttempt = await approveEligibilityReceipt({
      receiptId: 'rec-1',
      nonprofitId: 'np-1',
      expiresAt: '2027-06-01T00:00:00Z',
    });
    expect(selfAttempt.error?.code).toBe('forbidden');
    expect(update).not.toHaveBeenCalled();

    userId.mockResolvedValueOnce('u-supervisor');
    answer({ data: { ...rawReceipt, status: 'pending', created_by: 'u-worker' }, error: null });
    update.mockResolvedValueOnce({ data: rawReceipt, error: null } as never);
    const approveInput: ApproveEligibilityReceiptInput = {
      receiptId: 'rec-1',
      nonprofitId: 'np-1',
      expiresAt: '2027-06-01T00:00:00Z',
      decisionReason: 'Payroll verified',
    };
    const approved = await approveEligibilityReceipt(approveInput);
    expect(approved.error).toBeNull();
    expect(approved.data?.status).toBe('approved');
  });

  it('stages a verification link request only with a SHA-256 token digest', async () => {
    const badRawToken: StageVerificationLinkInput = {
      nonprofitId: 'np-1',
      personId: 'p-1',
      label: 'Verify income',
      linkTokenSha256: 'plain-secret-token',
      linkExpiresAt: '2026-12-01T00:00:00Z',
    };
    expect((await stageVerificationLinkRequest(badRawToken)).error?.code).toBe('invalid_input');
    expect(create).not.toHaveBeenCalled();

    userId.mockResolvedValueOnce('u-worker');
    create.mockResolvedValueOnce({ data: rawDoc, error: null } as never);
    const staged = await stageVerificationLinkRequest({
      ...badRawToken,
      linkTokenSha256: HASH,
    });
    expect(staged.error).toBeNull();
    expect(staged.data?.linkTokenSha256).toBe(HASH);
  });

  it('assembles bounded overview reads and refuses blank nonprofit ids', async () => {
    expect((await listEligibilityReceipts('')).error?.code).toBe('invalid_input');
    expect((await listEligibilityPasses('')).error?.code).toBe('invalid_input');
    expect((await listProgramIncomeLimits('')).error?.code).toBe('invalid_input');
    expect((await listDocumentRequests('')).error?.code).toBe('invalid_input');
    expect((await listVerificationConsents('')).error?.code).toBe('invalid_input');

    answer(
      { data: [rawReceipt], error: null },
      { data: [rawPass], error: null },
      { data: [rawConsent], error: null },
      { data: [rawLimit], error: null },
      { data: [rawDoc], error: null },
      { data: [rawHousehold], error: null },
    );
    const res = await getVerificationOverview('np-1', { limit: 50, now: NOW });
    expect(res.error).toBeNull();
    const overview: VerificationOverview | null = res.data;
    expect(overview?.walletPasses.apple).toBe(1);
    expect(calls.eligibility_receipts).toContainEqual(['limit', [50]]);
    expect(calls.eligibility_passes).toContainEqual(['limit', [50]]);
    expect(calls.households).toContainEqual(['limit', [50]]);
  });
});
