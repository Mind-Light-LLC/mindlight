/**
 * @module api/domains/stakeholderOnboarding/roleDoorCatalog
 *
 * Pure descriptors, query parsing, and token hashing for the 6 Mind Light
 * stakeholder signup/entry doors.
 */

import {
  ROLE_DOOR_KINDS,
  type OnboardingRelationshipKind,
  type OnboardingRoleTier,
  type RoleDoorDescriptor,
  type RoleDoorKind,
  type RoleDoorResolution,
} from './types';

const ROLE_DOOR_SET = new Set<string>(ROLE_DOOR_KINDS);

function makeDoor(
  door: RoleDoorKind,
  label: string,
  headline: string,
  summary: string,
  ctaLabel: string,
  defaultRoleTier: OnboardingRoleTier,
  defaultRelationshipKind: OnboardingRelationshipKind | null,
  defaultGrantedScopes: readonly string[],
): RoleDoorDescriptor {
  const isNonprofit = door === 'nonprofit';
  return {
    door,
    label,
    headline,
    summary,
    ctaLabel,
    bootstrapMode: isNonprofit ? 'ein_claim_onboarding' : 'fast_principal_provision',
    landingPath: isNonprofit ? '/onboarding' : '/dashboard',
    requiresEinClaim: isNonprofit,
    defaultRoleTier,
    defaultRelationshipKind,
    defaultGrantedScopes,
  };
}

export const ROLE_DOOR_DESCRIPTORS: Record<RoleDoorKind, RoleDoorDescriptor> = {
  nonprofit: makeDoor(
    'nonprofit',
    'Nonprofit Organization',
    'Claim your nonprofit workspace',
    'Verify your EIN, assemble your governed record, and open Phil for your team.',
    'Continue to EIN claim',
    'owner',
    null,
    [],
  ),
  board: makeDoor(
    'board',
    'Board Member',
    'Open your fiduciary board room',
    'Review board packets, cash reserves, and fiduciary approvals across every board hat.',
    'Open board workspace',
    'owner',
    'board_fiduciary',
    ['finance:read', 'governance:board_packets', 'approvals:fiduciary_review'],
  ),
  foundation: makeDoor(
    'foundation',
    'Foundation & Grantmaker',
    'Open your grantmaking and grantee rooms',
    'Publish RFPs and review live grantee assertions without portal copy-paste.',
    'Open foundation workspace',
    'owner',
    'foundation_grantee_room',
    ['org_record:read', 'grants:outcomes_read', 'finance:summary_read'],
  ),
  corporate: makeDoor(
    'corporate',
    'Corporate CSR & Social Impact',
    'Open your CSR matching and volunteer hub',
    'Configure matching rules, stage team volunteer shift holds, and verify AB 488 status.',
    'Open CSR workspace',
    'owner',
    'corporate_csr_partner',
    ['volunteers:shift_holds', 'csr:matching_grants', 'compliance:ab488_read'],
  ),
  donor: makeDoor(
    'donor',
    'Donor & Volunteer',
    'Open your giving and volunteer ledger',
    'Track recurring gifts, verified volunteer hours, and consolidated tax receipts.',
    'Open donor workspace',
    'owner',
    'donor_stewardship',
    ['giving:receipts_read', 'volunteers:hours_read', 'impact:updates_read'],
  ),
  beneficiary: makeDoor(
    'beneficiary',
    'Program Pass Holder',
    'Open your Mind Light Pass',
    'Check MCC-bounded grocery, transit, and utility allowances with zero PII stored.',
    'Open Mind Light Pass',
    'owner',
    'beneficiary_program_pass',
    ['pass:allowance_read', 'pass:mcc_check'],
  ),
};

export function isRoleDoorKind(value: unknown): value is RoleDoorKind {
  return typeof value === 'string' && ROLE_DOOR_SET.has(value.trim().toLowerCase());
}

export function parseRoleDoorQuery(
  input: string | URLSearchParams | null | undefined,
): RoleDoorKind {
  if (!input) return 'nonprofit';
  if (input instanceof URLSearchParams) {
    const paramVal = (input.get('type') ?? input.get('door') ?? input.get('role') ?? '')
      .trim()
      .toLowerCase();
    if (paramVal === 'funder') return 'foundation';
    return isRoleDoorKind(paramVal) ? paramVal : 'nonprofit';
  }
  const trimmed = input.trim();
  const raw =
    trimmed.includes('=') || trimmed.startsWith('?')
      ? (() => {
          const qs = new URLSearchParams(trimmed.replace(/^\?/, ''));
          return qs.get('type') ?? qs.get('door') ?? qs.get('role') ?? '';
        })()
      : trimmed;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'funder') return 'foundation';
  return isRoleDoorKind(normalized) ? normalized : 'nonprofit';
}

export function buildPrincipalSlug(displayName: string, userId: string): string {
  const base = displayName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  const suffix =
    userId
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase()
      .slice(0, 8) || 'seed0001';
  return `${base || 'principal'}-${suffix}`;
}

export async function hashInviteTokenSha256(rawToken: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(rawToken.trim()),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function resolveRoleDoorBootstrap(params: {
  typeParam?: string | URLSearchParams | null;
  inviteToken?: string | null;
}): RoleDoorResolution {
  const door = parseRoleDoorQuery(params.typeParam);
  const descriptor = ROLE_DOOR_DESCRIPTORS[door];
  const sanitizedInviteToken = params.inviteToken?.trim() || null;
  return {
    door,
    bootstrapMode: descriptor.bootstrapMode,
    targetPath: descriptor.landingPath,
    requiresEinClaim: descriptor.requiresEinClaim,
    trapsInEinClaim: false,
    seedsCsrPolicy: door === 'corporate',
    acceptsInviteToken: door !== 'nonprofit' && sanitizedInviteToken !== null,
    sanitizedInviteToken,
    descriptor,
  };
}
