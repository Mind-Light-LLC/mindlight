import {
  INVITE_COLUMNS,
  caughtError,
  currentUserId,
  isInviteRelationshipKind,
  mapInvite,
  stakeholderClient,
  toError,
} from './rows';
import {
  BILATERAL_RELATIONSHIP_KINDS,
  STAKEHOLDER_PRINCIPAL_KINDS,
  type AcceptStakeholderInviteInput,
  type AcceptedStakeholderInvite,
  type IssueStakeholderInviteInput,
  type IssuedStakeholderInvite,
  type StakeholderResult,
} from './types';

/**
 * Stakeholder invite links. The raw token exists only in the invite URL; the database stores
 * its SHA-256 hex hash. Acceptance sends the raw token to `accept_stakeholder_invite_link`,
 * which hashes it server side, so a leaked hash alone cannot be redeemed.
 */

export const STAKEHOLDER_INVITE_BASE_URL = 'https://mindlight.studio/join';
export const DEFAULT_INVITE_TTL_DAYS = 7;
export const MAX_INVITE_TTL_DAYS = 30;
const MAX_SCOPES = 32;
const DAY_MS = 86_400_000;

function webCrypto(): Crypto {
  const crypto = globalThis.crypto;
  if (!crypto?.subtle || typeof crypto.getRandomValues !== 'function') {
    throw new Error('Secure random and hashing are unavailable in this environment');
  }
  return crypto;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 32 random bytes, base64url (43 characters). */
export function generateStakeholderInviteToken(): string {
  const bytes = new Uint8Array(32);
  webCrypto().getRandomValues(bytes);
  return toBase64Url(bytes);
}

/** Lowercase SHA-256 hex of the UTF-8 token, matching encode(digest(token, 'sha256'), 'hex'). */
export async function hashStakeholderInviteToken(token: string): Promise<string> {
  const digest = await webCrypto().subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildStakeholderInviteUrl(token: string, kind: string): string {
  const params = new URLSearchParams({ type: kind, invite: token });
  return `${STAKEHOLDER_INVITE_BASE_URL}?${params.toString()}`;
}

function validateIssue(input: IssueStakeholderInviteInput): string | null {
  const nonprofit = input.issuerNonprofitId?.trim() || null;
  const principal = input.issuerPrincipalId?.trim() || null;
  if (!nonprofit && !principal) return 'An invite needs an issuing nonprofit or principal';
  if (!STAKEHOLDER_PRINCIPAL_KINDS.includes(input.targetPrincipalKind))
    return 'Unknown stakeholder kind';
  if (!isInviteRelationshipKind(input.relationshipKind)) return 'Unknown relationship';
  if (input.relationshipKind === 'principal_membership' && (nonprofit || !principal)) {
    return 'Membership invites come from a principal, not a nonprofit';
  }
  if (input.relationshipKind !== 'principal_membership' && !nonprofit) {
    return 'Workspace grant invites come from a nonprofit';
  }
  if ((input.grantedScopes ?? []).length > MAX_SCOPES) return 'Too many scopes';
  const days = input.expiresInDays ?? DEFAULT_INVITE_TTL_DAYS;
  if (!Number.isFinite(days) || days <= 0 || days > MAX_INVITE_TTL_DAYS) {
    return `Invites last 1 to ${MAX_INVITE_TTL_DAYS} days`;
  }
  return null;
}

/** Issues an invite as the signed-in issuer. RLS requires nonprofit or principal admin. */
export async function issueStakeholderInviteLink(
  input: IssueStakeholderInviteInput,
): Promise<StakeholderResult<IssuedStakeholderInvite | null>> {
  const invalid = validateIssue(input);
  if (invalid) return { data: null, error: new Error(invalid) };
  const client = stakeholderClient();
  try {
    const user = await currentUserId(client);
    if (!user.data) return { data: null, error: user.error };
    const token = generateStakeholderInviteToken();
    const tokenHash = await hashStakeholderInviteToken(token);
    const days = input.expiresInDays ?? DEFAULT_INVITE_TTL_DAYS;
    const scopes = [...new Set((input.grantedScopes ?? []).map((s) => s.trim()).filter(Boolean))];
    const { data, error } = await client
      .from('stakeholder_invite_links')
      .insert({
        token_hash: tokenHash,
        issuer_nonprofit_id: input.issuerNonprofitId?.trim() || null,
        issuer_principal_id: input.issuerPrincipalId?.trim() || null,
        target_principal_kind: input.targetPrincipalKind,
        relationship_kind: input.relationshipKind,
        granted_scopes: scopes,
        invited_email: input.invitedEmail?.trim().toLowerCase() || null,
        created_by: user.data,
        expires_at: new Date(Date.now() + days * DAY_MS).toISOString(),
      })
      .select(INVITE_COLUMNS)
      .single();
    if (error) return { data: null, error: toError(error, 'Could not create the invite') };
    const invite = mapInvite(data);
    if (!invite) return { data: null, error: new Error('Invite came back in an unexpected shape') };
    return {
      data: {
        invite,
        token,
        inviteUrl: buildStakeholderInviteUrl(token, input.targetPrincipalKind),
      },
      error: null,
    };
  } catch (caught) {
    return { data: null, error: caughtError(caught, 'Could not create the invite') };
  }
}

function mapAccepted(value: unknown): AcceptedStakeholderInvite | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const inviteId = typeof row.invite_id === 'string' ? row.invite_id : null;
  if (!inviteId || !isInviteRelationshipKind(row.relationship_kind)) return null;
  const scopes = Array.isArray(row.granted_scopes)
    ? row.granted_scopes.filter((s): s is string => typeof s === 'string')
    : [];
  return {
    inviteId,
    principalId: typeof row.principal_id === 'string' ? row.principal_id : null,
    grantId: typeof row.grant_id === 'string' ? row.grant_id : null,
    relationshipKind: row.relationship_kind,
    grantedScopes: scopes,
    alreadyAccepted: row.already_accepted === true,
  };
}

/**
 * Redeems an invite for the signed-in caller. Nonprofit-issued invites need a principal the
 * caller owns or administers, of the invite's target kind; the server checks both.
 */
export async function acceptStakeholderInviteLink(
  input: AcceptStakeholderInviteInput,
): Promise<StakeholderResult<AcceptedStakeholderInvite | null>> {
  const token = input.token.trim();
  if (token.length < 32 || token.length > 256) {
    return { data: null, error: new Error('This invite link is not valid') };
  }
  const client = stakeholderClient();
  try {
    const { data, error } = await client.rpc('accept_stakeholder_invite_link', {
      p_token: token,
      p_principal_id: input.principalId?.trim() || null,
    });
    if (error) return { data: null, error: toError(error, 'Could not accept the invite') };
    const accepted = mapAccepted(data);
    if (!accepted)
      return { data: null, error: new Error('Invite acceptance came back in an unexpected shape') };
    return { data: accepted, error: null };
  } catch (caught) {
    return { data: null, error: caughtError(caught, 'Could not accept the invite') };
  }
}

/** True when a relationship kind produces a bilateral workspace grant on acceptance. */
export function isGrantRelationship(kind: string): boolean {
  return (BILATERAL_RELATIONSHIP_KINDS as readonly string[]).includes(kind);
}
