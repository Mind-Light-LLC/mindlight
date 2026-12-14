/**
 * @module api/domains/stakeholderOnboarding/roleDoorOnboardingApi
 *
 * Fast 30-second principal provisioning across `board | foundation | corporate |
 * donor | beneficiary` doors while preserving `/onboarding` EIN claim for `nonprofit`.
 */

import { api } from '../../client';
import {
  ROLE_DOOR_DESCRIPTORS,
  buildPrincipalSlug,
  hashInviteTokenSha256,
  isRoleDoorKind,
  parseRoleDoorQuery,
  resolveRoleDoorBootstrap,
} from './roleDoorCatalog';
import type {
  FastRoleDoorProvisionInput,
  FastRoleDoorProvisionResult,
  ProvisionedBilateralGrantRecord,
  ProvisionedCsrPolicyRecord,
  ProvisionedMembershipRecord,
  ProvisionedPrincipalRecord,
} from './types';

export {
  ROLE_DOOR_DESCRIPTORS,
  buildPrincipalSlug,
  hashInviteTokenSha256,
  isRoleDoorKind,
  parseRoleDoorQuery,
  resolveRoleDoorBootstrap,
};

interface AcceptedInviteRpcPayload {
  invite_id?: unknown;
  principal_id?: unknown;
  grant_id?: unknown;
  relationship_kind?: unknown;
  granted_scopes?: unknown;
}

function toError(err: unknown): Error {
  if (err instanceof Error) return err;
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return new Error(err.message);
  }
  return new Error(String(err));
}

async function acceptInviteIntoBilateralGrant(params: {
  inviteToken: string;
  principalId: string;
}): Promise<{ data: ProvisionedBilateralGrantRecord | null; error: Error | null }> {
  const token = params.inviteToken.trim();
  if (token.length < 32 || token.length > 256) {
    return { data: null, error: new Error('Invite token must be between 32 and 256 characters.') };
  }

  const rpcRes = await api.rpc('accept_stakeholder_invite_link', {
    p_token: token,
    p_principal_id: params.principalId,
  });
  if (rpcRes.error || !rpcRes.data || typeof rpcRes.data !== 'object') {
    return { data: null, error: toError(rpcRes.error ?? 'Failed to accept invite link.') };
  }

  const payload = rpcRes.data as AcceptedInviteRpcPayload;
  const grantId = typeof payload.grant_id === 'string' ? payload.grant_id : null;
  if (!grantId) {
    return { data: null, error: null };
  }

  const grantRes = await api.get('bilateral_workspace_grants', grantId);
  if (grantRes.error || !grantRes.data) {
    return { data: null, error: toError(grantRes.error ?? 'Failed to read bilateral grant.') };
  }
  return { data: grantRes.data as ProvisionedBilateralGrantRecord, error: null };
}

export async function provisionRoleDoorPrincipal(
  input: FastRoleDoorProvisionInput,
): Promise<{ data: FastRoleDoorProvisionResult | null; error: Error | null }> {
  try {
    if (input.door === 'nonprofit') {
      const linked = input.linkedNonprofitId?.trim() || null;
      return {
        data: {
          door: 'nonprofit',
          bootstrapMode: 'ein_claim_onboarding',
          landingPath: '/onboarding',
          workspaceScopeId: linked,
          targetNonprofitId: linked,
          principal: null,
          membership: null,
          bilateralGrant: null,
          csrPolicy: null,
        },
        error: null,
      };
    }

    const userId = input.userId.trim();
    const displayName = input.displayName.trim();
    if (!userId || !displayName) {
      return { data: null, error: new Error('userId and displayName are required.') };
    }

    const descriptor = ROLE_DOOR_DESCRIPTORS[input.door];
    const metadata: Record<string, unknown> =
      input.door === 'beneficiary'
        ? { zero_pii_attestation: true, onboarding_door: 'beneficiary' }
        : { ...(input.metadata ?? {}), onboarding_door: input.door };

    const principalRes = await api.create('stakeholder_principals', {
      principal_kind: input.door,
      display_name: displayName,
      slug: input.slug?.trim() || buildPrincipalSlug(displayName, userId),
      linked_nonprofit_id: null,
      ein: input.ein?.trim() || null,
      domain: input.domain?.trim().toLowerCase() || null,
      metadata,
      created_by: userId,
    });
    if (principalRes.error || !principalRes.data) {
      return {
        data: null,
        error: toError(principalRes.error ?? 'Failed to provision stakeholder principal.'),
      };
    }
    const principal = principalRes.data as ProvisionedPrincipalRecord;

    const membershipRes = await api.create('principal_memberships', {
      principal_id: principal.id,
      user_id: userId,
      role_tier: 'owner',
      title: input.title?.trim() || descriptor.label,
      is_default: true,
      status: 'active',
    });
    if (membershipRes.error || !membershipRes.data) {
      return {
        data: null,
        error: toError(membershipRes.error ?? 'Failed to provision principal membership.'),
      };
    }

    let bilateralGrant: ProvisionedBilateralGrantRecord | null = null;
    if (input.inviteToken?.trim()) {
      const inviteOutcome = await acceptInviteIntoBilateralGrant({
        inviteToken: input.inviteToken,
        principalId: principal.id,
      });
      if (inviteOutcome.error) return { data: null, error: inviteOutcome.error };
      bilateralGrant = inviteOutcome.data;
    }

    let csrPolicy: ProvisionedCsrPolicyRecord | null = null;
    if (input.door === 'corporate') {
      const csrRes = await api.upsert(
        'corporate_csr_policies',
        {
          principal_id: principal.id,
          annual_pool_cents: Math.max(0, Math.trunc(input.annualPoolCents ?? 0)),
          deployed_cents: 0,
          match_ratio: 1,
          per_employee_cap_cents: 200000,
          team_grant_auto_limit_cents: 250000,
          cover_processing_fees: true,
          require_ca_ab488_verified: true,
          slack_team_id: null,
          mcp_enabled: false,
        },
        { onConflict: 'principal_id' },
      );
      if (csrRes.error || !csrRes.data) {
        return { data: null, error: toError(csrRes.error ?? 'Failed to seed default CSR policy.') };
      }
      csrPolicy = csrRes.data as ProvisionedCsrPolicyRecord;
    }

    const targetNonprofitId = bilateralGrant?.grantor_nonprofit_id ?? null;
    return {
      data: {
        door: input.door,
        bootstrapMode: 'fast_principal_provision',
        landingPath: '/dashboard',
        workspaceScopeId: targetNonprofitId ?? principal.id,
        targetNonprofitId,
        principal,
        membership: membershipRes.data as ProvisionedMembershipRecord,
        bilateralGrant,
        csrPolicy,
      },
      error: null,
    };
  } catch (err) {
    return { data: null, error: toError(err) };
  }
}

export const roleDoorOnboardingApi = {
  descriptors: ROLE_DOOR_DESCRIPTORS,
  parseRoleDoorQuery,
  resolveRoleDoorBootstrap,
  provisionRoleDoorPrincipal,
  hashInviteTokenSha256,
  buildPrincipalSlug,
};
