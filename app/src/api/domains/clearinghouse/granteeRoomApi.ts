import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import {
  asClearinghouseError,
  type ClearinghouseDbClient,
  type CreateFoundationGrantRfpInput,
  type FoundationGrantRfp,
  type FoundationGrantRfpStatus,
  type GranteeAssertionSummary,
  type GranteeFinancialSummary,
  type GranteeRoomProjection,
  type UpdateFoundationGrantRfpInput,
} from './types';

const RFP_COLUMNS =
  'id, foundation_principal_id, tenant_id, title, program_area, total_pool_cents, min_award_cents, max_award_cents, due_at, status, eligibility_criteria, created_at, updated_at, deleted_at';
const BILATERAL_GRANT_COLUMNS =
  'id, grantor_nonprofit_id, grantee_principal_id, relationship_kind, granted_scopes, status, expires_at';
const NONPROFIT_FINANCIAL_COLUMNS =
  'id, name, ein, fiscal_year, annual_revenue, annual_expenses, net_assets';
const ASSERTION_COLUMNS =
  'id, field_key, entity_domain, value_scalar, value_structured, confidence, verification_level, observed_at, source_system';
const FUND_COLUMNS = 'id, balance, restriction_type, status';

const RFP_STATUSES: readonly FoundationGrantRfpStatus[] = [
  'draft',
  'open',
  'reviewing',
  'awarded',
  'closed',
];
const VALID_RFP_STATUSES = new Set<FoundationGrantRfpStatus>(RFP_STATUSES);

type BilateralGrantRow = {
  id: string;
  grantee_principal_id: string;
  granted_scopes: string[] | null;
  expires_at: string | null;
};
type NonprofitSummaryRow = {
  id: string;
  name: string;
  ein: string | null;
  fiscal_year: number | null;
  annual_revenue: number | null;
  annual_expenses: number | null;
  net_assets: number | null;
};
type NonprofitFundRow = { id: string; balance: number; restriction_type: string | null };

const dbClient = (): ClearinghouseDbClient => api.supabase as unknown as ClearinghouseDbClient;
const fail = <T>(message: string): ApiResponse<T> => ({ data: null, error: new Error(message) });
const isNonNegInt = (v: number): boolean => Number.isInteger(v) && v >= 0;

const validateAwardRange = (min: number, max: number, pool: number): Error | null => {
  if (!isNonNegInt(min)) return new Error('minAwardCents must be a non-negative integer.');
  if (!isNonNegInt(max)) return new Error('maxAwardCents must be a non-negative integer.');
  if (!isNonNegInt(pool)) return new Error('totalPoolCents must be a non-negative integer.');
  return max > 0 && min > max ? new Error('minAwardCents cannot exceed maxAwardCents.') : null;
};

export function hasGranteeRoomScope(
  grantedScopes: readonly string[],
  domain: 'assertions' | 'financials',
): boolean {
  if (grantedScopes.length === 0) return true;
  const set = new Set(grantedScopes.map((scope) => scope.trim().toLowerCase()));
  if (set.has('*') || set.has('grantee_room:read')) return true;
  return domain === 'assertions'
    ? set.has('assertions:read') || set.has('org_record:read')
    : set.has('financials:summary') || set.has('finance:summary') || set.has('finance:read');
}

export async function listFoundationGrantRfps(
  foundationPrincipalId: string,
): Promise<ApiResponse<FoundationGrantRfp[]>> {
  const trimmed = foundationPrincipalId.trim();
  if (!trimmed) return fail('foundationPrincipalId is required.');
  const res = await dbClient()
    .from<FoundationGrantRfp>('foundation_grant_rfps')
    .select(RFP_COLUMNS)
    .eq('foundation_principal_id', trimmed)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(100);
  return res.error
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data ?? [], error: null };
}

export async function listOpenGrantRfpsForNonprofit(
  nonprofitId: string,
): Promise<ApiResponse<FoundationGrantRfp[]>> {
  const trimmed = nonprofitId.trim();
  if (!trimmed) return fail('nonprofitId is required.');
  const db = dbClient();
  const grants = await db
    .from<BilateralGrantRow>('bilateral_workspace_grants')
    .select(BILATERAL_GRANT_COLUMNS)
    .eq('grantor_nonprofit_id', trimmed)
    .eq('relationship_kind', 'foundation_grantee_room')
    .eq('status', 'active')
    .limit(100);
  if (grants.error) return { data: null, error: asClearinghouseError(grants.error) };

  const nowMs = Date.now();
  const foundationIds = (grants.data ?? [])
    .filter((row) => !row.expires_at || Date.parse(row.expires_at) > nowMs)
    .map((row) => row.grantee_principal_id);
  if (foundationIds.length === 0) return { data: [], error: null };

  const rfps = await db
    .from<FoundationGrantRfp>('foundation_grant_rfps')
    .select(RFP_COLUMNS)
    .in('foundation_principal_id', foundationIds)
    .in('status', ['open', 'reviewing', 'awarded'])
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(100);
  return rfps.error
    ? { data: null, error: asClearinghouseError(rfps.error) }
    : { data: rfps.data ?? [], error: null };
}

export async function createFoundationGrantRfp(
  input: CreateFoundationGrantRfpInput,
): Promise<ApiResponse<FoundationGrantRfp>> {
  const foundationPrincipalId = input.foundationPrincipalId.trim();
  const title = input.title.trim();
  const status: FoundationGrantRfpStatus = input.status ?? 'draft';
  if (!foundationPrincipalId) return fail('foundationPrincipalId is required.');
  if (!title) return fail('RFP title is required.');
  if (!VALID_RFP_STATUSES.has(status)) return fail(`Invalid RFP status '${String(status)}'.`);

  const totalPoolCents = input.totalPoolCents ?? 0;
  const minAwardCents = input.minAwardCents ?? 0;
  const maxAwardCents = input.maxAwardCents ?? 0;
  const rangeError = validateAwardRange(minAwardCents, maxAwardCents, totalPoolCents);
  if (rangeError) return { data: null, error: rangeError };

  const res = await dbClient()
    .from<FoundationGrantRfp>('foundation_grant_rfps')
    .insert({
      foundation_principal_id: foundationPrincipalId,
      title,
      program_area: input.programArea?.trim() || null,
      total_pool_cents: totalPoolCents,
      min_award_cents: minAwardCents,
      max_award_cents: maxAwardCents,
      due_at: input.dueAt ?? null,
      status,
      eligibility_criteria: input.eligibilityCriteria ?? {},
    })
    .select(RFP_COLUMNS)
    .single();
  return res.error || !res.data
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data, error: null };
}

export async function updateFoundationGrantRfp(
  rfpId: string,
  patch: UpdateFoundationGrantRfpInput,
): Promise<ApiResponse<FoundationGrantRfp>> {
  const trimmedId = rfpId.trim();
  if (!trimmedId) return fail('rfpId is required.');
  if (patch.status !== undefined && !VALID_RFP_STATUSES.has(patch.status)) {
    return fail(`Invalid RFP status '${String(patch.status)}'.`);
  }
  if (
    patch.minAwardCents !== undefined &&
    patch.maxAwardCents !== undefined &&
    patch.maxAwardCents > 0 &&
    patch.minAwardCents > patch.maxAwardCents
  ) {
    return fail('minAwardCents cannot exceed maxAwardCents.');
  }

  const dbPatch: Record<string, unknown> = {};
  if (patch.title !== undefined) {
    const title = patch.title.trim();
    if (!title) return fail('RFP title cannot be blank.');
    dbPatch.title = title;
  }
  if (patch.programArea !== undefined) dbPatch.program_area = patch.programArea?.trim() || null;
  if (patch.totalPoolCents !== undefined) dbPatch.total_pool_cents = patch.totalPoolCents;
  if (patch.minAwardCents !== undefined) dbPatch.min_award_cents = patch.minAwardCents;
  if (patch.maxAwardCents !== undefined) dbPatch.max_award_cents = patch.maxAwardCents;
  if (patch.dueAt !== undefined) dbPatch.due_at = patch.dueAt;
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.eligibilityCriteria !== undefined)
    dbPatch.eligibility_criteria = patch.eligibilityCriteria;

  const res = await dbClient()
    .from<FoundationGrantRfp>('foundation_grant_rfps')
    .update(dbPatch)
    .eq('id', trimmedId)
    .is('deleted_at', null)
    .select(RFP_COLUMNS)
    .single();
  return res.error || !res.data
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data, error: null };
}

function summarizeFunds(
  org: NonprofitSummaryRow,
  funds: NonprofitFundRow[],
): GranteeFinancialSummary {
  let restricted = 0;
  let unrestricted = 0;
  for (const fund of funds) {
    const cents = Math.round((Number(fund.balance) || 0) * 100);
    const restriction = (fund.restriction_type ?? '').toLowerCase();
    if (restriction && restriction !== 'unrestricted') restricted += cents;
    else unrestricted += cents;
  }
  return {
    nonprofit_id: org.id,
    nonprofit_name: org.name,
    ein: org.ein,
    fiscal_year: org.fiscal_year,
    annual_revenue: org.annual_revenue,
    annual_expenses: org.annual_expenses,
    net_assets: org.net_assets,
    restricted_funds_cents: restricted,
    unrestricted_funds_cents: unrestricted,
    active_fund_count: funds.length,
  };
}

/** Read-only Grantee Room projection over a granted nonprofit's assertions and financial summary. */
export async function projectGranteeRoom(
  foundationPrincipalId: string,
  nonprofitId: string,
): Promise<ApiResponse<GranteeRoomProjection>> {
  const foundationId = foundationPrincipalId.trim();
  const targetNonprofitId = nonprofitId.trim();
  if (!foundationId || !targetNonprofitId)
    return fail('foundationPrincipalId and nonprofitId are required.');

  const db = dbClient();
  const grantRes = await db
    .from<BilateralGrantRow>('bilateral_workspace_grants')
    .select(BILATERAL_GRANT_COLUMNS)
    .eq('grantor_nonprofit_id', targetNonprofitId)
    .eq('grantee_principal_id', foundationId)
    .eq('relationship_kind', 'foundation_grantee_room')
    .eq('status', 'active')
    .maybeSingle();
  if (grantRes.error) return { data: null, error: asClearinghouseError(grantRes.error) };
  const grant = grantRes.data;
  if (!grant) return fail('No active foundation grantee room grant exists for this nonprofit.');
  if (grant.expires_at && Date.parse(grant.expires_at) <= Date.now()) {
    return fail('The foundation grantee room grant for this nonprofit has expired.');
  }

  const grantedScopes = grant.granted_scopes ?? [];
  let assertions: GranteeAssertionSummary[] = [];
  if (hasGranteeRoomScope(grantedScopes, 'assertions')) {
    const aRes = await db
      .from<GranteeAssertionSummary>('org_assertions')
      .select(ASSERTION_COLUMNS)
      .eq('nonprofit_id', targetNonprofitId)
      .is('deleted_at', null)
      .is('superseded_by', null)
      .order('observed_at', { ascending: false })
      .limit(100);
    if (aRes.error) return { data: null, error: asClearinghouseError(aRes.error) };
    assertions = aRes.data ?? [];
  }

  let financialSummary: GranteeFinancialSummary | null = null;
  if (hasGranteeRoomScope(grantedScopes, 'financials')) {
    const [orgRes, fundsRes] = await Promise.all([
      db
        .from<NonprofitSummaryRow>('nonprofits')
        .select(NONPROFIT_FINANCIAL_COLUMNS)
        .eq('id', targetNonprofitId)
        .maybeSingle(),
      db
        .from<NonprofitFundRow>('nonprofit_funds')
        .select(FUND_COLUMNS)
        .eq('nonprofit_id', targetNonprofitId)
        .eq('status', 'active')
        .limit(200),
    ]);
    if (orgRes.error) return { data: null, error: asClearinghouseError(orgRes.error) };
    if (fundsRes.error) return { data: null, error: asClearinghouseError(fundsRes.error) };
    if (orgRes.data) financialSummary = summarizeFunds(orgRes.data, fundsRes.data ?? []);
  }

  return {
    data: {
      foundation_principal_id: foundationId,
      nonprofit_id: targetNonprofitId,
      grant_id: grant.id,
      granted_scopes: grantedScopes,
      grant_expires_at: grant.expires_at,
      assertions,
      financial_summary: financialSummary,
      projected_at: new Date().toISOString(),
    },
    error: null,
  };
}

export const granteeRoomApi = {
  hasGranteeRoomScope,
  listFoundationGrantRfps,
  listOpenGrantRfpsForNonprofit,
  createFoundationGrantRfp,
  updateFoundationGrantRfp,
  projectGranteeRoom,
};
