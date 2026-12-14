/**
 * Foundation GMS Awards, Tranches, and Advised Funds queries & mutations.
 * Re-exported by `foundationGmsApi.ts`. Zero `any`, zero em dashes.
 */
import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import { asClearinghouseError, type ClearinghouseDbClient } from './types';
import type {
  CreateFoundationAdvisedFundInput,
  CreateFoundationGrantAwardInput,
  CreateFoundationGrantTrancheInput,
  FoundationAdvisedFund,
  FoundationGrantAward,
  FoundationGrantTranche,
  ReleaseFoundationGrantTrancheInput,
  UpdateFoundationGrantAwardInput,
} from './foundationGmsTypes';

const FUND_COLS =
  'id, foundation_principal_id, advisor_principal_id, designated_nonprofit_id, tenant_id, fund_name, fund_code, fund_type, balance_cents, available_to_grant_cents, spending_policy_rate, status, primary_advisor_user_id, metadata, source_system, source_record_id, created_at, updated_at, deleted_at';
const AWARD_COLS =
  'id, foundation_principal_id, nonprofit_id, rfp_id, submission_id, advised_fund_id, tenant_id, award_number, award_title, award_amount_cents, disbursed_cents, restriction_type, grant_start_date, grant_end_date, status, agreement_signed_at, approved_by, accepted_by, reporting_requirements, source_system, source_record_id, created_at, updated_at, deleted_at';
const TRANCHE_COLS =
  'id, award_id, foundation_principal_id, nonprofit_id, tenant_id, tranche_number, amount_cents, scheduled_date, disbursed_at, payment_method, payment_reference, status, release_conditions, conditions_met_at, approved_by, source_system, source_record_id, created_at, updated_at, deleted_at';

const db = (): ClearinghouseDbClient => api.supabase as unknown as ClearinghouseDbClient;
const fail = <T>(message: string): ApiResponse<T> => ({ data: null, error: new Error(message) });
const isNonNegInt = (v: number): boolean => Number.isInteger(v) && v >= 0;
const isPosInt = (v: number): boolean => Number.isInteger(v) && v > 0;

async function getCurrentUserId(): Promise<string | null> {
  const authRes = await db().auth.getUser();
  return authRes.data.user?.id ?? null;
}

function wrapList<T>(res: {
  data: T[] | null;
  error: { message: string } | null;
}): ApiResponse<T[]> {
  return res.error
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data ?? [], error: null };
}

function wrapSingle<T>(res: { data: T | null; error: { message: string } | null }): ApiResponse<T> {
  return res.error || !res.data
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data, error: null };
}

export async function listFoundationAdvisedFunds(
  foundationPrincipalId: string,
): Promise<ApiResponse<FoundationAdvisedFund[]>> {
  const id = foundationPrincipalId.trim();
  if (!id) return fail('foundationPrincipalId is required.');
  const res = await db()
    .from<FoundationAdvisedFund>('foundation_advised_funds')
    .select(FUND_COLS)
    .eq('foundation_principal_id', id)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(100);
  return wrapList(res);
}

export async function createFoundationAdvisedFund(
  input: CreateFoundationAdvisedFundInput,
): Promise<ApiResponse<FoundationAdvisedFund>> {
  const foundationId = input.foundationPrincipalId.trim();
  const fundName = input.fundName.trim();
  const balance = input.balanceCents ?? 0;
  const available = input.availableToGrantCents ?? 0;
  if (!foundationId || !fundName) return fail('foundationPrincipalId and fundName are required.');
  if (!isNonNegInt(balance) || !isNonNegInt(available)) {
    return fail('balanceCents and availableToGrantCents must be non-negative integers.');
  }
  if (
    input.spendingPolicyRate !== undefined &&
    input.spendingPolicyRate !== null &&
    (input.spendingPolicyRate < 0 || input.spendingPolicyRate > 1)
  ) {
    return fail('spendingPolicyRate must be between 0 and 1.');
  }
  const res = await db()
    .from<FoundationAdvisedFund>('foundation_advised_funds')
    .insert({
      foundation_principal_id: foundationId,
      fund_name: fundName,
      fund_code: input.fundCode?.trim() || null,
      fund_type: input.fundType ?? 'donor_advised',
      balance_cents: balance,
      available_to_grant_cents: available,
      spending_policy_rate: input.spendingPolicyRate ?? null,
      status: input.status ?? 'active',
      advisor_principal_id: input.advisorPrincipalId ?? null,
      designated_nonprofit_id: input.designatedNonprofitId ?? null,
      metadata: input.metadata ?? {},
    })
    .select(FUND_COLS)
    .single();
  return wrapSingle(res);
}

export async function listFoundationGrantAwards(
  foundationPrincipalId: string,
): Promise<ApiResponse<FoundationGrantAward[]>> {
  const id = foundationPrincipalId.trim();
  if (!id) return fail('foundationPrincipalId is required.');
  const res = await db()
    .from<FoundationGrantAward>('foundation_grant_awards')
    .select(AWARD_COLS)
    .eq('foundation_principal_id', id)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(200);
  return wrapList(res);
}

export async function createFoundationGrantAward(
  input: CreateFoundationGrantAwardInput,
): Promise<ApiResponse<FoundationGrantAward>> {
  const foundationId = input.foundationPrincipalId.trim();
  const nonprofitId = input.nonprofitId.trim();
  const title = input.awardTitle.trim();
  if (!foundationId || !nonprofitId || !title) {
    return fail('foundationPrincipalId, nonprofitId, and awardTitle are required.');
  }
  if (!isPosInt(input.awardAmountCents))
    return fail('awardAmountCents must be a positive integer.');
  const userId = await getCurrentUserId();
  const res = await db()
    .from<FoundationGrantAward>('foundation_grant_awards')
    .insert({
      foundation_principal_id: foundationId,
      nonprofit_id: nonprofitId,
      rfp_id: input.rfpId ?? null,
      submission_id: input.submissionId ?? null,
      advised_fund_id: input.advisedFundId ?? null,
      award_number: input.awardNumber?.trim() || null,
      award_title: title,
      award_amount_cents: input.awardAmountCents,
      restriction_type: input.restrictionType ?? 'general_operating',
      grant_start_date: input.grantStartDate ?? null,
      grant_end_date: input.grantEndDate ?? null,
      status: input.status ?? 'staged',
      approved_by: userId,
      reporting_requirements: input.reportingRequirements ?? [],
    })
    .select(AWARD_COLS)
    .single();
  return wrapSingle(res);
}

export async function updateFoundationGrantAward(
  awardId: string,
  patch: UpdateFoundationGrantAwardInput,
): Promise<ApiResponse<FoundationGrantAward>> {
  const id = awardId.trim();
  if (!id) return fail('awardId is required.');
  if (patch.disbursedCents !== undefined && !isNonNegInt(patch.disbursedCents)) {
    return fail('disbursedCents must be a non-negative integer.');
  }
  const dbPatch: Record<string, unknown> = {};
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.disbursedCents !== undefined) dbPatch.disbursed_cents = patch.disbursedCents;
  if (patch.agreementSignedAt !== undefined) dbPatch.agreement_signed_at = patch.agreementSignedAt;
  if (patch.reportingRequirements !== undefined) {
    dbPatch.reporting_requirements = patch.reportingRequirements;
  }
  const res = await db()
    .from<FoundationGrantAward>('foundation_grant_awards')
    .update(dbPatch)
    .eq('id', id)
    .is('deleted_at', null)
    .select(AWARD_COLS)
    .single();
  return wrapSingle(res);
}

export async function listFoundationGrantTranches(
  foundationPrincipalId: string,
  awardId?: string,
): Promise<ApiResponse<FoundationGrantTranche[]>> {
  const id = foundationPrincipalId.trim();
  if (!id) return fail('foundationPrincipalId is required.');
  let q = db()
    .from<FoundationGrantTranche>('foundation_grant_tranches')
    .select(TRANCHE_COLS)
    .eq('foundation_principal_id', id)
    .is('deleted_at', null);
  if (awardId?.trim()) q = q.eq('award_id', awardId.trim());
  return wrapList(await q.order('scheduled_date', { ascending: true }).limit(200));
}

export async function createFoundationGrantTranche(
  input: CreateFoundationGrantTrancheInput,
): Promise<ApiResponse<FoundationGrantTranche>> {
  const awardId = input.awardId.trim();
  const foundationId = input.foundationPrincipalId.trim();
  const nonprofitId = input.nonprofitId.trim();
  if (!awardId || !foundationId || !nonprofitId) {
    return fail('awardId, foundationPrincipalId, and nonprofitId are required.');
  }
  if (!isPosInt(input.trancheNumber)) return fail('trancheNumber must be a positive integer.');
  if (!isPosInt(input.amountCents)) return fail('amountCents must be a positive integer.');
  if (!input.scheduledDate.trim()) return fail('scheduledDate is required.');
  const res = await db()
    .from<FoundationGrantTranche>('foundation_grant_tranches')
    .insert({
      award_id: awardId,
      foundation_principal_id: foundationId,
      nonprofit_id: nonprofitId,
      tranche_number: input.trancheNumber,
      amount_cents: input.amountCents,
      scheduled_date: input.scheduledDate.trim(),
      payment_method: input.paymentMethod ?? 'ach',
      status: input.status ?? 'scheduled',
      release_conditions: input.releaseConditions ?? [],
    })
    .select(TRANCHE_COLS)
    .single();
  return wrapSingle(res);
}

export async function releaseFoundationGrantTranche(
  input: ReleaseFoundationGrantTrancheInput,
): Promise<ApiResponse<FoundationGrantTranche>> {
  const id = input.trancheId.trim();
  if (!id) return fail('trancheId is required.');
  const approverId = await getCurrentUserId();
  if (!approverId) {
    return fail('Human Program Officer authentication is required to release tranches.');
  }
  const dbPatch: Record<string, unknown> = {
    status: input.status,
    approved_by: approverId,
  };
  if (input.paymentReference !== undefined) dbPatch.payment_reference = input.paymentReference;
  if (input.disbursedAt !== undefined) dbPatch.disbursed_at = input.disbursedAt;
  if (input.conditionsMetAt !== undefined) dbPatch.conditions_met_at = input.conditionsMetAt;
  const res = await db()
    .from<FoundationGrantTranche>('foundation_grant_tranches')
    .update(dbPatch)
    .eq('id', id)
    .is('deleted_at', null)
    .select(TRANCHE_COLS)
    .single();
  return wrapSingle(res);
}
