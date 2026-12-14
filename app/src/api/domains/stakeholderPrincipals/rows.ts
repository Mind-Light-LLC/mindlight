import { api } from '../../client';
import {
  BILATERAL_RELATIONSHIP_KINDS,
  PRINCIPAL_VERIFICATION_TIERS,
  STAKEHOLDER_PRINCIPAL_KINDS,
  STAKEHOLDER_ROLE_TIERS,
  type BilateralGrantStatus,
  type BilateralRelationshipKind,
  type BilateralWorkspaceGrant,
  type PrincipalMembership,
  type PrincipalMembershipStatus,
  type PrincipalVerificationTier,
  type StakeholderInviteLink,
  type StakeholderInviteRelationshipKind,
  type StakeholderPrincipal,
  type StakeholderPrincipalKind,
  type StakeholderResult,
  type StakeholderRoleTier,
} from './types';

/**
 * Shared plumbing for the stakeholder principal domain: a narrow structural view of the
 * supabase client (the tables are not in the generated `Database` type until the migration
 * applies and `npm run types:supabase` runs; one localized cast, strictly typed) plus row
 * guards, input normalizers, and snake_case to camelCase mappers.
 */

export interface DbError {
  message?: string;
  code?: string;
}
export interface DbResult {
  data: unknown;
  error: DbError | null;
}
export interface StakeholderQuery extends PromiseLike<DbResult> {
  select(columns: string): StakeholderQuery;
  eq(column: string, value: string | boolean): StakeholderQuery;
  is(column: string, value: null): StakeholderQuery;
  order(column: string, options?: { ascending: boolean }): StakeholderQuery;
  limit(count: number): StakeholderQuery;
  single(): PromiseLike<DbResult>;
}
export interface StakeholderTable {
  select(columns: string): StakeholderQuery;
  insert(values: Record<string, unknown>): StakeholderQuery;
}
export interface StakeholderClient {
  from(table: string): StakeholderTable;
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<DbResult>;
  auth: {
    getUser(): PromiseLike<{ data: { user: { id: string } | null } | null; error: DbError | null }>;
  };
}

export function stakeholderClient(): StakeholderClient {
  return api.supabase as unknown as StakeholderClient;
}

/** Bounded reads (query gate QH-01). Ceilings, not pages. */
export const MEMBERSHIP_ROW_CAP = 100;
export const GRANT_ROW_CAP = 200;

export const PRINCIPAL_LEGACY_COLUMNS =
  'id, principal_kind, display_name, slug, linked_nonprofit_id, ein, domain, metadata, created_by, created_at, updated_at';
export const PRINCIPAL_COLUMNS =
  'id, principal_kind, display_name, slug, linked_nonprofit_id, ein, domain, metadata, verification_tier, legal_name, jurisdiction_code, vetting_snapshot, created_by, created_at, updated_at';
export const MEMBERSHIP_COLUMNS =
  'id, principal_id, user_id, role_tier, title, is_default, status, created_at';
export const GRANT_COLUMNS =
  'id, grantor_nonprofit_id, grantee_principal_id, relationship_kind, granted_scopes, status, expires_at, created_by, created_at';
export const INVITE_COLUMNS =
  'id, token_hash, issuer_nonprofit_id, issuer_principal_id, target_principal_kind, relationship_kind, granted_scopes, invited_email, accepted_by, accepted_principal_id, accepted_at, expires_at, created_at';

type Row = Record<string, unknown>;

export function toError(error: DbError | null | undefined, fallback: string): Error {
  return new Error(error?.message?.trim() || fallback);
}

export function caughtError(caught: unknown, fallback: string): Error {
  return caught instanceof Error ? caught : new Error(fallback);
}

export function isMissingSchemaObjectError(error: DbError | null | undefined): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  if (code === '42703' || code === '42883' || code === 'PGRST202' || code === 'PGRST204') {
    return true;
  }
  return /column .* does not exist|function .* does not exist|could not find the (?:column|function)\b/i.test(
    error.message ?? '',
  );
}

const EIN_RE = /^[0-9]{2}-?[0-9]{7}$/;
const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

export function normalizeEin(raw: string | null | undefined): {
  value: string | null;
  valid: boolean;
} {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return { value: null, valid: true };
  if (!EIN_RE.test(trimmed)) return { value: null, valid: false };
  const digits = trimmed.replace(/-/g, '');
  return { value: `${digits.slice(0, 2)}-${digits.slice(2)}`, valid: true };
}

export function normalizeDomain(raw: string | null | undefined): {
  value: string | null;
  valid: boolean;
} {
  const trimmed = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!trimmed) return { value: null, valid: true };
  const withoutScheme = trimmed.replace(/^https?:\/\//, '').replace(/^www\./, '');
  const host = (withoutScheme.split(/[/?#:]/)[0] ?? '').trim();
  if (!host || host.length > 253 || !DOMAIN_RE.test(host)) return { value: null, valid: false };
  return { value: host, valid: true };
}

export function normalizeJurisdictionCode(raw: string | null | undefined): {
  value: string;
  valid: boolean;
} {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return { value: 'US-CA', valid: true };
  if (trimmed.length < 2 || trimmed.length > 32) return { value: 'US-CA', valid: false };
  return { value: trimmed, valid: true };
}

/** The signed-in user's id, or an error. Never trusts a caller-supplied id. */
export async function currentUserId(
  client: StakeholderClient,
): Promise<StakeholderResult<string | null>> {
  const { data, error } = await client.auth.getUser();
  const id = data?.user?.id;
  if (error || !id) return { data: null, error: toError(error, 'Sign in to continue') };
  return { data: id, error: null };
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function str(row: Row, key: string): string | null {
  const value = row[key];
  return typeof value === 'string' ? value : null;
}
function strings(row: Row, key: string): string[] {
  const value = row[key];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}
function oneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

const MEMBERSHIP_STATUSES: readonly PrincipalMembershipStatus[] = ['invited', 'active', 'revoked'];
const GRANT_STATUSES: readonly BilateralGrantStatus[] = ['pending', 'active', 'revoked', 'expired'];
const INVITE_RELATIONSHIP_KINDS: readonly StakeholderInviteRelationshipKind[] = [
  ...BILATERAL_RELATIONSHIP_KINDS,
  'principal_membership',
];

export function mapPrincipal(value: unknown): StakeholderPrincipal | null {
  if (!isRow(value)) return null;
  const id = str(value, 'id');
  const kind = value.principal_kind;
  const displayName = str(value, 'display_name');
  if (!id || !displayName || !oneOf<StakeholderPrincipalKind>(kind, STAKEHOLDER_PRINCIPAL_KINDS)) {
    return null;
  }
  const verificationTier = oneOf<PrincipalVerificationTier>(
    value.verification_tier,
    PRINCIPAL_VERIFICATION_TIERS,
  )
    ? value.verification_tier
    : 'claimed_unverified';
  const rawJurisdiction = str(value, 'jurisdiction_code')?.trim() ?? '';
  const jurisdictionCode = rawJurisdiction.length >= 2 ? rawJurisdiction : 'US-CA';
  return {
    id,
    principalKind: kind,
    displayName,
    slug: str(value, 'slug'),
    linkedNonprofitId: str(value, 'linked_nonprofit_id'),
    ein: str(value, 'ein'),
    domain: str(value, 'domain'),
    metadata: isRow(value.metadata) ? value.metadata : {},
    verificationTier,
    legalName: str(value, 'legal_name'),
    jurisdictionCode,
    vettingSnapshot: isRow(value.vetting_snapshot) ? value.vetting_snapshot : {},
    createdBy: str(value, 'created_by'),
    createdAt: str(value, 'created_at') ?? '',
    updatedAt: str(value, 'updated_at') ?? '',
  };
}

export function mapMembership(value: unknown): PrincipalMembership | null {
  if (!isRow(value)) return null;
  const id = str(value, 'id');
  const principalId = str(value, 'principal_id');
  const userId = str(value, 'user_id');
  const roleTier = value.role_tier;
  const status = value.status;
  if (!id || !principalId || !userId) return null;
  if (!oneOf<StakeholderRoleTier>(roleTier, STAKEHOLDER_ROLE_TIERS)) return null;
  if (!oneOf<PrincipalMembershipStatus>(status, MEMBERSHIP_STATUSES)) return null;
  const principal = mapPrincipal(value.principal);
  return {
    id,
    principalId,
    userId,
    roleTier,
    title: str(value, 'title'),
    isDefault: value.is_default === true,
    status,
    createdAt: str(value, 'created_at') ?? '',
    principal: principal && principal.id === principalId ? principal : null,
  };
}

export function mapGrant(value: unknown): BilateralWorkspaceGrant | null {
  if (!isRow(value)) return null;
  const id = str(value, 'id');
  const grantorNonprofitId = str(value, 'grantor_nonprofit_id');
  const granteePrincipalId = str(value, 'grantee_principal_id');
  const kind = value.relationship_kind;
  const status = value.status;
  if (!id || !grantorNonprofitId || !granteePrincipalId) return null;
  if (!oneOf<BilateralRelationshipKind>(kind, BILATERAL_RELATIONSHIP_KINDS)) return null;
  if (!oneOf<BilateralGrantStatus>(status, GRANT_STATUSES)) return null;
  return {
    id,
    grantorNonprofitId,
    granteePrincipalId,
    relationshipKind: kind,
    grantedScopes: strings(value, 'granted_scopes'),
    status,
    expiresAt: str(value, 'expires_at'),
    createdBy: str(value, 'created_by'),
    createdAt: str(value, 'created_at') ?? '',
  };
}

export function mapInvite(value: unknown): StakeholderInviteLink | null {
  if (!isRow(value)) return null;
  const id = str(value, 'id');
  const tokenHash = str(value, 'token_hash');
  const expiresAt = str(value, 'expires_at');
  const target = value.target_principal_kind;
  const kind = value.relationship_kind;
  if (!id || !tokenHash || !expiresAt) return null;
  if (!oneOf<StakeholderPrincipalKind>(target, STAKEHOLDER_PRINCIPAL_KINDS)) return null;
  if (!oneOf<StakeholderInviteRelationshipKind>(kind, INVITE_RELATIONSHIP_KINDS)) return null;
  return {
    id,
    tokenHash,
    issuerNonprofitId: str(value, 'issuer_nonprofit_id'),
    issuerPrincipalId: str(value, 'issuer_principal_id'),
    targetPrincipalKind: target,
    relationshipKind: kind,
    grantedScopes: strings(value, 'granted_scopes'),
    invitedEmail: str(value, 'invited_email'),
    acceptedBy: str(value, 'accepted_by'),
    acceptedPrincipalId: str(value, 'accepted_principal_id'),
    acceptedAt: str(value, 'accepted_at'),
    expiresAt,
    createdAt: str(value, 'created_at') ?? '',
  };
}

export function isInviteRelationshipKind(
  value: unknown,
): value is StakeholderInviteRelationshipKind {
  return oneOf<StakeholderInviteRelationshipKind>(value, INVITE_RELATIONSHIP_KINDS);
}

export function mapRows<T>(data: unknown, mapper: (value: unknown) => T | null): T[] | null {
  if (!Array.isArray(data)) return null;
  return data.map(mapper).filter((row): row is T => row !== null);
}
