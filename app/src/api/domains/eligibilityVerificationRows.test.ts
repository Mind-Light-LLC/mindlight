import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_REQUEST_STATUSES,
  EMERGENCY_EXCEPTION_WINDOW_DAYS,
  EXPIRING_PROOF_WINDOW_DAYS,
  INCOME_BASES,
  PASS_PLATFORMS,
  PASS_STATUSES,
  RECEIPT_STATUSES,
  toDocumentRequest,
  toEligibilityPass,
  toEligibilityReceipt,
  toProgramIncomeLimit,
  VERIFICATION_PRIVACY_CONTRACT,
  VERIFICATION_SOURCE_CONNECTORS,
  VERIFICATION_SOURCES,
  type AssuranceTier,
  type DocumentRequest,
  type DocumentRequestStatus,
  type EligibilityPass,
  type EligibilityPassStatus,
  type EligibilityReceipt,
  type EligibilityReceiptStatus,
  type IncomeBasis,
  type ProgramIncomeLimit,
  type VerificationSource,
  type WalletPassPlatform,
} from './eligibilityVerificationRows';
import { parseOne } from './roomRead';

const HASH = 'a'.repeat(64);

const receiptRow = {
  id: 'rec-1',
  nonprofit_id: 'np-1',
  household_id: 'hh-1',
  applicant_person_id: 'p-1',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  consent_id: 'con-1',
  income_band: '30% to 50% AMI',
  income_basis: 'ami',
  income_percent: '42.50',
  household_size: 3,
  assurance_tier: 1,
  source: 'payroll',
  receipt_hash: HASH,
  status: 'approved',
  approved_by: 'user-approver',
  approved_at: '2026-11-18T10:00:00Z',
  expires_at: '2027-05-18T10:00:00Z',
  revoked_at: null,
  decision_reason: 'Verified payroll deposits',
  created_by: 'user-worker',
  created_at: '2026-11-18T09:00:00Z',
  updated_at: '2026-11-18T10:00:00Z',
  households: { display_name: 'Delgado', restricted: false },
  nonprofit_programs: { name: 'Rent Relief' },
};

const passRow = {
  id: 'pass-1',
  nonprofit_id: 'np-1',
  household_id: 'hh-1',
  receipt_id: 'rec-1',
  serial: '0123456789abcdef0123456789abcdef',
  platform: 'apple',
  status: 'issued',
  good_through: '2027-05-18',
  issued_by: 'user-approver',
  issued_at: '2026-11-18T10:05:00Z',
  revoked_at: null,
  revocation_reason: null,
  created_at: '2026-11-18T10:05:00Z',
  updated_at: '2026-11-18T10:05:00Z',
  households: { display_name: 'Delgado', restricted: false },
};

const limitRow = {
  id: 'lim-1',
  nonprofit_id: 'np-1',
  program_id: 'prog-1',
  income_basis: 'ami',
  max_percent: '80.00',
  household_size: 4,
  area_label: 'Alameda County',
  proof_valid_days: 180,
  source_label: 'HUD FY2026',
  effective_from: '2026-04-01',
  effective_to: null,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  nonprofit_programs: { name: 'Rent Relief' },
};

const docRow = {
  id: 'doc-1',
  nonprofit_id: 'np-1',
  person_id: 'p-1',
  household_id: 'hh-1',
  enrollment_id: 'enr-1',
  checklist_item_id: null,
  document_kind: 'income_verification',
  label: 'Connect payroll or bank',
  status: 'requested',
  link_token_sha256: HASH,
  link_expires_at: '2026-11-25T10:00:00Z',
  storage_path: null,
  requested_by: 'user-worker',
  requested_at: '2026-11-18T08:00:00Z',
  received_at: null,
  decided_by: null,
  decided_at: null,
  decision_reason: null,
  created_at: '2026-11-18T08:00:00Z',
  updated_at: '2026-11-18T08:00:00Z',
};

describe('eligibilityVerificationRows', () => {
  it('exposes privacy contract and out-of-scope source connectors accurately', () => {
    expect(EXPIRING_PROOF_WINDOW_DAYS).toBe(14);
    expect(EMERGENCY_EXCEPTION_WINDOW_DAYS).toBe(14);
    expect(INCOME_BASES).toContain('ami');
    expect(VERIFICATION_SOURCES).toContain('payroll');
    expect(RECEIPT_STATUSES).toContain('approved');
    expect(PASS_PLATFORMS).toEqual(['apple', 'google']);
    expect(PASS_STATUSES).toContain('issued');
    expect(DOCUMENT_REQUEST_STATUSES).toContain('requested');
    expect(VERIFICATION_PRIVACY_CONTRACT.incomeRecordRule).toBe('income_band_and_percent_only');
    expect(VERIFICATION_PRIVACY_CONTRACT.neverKept).toContain('Dollar income amounts');
    expect(
      VERIFICATION_SOURCE_CONNECTORS.filter((c) => c.status === 'not_connected').map((c) => c.id),
    ).toEqual(['irs_transcript_8821', 'utility_account']);
  });

  it('parses receipts, passes, program limits, and document requests', () => {
    const receipt: EligibilityReceipt = toEligibilityReceipt(receiptRow);
    const tier: AssuranceTier = receipt.assuranceTier;
    const basis: IncomeBasis = receipt.incomeBasis;
    const source: VerificationSource = receipt.source;
    const receiptStatus: EligibilityReceiptStatus = receipt.status;
    expect([tier, basis, source, receiptStatus, receipt.incomePercent]).toEqual([
      1,
      'ami',
      'payroll',
      'approved',
      42.5,
    ]);

    const pass: EligibilityPass = toEligibilityPass(passRow);
    const platform: WalletPassPlatform | null = pass.platform;
    const passStatus: EligibilityPassStatus = pass.status;
    expect([platform, passStatus, pass.householdName]).toEqual(['apple', 'issued', 'Delgado']);

    const linkPass = toEligibilityPass({ ...passRow, platform: null, households: null });
    expect(linkPass.platform).toBeNull();
    expect(linkPass.householdRestricted).toBe(false);

    const limit: ProgramIncomeLimit = toProgramIncomeLimit(limitRow);
    expect(limit).toMatchObject({
      maxPercent: 80,
      proofValidDays: 180,
      programName: 'Rent Relief',
    });

    const doc: DocumentRequest = toDocumentRequest(docRow);
    const docStatus: DocumentRequestStatus = doc.status;
    expect([docStatus, doc.documentKind]).toEqual(['requested', 'income_verification']);
  });

  it('rejects out-of-range assurance tiers and unknown platforms', () => {
    expect(parseOne({ ...receiptRow, assurance_tier: 4 }, toEligibilityReceipt)).toBeNull();
    expect(
      parseOne({ ...receiptRow, income_basis: 'gross_dollars' }, toEligibilityReceipt),
    ).toBeNull();
    expect(parseOne({ ...passRow, platform: 'samsung' }, toEligibilityPass)).toBeNull();
    expect(parseOne({ ...docRow, status: 'unknown' }, toDocumentRequest)).toBeNull();
  });
});
