/**
 * Corporate CSR Live Employee Engine API (Wave 3 Cell B3.4).
 * Implements typed queries and mutations for corporate_employee_roster,
 * corporate_match_requests, corporate_payout_batches, and corporate_volunteer_logs,
 * plus controller GL close & IRS Pub 1771 substantiation export builder.
 * Zero `any`, zero em dashes.
 */
import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import { getCorporateCsrPolicy } from './csrClearinghouseApi';
import { buildControllerGlCloseExport } from './corporateCsrGlClose';
import {
  approveCorporatePayoutBatch,
  listCorporatePayoutBatches,
  listCorporateVolunteerLogs,
  logEmployeeVolunteerHours,
  stageCorporatePayoutBatch,
} from './corporateCsrBatchAndVtoApi';
import { asClearinghouseError, type ClearinghouseDbClient } from './types';
import type {
  CorporateEmployeeRosterRow,
  CorporateMatchRequestRow,
  CorporateMatchRequestSource,
  CorporateMatchRequestStatus,
  SubmitEveryOrgAutoMatchInput,
  SubmitExternalReceiptMatchInput,
  UpsertCorporateEmployeeInput,
} from './corporateCsrLiveTypes';

export * from './corporateCsrLiveTypes';
export { buildControllerGlCloseExport } from './corporateCsrGlClose';
export {
  approveCorporatePayoutBatch,
  listCorporatePayoutBatches,
  listCorporateVolunteerLogs,
  logEmployeeVolunteerHours,
  stageCorporatePayoutBatch,
} from './corporateCsrBatchAndVtoApi';

const ROSTER_COLS =
  'id, corporate_principal_id, tenant_id, employee_email, display_name, department, annual_match_cap_cents, matched_ytd_cents, vto_allowance_hours, vto_used_hours, is_active, slack_user_id, created_at, updated_at, deleted_at';
const MATCH_COLS =
  'id, corporate_principal_id, employee_id, nonprofit_id, recipient_name, recipient_ein, ntee_code, source, every_org_charge_id, receipt_storage_path, employee_gift_cents, requested_match_cents, fee_coverage_cents, fiscal_year, status, ab488_verified, ofac_cleared, irs_pub1771_compliant, quid_pro_quo_zero, payout_batch_id, submitted_at, updated_at, deleted_at';

const EIN_PATTERN = /^\d{2}-\d{7}$/;
const DEFAULT_FEE_RATE = 0.02;

const dbClient = (): ClearinghouseDbClient => api.supabase as unknown as ClearinghouseDbClient;
const fail = <T>(message: string): ApiResponse<T> => ({ data: null, error: new Error(message) });
const usdStr = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

interface InsertMatchParams {
  corporatePrincipalId: string;
  employeeId: string;
  nonprofitId: string | null;
  recipientName: string;
  recipientEin: string;
  nteeCode: string | null;
  source: CorporateMatchRequestSource;
  everyOrgChargeId: string | null;
  receiptStoragePath: string | null;
  employeeGiftCents: number;
  fiscalYear: number;
  ab488Verified: boolean;
  ofacCleared: boolean;
  quidProQuoZero: boolean;
  clampToEmployeeCap?: boolean;
}

async function createMatchRequestWithCapEnforcement(
  p: InsertMatchParams,
): Promise<ApiResponse<CorporateMatchRequestRow>> {
  if (!EIN_PATTERN.test(p.recipientEin)) return fail('recipientEin must follow XX-XXXXXXX format.');
  if (!Number.isInteger(p.employeeGiftCents) || p.employeeGiftCents <= 0) {
    return fail('employeeGiftCents must be a positive integer in cents.');
  }

  const db = dbClient();
  const empRes = await db
    .from<CorporateEmployeeRosterRow>('corporate_employee_roster')
    .select(ROSTER_COLS)
    .eq('id', p.employeeId)
    .eq('corporate_principal_id', p.corporatePrincipalId)
    .is('deleted_at', null)
    .maybeSingle();
  if (empRes.error) return { data: null, error: asClearinghouseError(empRes.error) };
  if (!empRes.data || !empRes.data.is_active) return fail('Active corporate employee not found.');

  const policyRes = await getCorporateCsrPolicy(p.corporatePrincipalId);
  if (policyRes.error) return { data: null, error: policyRes.error };
  const policy = policyRes.data;

  const effectiveCap =
    empRes.data.annual_match_cap_cents > 0
      ? empRes.data.annual_match_cap_cents
      : (policy?.per_employee_cap_cents ?? 200000);
  const remainingCap = Math.max(0, effectiveCap - empRes.data.matched_ytd_cents);
  if (remainingCap <= 0) return fail('Employee has reached their annual matching cap.');

  const rawMatch = Math.round(p.employeeGiftCents * (policy?.match_ratio ?? 1.0));
  if (rawMatch > remainingCap && !p.clampToEmployeeCap) {
    return fail(
      `Requested match (${usdStr(rawMatch)}) exceeds employee remaining annual cap (${usdStr(remainingCap)}).`,
    );
  }
  const matchCents = Math.min(rawMatch, remainingCap);
  if (
    policy &&
    policy.annual_pool_cents > 0 &&
    policy.deployed_cents + matchCents > policy.annual_pool_cents
  ) {
    return fail('Requested match exceeds remaining annual corporate CSR pool.');
  }

  const feeCoverageCents = (policy ? policy.cover_processing_fees : true)
    ? Math.round(matchCents * DEFAULT_FEE_RATE)
    : 0;
  const requireAb488 = policy ? policy.require_ca_ab488_verified : true;
  const pub1771 = p.quidProQuoZero && EIN_PATTERN.test(p.recipientEin);
  const status: CorporateMatchRequestStatus =
    requireAb488 && !p.ab488Verified
      ? 'held_delinquent'
      : pub1771 && p.ofacCleared
        ? 'staged'
        : 'pending_vetting';

  const inserted = await db
    .from<CorporateMatchRequestRow>('corporate_match_requests')
    .insert({
      corporate_principal_id: p.corporatePrincipalId,
      employee_id: p.employeeId,
      nonprofit_id: p.nonprofitId,
      recipient_name: p.recipientName,
      recipient_ein: p.recipientEin,
      ntee_code: p.nteeCode,
      source: p.source,
      every_org_charge_id: p.everyOrgChargeId,
      receipt_storage_path: p.receiptStoragePath,
      employee_gift_cents: p.employeeGiftCents,
      requested_match_cents: matchCents,
      fee_coverage_cents: feeCoverageCents,
      fiscal_year: p.fiscalYear,
      status,
      ab488_verified: p.ab488Verified,
      ofac_cleared: p.ofacCleared,
      irs_pub1771_compliant: pub1771,
      quid_pro_quo_zero: p.quidProQuoZero,
      payout_batch_id: null,
    })
    .select(MATCH_COLS)
    .single();
  if (inserted.error || !inserted.data) {
    return { data: null, error: asClearinghouseError(inserted.error) };
  }

  await db
    .from<CorporateEmployeeRosterRow>('corporate_employee_roster')
    .update({ matched_ytd_cents: empRes.data.matched_ytd_cents + matchCents })
    .eq('id', p.employeeId)
    .select(ROSTER_COLS)
    .maybeSingle();

  return { data: inserted.data, error: null };
}

export async function listCorporateEmployeeRoster(
  corporatePrincipalId: string,
): Promise<ApiResponse<CorporateEmployeeRosterRow[]>> {
  const id = corporatePrincipalId.trim();
  if (!id) return fail('corporatePrincipalId is required.');
  const res = await dbClient()
    .from<CorporateEmployeeRosterRow>('corporate_employee_roster')
    .select(ROSTER_COLS)
    .eq('corporate_principal_id', id)
    .is('deleted_at', null)
    .order('display_name', { ascending: true })
    .limit(500);
  return res.error
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data ?? [], error: null };
}

export async function upsertCorporateEmployee(
  input: UpsertCorporateEmployeeInput,
): Promise<ApiResponse<CorporateEmployeeRosterRow>> {
  const corpId = input.corporatePrincipalId.trim();
  const email = input.employeeEmail.trim().toLowerCase();
  const name = input.displayName.trim();
  const dept = input.department.trim();
  if (!corpId || !email || !name || !dept) {
    return fail('corporatePrincipalId, employeeEmail, displayName, and department are required.');
  }
  const vtoAllow = input.vtoAllowanceHours ?? 16;
  const vtoUsed = input.vtoUsedHours ?? 0;
  if (vtoAllow < 0 || vtoUsed < 0 || vtoUsed > vtoAllow) {
    return fail('vtoUsedHours must be between 0 and vtoAllowanceHours.');
  }
  const res = await dbClient()
    .from<CorporateEmployeeRosterRow>('corporate_employee_roster')
    .upsert(
      {
        corporate_principal_id: corpId,
        employee_email: email,
        display_name: name,
        department: dept,
        annual_match_cap_cents: input.annualMatchCapCents ?? 200000,
        matched_ytd_cents: input.matchedYtdCents ?? 0,
        vto_allowance_hours: vtoAllow,
        vto_used_hours: vtoUsed,
        is_active: input.isActive ?? true,
        slack_user_id: input.slackUserId ?? null,
        deleted_at: null,
      },
      { onConflict: 'corporate_principal_id,employee_email' },
    )
    .select(ROSTER_COLS)
    .single();
  return res.error || !res.data
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data, error: null };
}

export async function listCorporateMatchRequests(
  corporatePrincipalId: string,
  fiscalYear?: number,
): Promise<ApiResponse<CorporateMatchRequestRow[]>> {
  const id = corporatePrincipalId.trim();
  if (!id) return fail('corporatePrincipalId is required.');
  let query = dbClient()
    .from<CorporateMatchRequestRow>('corporate_match_requests')
    .select(MATCH_COLS)
    .eq('corporate_principal_id', id)
    .is('deleted_at', null);
  if (fiscalYear !== undefined) query = query.eq('fiscal_year', String(fiscalYear));
  const res = await query.order('submitted_at', { ascending: false }).limit(500);
  return res.error
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data ?? [], error: null };
}

export async function submitEveryOrgAutoMatch(
  input: SubmitEveryOrgAutoMatchInput,
): Promise<ApiResponse<CorporateMatchRequestRow>> {
  if (!input.everyOrgChargeId.trim() || !input.recipientName.trim()) {
    return fail('everyOrgChargeId and recipientName are required.');
  }
  return createMatchRequestWithCapEnforcement({
    corporatePrincipalId: input.corporatePrincipalId.trim(),
    employeeId: input.employeeId.trim(),
    nonprofitId: input.nonprofitId ?? null,
    recipientName: input.recipientName.trim(),
    recipientEin: input.recipientEin.trim(),
    nteeCode: input.nteeCode ?? null,
    source: 'every_org_auto',
    everyOrgChargeId: input.everyOrgChargeId.trim(),
    receiptStoragePath: null,
    employeeGiftCents: input.employeeGiftCents,
    fiscalYear: input.fiscalYear ?? new Date().getUTCFullYear(),
    ab488Verified: Boolean(input.ab488Verified),
    ofacCleared: input.ofacCleared ?? true,
    quidProQuoZero: true,
    clampToEmployeeCap: input.clampToEmployeeCap,
  });
}

export async function submitExternalReceiptMatch(
  input: SubmitExternalReceiptMatchInput,
): Promise<ApiResponse<CorporateMatchRequestRow>> {
  if (!input.receiptStoragePath.trim() || !input.recipientName.trim()) {
    return fail('receiptStoragePath and recipientName are required.');
  }
  return createMatchRequestWithCapEnforcement({
    corporatePrincipalId: input.corporatePrincipalId.trim(),
    employeeId: input.employeeId.trim(),
    nonprofitId: input.nonprofitId ?? null,
    recipientName: input.recipientName.trim(),
    recipientEin: input.recipientEin.trim(),
    nteeCode: input.nteeCode ?? null,
    source: input.source ?? 'external_receipt',
    everyOrgChargeId: null,
    receiptStoragePath: input.receiptStoragePath.trim(),
    employeeGiftCents: input.employeeGiftCents,
    fiscalYear: input.fiscalYear ?? new Date().getUTCFullYear(),
    ab488Verified: Boolean(input.ab488Verified),
    ofacCleared: input.ofacCleared ?? true,
    quidProQuoZero: input.quidProQuoZero,
    clampToEmployeeCap: input.clampToEmployeeCap,
  });
}

export const corporateCsrLiveApi = {
  listCorporateEmployeeRoster,
  upsertCorporateEmployee,
  listCorporateMatchRequests,
  submitEveryOrgAutoMatch,
  submitExternalReceiptMatch,
  listCorporatePayoutBatches,
  stageCorporatePayoutBatch,
  approveCorporatePayoutBatch,
  listCorporateVolunteerLogs,
  logEmployeeVolunteerHours,
  buildControllerGlCloseExport,
};
