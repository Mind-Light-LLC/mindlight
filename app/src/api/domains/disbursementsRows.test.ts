import { describe, expect, it } from 'vitest';
import { toChecklistItem } from './casesRows';
import {
  ASSISTANCE_REQUEST_STATUSES,
  evaluateProofLock,
  PAYEE_KINDS,
  PROOF_LOCK_BLOCKING_REASONS,
  toAssistanceRequest,
  W9_READY_STATUSES,
  type AssistanceRequest,
  type AssistanceRequestStatus,
  type PayeeKind,
  type ProofLockBlockingReason,
  type ProofLockEvaluation,
} from './disbursementsRows';
import { toEligibilityReceipt } from './eligibilityVerificationRows';
import { parseOne } from './roomRead';

const NOW = new Date('2026-11-26T12:00:00Z');
const HASH = 'c'.repeat(64);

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
  income_percent: 40,
  household_size: 3,
  assurance_tier: 1,
  source: 'bank',
  receipt_hash: HASH,
  status: 'approved',
  approved_by: 'u-elig-approver',
  approved_at: '2026-11-10T00:00:00Z',
  expires_at: '2027-02-01T00:00:00Z',
  revoked_at: null,
  decision_reason: null,
  created_by: 'u-worker',
  created_at: '2026-11-10T00:00:00Z',
  updated_at: '2026-11-10T00:00:00Z',
};

const rawRequest = {
  id: 'req-1',
  nonprofit_id: 'np-1',
  household_id: 'hh-1',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  receipt_id: 'rec-1',
  fund_id: 'fund-1',
  payee_kind: 'landlord',
  payee_name: 'Oak Street Properties',
  payee_vendor_id: 'ven-1',
  amount_cents: '185000',
  currency: 'USD',
  purpose: 'December rent assistance',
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
    name: 'County Rent Relief',
    expires_at: '2027-06-30T00:00:00Z',
    restriction_type: 'restricted',
    balance: 50000,
  },
};

const rawChecklistDone = {
  id: 'chk-1',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  person_id: 'p-1',
  item_key: 'lease_agreement',
  label: 'Signed lease',
  required: true,
  status: 'done',
  due_on: null,
  consent_id: null,
  receipt_id: 'rec-1',
  completed_at: '2026-11-20T00:00:00Z',
  nonprofit_programs: { name: 'Rent Relief' },
};

describe('disbursementsRows parser and Proof-Lock Evaluator', () => {
  it('parses assistance requests and validates enum constants', () => {
    expect(PAYEE_KINDS).toContain('landlord');
    expect(ASSISTANCE_REQUEST_STATUSES).toContain('submitted');
    expect(W9_READY_STATUSES.has('verified')).toBe(true);
    expect(PROOF_LOCK_BLOCKING_REASONS).toHaveLength(4);
    const req: AssistanceRequest = toAssistanceRequest(rawRequest);
    const kind: PayeeKind = req.payeeKind;
    const status: AssistanceRequestStatus = req.status;
    expect([kind, status, req.amountCents, req.payeeVendorW9Status]).toEqual([
      'landlord',
      'submitted',
      185000,
      'verified',
    ]);
    expect(parseOne({ ...rawRequest, currency: 'EUR' }, toAssistanceRequest)).toBeNull();
  });

  it('evaluates ready vs all four blocking reasons deterministically', () => {
    const req = toAssistanceRequest(rawRequest);
    const receipt = toEligibilityReceipt(rawReceipt);
    const doneItem = toChecklistItem(rawChecklistDone);

    const ready: ProofLockEvaluation = evaluateProofLock({
      request: req,
      receipt,
      checklistItems: [doneItem],
      actorUserId: 'u-finance-approver',
      now: NOW,
    });
    expect(ready).toEqual({
      requestId: 'req-1',
      state: 'ready',
      blockingReasons: [],
      proofValidThrough: '2027-02-01T00:00:00Z',
    });

    const blockedAll = evaluateProofLock({
      request: { ...req, payeeVendorW9Status: 'missing' },
      receipt: { ...receipt, expiresAt: '2026-11-01T00:00:00Z' },
      checklistItems: [{ ...doneItem, status: 'open', completedAt: null }],
      actorUserId: 'u-worker',
      now: NOW,
    });
    const reasons: ProofLockBlockingReason[] = blockedAll.blockingReasons;
    expect(blockedAll.state).toBe('blocked');
    expect(reasons).toEqual([
      'expired_or_missing_proof',
      'incomplete_case_checklist',
      'missing_payee_w9',
      'same_person_approver_blocked',
    ]);
  });
});
