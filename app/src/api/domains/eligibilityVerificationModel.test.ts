import { describe, expect, it } from 'vitest';
import { toConsent, toHousehold } from './casesRows';
import {
  canIssueWalletPass,
  checkReceiptApprovalEligibility,
  computeAssuranceTierShares,
  computeEmergencyExceptions,
  computeExpiringProofs,
  computeVerificationQueueSummary,
  computeWalletPassCounts,
  isReceiptCurrentlyValid,
  type AssuranceTierShares,
  type EmergencyExceptionItem,
  type EmergencyExceptionsSummary,
  type ExpiringProofsSummary,
  type ReceiptApprovalCheck,
  type ReceiptApprovalGuardReason,
  type VerificationQueueSummary,
  type WalletPassCounts,
  type WalletPassEligibility,
  type WalletPassEligibilityReason,
} from './eligibilityVerificationModel';
import {
  toDocumentRequest,
  toEligibilityPass,
  toEligibilityReceipt,
} from './eligibilityVerificationRows';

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

describe('eligibilityVerificationModel', () => {
  it('computes queue wait hours and assurance tier shares across verified households', () => {
    const r1 = toEligibilityReceipt(rawReceipt);
    expect(isReceiptCurrentlyValid(r1, NOW.getTime())).toBe(true);
    const r2 = toEligibilityReceipt({
      ...rawReceipt,
      id: 'rec-2',
      household_id: 'hh-2',
      source: 'document',
      assurance_tier: 2,
    });
    const r3 = toEligibilityReceipt({
      ...rawReceipt,
      id: 'rec-3',
      household_id: 'hh-3',
      source: 'self_attestation',
      assurance_tier: 3,
    });
    const pending = toEligibilityReceipt({
      ...rawReceipt,
      id: 'rec-4',
      household_id: 'hh-4',
      status: 'pending',
      approved_by: null,
      approved_at: null,
      expires_at: null,
      created_at: '2026-11-26T06:30:00Z',
    });

    const queue: VerificationQueueSummary = computeVerificationQueueSummary(
      [r1, pending],
      [toDocumentRequest(rawDoc)],
      NOW,
    );
    expect(queue).toEqual({ inProgressCount: 1, readyToApproveCount: 1, oldestWaitHours: 5.5 });

    const shares: AssuranceTierShares = computeAssuranceTierShares([r1, r2, r3, pending], NOW);
    expect(shares).toEqual({
      verifiedHouseholds: 3,
      tier1SourceCount: 1,
      tier2DocumentsCount: 1,
      tier3SelfAttestedCount: 1,
      tier1Source: 33,
      tier2Documents: 33,
      tier3SelfAttested: 34,
    });
    expect(computeAssuranceTierShares([], NOW).verifiedHouseholds).toBe(0);
  });

  it('computes expiring proofs in 14 days and 14-day supervisor emergency exceptions', () => {
    const expiring = toEligibilityReceipt(rawReceipt);
    const superseded = toEligibilityReceipt({
      ...rawReceipt,
      id: 'rec-old',
      household_id: 'hh-renewed',
      status: 'superseded',
    });
    const renewed = toEligibilityReceipt({
      ...rawReceipt,
      id: 'rec-new',
      household_id: 'hh-renewed',
      expires_at: '2027-06-01T00:00:00Z',
    });
    const emergency = toEligibilityReceipt({
      ...rawReceipt,
      id: 'rec-emg',
      household_id: 'hh-emg',
      source: 'self_attestation',
      assurance_tier: 3,
      approved_at: '2026-11-20T12:00:00Z',
    });

    const expSummary: ExpiringProofsSummary = computeExpiringProofs(
      [expiring, superseded, renewed],
      [toDocumentRequest(rawDoc)],
      NOW,
    );
    expect([
      expSummary.expiringIn14DaysCount,
      expSummary.renewalTextsSentCount,
      expSummary.renewedCount,
    ]).toEqual([1, 1, 1]);

    const emgSummary: EmergencyExceptionsSummary = computeEmergencyExceptions(
      [expiring, emergency],
      [toHousehold({ ...rawHousehold, id: 'hh-emg', display_name: 'Rivera' })],
      NOW,
    );
    const firstItem: EmergencyExceptionItem = emgSummary.items[0];
    expect([emgSummary.openCount, firstItem.daysLeft, firstItem.overdue]).toEqual([1, 8, false]);
  });

  it('guards Wallet passes on confidential cases and blocks self-approval', () => {
    const openHh = toHousehold(rawHousehold);
    const restrictedHh = toHousehold({ ...rawHousehold, id: 'hh-sec', restricted: true });
    const validReceipt = toEligibilityReceipt(rawReceipt);

    const denied: WalletPassEligibility = canIssueWalletPass(restrictedHh, validReceipt, NOW);
    const reason: WalletPassEligibilityReason | null = denied.reason;
    expect([denied.eligible, reason]).toEqual([false, 'confidential_household_forbidden']);
    expect(canIssueWalletPass(openHh, validReceipt, NOW).eligible).toBe(true);

    const counts: WalletPassCounts = computeWalletPassCounts(
      [
        toEligibilityPass(rawPass),
        toEligibilityPass({ ...rawPass, id: 'p2', platform: 'google' }),
        toEligibilityPass({ ...rawPass, id: 'p3', platform: null }),
        toEligibilityPass({
          ...rawPass,
          id: 'p4',
          household_id: 'hh-sec',
          households: { display_name: 'Hidden', restricted: true },
        }),
      ],
      [openHh, restrictedHh],
      [
        toConsent({
          id: 'con-1',
          person_id: 'p-1',
          household_id: 'hh-1',
          consent_kind: 'wallet_pass',
          scope: 'Partner',
          method: 'verify_link',
          consent_text_version: 'v1',
          granted_at: '2026-11-21T09:00:00Z',
          expires_at: null,
          revoked_at: null,
        }),
      ],
      NOW,
    );
    expect(counts).toEqual({
      apple: 1,
      google: 1,
      link: 1,
      totalActive: 3,
      partnerReusesThisMonth: 1,
    });

    const selfCheck: ReceiptApprovalCheck = checkReceiptApprovalEligibility({
      receipt: { status: 'pending', createdBy: 'u-worker' },
      approverUserId: 'u-worker',
      expiresAt: '2027-06-01T00:00:00Z',
      now: NOW,
    });
    const guardReason: ReceiptApprovalGuardReason | null = selfCheck.reason;
    expect([selfCheck.allowed, guardReason]).toEqual([false, 'self_approval_forbidden']);
    expect(
      checkReceiptApprovalEligibility({
        receipt: { status: 'pending', createdBy: 'u-worker' },
        approverUserId: null,
        expiresAt: '2027-06-01T00:00:00Z',
        now: NOW,
      }).reason,
    ).toBe('named_approver_required');
  });
});
