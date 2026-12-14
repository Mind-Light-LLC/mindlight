import { describe, expect, it } from 'vitest';
import {
  CLEARING_ROOMS,
  computeAuditReadiness,
  countExpiringProofsIn14Days,
  type AuditChainLinks,
  type AuditExceptionGroup,
  type AuditExceptionKind,
  type AuditReadinessSummary,
  type ChainLinkCount,
  type ClearingRoom,
} from './auditingRoomModel';
import { toChecklistItem, toConsent, toHousehold } from './casesRows';
import { toAssistanceRequest } from './disbursementsRows';
import { toEligibilityReceipt } from './eligibilityVerificationRows';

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

const rawChecklistOpen = {
  ...rawChecklistDone,
  id: 'chk-2',
  enrollment_id: 'enr-2',
  status: 'open',
  completed_at: null,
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
  enrollment_id: 'enr-2',
  receipt_id: null,
  fund_id: null,
  amount_cents: 50000,
  approved_by: 'u-worker',
};

describe('auditingRoomModel', () => {
  it('computes n-of-N chain links, expiring proofs, and clearingRoom exception groups', () => {
    expect(CLEARING_ROOMS).toEqual(['Cases', 'Verification', 'Financials']);
    expect(countExpiringProofsIn14Days([toEligibilityReceipt(rawReceiptGood)], NOW)).toBe(1);

    const readiness: AuditReadinessSummary = computeAuditReadiness({
      requests: [toAssistanceRequest(rawPaidGood), toAssistanceRequest(rawPaidBroken)],
      receipts: [toEligibilityReceipt(rawReceiptGood)],
      consents: [toConsent(rawConsent)],
      checklistItems: [toChecklistItem(rawChecklistDone), toChecklistItem(rawChecklistOpen)],
      households: [toHousehold(rawHh1), toHousehold(rawHh2)],
      now: NOW,
    });

    const links: AuditChainLinks = readiness.chainLinks;
    const consentLink: ChainLinkCount = links.consent;
    expect(consentLink).toEqual({ passed: 1, total: 2 });
    expect(links.validProof).toEqual({ passed: 1, total: 2 });
    expect(links.checklistComplete).toEqual({ passed: 1, total: 2 });
    expect(links.namedApproval).toEqual({ passed: 1, total: 2 });
    expect(links.drawdownMatched).toEqual({ passed: 1, total: 2 });
    expect([readiness.backedDollarsPercent, readiness.exceptionCount]).toEqual([75, 5]);

    const byKind = new Map<AuditExceptionKind, AuditExceptionGroup>(
      readiness.exceptions.map((g) => [g.kind, g]),
    );
    const verRoom: ClearingRoom | undefined = byKind.get('missing_or_expired_proof')?.clearingRoom;
    expect(verRoom).toBe('Verification');
    expect(byKind.get('missing_or_revoked_consent')?.clearingRoom).toBe('Cases');
    expect(byKind.get('incomplete_case_checklist')?.clearingRoom).toBe('Cases');
    expect(byKind.get('missing_named_approval')?.clearingRoom).toBe('Financials');
    expect(byKind.get('unmatched_drawdown_fund')?.clearingRoom).toBe('Financials');
  });
});
