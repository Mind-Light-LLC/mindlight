import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import {
  asClearinghouseError,
  type BeneficiaryPassAllowance,
  type ClearinghouseDbClient,
  type PassMccAuthorizationResult,
  type PassMccCheckInput,
  type PassMccDenialCode,
  type StageBeneficiaryPassAllowanceInput,
} from './types';

const PASS_ALLOWANCE_COLUMNS =
  'id, beneficiary_principal_id, sponsoring_nonprofit_id, tenant_id, program_label, allowed_mcc_categories, allowance_cents, remaining_cents, pass_status, expires_at, zero_pii_attestation, created_at, updated_at, deleted_at';

const ISO_MCC_CODE_TO_CATEGORY: Readonly<Record<string, string>> = {
  '5411': 'grocery',
  '5422': 'grocery',
  '5499': 'grocery',
  '4111': 'transit',
  '4112': 'transit',
  '4131': 'transit',
  '4900': 'utility',
  '8351': 'childcare',
  '5912': 'healthcare',
  '8011': 'healthcare',
  '6513': 'housing',
};

const DISALLOWED_PII_KEYS: ReadonlySet<string> = new Set([
  'ssn',
  'socialSecurityNumber',
  'social_security_number',
  'dob',
  'dateOfBirth',
  'date_of_birth',
  'residentialAddress',
  'residential_address',
  'streetAddress',
  'street_address',
  'hmisNotes',
  'hmis_notes',
]);

const SSN_PATTERN = /\b\d{3}-\d{2}-\d{4}\b/;
const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;

const dbClient = (): ClearinghouseDbClient => api.supabase as unknown as ClearinghouseDbClient;
const fail = <T>(message: string): ApiResponse<T> => ({ data: null, error: new Error(message) });

export function normalizePassMccCategory(rawCategory: string): string {
  const cleaned = rawCategory.trim().toLowerCase();
  return ISO_MCC_CODE_TO_CATEGORY[cleaned] ?? cleaned;
}

/** Rejects PII keys or SSN/email patterns inside program labels before persistence. */
export function assertZeroPiiPassInput(payload: Record<string, unknown>): Error | null {
  for (const key of Object.keys(payload)) {
    if (DISALLOWED_PII_KEYS.has(key)) {
      return new Error(
        `Zero-PII violation: field '${key}' is forbidden in beneficiary pass allowances.`,
      );
    }
  }
  const label = typeof payload.programLabel === 'string' ? payload.programLabel : '';
  if (SSN_PATTERN.test(label) || EMAIL_PATTERN.test(label)) {
    return new Error(
      'Zero-PII violation: programLabel must describe the program, never personal identifiers.',
    );
  }
  return null;
}

/** Pure deterministic sandbox MCC category and balance evaluator for Mind Light Pass. */
export function evaluatePassMccAuthorization(
  allowance: Pick<
    BeneficiaryPassAllowance,
    | 'pass_status'
    | 'allowed_mcc_categories'
    | 'remaining_cents'
    | 'expires_at'
    | 'zero_pii_attestation'
  >,
  check: PassMccCheckInput,
  nowIso: string = new Date().toISOString(),
): PassMccAuthorizationResult {
  const normalizedCategory = normalizePassMccCategory(check.mccCategory);
  const requestedCents = Math.trunc(check.requestedCents);
  const before = allowance.remaining_cents;

  const deny = (reasonCode: PassMccDenialCode, reason: string): PassMccAuthorizationResult => ({
    allowed: false,
    reason_code: reasonCode,
    reason,
    normalized_mcc_category: normalizedCategory,
    requested_cents: requestedCents,
    remaining_cents_before: before,
    remaining_cents_after: before,
    zero_pii_verified: true,
  });

  if (!allowance.zero_pii_attestation) {
    return deny('ZERO_PII_ATTESTATION_MISSING', 'Pass allowance lacks zero-PII attestation.');
  }
  if (allowance.pass_status !== 'active') {
    return deny(
      'PASS_NOT_ACTIVE',
      `Pass allowance is '${allowance.pass_status}' and cannot authorize spend until active.`,
    );
  }
  if (allowance.expires_at && Date.parse(allowance.expires_at) <= Date.parse(nowIso)) {
    return deny('PASS_EXPIRED', 'Pass allowance has expired.');
  }
  if (!Number.isInteger(check.requestedCents) || check.requestedCents <= 0) {
    return deny('INVALID_AMOUNT', 'requestedCents must be a positive integer.');
  }

  const allowedSet = new Set(
    allowance.allowed_mcc_categories.map((cat) => normalizePassMccCategory(cat)),
  );
  if (!normalizedCategory || !allowedSet.has(normalizedCategory)) {
    return deny(
      'MCC_CATEGORY_BLOCKED',
      `Merchant category '${normalizedCategory || 'unknown'}' is outside allowed program categories.`,
    );
  }
  if (requestedCents > before) {
    return deny('INSUFFICIENT_ALLOWANCE', 'Requested spend exceeds remaining pass allowance.');
  }

  return {
    allowed: true,
    reason_code: 'AUTHORIZED',
    reason: `Authorized ${requestedCents} cents for '${normalizedCategory}'.`,
    normalized_mcc_category: normalizedCategory,
    requested_cents: requestedCents,
    remaining_cents_before: before,
    remaining_cents_after: before - requestedCents,
    zero_pii_verified: true,
  };
}

export async function stageBeneficiaryPassAllowance(
  input: StageBeneficiaryPassAllowanceInput,
): Promise<ApiResponse<BeneficiaryPassAllowance>> {
  const piiError = assertZeroPiiPassInput(input as unknown as Record<string, unknown>);
  if (piiError) return { data: null, error: piiError };

  const beneficiaryPrincipalId = input.beneficiaryPrincipalId.trim();
  const sponsoringNonprofitId = input.sponsoringNonprofitId.trim();
  const programLabel = input.programLabel.trim();

  if (!beneficiaryPrincipalId || !sponsoringNonprofitId) {
    return fail('beneficiaryPrincipalId and sponsoringNonprofitId are required.');
  }
  if (!programLabel) return fail('programLabel is required.');
  if (!Number.isInteger(input.allowanceCents) || input.allowanceCents < 0) {
    return fail('allowanceCents must be a non-negative integer.');
  }

  const remainingCents = input.remainingCents ?? input.allowanceCents;
  if (
    !Number.isInteger(remainingCents) ||
    remainingCents < 0 ||
    remainingCents > input.allowanceCents
  ) {
    return fail('remainingCents must be between 0 and allowanceCents.');
  }

  const rawCategories = input.allowedMccCategories ?? ['grocery', 'transit', 'utility'];
  const allowedCategories = [
    ...new Set(rawCategories.map((c) => normalizePassMccCategory(c)).filter(Boolean)),
  ];
  if (allowedCategories.length === 0) return fail('At least one allowed MCC category is required.');

  const result = await dbClient()
    .from<BeneficiaryPassAllowance>('beneficiary_pass_allowances')
    .insert({
      beneficiary_principal_id: beneficiaryPrincipalId,
      sponsoring_nonprofit_id: sponsoringNonprofitId,
      program_label: programLabel,
      allowed_mcc_categories: allowedCategories,
      allowance_cents: input.allowanceCents,
      remaining_cents: remainingCents,
      pass_status: input.passStatus ?? 'staged',
      expires_at: input.expiresAt ?? null,
      zero_pii_attestation: true,
    })
    .select(PASS_ALLOWANCE_COLUMNS)
    .single();
  if (result.error || !result.data)
    return { data: null, error: asClearinghouseError(result.error) };
  return { data: result.data, error: null };
}

export async function activateBeneficiaryPassAllowance(
  allowanceId: string,
): Promise<ApiResponse<BeneficiaryPassAllowance>> {
  const trimmed = allowanceId.trim();
  if (!trimmed) return fail('allowanceId is required.');
  const result = await dbClient()
    .from<BeneficiaryPassAllowance>('beneficiary_pass_allowances')
    .update({ pass_status: 'active' })
    .eq('id', trimmed)
    .is('deleted_at', null)
    .select(PASS_ALLOWANCE_COLUMNS)
    .single();
  if (result.error || !result.data)
    return { data: null, error: asClearinghouseError(result.error) };
  return { data: result.data, error: null };
}

export async function listBeneficiaryPassAllowances(scope: {
  beneficiaryPrincipalId?: string;
  sponsoringNonprofitId?: string;
}): Promise<ApiResponse<BeneficiaryPassAllowance[]>> {
  const beneficiaryId = scope.beneficiaryPrincipalId?.trim() ?? '';
  const nonprofitId = scope.sponsoringNonprofitId?.trim() ?? '';
  if (!beneficiaryId && !nonprofitId) {
    return fail('Either beneficiaryPrincipalId or sponsoringNonprofitId is required.');
  }
  let query = dbClient()
    .from<BeneficiaryPassAllowance>('beneficiary_pass_allowances')
    .select(PASS_ALLOWANCE_COLUMNS)
    .is('deleted_at', null);
  if (beneficiaryId) query = query.eq('beneficiary_principal_id', beneficiaryId);
  if (nonprofitId) query = query.eq('sponsoring_nonprofit_id', nonprofitId);
  const result = await query.order('created_at', { ascending: false }).limit(100);
  if (result.error) return { data: null, error: asClearinghouseError(result.error) };
  return { data: result.data ?? [], error: null };
}

export async function checkBeneficiaryPassMcc(
  allowanceId: string,
  check: PassMccCheckInput,
): Promise<ApiResponse<PassMccAuthorizationResult>> {
  const trimmed = allowanceId.trim();
  if (!trimmed) return fail('allowanceId is required.');
  const loaded = await dbClient()
    .from<BeneficiaryPassAllowance>('beneficiary_pass_allowances')
    .select(PASS_ALLOWANCE_COLUMNS)
    .eq('id', trimmed)
    .is('deleted_at', null)
    .maybeSingle();
  if (loaded.error) return { data: null, error: asClearinghouseError(loaded.error) };
  if (!loaded.data) return fail('Beneficiary pass allowance not found.');
  return { data: evaluatePassMccAuthorization(loaded.data, check), error: null };
}

export const passAllowanceApi = {
  normalizePassMccCategory,
  assertZeroPiiPassInput,
  evaluatePassMccAuthorization,
  stageBeneficiaryPassAllowance,
  activateBeneficiaryPassAllowance,
  listBeneficiaryPassAllowances,
  checkBeneficiaryPassMcc,
};
