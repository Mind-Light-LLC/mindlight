/**
 * Bilateral Clearinghouse domain types (Cell 2).
 * Zero `any`, zero em dashes.
 */

export type ShiftHoldSourceChannel = 'web' | 'slack' | 'teams' | 'mcp' | 'phil';
export type TeamVolunteerShiftHoldStatus =
  'staged' | 'approved' | 'released' | 'completed' | 'cancelled';
export type FoundationGrantRfpStatus = 'draft' | 'open' | 'reviewing' | 'awarded' | 'closed';
export type BeneficiaryPassStatus = 'staged' | 'active' | 'paused' | 'expired';

export const STANDARD_PASS_MCC_CATEGORIES = [
  'grocery',
  'transit',
  'utility',
  'childcare',
  'healthcare',
  'housing',
] as const;

export type StandardPassMccCategory = (typeof STANDARD_PASS_MCC_CATEGORIES)[number];

export interface CorporateCsrPolicy {
  id: string;
  principal_id: string;
  tenant_id: string;
  annual_pool_cents: number;
  deployed_cents: number;
  match_ratio: number;
  per_employee_cap_cents: number;
  team_grant_auto_limit_cents: number;
  cover_processing_fees: boolean;
  require_ca_ab488_verified: boolean;
  slack_team_id: string | null;
  mcp_enabled: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface UpsertCorporateCsrPolicyInput {
  principalId: string;
  annualPoolCents?: number;
  deployedCents?: number;
  matchRatio?: number;
  perEmployeeCapCents?: number;
  teamGrantAutoLimitCents?: number;
  coverProcessingFees?: boolean;
  requireCaAb488Verified?: boolean;
  slackTeamId?: string | null;
  mcpEnabled?: boolean;
}

export interface TeamVolunteerShiftHold {
  id: string;
  corporate_principal_id: string;
  nonprofit_id: string;
  tenant_id: string;
  opportunity_id: string | null;
  shift_title: string;
  shift_starts_at: string;
  spots_held: number;
  staged_grant_cents: number;
  source_channel: ShiftHoldSourceChannel;
  ab488_verified: boolean;
  status: TeamVolunteerShiftHoldStatus;
  governed_action_id: string | null;
  requested_by: string | null;
  approved_by: string | null;
  hold_expires_at: string | null;
  receipt_digest: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface StageTeamVolunteerShiftHoldInput {
  corporatePrincipalId: string;
  nonprofitId: string;
  opportunityId?: string | null;
  shiftTitle: string;
  shiftStartsAt: string;
  spotsHeld: number;
  stagedGrantCents?: number;
  sourceChannel?: ShiftHoldSourceChannel;
  ab488Verified?: boolean;
  governedActionId?: string | null;
  holdExpiresAt?: string | null;
}

export interface ApproveTeamVolunteerShiftHoldInput {
  holdId: string;
  ab488Verified?: boolean;
  governedActionId?: string | null;
}

export interface ShiftHoldReceiptPayload {
  holdId: string;
  corporatePrincipalId: string;
  nonprofitId: string;
  shiftStartsAt: string;
  spotsHeld: number;
  stagedGrantCents: number;
  ab488Verified: boolean;
  approvedBy: string;
}

export interface FoundationGrantRfp {
  id: string;
  foundation_principal_id: string;
  tenant_id: string;
  title: string;
  program_area: string | null;
  total_pool_cents: number;
  min_award_cents: number;
  max_award_cents: number;
  due_at: string | null;
  status: FoundationGrantRfpStatus;
  eligibility_criteria: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CreateFoundationGrantRfpInput {
  foundationPrincipalId: string;
  title: string;
  programArea?: string | null;
  totalPoolCents?: number;
  minAwardCents?: number;
  maxAwardCents?: number;
  dueAt?: string | null;
  status?: FoundationGrantRfpStatus;
  eligibilityCriteria?: Record<string, unknown>;
}

export interface UpdateFoundationGrantRfpInput {
  title?: string;
  programArea?: string | null;
  totalPoolCents?: number;
  minAwardCents?: number;
  maxAwardCents?: number;
  dueAt?: string | null;
  status?: FoundationGrantRfpStatus;
  eligibilityCriteria?: Record<string, unknown>;
}

export interface GranteeAssertionSummary {
  id: string;
  field_key: string;
  entity_domain: string;
  value_scalar: string | null;
  value_structured: unknown;
  confidence: number;
  verification_level: string;
  observed_at: string;
  source_system: string;
}

export interface GranteeFinancialSummary {
  nonprofit_id: string;
  nonprofit_name: string;
  ein: string | null;
  fiscal_year: number | null;
  annual_revenue: number | null;
  annual_expenses: number | null;
  net_assets: number | null;
  restricted_funds_cents: number;
  unrestricted_funds_cents: number;
  active_fund_count: number;
}

export interface GranteeRoomProjection {
  foundation_principal_id: string;
  nonprofit_id: string;
  grant_id: string;
  granted_scopes: string[];
  grant_expires_at: string | null;
  assertions: GranteeAssertionSummary[];
  financial_summary: GranteeFinancialSummary | null;
  projected_at: string;
}

export interface BeneficiaryPassAllowance {
  id: string;
  beneficiary_principal_id: string;
  sponsoring_nonprofit_id: string;
  tenant_id: string;
  program_label: string;
  allowed_mcc_categories: string[];
  allowance_cents: number;
  remaining_cents: number;
  pass_status: BeneficiaryPassStatus;
  expires_at: string | null;
  zero_pii_attestation: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface StageBeneficiaryPassAllowanceInput {
  beneficiaryPrincipalId: string;
  sponsoringNonprofitId: string;
  programLabel: string;
  allowedMccCategories?: string[];
  allowanceCents: number;
  remainingCents?: number;
  passStatus?: 'staged' | 'active';
  expiresAt?: string | null;
}

export type PassMccDenialCode =
  | 'AUTHORIZED'
  | 'ZERO_PII_ATTESTATION_MISSING'
  | 'PASS_NOT_ACTIVE'
  | 'PASS_EXPIRED'
  | 'INVALID_AMOUNT'
  | 'MCC_CATEGORY_BLOCKED'
  | 'INSUFFICIENT_ALLOWANCE';

export interface PassMccCheckInput {
  mccCategory: string;
  requestedCents: number;
}

export interface PassMccAuthorizationResult {
  allowed: boolean;
  reason_code: PassMccDenialCode;
  reason: string;
  normalized_mcc_category: string;
  requested_cents: number;
  remaining_cents_before: number;
  remaining_cents_after: number;
  zero_pii_verified: true;
}

export type DbOutcome<T> = PromiseLike<{ data: T | null; error: { message: string } | null }>;

export interface ClearinghouseSelectChain<T> extends DbOutcome<T[]> {
  eq(column: string, value: string): ClearinghouseSelectChain<T>;
  in(column: string, values: readonly string[]): ClearinghouseSelectChain<T>;
  is(column: string, value: null): ClearinghouseSelectChain<T>;
  order(column: string, options: { ascending: boolean }): ClearinghouseSelectChain<T>;
  limit(count: number): DbOutcome<T[]>;
  maybeSingle(): DbOutcome<T>;
  single(): DbOutcome<T>;
}

export interface ClearinghouseMutationChain<T> {
  eq(column: string, value: string): ClearinghouseMutationChain<T>;
  is(column: string, value: null): ClearinghouseMutationChain<T>;
  select(columns: string): { single(): DbOutcome<T>; maybeSingle(): DbOutcome<T> };
}

export interface ClearinghouseTableApi<T> {
  select(columns: string): ClearinghouseSelectChain<T>;
  insert(values: Record<string, unknown>): { select(columns: string): { single(): DbOutcome<T> } };
  upsert(
    values: Record<string, unknown>,
    options?: { onConflict?: string },
  ): { select(columns: string): { single(): DbOutcome<T> } };
  update(patch: Record<string, unknown>): ClearinghouseMutationChain<T>;
}

export interface ClearinghouseDbClient {
  from<T = Record<string, unknown>>(table: string): ClearinghouseTableApi<T>;
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: { message: string } | null;
    }>;
  };
}

export const asClearinghouseError = (
  error: unknown,
  fallback = 'Clearinghouse request failed.',
): Error => {
  if (error instanceof Error) return error;
  const msg =
    error && typeof error === 'object' ? (error as { message?: unknown }).message : undefined;
  return new Error(typeof msg === 'string' && msg.trim().length > 0 ? msg : fallback);
};
