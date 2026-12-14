import {
  GRANT_COLUMNS,
  GRANT_ROW_CAP,
  MEMBERSHIP_COLUMNS,
  MEMBERSHIP_ROW_CAP,
  PRINCIPAL_COLUMNS,
  PRINCIPAL_LEGACY_COLUMNS,
  caughtError,
  currentUserId,
  isMissingSchemaObjectError,
  mapGrant,
  mapMembership,
  mapPrincipal,
  mapRows,
  normalizeJurisdictionCode,
  stakeholderClient,
  toError,
  type StakeholderClient,
} from './rows';
import {
  STAKEHOLDER_PRINCIPAL_KINDS,
  type BilateralWorkspaceGrant,
  type CreateStakeholderPrincipalInput,
  type CreatedStakeholderPrincipal,
  type PrincipalMembership,
  type StakeholderResult,
} from './types';

export { ensureNonprofitPrincipal, resolveOrSeedShadowPrincipal } from './shadowPrincipalsApi';

/**
 * Principals and multi-hat memberships. Every read and write runs as the signed-in caller
 * under RLS (20261205210100 + 20261209175841).
 */

async function queryMyMemberships(
  client: StakeholderClient,
  userId: string,
  principalCols: string,
) {
  return client
    .from('principal_memberships')
    .select(`${MEMBERSHIP_COLUMNS}, principal:stakeholder_principals(${principalCols})`)
    .eq('user_id', userId)
    .eq('status', 'active')
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .limit(MEMBERSHIP_ROW_CAP);
}

/** The caller's active hats, each with its principal, default hat first. */
export async function listMyPrincipalMemberships(): Promise<
  StakeholderResult<PrincipalMembership[]>
> {
  const client = stakeholderClient();
  try {
    const user = await currentUserId(client);
    if (!user.data) return { data: [], error: user.error };
    let res = await queryMyMemberships(client, user.data, PRINCIPAL_COLUMNS);
    if (res.error && isMissingSchemaObjectError(res.error)) {
      res = await queryMyMemberships(client, user.data, PRINCIPAL_LEGACY_COLUMNS);
    }
    if (res.error) return { data: [], error: toError(res.error, 'Memberships failed to load') };
    const rows = mapRows(res.data, mapMembership);
    if (!rows)
      return { data: [], error: new Error('Memberships came back in an unexpected shape') };
    return { data: orderDefaultFirst(rows), error: null };
  } catch (caught) {
    return { data: [], error: caughtError(caught, 'Memberships failed to load') };
  }
}

function orderDefaultFirst(rows: PrincipalMembership[]): PrincipalMembership[] {
  return [...rows].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

function cleanOptional(value: string | null | undefined): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Creates a principal and the caller's owner membership. Non-nonprofit principals carry
 * `linked_nonprofit_id = null`; only a nonprofit admin can link one (RLS enforces it).
 */
export async function createStakeholderPrincipal(
  input: CreateStakeholderPrincipalInput,
): Promise<StakeholderResult<CreatedStakeholderPrincipal | null>> {
  const displayName = input.displayName.trim();
  if (!STAKEHOLDER_PRINCIPAL_KINDS.includes(input.principalKind)) {
    return { data: null, error: new Error('Unknown stakeholder kind') };
  }
  if (displayName.length === 0 || displayName.length > 160) {
    return { data: null, error: new Error('Name must be 1 to 160 characters') };
  }
  const legalName = cleanOptional(input.legalName);
  if (legalName && legalName.length > 240) {
    return { data: null, error: new Error('Legal name must be 240 characters or fewer') };
  }
  const jurisdiction = normalizeJurisdictionCode(input.jurisdictionCode);
  if (!jurisdiction.valid) {
    return { data: null, error: new Error('Jurisdiction code must be 2 to 32 characters') };
  }
  const client = stakeholderClient();
  try {
    const user = await currentUserId(client);
    if (!user.data) return { data: null, error: user.error };
    const baseRow: Record<string, unknown> = {
      principal_kind: input.principalKind,
      display_name: displayName,
      slug: cleanOptional(input.slug),
      linked_nonprofit_id: cleanOptional(input.linkedNonprofitId),
      ein: cleanOptional(input.ein),
      domain: cleanOptional(input.domain),
      metadata: input.metadata ?? {},
      created_by: user.data,
    };
    if (legalName) baseRow.legal_name = legalName;
    if (cleanOptional(input.jurisdictionCode)) baseRow.jurisdiction_code = jurisdiction.value;

    let principalInsert = await client
      .from('stakeholder_principals')
      .insert(baseRow)
      .select(PRINCIPAL_COLUMNS)
      .single();
    if (principalInsert.error && isMissingSchemaObjectError(principalInsert.error)) {
      const { legal_name: _ln, jurisdiction_code: _jc, ...legacyRow } = baseRow;
      principalInsert = await client
        .from('stakeholder_principals')
        .insert(legacyRow)
        .select(PRINCIPAL_LEGACY_COLUMNS)
        .single();
    }
    if (principalInsert.error) {
      return {
        data: null,
        error: toError(principalInsert.error, 'Could not create the principal'),
      };
    }
    const principal = mapPrincipal(principalInsert.data);
    if (!principal)
      return { data: null, error: new Error('Principal came back in an unexpected shape') };

    const membershipInsert = await client
      .from('principal_memberships')
      .insert({
        principal_id: principal.id,
        user_id: user.data,
        role_tier: 'owner',
        title: cleanOptional(input.title),
        is_default: false,
        status: 'active',
      })
      .select(MEMBERSHIP_COLUMNS)
      .single();
    if (membershipInsert.error) {
      return {
        data: null,
        error: toError(membershipInsert.error, 'Could not add you to the principal'),
      };
    }
    const membership = mapMembership(membershipInsert.data);
    if (!membership)
      return { data: null, error: new Error('Membership came back in an unexpected shape') };

    if (input.makeDefault) {
      const switched = await switchDefaultPrincipalMembership(membership.id);
      if (switched.error) return { data: null, error: switched.error };
      membership.isDefault = switched.data;
    }
    return { data: { principal, membership: { ...membership, principal } }, error: null };
  } catch (caught) {
    return { data: null, error: caughtError(caught, 'Could not create the principal') };
  }
}

export async function switchDefaultPrincipalMembership(
  membershipId: string,
): Promise<StakeholderResult<boolean>> {
  if (!membershipId) return { data: false, error: new Error('Choose a membership') };
  const client = stakeholderClient();
  try {
    const { data, error } = await client.rpc('set_default_principal_membership', {
      p_membership_id: membershipId,
    });
    if (error) return { data: false, error: toError(error, 'Could not switch your workspace') };
    return { data: data === true, error: null };
  } catch (caught) {
    return { data: false, error: caughtError(caught, 'Could not switch your workspace') };
  }
}

async function listGrants(
  column: 'grantee_principal_id' | 'grantor_nonprofit_id',
  id: string | null | undefined,
): Promise<StakeholderResult<BilateralWorkspaceGrant[]>> {
  if (!id) return { data: [], error: null };
  const client = stakeholderClient();
  try {
    const { data, error } = await client
      .from('bilateral_workspace_grants')
      .select(GRANT_COLUMNS)
      .eq(column, id)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(GRANT_ROW_CAP);
    if (error) return { data: [], error: toError(error, 'Workspace grants failed to load') };
    const rows = mapRows(data, mapGrant);
    if (!rows)
      return { data: [], error: new Error('Workspace grants came back in an unexpected shape') };
    return { data: rows, error: null };
  } catch (caught) {
    return { data: [], error: caughtError(caught, 'Workspace grants failed to load') };
  }
}

export function listBilateralGrantsForPrincipal(
  principalId: string | null | undefined,
): Promise<StakeholderResult<BilateralWorkspaceGrant[]>> {
  return listGrants('grantee_principal_id', principalId);
}

export function listBilateralGrantsForNonprofit(
  nonprofitId: string | null | undefined,
): Promise<StakeholderResult<BilateralWorkspaceGrant[]>> {
  return listGrants('grantor_nonprofit_id', nonprofitId);
}
