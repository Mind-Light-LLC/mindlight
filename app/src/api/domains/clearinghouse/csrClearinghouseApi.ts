import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import {
  asClearinghouseError,
  type ApproveTeamVolunteerShiftHoldInput,
  type ClearinghouseDbClient,
  type CorporateCsrPolicy,
  type ShiftHoldReceiptPayload,
  type ShiftHoldSourceChannel,
  type StageTeamVolunteerShiftHoldInput,
  type TeamVolunteerShiftHold,
  type UpsertCorporateCsrPolicyInput,
} from './types';

const CSR_POLICY_COLUMNS =
  'id, principal_id, tenant_id, annual_pool_cents, deployed_cents, match_ratio, per_employee_cap_cents, team_grant_auto_limit_cents, cover_processing_fees, require_ca_ab488_verified, slack_team_id, mcp_enabled, created_at, updated_at, deleted_at';
const SHIFT_HOLD_COLUMNS =
  'id, corporate_principal_id, nonprofit_id, tenant_id, opportunity_id, shift_title, shift_starts_at, spots_held, staged_grant_cents, source_channel, ab488_verified, status, governed_action_id, requested_by, approved_by, hold_expires_at, receipt_digest, created_at, updated_at, deleted_at';

const VALID_CHANNELS: ReadonlySet<ShiftHoldSourceChannel> = new Set([
  'web',
  'slack',
  'teams',
  'mcp',
  'phil',
]);

const dbClient = (): ClearinghouseDbClient => api.supabase as unknown as ClearinghouseDbClient;
const fail = <T>(message: string): ApiResponse<T> => ({ data: null, error: new Error(message) });

const toNonNegativeInt = (value: number | undefined, fallback: number, label: string): number => {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer in cents.`);
  }
  return value;
};

/** Deterministic SHA-256 lowercase hex receipt digest over canonical approval fields. */
export async function computeShiftHoldReceiptDigest(
  payload: ShiftHoldReceiptPayload,
): Promise<string> {
  const canonical = JSON.stringify({
    ab488_verified: Boolean(payload.ab488Verified),
    approved_by: payload.approvedBy.trim(),
    corporate_principal_id: payload.corporatePrincipalId.trim(),
    hold_id: payload.holdId.trim(),
    nonprofit_id: payload.nonprofitId.trim(),
    shift_starts_at: new Date(payload.shiftStartsAt).toISOString(),
    spots_held: Math.trunc(payload.spotsHeld),
    staged_grant_cents: Math.trunc(payload.stagedGrantCents),
  });
  const digestBuffer = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(canonical),
  );
  return Array.from(new Uint8Array(digestBuffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function getCorporateCsrPolicy(
  principalId: string,
): Promise<ApiResponse<CorporateCsrPolicy | null>> {
  const trimmed = principalId.trim();
  if (!trimmed) return fail('principalId is required.');
  const result = await dbClient()
    .from<CorporateCsrPolicy>('corporate_csr_policies')
    .select(CSR_POLICY_COLUMNS)
    .eq('principal_id', trimmed)
    .is('deleted_at', null)
    .maybeSingle();
  if (result.error) return { data: null, error: asClearinghouseError(result.error) };
  return { data: result.data ?? null, error: null };
}

export async function upsertCorporateCsrPolicy(
  input: UpsertCorporateCsrPolicyInput,
): Promise<ApiResponse<CorporateCsrPolicy>> {
  const principalId = input.principalId.trim();
  if (!principalId) return fail('principalId is required.');
  try {
    const matchRatio = input.matchRatio ?? 1.0;
    if (!Number.isFinite(matchRatio) || matchRatio < 0) {
      return fail('matchRatio must be a non-negative number.');
    }
    const row: Record<string, unknown> = {
      principal_id: principalId,
      annual_pool_cents: toNonNegativeInt(input.annualPoolCents, 0, 'annualPoolCents'),
      deployed_cents: toNonNegativeInt(input.deployedCents, 0, 'deployedCents'),
      match_ratio: matchRatio,
      per_employee_cap_cents: toNonNegativeInt(
        input.perEmployeeCapCents,
        200000,
        'perEmployeeCapCents',
      ),
      team_grant_auto_limit_cents: toNonNegativeInt(
        input.teamGrantAutoLimitCents,
        250000,
        'teamGrantAutoLimitCents',
      ),
      cover_processing_fees: input.coverProcessingFees ?? true,
      require_ca_ab488_verified: input.requireCaAb488Verified ?? true,
      slack_team_id: input.slackTeamId ?? null,
      mcp_enabled: input.mcpEnabled ?? false,
      deleted_at: null,
    };
    const result = await dbClient()
      .from<CorporateCsrPolicy>('corporate_csr_policies')
      .upsert(row, { onConflict: 'principal_id' })
      .select(CSR_POLICY_COLUMNS)
      .single();
    if (result.error || !result.data)
      return { data: null, error: asClearinghouseError(result.error) };
    return { data: result.data, error: null };
  } catch (err) {
    return { data: null, error: asClearinghouseError(err) };
  }
}

export async function listTeamVolunteerShiftHolds(scope: {
  corporatePrincipalId?: string;
  nonprofitId?: string;
}): Promise<ApiResponse<TeamVolunteerShiftHold[]>> {
  const corporateId = scope.corporatePrincipalId?.trim() ?? '';
  const nonprofitId = scope.nonprofitId?.trim() ?? '';
  if (!corporateId && !nonprofitId) {
    return fail('Either corporatePrincipalId or nonprofitId is required.');
  }
  let query = dbClient()
    .from<TeamVolunteerShiftHold>('team_volunteer_shift_holds')
    .select(SHIFT_HOLD_COLUMNS)
    .is('deleted_at', null);
  if (corporateId) query = query.eq('corporate_principal_id', corporateId);
  if (nonprofitId) query = query.eq('nonprofit_id', nonprofitId);
  const result = await query.order('shift_starts_at', { ascending: true }).limit(200);
  if (result.error) return { data: null, error: asClearinghouseError(result.error) };
  return { data: result.data ?? [], error: null };
}

export async function stageTeamVolunteerShiftHold(
  input: StageTeamVolunteerShiftHoldInput,
): Promise<ApiResponse<TeamVolunteerShiftHold>> {
  const corporatePrincipalId = input.corporatePrincipalId.trim();
  const nonprofitId = input.nonprofitId.trim();
  const shiftTitle = input.shiftTitle.trim();
  const shiftStartsAt = input.shiftStartsAt.trim();
  const channel: ShiftHoldSourceChannel = input.sourceChannel ?? 'web';

  if (!corporatePrincipalId || !nonprofitId)
    return fail('corporatePrincipalId and nonprofitId are required.');
  if (!shiftTitle) return fail('shiftTitle is required.');
  if (!shiftStartsAt || Number.isNaN(Date.parse(shiftStartsAt))) {
    return fail('shiftStartsAt must be a valid ISO timestamp.');
  }
  if (!Number.isInteger(input.spotsHeld) || input.spotsHeld <= 0) {
    return fail('spotsHeld must be a positive integer.');
  }
  if (!VALID_CHANNELS.has(channel)) return fail(`Unsupported sourceChannel '${String(channel)}'.`);

  let stagedGrantCents = 0;
  try {
    stagedGrantCents = toNonNegativeInt(input.stagedGrantCents, 0, 'stagedGrantCents');
  } catch (err) {
    return { data: null, error: asClearinghouseError(err) };
  }

  const db = dbClient();
  const authResult = await db.auth.getUser();
  const currentUser = authResult.data.user;
  if (authResult.error || !currentUser)
    return fail('Sign in required to stage a volunteer shift hold.');

  const policyResp = await getCorporateCsrPolicy(corporatePrincipalId);
  if (policyResp.error) return { data: null, error: policyResp.error };
  const policy = policyResp.data;
  if (
    policy &&
    policy.annual_pool_cents > 0 &&
    policy.deployed_cents + stagedGrantCents > policy.annual_pool_cents
  ) {
    return fail('Staged CSR grant exceeds remaining annual corporate pool balance.');
  }

  const insertResult = await db
    .from<TeamVolunteerShiftHold>('team_volunteer_shift_holds')
    .insert({
      corporate_principal_id: corporatePrincipalId,
      nonprofit_id: nonprofitId,
      opportunity_id: input.opportunityId ?? null,
      shift_title: shiftTitle,
      shift_starts_at: new Date(shiftStartsAt).toISOString(),
      spots_held: input.spotsHeld,
      staged_grant_cents: stagedGrantCents,
      source_channel: channel,
      ab488_verified: Boolean(input.ab488Verified),
      status: 'staged',
      governed_action_id: input.governedActionId ?? null,
      requested_by: currentUser.id,
      approved_by: null,
      hold_expires_at: input.holdExpiresAt ?? null,
      receipt_digest: null,
    })
    .select(SHIFT_HOLD_COLUMNS)
    .single();
  if (insertResult.error || !insertResult.data) {
    return { data: null, error: asClearinghouseError(insertResult.error) };
  }
  return { data: insertResult.data, error: null };
}

export async function approveTeamVolunteerShiftHold(
  input: ApproveTeamVolunteerShiftHoldInput,
): Promise<ApiResponse<TeamVolunteerShiftHold>> {
  const holdId = input.holdId.trim();
  if (!holdId) return fail('holdId is required.');

  const db = dbClient();
  const authResult = await db.auth.getUser();
  const currentUser = authResult.data.user;
  if (authResult.error || !currentUser)
    return fail('Sign in required to approve a volunteer shift hold.');

  const loaded = await db
    .from<TeamVolunteerShiftHold>('team_volunteer_shift_holds')
    .select(SHIFT_HOLD_COLUMNS)
    .eq('id', holdId)
    .is('deleted_at', null)
    .maybeSingle();
  if (loaded.error) return { data: null, error: asClearinghouseError(loaded.error) };
  if (!loaded.data) return fail('Volunteer shift hold not found.');
  const hold = loaded.data;
  if (hold.status !== 'staged') {
    return fail(`Only staged shift holds can be approved (current status: ${hold.status}).`);
  }

  const policyResp = await getCorporateCsrPolicy(hold.corporate_principal_id);
  if (policyResp.error) return { data: null, error: policyResp.error };
  const policy = policyResp.data;
  const requireAb488 = policy ? policy.require_ca_ab488_verified : true;
  const effectiveAb488 = input.ab488Verified ?? hold.ab488_verified;
  if (requireAb488 && !effectiveAb488) {
    return fail(
      'California AB 488 verification is required by corporate CSR policy before approving this shift hold.',
    );
  }
  if (
    policy &&
    policy.annual_pool_cents > 0 &&
    policy.deployed_cents + hold.staged_grant_cents > policy.annual_pool_cents
  ) {
    return fail('Approving this CSR grant would exceed the annual corporate pool.');
  }

  const receiptDigest = await computeShiftHoldReceiptDigest({
    holdId: hold.id,
    corporatePrincipalId: hold.corporate_principal_id,
    nonprofitId: hold.nonprofit_id,
    shiftStartsAt: hold.shift_starts_at,
    spotsHeld: hold.spots_held,
    stagedGrantCents: hold.staged_grant_cents,
    ab488Verified: effectiveAb488,
    approvedBy: currentUser.id,
  });

  const updated = await db
    .from<TeamVolunteerShiftHold>('team_volunteer_shift_holds')
    .update({
      status: 'approved',
      ab488_verified: effectiveAb488,
      approved_by: currentUser.id,
      governed_action_id: input.governedActionId ?? hold.governed_action_id,
      receipt_digest: receiptDigest,
    })
    .eq('id', hold.id)
    .eq('status', 'staged')
    .select(SHIFT_HOLD_COLUMNS)
    .maybeSingle();
  if (updated.error || !updated.data) {
    return {
      data: null,
      error: asClearinghouseError(updated.error, 'Shift hold approval conflicted or was denied.'),
    };
  }

  if (policy && hold.staged_grant_cents > 0) {
    const poolUpdate = await db
      .from<CorporateCsrPolicy>('corporate_csr_policies')
      .update({ deployed_cents: policy.deployed_cents + hold.staged_grant_cents })
      .eq('principal_id', hold.corporate_principal_id)
      .select(CSR_POLICY_COLUMNS)
      .maybeSingle();
    if (poolUpdate.error) return { data: null, error: asClearinghouseError(poolUpdate.error) };
  }
  return { data: updated.data, error: null };
}

export const csrClearinghouseApi = {
  computeShiftHoldReceiptDigest,
  getCorporateCsrPolicy,
  upsertCorporateCsrPolicy,
  listTeamVolunteerShiftHolds,
  stageTeamVolunteerShiftHold,
  approveTeamVolunteerShiftHold,
};
