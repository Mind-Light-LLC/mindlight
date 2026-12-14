import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearinghouseApi,
  corporateCsrLiveApi,
  foundationGmsApi,
  stakeholderPrincipalsApi,
  stakeholderWorkspacesApi,
  type CorporateEmployeeRosterRow,
  type FoundationGrantAward,
} from '@api';
import {
  EMPTY_STAKEHOLDER_BUNDLE,
  deriveStakeholderCardData,
  resolvePlainProvenanceLabel,
  useRoomCardArrangement,
  useStakeholderRoomData,
} from './useStakeholderRoomData';

const SAMPLE_AWARD: FoundationGrantAward = {
  id: 'award-live-1',
  foundation_principal_id: 'fnd-1',
  nonprofit_id: 'np-1',
  rfp_id: null,
  submission_id: null,
  advised_fund_id: null,
  tenant_id: 'fnd-1',
  award_number: 'FND-2026-01',
  award_title: 'Oakland Pantry Operating Award',
  award_amount_cents: 50_000_000,
  disbursed_cents: 25_000_000,
  restriction_type: 'program_restricted',
  grant_start_date: '2026-01-01',
  grant_end_date: '2026-12-31',
  status: 'active',
  agreement_signed_at: '2026-01-10T00:00:00Z',
  approved_by: 'u-1',
  accepted_by: 'u-2',
  reporting_requirements: [],
  source_system: 'mindlight',
  source_record_id: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  deleted_at: null,
};

const SAMPLE_EMPLOYEE: CorporateEmployeeRosterRow = {
  id: 'emp-live-1',
  corporate_principal_id: 'corp-1',
  tenant_id: 'corp-1',
  employee_email: 'maya@acme.org',
  display_name: 'Maya Lin',
  department: 'Engineering',
  annual_match_cap_cents: 500_000,
  matched_ytd_cents: 250_000,
  vto_allowance_hours: 16,
  vto_used_hours: 8,
  is_active: true,
  slack_user_id: 'U1',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  deleted_at: null,
};

function stubSharedRoomLoaders() {
  vi.spyOn(stakeholderWorkspacesApi, 'listCardLayouts').mockResolvedValue([]);
  vi.spyOn(stakeholderWorkspacesApi, 'listCustomWorkspaces').mockResolvedValue([]);
  vi.spyOn(stakeholderPrincipalsApi, 'listMyPrincipalMemberships').mockResolvedValue({
    data: [],
    error: null,
  });
  vi.spyOn(stakeholderPrincipalsApi, 'listBilateralGrantsForPrincipal').mockResolvedValue({
    data: [],
    error: null,
  });
}

describe('useStakeholderRoomData', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hydrates from initialBundle without firing network queries', () => {
    expect(typeof deriveStakeholderCardData).toBe('function');
    expect(typeof resolvePlainProvenanceLabel).toBe('function');
    expect(typeof useRoomCardArrangement).toBe('function');
    const { result } = renderHook(() =>
      useStakeholderRoomData({
        principalKind: 'foundation',
        principalId: 'prin-1',
        workspaceScopeId: 'prin-1',
        targetNonprofitId: null,
        roomKey: 'home',
        initialBundle: EMPTY_STAKEHOLDER_BUNDLE,
      }),
    );

    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.bundle.rfps).toEqual([]);
  });

  it('loads live foundationGmsApi bundles for foundation rooms and fails soft on table errors', async () => {
    stubSharedRoomLoaders();
    vi.spyOn(clearinghouseApi, 'listFoundationGrantRfps').mockResolvedValue({
      data: [],
      error: null,
    });
    vi.spyOn(foundationGmsApi, 'listFoundationRfpSubmissions').mockResolvedValue({
      data: [],
      error: null,
    });
    vi.spyOn(foundationGmsApi, 'listFoundationApplicationReviews').mockResolvedValue({
      data: null,
      error: new Error('table not migrated yet'),
    });
    vi.spyOn(foundationGmsApi, 'listFoundationAdvisedFunds').mockResolvedValue({
      data: [],
      error: null,
    });
    vi.spyOn(foundationGmsApi, 'listFoundationGrantAwards').mockResolvedValue({
      data: [SAMPLE_AWARD],
      error: null,
    });
    vi.spyOn(foundationGmsApi, 'listFoundationGrantTranches').mockResolvedValue({
      data: [],
      error: null,
    });
    vi.spyOn(foundationGmsApi, 'listFoundationSiteVisits').mockRejectedValue(
      new Error('network blip'),
    );
    vi.spyOn(foundationGmsApi, 'listBilateralClarificationThreads').mockResolvedValue({
      data: [],
      error: null,
    });

    const { result } = renderHook(() =>
      useStakeholderRoomData({
        principalKind: 'foundation',
        principalId: 'fnd-1',
        workspaceScopeId: 'fnd-1',
        targetNonprofitId: null,
        roomKey: 'home',
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.bundle.principalKind).toBe('foundation');
    expect(result.current.bundle.foundationGms?.awards).toHaveLength(1);
    expect(result.current.bundle.foundationGms?.reviews).toEqual([]);
    expect(result.current.bundle.foundationGms?.siteVisits).toEqual([]);
    expect(result.current.bundle.corporateCsr).toBeNull();
  });

  it('loads live corporateCsrLiveApi bundles for corporate rooms and fails soft on table errors', async () => {
    stubSharedRoomLoaders();
    vi.spyOn(clearinghouseApi, 'getCorporateCsrPolicy').mockResolvedValue({
      data: null,
      error: null,
    });
    vi.spyOn(clearinghouseApi, 'listTeamVolunteerShiftHolds').mockResolvedValue({
      data: [],
      error: null,
    });
    vi.spyOn(corporateCsrLiveApi, 'listCorporateEmployeeRoster').mockResolvedValue({
      data: [SAMPLE_EMPLOYEE],
      error: null,
    });
    vi.spyOn(corporateCsrLiveApi, 'listCorporateMatchRequests').mockResolvedValue({
      data: null,
      error: new Error('empty table'),
    });
    vi.spyOn(corporateCsrLiveApi, 'listCorporatePayoutBatches').mockRejectedValue(
      new Error('offline'),
    );
    vi.spyOn(corporateCsrLiveApi, 'listCorporateVolunteerLogs').mockResolvedValue({
      data: [],
      error: null,
    });

    const { result } = renderHook(() =>
      useStakeholderRoomData({
        principalKind: 'corporate',
        principalId: 'corp-1',
        workspaceScopeId: 'corp-1',
        targetNonprofitId: null,
        roomKey: 'home',
        displayOrgName: 'Acme Corp',
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.bundle.principalKind).toBe('corporate');
    expect(result.current.bundle.corporateCsr?.corporateName).toBe('Acme Corp');
    expect(result.current.bundle.corporateCsr?.employees).toHaveLength(1);
    expect(result.current.bundle.corporateCsr?.matchRequests).toEqual([]);
    expect(result.current.bundle.corporateCsr?.payoutBatches).toEqual([]);
    expect(result.current.bundle.foundationGms).toBeNull();
  });
});
