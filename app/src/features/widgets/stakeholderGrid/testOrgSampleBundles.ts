/**
 * Assembles populated live-shaped `StakeholderRoomLiveBundle` fixtures for the
 * Mind Light Test Nonprofit 6-discipline switcher (`D-2026-10-06a`).
 * Zero `any`, zero em dashes.
 */
import type { WorkspaceStakeholderKind } from '@api';
import type { StakeholderRoomLiveBundle } from './stakeholderCardProjections';
import { BENEFICIARY_SAMPLE_METRICS } from './testOrgSampleMetricsBeneficiary';
import { CORPORATE_SAMPLE_METRICS } from './testOrgSampleMetricsCorporate';
import { FOUNDATION_SAMPLE_METRICS } from './testOrgSampleMetricsFoundation';
import { GOVERNANCE_SAMPLE_METRICS } from './testOrgSampleMetricsGovernance';
import { OVERSIGHT_SAMPLE_METRICS } from './testOrgSampleMetricsOversight';
import { PARTNER_SAMPLE_METRICS } from './testOrgSampleMetricsPartners';
import { attachSampleStencilPayloads } from './testOrgSampleStencilBuilders';
import { GOVERNANCE_SAMPLE_STENCILS } from './testOrgSampleStencilsGovernance';
import { PARTNERS_SAMPLE_STENCILS } from './testOrgSampleStencilsPartners';

const ISO = '2026-12-06T18:30:00.000Z';

const ALL_PREVIEW_METRICS = attachSampleStencilPayloads(
  {
    ...GOVERNANCE_SAMPLE_METRICS,
    ...OVERSIGHT_SAMPLE_METRICS,
    ...PARTNER_SAMPLE_METRICS,
    ...CORPORATE_SAMPLE_METRICS,
    ...FOUNDATION_SAMPLE_METRICS,
    ...BENEFICIARY_SAMPLE_METRICS,
  },
  { ...GOVERNANCE_SAMPLE_STENCILS, ...PARTNERS_SAMPLE_STENCILS },
);

export function buildTestOrgSampleBundle(
  kind: WorkspaceStakeholderKind,
  nonprofitId: string,
  orgName: string | null,
): StakeholderRoomLiveBundle {
  const safeNpId = nonprofitId || 'mind-light-test-nonprofit';
  const npTitle = orgName || 'Mind Light Test Nonprofit';
  const principalId = `test-preview-principal-${kind}`;

  return {
    principalKind: kind,
    layouts: [],
    customWorkspaces: [
      {
        id: `cw-${kind}-1`,
        workspaceScopeId: safeNpId,
        scopeKind: 'nonprofit',
        slug: `${kind}-q4-brief`,
        label: `${npTitle} Q4 Operating Pack`,
        iconName: 'Sparkles',
        colorId: 'gold',
        sourceMode: 'describe',
        schemaColumns: [],
        provenanceSummary: '2 custom V8 cards composed with Phil from verified records',
        sortOrder: 0,
        createdBy: 'test-preview-user',
        createdAt: ISO,
        updatedAt: ISO,
      },
    ],
    storeRows: [],
    memberships: [
      {
        id: `mem-${kind}-1`,
        principalId,
        userId: 'test-preview-user',
        roleTier: 'owner',
        title: 'Lead Steward',
        isDefault: true,
        status: 'active',
        createdAt: ISO,
        principal: {
          id: principalId,
          principalKind: kind,
          displayName: npTitle,
          slug: `preview-${kind}`,
          linkedNonprofitId: kind === 'nonprofit' || kind === 'board' ? safeNpId : null,
          ein: '94-3910422',
          domain: 'mindlight.studio',
          metadata: {},
          createdBy: null,
          createdAt: ISO,
          updatedAt: ISO,
        },
      },
      {
        id: `mem-${kind}-2`,
        principalId,
        userId: 'test-preview-approver',
        roleTier: 'approver',
        title: 'Compliance Reviewer',
        isDefault: false,
        status: 'active',
        createdAt: ISO,
        principal: null,
      },
    ],
    bilateralGrants: [
      {
        id: 'grant-preview-fnd',
        grantorNonprofitId: safeNpId,
        granteePrincipalId: principalId,
        relationshipKind:
          kind === 'board'
            ? 'board_fiduciary'
            : kind === 'foundation'
              ? 'foundation_grantee_room'
              : kind === 'corporate'
                ? 'corporate_csr_partner'
                : kind === 'donor'
                  ? 'donor_stewardship'
                  : 'beneficiary_program_pass',
        grantedScopes: ['financials.summary', 'grants.milestones', 'compliance.ab488'],
        status: 'active',
        expiresAt: null,
        createdBy: null,
        createdAt: ISO,
      },
      {
        id: 'grant-preview-corp',
        grantorNonprofitId: safeNpId,
        granteePrincipalId: 'corp-partner-1',
        relationshipKind: 'corporate_csr_partner',
        grantedScopes: ['volunteers.shifts', 'csr.matching'],
        status: 'active',
        expiresAt: null,
        createdBy: null,
        createdAt: ISO,
      },
    ],
    csrPolicy: {
      id: 'csr-policy-preview-1',
      principal_id: principalId,
      tenant_id: safeNpId,
      annual_pool_cents: 15_000_000,
      deployed_cents: 8_450_000,
      match_ratio: 1.0,
      per_employee_cap_cents: 500_000,
      team_grant_auto_limit_cents: 250_000,
      cover_processing_fees: true,
      require_ca_ab488_verified: true,
      slack_team_id: 'T09MINDLIGHT',
      mcp_enabled: true,
      created_at: ISO,
      updated_at: ISO,
      deleted_at: null,
    },
    shiftHolds: [
      {
        id: 'hold-preview-1',
        corporate_principal_id: 'test-preview-principal-corporate',
        nonprofit_id: safeNpId,
        tenant_id: safeNpId,
        opportunity_id: 'opp-sat-pantry',
        shift_title: 'Saturday Pantry Sorting (Oakland Bay 2)',
        shift_starts_at: '2026-12-13T17:00:00.000Z',
        spots_held: 14,
        staged_grant_cents: 350_000,
        source_channel: 'phil',
        ab488_verified: true,
        status: 'staged',
        governed_action_id: 'act-hold-1',
        requested_by: 'test-preview-user',
        approved_by: null,
        hold_expires_at: '2026-12-12T17:00:00.000Z',
        receipt_digest: null,
        created_at: ISO,
        updated_at: ISO,
        deleted_at: null,
      },
      {
        id: 'hold-preview-2',
        corporate_principal_id: 'test-preview-principal-corporate',
        nonprofit_id: safeNpId,
        tenant_id: safeNpId,
        opportunity_id: 'opp-reading-lab',
        shift_title: 'Youth Reading Lab Mentors',
        shift_starts_at: '2026-12-17T23:00:00.000Z',
        spots_held: 8,
        staged_grant_cents: 200_000,
        source_channel: 'web',
        ab488_verified: true,
        status: 'approved',
        governed_action_id: 'act-hold-2',
        requested_by: 'test-preview-user',
        approved_by: 'test-preview-approver',
        hold_expires_at: null,
        receipt_digest: 'sha256:9f82c41e',
        created_at: ISO,
        updated_at: ISO,
        deleted_at: null,
      },
    ],
    rfps: [
      {
        id: 'rfp-preview-1',
        foundation_principal_id: 'test-preview-principal-foundation',
        tenant_id: safeNpId,
        title: '2027 California Community Food & Literacy Resilience Fund',
        program_area: 'Food & Youth',
        total_pool_cents: 75_000_000,
        min_award_cents: 2_500_000,
        max_award_cents: 15_000_000,
        due_at: '2027-01-31T23:59:59.000Z',
        status: 'open',
        eligibility_criteria: { state: 'CA', require_ab488: true },
        created_at: ISO,
        updated_at: ISO,
        deleted_at: null,
      },
      {
        id: 'rfp-preview-2',
        foundation_principal_id: 'test-preview-principal-foundation',
        tenant_id: safeNpId,
        title: 'East Bay Emergency Utility & Family Stability Initiative',
        program_area: 'Stability',
        total_pool_cents: 50_000_000,
        min_award_cents: 2_000_000,
        max_award_cents: 10_000_000,
        due_at: '2027-02-28T23:59:59.000Z',
        status: 'open',
        eligibility_criteria: { state: 'CA', require_ab488: true },
        created_at: ISO,
        updated_at: ISO,
        deleted_at: null,
      },
    ],
    granteeProjection: {
      foundation_principal_id: 'test-preview-principal-foundation',
      nonprofit_id: safeNpId,
      grant_id: 'grant-mlf-014',
      granted_scopes: ['financials.summary', 'grants.milestones', 'compliance.ab488'],
      grant_expires_at: null,
      assertions: [
        {
          id: 'assert-1',
          field_key: 'households_served_q4',
          entity_domain: 'programs',
          value_scalar: '1420',
          value_structured: null,
          confidence: 1,
          verification_level: 'ledger_verified',
          observed_at: ISO,
          source_system: 'mindlight_intake_qr',
        },
        {
          id: 'assert-2',
          field_key: 'ca_ab488_standing',
          entity_domain: 'compliance',
          value_scalar: 'good_standing',
          value_structured: null,
          confidence: 1,
          verification_level: 'registry_verified',
          observed_at: ISO,
          source_system: 'ca_ag_registry',
        },
      ],
      financial_summary: {
        nonprofit_id: safeNpId,
        nonprofit_name: 'Mind Light Test Nonprofit',
        ein: '94-3910422',
        fiscal_year: 2026,
        annual_revenue: 940_000,
        annual_expenses: 815_000,
        net_assets: 412_800,
        restricted_funds_cents: 14_440_000,
        unrestricted_funds_cents: 26_840_000,
        active_fund_count: 4,
      },
      projected_at: ISO,
    },
    passAllowances: [
      {
        id: 'pass-preview-4812',
        beneficiary_principal_id: 'test-preview-principal-beneficiary',
        sponsoring_nonprofit_id: safeNpId,
        tenant_id: safeNpId,
        program_label: 'Alameda Family Food & Transit Pass',
        allowed_mcc_categories: ['grocery', 'transit', 'utility'],
        allowance_cents: 35_000,
        remaining_cents: 24_500,
        pass_status: 'active',
        expires_at: '2027-03-31T23:59:59.000Z',
        zero_pii_attestation: true,
        created_at: ISO,
        updated_at: ISO,
        deleted_at: null,
      },
    ],
    previewMetrics: ALL_PREVIEW_METRICS,
  };
}
