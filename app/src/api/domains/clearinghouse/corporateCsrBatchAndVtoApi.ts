/**
 * Corporate CSR payout batch staging/approval and employee VTO / Dollars-for-Doers logs.
 * Zero `any`, zero em dashes.
 */
import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import { asClearinghouseError, type ClearinghouseDbClient } from './types';
import type {
  ApproveCorporatePayoutBatchInput,
  CorporateEmployeeRosterRow,
  CorporateMatchRequestRow,
  CorporatePayoutBatchRow,
  CorporateVolunteerLogRow,
  LogEmployeeVolunteerHoursInput,
  StageCorporatePayoutBatchInput,
} from './corporateCsrLiveTypes';

const ROSTER_COLS =
  'id, corporate_principal_id, tenant_id, employee_email, display_name, department, annual_match_cap_cents, matched_ytd_cents, vto_allowance_hours, vto_used_hours, is_active, slack_user_id, created_at, updated_at, deleted_at';
const MATCH_COLS =
  'id, corporate_principal_id, employee_id, nonprofit_id, recipient_name, recipient_ein, ntee_code, source, every_org_charge_id, receipt_storage_path, employee_gift_cents, requested_match_cents, fee_coverage_cents, fiscal_year, status, ab488_verified, ofac_cleared, irs_pub1771_compliant, quid_pro_quo_zero, payout_batch_id, submitted_at, updated_at, deleted_at';
const BATCH_COLS =
  'id, corporate_principal_id, batch_label, fiscal_year, fiscal_quarter, total_match_cents, total_fee_coverage_cents, charity_count, request_count, status, controller_approved_by, controller_approved_at, ach_settled_at, created_at, updated_at, deleted_at';
const VOLUNTEER_COLS =
  'id, corporate_principal_id, employee_id, nonprofit_id, nonprofit_name, nonprofit_ein, shift_hold_id, hours_logged, vto_hours_claimed, dollars_for_doers_rate_cents, staged_grant_cents, waiver_signed, wallet_pass_synced, status, logged_at, updated_at, deleted_at';

const DEFAULT_D4D_RATE_CENTS = 2500;
const dbClient = (): ClearinghouseDbClient => api.supabase as unknown as ClearinghouseDbClient;
const fail = <T>(message: string): ApiResponse<T> => ({ data: null, error: new Error(message) });

export async function listCorporatePayoutBatches(
  corporatePrincipalId: string,
): Promise<ApiResponse<CorporatePayoutBatchRow[]>> {
  const id = corporatePrincipalId.trim();
  if (!id) return fail('corporatePrincipalId is required.');
  const res = await dbClient()
    .from<CorporatePayoutBatchRow>('corporate_payout_batches')
    .select(BATCH_COLS)
    .eq('corporate_principal_id', id)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(100);
  return res.error
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data ?? [], error: null };
}

export async function stageCorporatePayoutBatch(
  input: StageCorporatePayoutBatchInput,
): Promise<ApiResponse<CorporatePayoutBatchRow>> {
  const corpId = input.corporatePrincipalId.trim();
  const label = input.batchLabel.trim();
  if (!corpId || !label || input.matchRequestIds.length === 0) {
    return fail('corporatePrincipalId, batchLabel, and matchRequestIds are required.');
  }
  const db = dbClient();
  const reqRes = await db
    .from<CorporateMatchRequestRow>('corporate_match_requests')
    .select(MATCH_COLS)
    .eq('corporate_principal_id', corpId)
    .in('id', input.matchRequestIds)
    .is('deleted_at', null)
    .limit(500);
  if (reqRes.error) return { data: null, error: asClearinghouseError(reqRes.error) };
  const requests = reqRes.data ?? [];
  if (requests.length === 0) return fail('No matching CSR requests found for payout batch.');

  const blocked = requests.find((r) => !r.ab488_verified || !r.ofac_cleared);
  if (blocked) {
    return fail(
      `Cannot stage payout batch: ${blocked.recipient_name} failed AB 488 or OFAC check.`,
    );
  }
  const inserted = await db
    .from<CorporatePayoutBatchRow>('corporate_payout_batches')
    .insert({
      corporate_principal_id: corpId,
      batch_label: label,
      fiscal_year: input.fiscalYear,
      fiscal_quarter: input.fiscalQuarter,
      total_match_cents: requests.reduce((s, r) => s + r.requested_match_cents, 0),
      total_fee_coverage_cents: requests.reduce((s, r) => s + r.fee_coverage_cents, 0),
      charity_count: new Set(requests.map((r) => r.recipient_ein)).size,
      request_count: requests.length,
      status: 'awaiting_controller',
      controller_approved_by: null,
      controller_approved_at: null,
      ach_settled_at: null,
    })
    .select(BATCH_COLS)
    .single();
  return inserted.error || !inserted.data
    ? { data: null, error: asClearinghouseError(inserted.error) }
    : { data: inserted.data, error: null };
}

export async function approveCorporatePayoutBatch(
  input: ApproveCorporatePayoutBatchInput,
): Promise<ApiResponse<CorporatePayoutBatchRow>> {
  const batchId = input.batchId.trim();
  if (!batchId) return fail('batchId is required.');
  const db = dbClient();
  const auth = await db.auth.getUser();
  if (auth.error || !auth.data.user) {
    return fail('Controller sign-in is required to approve a treasury payout batch.');
  }
  const loaded = await db
    .from<CorporatePayoutBatchRow>('corporate_payout_batches')
    .select(BATCH_COLS)
    .eq('id', batchId)
    .is('deleted_at', null)
    .maybeSingle();
  if (loaded.error) return { data: null, error: asClearinghouseError(loaded.error) };
  if (!loaded.data) return fail('Corporate payout batch not found.');
  if (loaded.data.status !== 'awaiting_controller' && loaded.data.status !== 'staged') {
    return fail(`Batch cannot be approved from status '${loaded.data.status}'.`);
  }
  const updated = await db
    .from<CorporatePayoutBatchRow>('corporate_payout_batches')
    .update({
      status: 'approved',
      controller_approved_by: auth.data.user.id,
      controller_approved_at: new Date().toISOString(),
    })
    .eq('id', batchId)
    .select(BATCH_COLS)
    .maybeSingle();
  return updated.error || !updated.data
    ? { data: null, error: asClearinghouseError(updated.error) }
    : { data: updated.data, error: null };
}

export async function listCorporateVolunteerLogs(
  corporatePrincipalId: string,
): Promise<ApiResponse<CorporateVolunteerLogRow[]>> {
  const id = corporatePrincipalId.trim();
  if (!id) return fail('corporatePrincipalId is required.');
  const res = await dbClient()
    .from<CorporateVolunteerLogRow>('corporate_volunteer_logs')
    .select(VOLUNTEER_COLS)
    .eq('corporate_principal_id', id)
    .is('deleted_at', null)
    .order('logged_at', { ascending: false })
    .limit(500);
  return res.error
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data ?? [], error: null };
}

export async function logEmployeeVolunteerHours(
  input: LogEmployeeVolunteerHoursInput,
): Promise<ApiResponse<CorporateVolunteerLogRow>> {
  const corpId = input.corporatePrincipalId.trim();
  const empId = input.employeeId.trim();
  const nonprofitName = input.nonprofitName.trim();
  if (!corpId || !empId || !nonprofitName) {
    return fail('corporatePrincipalId, employeeId, and nonprofitName are required.');
  }
  if (!Number.isFinite(input.hoursLogged) || input.hoursLogged <= 0) {
    return fail('hoursLogged must be greater than zero.');
  }
  const vtoClaimed = input.vtoHoursClaimed ?? 0;
  if (!Number.isFinite(vtoClaimed) || vtoClaimed < 0 || vtoClaimed > input.hoursLogged) {
    return fail('vtoHoursClaimed must be between 0 and hoursLogged.');
  }

  const db = dbClient();
  const empRes = await db
    .from<CorporateEmployeeRosterRow>('corporate_employee_roster')
    .select(ROSTER_COLS)
    .eq('id', empId)
    .eq('corporate_principal_id', corpId)
    .is('deleted_at', null)
    .maybeSingle();
  if (empRes.error) return { data: null, error: asClearinghouseError(empRes.error) };
  if (!empRes.data || !empRes.data.is_active) return fail('Active employee record not found.');

  const vtoRemaining = Math.max(0, empRes.data.vto_allowance_hours - empRes.data.vto_used_hours);
  if (vtoClaimed > vtoRemaining) {
    return fail(
      `VTO claim (${vtoClaimed} hrs) exceeds remaining VTO balance (${vtoRemaining} hrs).`,
    );
  }

  const rateCents = input.dollarsForDoersRateCents ?? DEFAULT_D4D_RATE_CENTS;
  const stagedGrantCents = input.stageDollarsForDoers
    ? Math.round(input.hoursLogged * rateCents)
    : 0;
  const status =
    stagedGrantCents > 0 ? 'grant_staged' : input.qrVerified ? 'qr_verified' : 'logged';

  const inserted = await db
    .from<CorporateVolunteerLogRow>('corporate_volunteer_logs')
    .insert({
      corporate_principal_id: corpId,
      employee_id: empId,
      nonprofit_id: input.nonprofitId ?? null,
      nonprofit_name: nonprofitName,
      nonprofit_ein: input.nonprofitEin ?? null,
      shift_hold_id: input.shiftHoldId ?? null,
      hours_logged: input.hoursLogged,
      vto_hours_claimed: vtoClaimed,
      dollars_for_doers_rate_cents: rateCents,
      staged_grant_cents: stagedGrantCents,
      waiver_signed: Boolean(input.waiverSigned),
      wallet_pass_synced: Boolean(input.walletPassSynced),
      status,
    })
    .select(VOLUNTEER_COLS)
    .single();
  if (inserted.error || !inserted.data) {
    return { data: null, error: asClearinghouseError(inserted.error) };
  }
  if (vtoClaimed > 0) {
    await db
      .from<CorporateEmployeeRosterRow>('corporate_employee_roster')
      .update({ vto_used_hours: empRes.data.vto_used_hours + vtoClaimed })
      .eq('id', empId)
      .select(ROSTER_COLS)
      .maybeSingle();
  }
  return { data: inserted.data, error: null };
}
