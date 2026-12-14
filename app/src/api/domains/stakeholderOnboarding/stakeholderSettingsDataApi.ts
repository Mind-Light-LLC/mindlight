/**
 * @module api/domains/stakeholderOnboarding/stakeholderSettingsDataApi
 *
 * Typed Settings data readers and writers across all 6 Mind Light stakeholder
 * doors inside the `settings:<panel>` modal contract.
 */

import { api } from '../../client';
import {
  getStakeholderSettingsNavGroups,
  parseSettingsDeepLink,
  toSettingsDeepLink,
} from './settingsNavCatalog';
import type {
  BeneficiaryPassSummaryRecord,
  ChannelAndMcpScopesInput,
  CorporateMatchingRulesInput,
  FoundationRfpSummaryRecord,
  ProvisionedBilateralGrantRecord,
  ProvisionedCsrPolicyRecord,
  ProvisionedMembershipRecord,
  ProvisionedPrincipalRecord,
  StakeholderProfilePatchInput,
  StakeholderSettingsBundle,
} from './types';

export { getStakeholderSettingsNavGroups, parseSettingsDeepLink, toSettingsDeepLink };

function toError(err: unknown): Error {
  if (err instanceof Error) return err;
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return new Error(err.message);
  }
  return new Error(String(err));
}

export async function loadStakeholderSettingsBundle(params: {
  principalId: string;
  userId: string;
}): Promise<{ data: StakeholderSettingsBundle | null; error: Error | null }> {
  try {
    const principalRes = await api.get('stakeholder_principals', params.principalId);
    if (principalRes.error || !principalRes.data) {
      return { data: null, error: toError(principalRes.error ?? 'Principal not found.') };
    }
    const principal = principalRes.data as ProvisionedPrincipalRecord;

    const [membershipsRes, multiHatRes, grantsRes] = await Promise.all([
      api.list(
        'principal_memberships',
        { principal_id: principal.id },
        { orderBy: 'created_at', ascending: true },
      ),
      api.list(
        'principal_memberships',
        { user_id: params.userId },
        { orderBy: 'created_at', ascending: true },
      ),
      principal.principal_kind === 'nonprofit' && principal.linked_nonprofit_id
        ? api.list(
            'bilateral_workspace_grants',
            { grantor_nonprofit_id: principal.linked_nonprofit_id },
            { orderBy: 'created_at', ascending: false },
          )
        : api.list(
            'bilateral_workspace_grants',
            { grantee_principal_id: principal.id },
            { orderBy: 'created_at', ascending: false },
          ),
    ]);

    let csrPolicy: ProvisionedCsrPolicyRecord | null = null;
    if (principal.principal_kind === 'corporate') {
      const csrList = await api.list(
        'corporate_csr_policies',
        { principal_id: principal.id },
        { limit: 1 },
      );
      csrPolicy = ((csrList.data ?? [])[0] as ProvisionedCsrPolicyRecord | undefined) ?? null;
    }

    let foundationRfps: FoundationRfpSummaryRecord[] = [];
    if (principal.principal_kind === 'foundation') {
      const rfpRes = await api.list(
        'foundation_grant_rfps',
        { foundation_principal_id: principal.id },
        { orderBy: 'created_at', ascending: false },
      );
      foundationRfps = (rfpRes.data ?? []) as FoundationRfpSummaryRecord[];
    }

    let passAllowances: BeneficiaryPassSummaryRecord[] = [];
    if (principal.principal_kind === 'beneficiary') {
      const passRes = await api.list(
        'beneficiary_pass_allowances',
        { beneficiary_principal_id: principal.id },
        { orderBy: 'created_at', ascending: false },
      );
      passAllowances = (passRes.data ?? []) as BeneficiaryPassSummaryRecord[];
    } else if (principal.principal_kind === 'nonprofit' && principal.linked_nonprofit_id) {
      const passRes = await api.list(
        'beneficiary_pass_allowances',
        { sponsoring_nonprofit_id: principal.linked_nonprofit_id },
        { orderBy: 'created_at', ascending: false },
      );
      passAllowances = (passRes.data ?? []) as BeneficiaryPassSummaryRecord[];
    }

    return {
      data: {
        principal,
        memberships: (membershipsRes.data ?? []) as ProvisionedMembershipRecord[],
        multiHatMemberships: (multiHatRes.data ?? []) as ProvisionedMembershipRecord[],
        bilateralGrants: (grantsRes.data ?? []) as ProvisionedBilateralGrantRecord[],
        csrPolicy,
        foundationRfps,
        passAllowances,
        navGroups: getStakeholderSettingsNavGroups(principal.principal_kind),
      },
      error: null,
    };
  } catch (err) {
    return { data: null, error: toError(err) };
  }
}

export async function updateStakeholderProfileSettings(
  input: StakeholderProfilePatchInput,
): Promise<{ data: ProvisionedPrincipalRecord | null; error: Error | null }> {
  try {
    const displayName = input.displayName.trim();
    if (!input.principalId.trim() || !displayName) {
      return { data: null, error: new Error('principalId and displayName are required.') };
    }
    const res = await api.update('stakeholder_principals', input.principalId, {
      display_name: displayName,
      domain: input.domain?.trim().toLowerCase() || null,
      ein: input.ein?.trim() || null,
      metadata: input.metadata ?? {},
    });
    if (res.error || !res.data) {
      return { data: null, error: toError(res.error ?? 'Failed to update profile settings.') };
    }
    return { data: res.data as ProvisionedPrincipalRecord, error: null };
  } catch (err) {
    return { data: null, error: toError(err) };
  }
}

export async function upsertCorporateMatchingRules(
  input: CorporateMatchingRulesInput,
): Promise<{ data: ProvisionedCsrPolicyRecord | null; error: Error | null }> {
  try {
    if (
      input.annualPoolCents < 0 ||
      input.perEmployeeCapCents < 0 ||
      input.teamGrantAutoLimitCents < 0
    ) {
      return { data: null, error: new Error('CSR cent amounts must be non-negative.') };
    }
    if (input.matchRatio <= 0 || input.matchRatio > 10) {
      return { data: null, error: new Error('matchRatio must be between 0.01 and 10.00.') };
    }
    const res = await api.upsert(
      'corporate_csr_policies',
      {
        principal_id: input.principalId,
        annual_pool_cents: Math.trunc(input.annualPoolCents),
        match_ratio: input.matchRatio,
        per_employee_cap_cents: Math.trunc(input.perEmployeeCapCents),
        team_grant_auto_limit_cents: Math.trunc(input.teamGrantAutoLimitCents),
        cover_processing_fees: input.coverProcessingFees,
        require_ca_ab488_verified: input.requireCaAb488Verified,
      },
      { onConflict: 'principal_id' },
    );
    if (res.error || !res.data) {
      return { data: null, error: toError(res.error ?? 'Failed to save CSR matching rules.') };
    }
    return { data: res.data as ProvisionedCsrPolicyRecord, error: null };
  } catch (err) {
    return { data: null, error: toError(err) };
  }
}

export async function updateChannelAndMcpScopes(
  input: ChannelAndMcpScopesInput,
): Promise<{ data: ProvisionedPrincipalRecord | null; error: Error | null }> {
  try {
    const sanitizedScopes = Array.from(
      new Set(input.allowedMcpScopes.map((s) => s.trim()).filter(Boolean)),
    );
    const nextMetadata: Record<string, unknown> = {
      ...(input.currentMetadata ?? {}),
      channel_scopes: {
        slackTeamId: input.slackTeamId?.trim() || null,
        mcpEnabled: input.mcpEnabled,
        allowedMcpScopes: sanitizedScopes,
        externalWritesStageToNeedsYou: true,
      },
    };
    if (input.principalKind === 'corporate') {
      const csrUpdate = await api.updateWhere(
        'corporate_csr_policies',
        { principal_id: input.principalId },
        {
          slack_team_id: input.slackTeamId?.trim() || null,
          mcp_enabled: input.mcpEnabled,
        },
      );
      if (csrUpdate.error) return { data: null, error: toError(csrUpdate.error) };
    }
    const res = await api.update('stakeholder_principals', input.principalId, {
      metadata: nextMetadata,
    });
    if (res.error || !res.data) {
      return {
        data: null,
        error: toError(res.error ?? 'Failed to update channel and MCP scopes.'),
      };
    }
    return { data: res.data as ProvisionedPrincipalRecord, error: null };
  } catch (err) {
    return { data: null, error: toError(err) };
  }
}

export async function revokeBilateralGrantFromSettings(params: {
  grantId: string;
  grantorNonprofitId: string;
}): Promise<{ error: Error | null }> {
  try {
    const res = await api.updateWhere(
      'bilateral_workspace_grants',
      { id: params.grantId, grantor_nonprofit_id: params.grantorNonprofitId },
      { status: 'revoked' },
    );
    return { error: res.error ? toError(res.error) : null };
  } catch (err) {
    return { error: toError(err) };
  }
}

export const stakeholderSettingsDataApi = {
  getStakeholderSettingsNavGroups,
  toSettingsDeepLink,
  parseSettingsDeepLink,
  loadStakeholderSettingsBundle,
  updateStakeholderProfileSettings,
  upsertCorporateMatchingRules,
  updateChannelAndMcpScopes,
  revokeBilateralGrantFromSettings,
};
