/**
 * Typed domain models for the Corporate CSR Live Employee Engine (Wave 3 Cell B3.4).
 * Covers corporate_employee_roster, corporate_match_requests, corporate_payout_batches,
 * corporate_volunteer_logs, and controller GL close + IRS Pub 1771 substantiation exports.
 * Zero `any`, zero em dashes.
 */

export type CorporateMatchRequestSource =
  'every_org_auto' | 'external_receipt' | 'slack_tap' | 'dollars_for_doers';

export type CorporateMatchRequestStatus =
  'pending_vetting' | 'staged' | 'approved' | 'batched' | 'paid' | 'held_delinquent' | 'rejected';

export type CorporatePayoutBatchStatus =
  'staged' | 'awaiting_controller' | 'approved' | 'settled' | 'held';

export type CorporateVolunteerLogStatus = 'logged' | 'qr_verified' | 'grant_staged' | 'rejected';

export type FiscalQuarter = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface CorporateEmployeeRosterRow {
  id: string;
  corporate_principal_id: string;
  tenant_id: string;
  employee_email: string;
  display_name: string;
  department: string;
  annual_match_cap_cents: number;
  matched_ytd_cents: number;
  vto_allowance_hours: number;
  vto_used_hours: number;
  is_active: boolean;
  slack_user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface UpsertCorporateEmployeeInput {
  corporatePrincipalId: string;
  employeeEmail: string;
  displayName: string;
  department: string;
  annualMatchCapCents?: number;
  matchedYtdCents?: number;
  vtoAllowanceHours?: number;
  vtoUsedHours?: number;
  isActive?: boolean;
  slackUserId?: string | null;
}

export interface CorporateMatchRequestRow {
  id: string;
  corporate_principal_id: string;
  employee_id: string;
  nonprofit_id: string | null;
  recipient_name: string;
  recipient_ein: string;
  ntee_code: string | null;
  source: CorporateMatchRequestSource;
  every_org_charge_id: string | null;
  receipt_storage_path: string | null;
  employee_gift_cents: number;
  requested_match_cents: number;
  fee_coverage_cents: number;
  fiscal_year: number;
  status: CorporateMatchRequestStatus;
  ab488_verified: boolean;
  ofac_cleared: boolean;
  irs_pub1771_compliant: boolean;
  quid_pro_quo_zero: boolean;
  payout_batch_id: string | null;
  submitted_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface SubmitEveryOrgAutoMatchInput {
  corporatePrincipalId: string;
  employeeId: string;
  nonprofitId?: string | null;
  recipientName: string;
  recipientEin: string;
  nteeCode?: string | null;
  everyOrgChargeId: string;
  employeeGiftCents: number;
  fiscalYear?: number;
  ab488Verified?: boolean;
  ofacCleared?: boolean;
  clampToEmployeeCap?: boolean;
}

export interface SubmitExternalReceiptMatchInput {
  corporatePrincipalId: string;
  employeeId: string;
  nonprofitId?: string | null;
  recipientName: string;
  recipientEin: string;
  nteeCode?: string | null;
  receiptStoragePath: string;
  employeeGiftCents: number;
  fiscalYear?: number;
  ab488Verified?: boolean;
  ofacCleared?: boolean;
  quidProQuoZero: boolean;
  source?: 'external_receipt' | 'slack_tap';
  clampToEmployeeCap?: boolean;
}

export interface CorporatePayoutBatchRow {
  id: string;
  corporate_principal_id: string;
  batch_label: string;
  fiscal_year: number;
  fiscal_quarter: FiscalQuarter;
  total_match_cents: number;
  total_fee_coverage_cents: number;
  charity_count: number;
  request_count: number;
  status: CorporatePayoutBatchStatus;
  controller_approved_by: string | null;
  controller_approved_at: string | null;
  ach_settled_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface StageCorporatePayoutBatchInput {
  corporatePrincipalId: string;
  batchLabel: string;
  fiscalYear: number;
  fiscalQuarter: FiscalQuarter;
  matchRequestIds: readonly string[];
}

export interface ApproveCorporatePayoutBatchInput {
  batchId: string;
}

export interface CorporateVolunteerLogRow {
  id: string;
  corporate_principal_id: string;
  employee_id: string;
  nonprofit_id: string | null;
  nonprofit_name: string;
  nonprofit_ein: string | null;
  shift_hold_id: string | null;
  hours_logged: number;
  vto_hours_claimed: number;
  dollars_for_doers_rate_cents: number;
  staged_grant_cents: number;
  waiver_signed: boolean;
  wallet_pass_synced: boolean;
  status: CorporateVolunteerLogStatus;
  logged_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface LogEmployeeVolunteerHoursInput {
  corporatePrincipalId: string;
  employeeId: string;
  nonprofitId?: string | null;
  nonprofitName: string;
  nonprofitEin?: string | null;
  shiftHoldId?: string | null;
  hoursLogged: number;
  vtoHoursClaimed?: number;
  stageDollarsForDoers?: boolean;
  dollarsForDoersRateCents?: number;
  waiverSigned?: boolean;
  walletPassSynced?: boolean;
  qrVerified?: boolean;
}

export interface ControllerGlJournalLine {
  entryDate: string;
  accountCode: string;
  accountName: string;
  department: string;
  recipientEin: string;
  recipientName: string;
  debitCents: number;
  creditCents: number;
  memo: string;
}

export interface IrsPub1771ReceiptRecord {
  requestId: string;
  recipientName: string;
  recipientEin: string;
  submittedAt: string;
  amountCents: number;
  hasEin: boolean;
  hasDate: boolean;
  hasCashAmount: boolean;
  hasZeroQuidProQuo: boolean;
  compliant: boolean;
}

export interface ControllerGlCloseInput {
  corporateName: string;
  fiscalYear: number;
  fiscalQuarter: FiscalQuarter;
  batches: readonly CorporatePayoutBatchRow[];
  matchRequests: readonly CorporateMatchRequestRow[];
  employees?: readonly CorporateEmployeeRosterRow[];
  expenseAccountCode?: string;
  expenseAccountName?: string;
  feeAccountCode?: string;
  feeAccountName?: string;
  cashAccountCode?: string;
  cashAccountName?: string;
}

export interface ControllerGlCloseExport {
  corporateName: string;
  fiscalYear: number;
  fiscalQuarter: FiscalQuarter;
  generatedAtIso: string;
  journalLines: ControllerGlJournalLine[];
  totalDebitsCents: number;
  totalCreditsCents: number;
  isBalanced: boolean;
  csvContent: string;
  pub1771Audit: {
    totalReceipts: number;
    compliantCount: number;
    missingDisclosureCount: number;
    allCompliant: boolean;
    records: IrsPub1771ReceiptRecord[];
  };
}
