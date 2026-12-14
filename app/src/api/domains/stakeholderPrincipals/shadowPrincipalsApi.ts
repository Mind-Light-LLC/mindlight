import {
  PRINCIPAL_COLUMNS,
  PRINCIPAL_LEGACY_COLUMNS,
  caughtError,
  currentUserId,
  isMissingSchemaObjectError,
  mapPrincipal,
  mapRows,
  normalizeDomain,
  normalizeEin,
  normalizeJurisdictionCode,
  stakeholderClient,
  toError,
  type StakeholderClient,
  type StakeholderQuery,
} from './rows';
import {
  SHADOW_PRINCIPAL_KINDS,
  type ResolveOrSeedShadowPrincipalInput,
  type StakeholderPrincipal,
  type StakeholderResult,
} from './types';

function cleanOptional(value: string | null | undefined): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Ensures a nonprofit has a linked `stakeholder_principals` row and `nonprofits.principal_id`
 * set via `ensure_nonprofit_principal`, falling back to an existing linked principal lookup
 * if the RPC has not yet been applied.
 */
export async function ensureNonprofitPrincipal(
  nonprofitId: string,
): Promise<StakeholderResult<string | null>> {
  const cleanId = cleanOptional(nonprofitId);
  if (!cleanId) return { data: null, error: new Error('Nonprofit id is required') };
  const client = stakeholderClient();
  try {
    const user = await currentUserId(client);
    if (!user.data) return { data: null, error: user.error };
    const rpcRes = await client.rpc('ensure_nonprofit_principal', { p_nonprofit_id: cleanId });
    if (!rpcRes.error) {
      const id = typeof rpcRes.data === 'string' ? rpcRes.data.trim() : '';
      if (!id) return { data: null, error: new Error('Principal id came back empty') };
      return { data: id, error: null };
    }
    if (!isMissingSchemaObjectError(rpcRes.error)) {
      return { data: null, error: toError(rpcRes.error, 'Could not ensure nonprofit principal') };
    }
    const fallback = await client
      .from('stakeholder_principals')
      .select(PRINCIPAL_LEGACY_COLUMNS)
      .eq('linked_nonprofit_id', cleanId)
      .is('deleted_at', null)
      .order('created_at', { ascending: true })
      .limit(1);
    if (fallback.error) {
      return { data: null, error: toError(fallback.error, 'Could not read nonprofit principal') };
    }
    const rows = mapRows(fallback.data, mapPrincipal);
    return { data: rows?.[0]?.id ?? null, error: null };
  } catch (caught) {
    return { data: null, error: caughtError(caught, 'Could not ensure nonprofit principal') };
  }
}

async function findFirstPrincipal(
  build: (query: StakeholderQuery) => StakeholderQuery,
  client: StakeholderClient,
): Promise<StakeholderResult<StakeholderPrincipal | null>> {
  let res = await build(client.from('stakeholder_principals').select(PRINCIPAL_COLUMNS))
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .limit(1);
  if (res.error && isMissingSchemaObjectError(res.error)) {
    res = await build(client.from('stakeholder_principals').select(PRINCIPAL_LEGACY_COLUMNS))
      .is('deleted_at', null)
      .order('created_at', { ascending: true })
      .limit(1);
  }
  if (res.error) return { data: null, error: toError(res.error, 'Could not query principals') };
  const rows = mapRows(res.data, mapPrincipal);
  return { data: rows?.[0] ?? null, error: null };
}

/**
 * Resolves an existing organizational principal by EIN, domain, or shadow display name, or
 * seeds a new `unclaimed_shadow` counterparty principal without adding the caller as owner.
 */
export async function resolveOrSeedShadowPrincipal(
  input: ResolveOrSeedShadowPrincipalInput,
): Promise<StakeholderResult<StakeholderPrincipal | null>> {
  if (!SHADOW_PRINCIPAL_KINDS.includes(input.principalKind)) {
    return {
      data: null,
      error: new Error('Shadow principal kind must be nonprofit, foundation, or corporate'),
    };
  }
  const displayName = input.displayName.trim();
  if (displayName.length === 0 || displayName.length > 160) {
    return { data: null, error: new Error('Name must be 1 to 160 characters') };
  }
  const legalName = cleanOptional(input.legalName);
  if (legalName && legalName.length > 240) {
    return { data: null, error: new Error('Legal name must be 240 characters or fewer') };
  }
  const ein = normalizeEin(input.ein);
  if (!ein.valid) return { data: null, error: new Error('EIN must match XX-XXXXXXX') };
  const domain = normalizeDomain(input.domain);
  if (!domain.valid) return { data: null, error: new Error('Domain is invalid') };
  const jurisdiction = normalizeJurisdictionCode(input.jurisdictionCode);
  if (!jurisdiction.valid) {
    return { data: null, error: new Error('Jurisdiction code must be 2 to 32 characters') };
  }

  const client = stakeholderClient();
  try {
    const user = await currentUserId(client);
    if (!user.data) return { data: null, error: user.error };

    if (ein.value) {
      const byEin = await findFirstPrincipal((q) => q.eq('ein', ein.value ?? ''), client);
      if (byEin.error || byEin.data) return byEin;
    }
    if (domain.value) {
      const byDomain = await findFirstPrincipal(
        (q) => q.eq('principal_kind', input.principalKind).eq('domain', domain.value ?? ''),
        client,
      );
      if (byDomain.error || byDomain.data) return byDomain;
    }
    if (!ein.value && !domain.value) {
      const byName = await findFirstPrincipal(
        (q) =>
          q
            .eq('principal_kind', input.principalKind)
            .eq('verification_tier', 'unclaimed_shadow')
            .eq('display_name', displayName),
        client,
      );
      if (byName.error || byName.data) return byName;
    }

    const seeded = await client
      .from('stakeholder_principals')
      .insert({
        principal_kind: input.principalKind,
        display_name: displayName,
        legal_name: legalName,
        linked_nonprofit_id: null,
        ein: ein.value,
        domain: domain.value,
        jurisdiction_code: jurisdiction.value,
        verification_tier: 'unclaimed_shadow',
        metadata: { seeded_as: 'shadow_counterparty' },
        created_by: user.data,
      })
      .select(PRINCIPAL_COLUMNS)
      .single();
    if (seeded.error) {
      return { data: null, error: toError(seeded.error, 'Could not seed shadow principal') };
    }
    const principal = mapPrincipal(seeded.data);
    if (!principal)
      return { data: null, error: new Error('Principal came back in an unexpected shape') };
    return { data: principal, error: null };
  } catch (caught) {
    return { data: null, error: caughtError(caught, 'Could not seed shadow principal') };
  }
}
