/**
 * Verification room row shapes, parsers, and privacy contract constants.
 * Serves planned_surfaces.verification in config/product-contract.yaml.
 * Tables: 20261118074855_case_management_core.sql, 20261118091317_case_management_gaps.sql.
 */
import {
  oneOf,
  optEmbed,
  optNum,
  optStr,
  reqBool,
  reqNum,
  reqStr,
  shapeFail,
  type Row,
} from './roomRead';

export const INCOME_BASES = ['ami', 'fpl'] as const;
export type IncomeBasis = (typeof INCOME_BASES)[number];

export const VERIFICATION_SOURCES = [
  'bank',
  'payroll',
  'irs_transcript',
  'document',
  'self_attestation',
] as const;
export type VerificationSource = (typeof VERIFICATION_SOURCES)[number];

export const RECEIPT_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'revoked',
  'superseded',
] as const;
export type EligibilityReceiptStatus = (typeof RECEIPT_STATUSES)[number];

export const PASS_PLATFORMS = ['apple', 'google'] as const;
export type WalletPassPlatform = (typeof PASS_PLATFORMS)[number];

export const PASS_STATUSES = ['issued', 'revoked', 'expired'] as const;
export type EligibilityPassStatus = (typeof PASS_STATUSES)[number];

export const DOCUMENT_REQUEST_STATUSES = [
  'requested',
  'received',
  'accepted',
  'rejected',
  'cancelled',
] as const;
export type DocumentRequestStatus = (typeof DOCUMENT_REQUEST_STATUSES)[number];

export type AssuranceTier = 1 | 2 | 3;

export const EXPIRING_PROOF_WINDOW_DAYS = 14;
export const EMERGENCY_EXCEPTION_WINDOW_DAYS = 14;

/** Kept-vs-never-kept privacy contract for Verification (D-2026-11-17b). */
export const VERIFICATION_PRIVACY_CONTRACT = {
  incomeRecordRule: 'income_band_and_percent_only',
  kept: [
    'Income band and percent of AMI or poverty line',
    'Household size',
    'Verification source and assurance tier',
    'Approved date and expiration date',
    'SHA-256 receipt hash',
    'Named approver',
  ],
  neverKept: [
    'Dollar income amounts',
    'Bank logins or account numbers',
    'Bank statements and transactions',
    'Employer or payroll account details',
  ],
} as const;

/** Source connection posture. Live IRS 8821 and UtilityAPI stay not_connected per D-2026-11-17b. */
export const VERIFICATION_SOURCE_CONNECTORS = [
  { id: 'bank_and_payroll', label: 'Bank and payroll deposits', status: 'connected' },
  { id: 'irs_transcript_8821', label: 'IRS transcript (Form 8821)', status: 'not_connected' },
  { id: 'utility_account', label: 'Utility account', status: 'not_connected' },
] as const;

export interface EligibilityReceipt {
  id: string;
  nonprofitId: string;
  householdId: string;
  householdName: string | null;
  householdRestricted: boolean;
  applicantPersonId: string | null;
  enrollmentId: string | null;
  programId: string | null;
  programName: string | null;
  consentId: string | null;
  incomeBand: string;
  incomeBasis: IncomeBasis;
  incomePercent: number | null;
  householdSize: number;
  assuranceTier: AssuranceTier;
  source: VerificationSource;
  receiptHash: string;
  status: EligibilityReceiptStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  decisionReason: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EligibilityPass {
  id: string;
  nonprofitId: string;
  householdId: string;
  householdName: string | null;
  householdRestricted: boolean;
  receiptId: string;
  serial: string;
  /** Null represents a web link pass rather than Apple or Google Wallet. */
  platform: WalletPassPlatform | null;
  status: EligibilityPassStatus;
  goodThrough: string;
  issuedBy: string | null;
  issuedAt: string;
  revokedAt: string | null;
  revocationReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProgramIncomeLimit {
  id: string;
  nonprofitId: string;
  programId: string;
  programName: string | null;
  incomeBasis: IncomeBasis;
  maxPercent: number;
  householdSize: number | null;
  areaLabel: string | null;
  proofValidDays: number;
  sourceLabel: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRequest {
  id: string;
  nonprofitId: string;
  personId: string;
  householdId: string | null;
  enrollmentId: string | null;
  checklistItemId: string | null;
  documentKind: string;
  label: string;
  status: DocumentRequestStatus;
  linkTokenSha256: string | null;
  linkExpiresAt: string | null;
  storagePath: string | null;
  requestedBy: string | null;
  requestedAt: string;
  receivedAt: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

function toAssuranceTier(row: Row): AssuranceTier {
  const tier = reqNum(row, 'assurance_tier');
  if (tier === 1 || tier === 2 || tier === 3) return tier;
  return shapeFail('assurance_tier');
}

function toPassPlatform(row: Row): WalletPassPlatform | null {
  const raw = optStr(row, 'platform');
  if (raw === null) return null;
  if (raw === 'apple' || raw === 'google') return raw;
  return shapeFail('platform');
}

export function toEligibilityReceipt(row: Row): EligibilityReceipt {
  const household = optEmbed(row, 'households');
  const program = optEmbed(row, 'nonprofit_programs');
  return {
    id: reqStr(row, 'id'),
    nonprofitId: reqStr(row, 'nonprofit_id'),
    householdId: reqStr(row, 'household_id'),
    householdName: household ? optStr(household, 'display_name') : null,
    householdRestricted: household ? reqBool(household, 'restricted') : false,
    applicantPersonId: optStr(row, 'applicant_person_id'),
    enrollmentId: optStr(row, 'enrollment_id'),
    programId: optStr(row, 'program_id'),
    programName: program ? optStr(program, 'name') : null,
    consentId: optStr(row, 'consent_id'),
    incomeBand: reqStr(row, 'income_band'),
    incomeBasis: oneOf(row, 'income_basis', INCOME_BASES),
    incomePercent: optNum(row, 'income_percent'),
    householdSize: reqNum(row, 'household_size'),
    assuranceTier: toAssuranceTier(row),
    source: oneOf(row, 'source', VERIFICATION_SOURCES),
    receiptHash: reqStr(row, 'receipt_hash'),
    status: oneOf(row, 'status', RECEIPT_STATUSES),
    approvedBy: optStr(row, 'approved_by'),
    approvedAt: optStr(row, 'approved_at'),
    expiresAt: optStr(row, 'expires_at'),
    revokedAt: optStr(row, 'revoked_at'),
    decisionReason: optStr(row, 'decision_reason'),
    createdBy: optStr(row, 'created_by'),
    createdAt: reqStr(row, 'created_at'),
    updatedAt: reqStr(row, 'updated_at'),
  };
}

export function toEligibilityPass(row: Row): EligibilityPass {
  const household = optEmbed(row, 'households');
  return {
    id: reqStr(row, 'id'),
    nonprofitId: reqStr(row, 'nonprofit_id'),
    householdId: reqStr(row, 'household_id'),
    householdName: household ? optStr(household, 'display_name') : null,
    householdRestricted: household ? reqBool(household, 'restricted') : false,
    receiptId: reqStr(row, 'receipt_id'),
    serial: reqStr(row, 'serial'),
    platform: toPassPlatform(row),
    status: oneOf(row, 'status', PASS_STATUSES),
    goodThrough: reqStr(row, 'good_through'),
    issuedBy: optStr(row, 'issued_by'),
    issuedAt: reqStr(row, 'issued_at'),
    revokedAt: optStr(row, 'revoked_at'),
    revocationReason: optStr(row, 'revocation_reason'),
    createdAt: reqStr(row, 'created_at'),
    updatedAt: reqStr(row, 'updated_at'),
  };
}

export function toProgramIncomeLimit(row: Row): ProgramIncomeLimit {
  const program = optEmbed(row, 'nonprofit_programs');
  return {
    id: reqStr(row, 'id'),
    nonprofitId: reqStr(row, 'nonprofit_id'),
    programId: reqStr(row, 'program_id'),
    programName: program ? optStr(program, 'name') : null,
    incomeBasis: oneOf(row, 'income_basis', INCOME_BASES),
    maxPercent: reqNum(row, 'max_percent'),
    householdSize: optNum(row, 'household_size'),
    areaLabel: optStr(row, 'area_label'),
    proofValidDays: reqNum(row, 'proof_valid_days'),
    sourceLabel: optStr(row, 'source_label'),
    effectiveFrom: reqStr(row, 'effective_from'),
    effectiveTo: optStr(row, 'effective_to'),
    createdAt: reqStr(row, 'created_at'),
    updatedAt: reqStr(row, 'updated_at'),
  };
}

export function toDocumentRequest(row: Row): DocumentRequest {
  return {
    id: reqStr(row, 'id'),
    nonprofitId: reqStr(row, 'nonprofit_id'),
    personId: reqStr(row, 'person_id'),
    householdId: optStr(row, 'household_id'),
    enrollmentId: optStr(row, 'enrollment_id'),
    checklistItemId: optStr(row, 'checklist_item_id'),
    documentKind: reqStr(row, 'document_kind'),
    label: reqStr(row, 'label'),
    status: oneOf(row, 'status', DOCUMENT_REQUEST_STATUSES),
    linkTokenSha256: optStr(row, 'link_token_sha256'),
    linkExpiresAt: optStr(row, 'link_expires_at'),
    storagePath: optStr(row, 'storage_path'),
    requestedBy: optStr(row, 'requested_by'),
    requestedAt: reqStr(row, 'requested_at'),
    receivedAt: optStr(row, 'received_at'),
    decidedBy: optStr(row, 'decided_by'),
    decidedAt: optStr(row, 'decided_at'),
    decisionReason: optStr(row, 'decision_reason'),
    createdAt: reqStr(row, 'created_at'),
    updatedAt: reqStr(row, 'updated_at'),
  };
}
