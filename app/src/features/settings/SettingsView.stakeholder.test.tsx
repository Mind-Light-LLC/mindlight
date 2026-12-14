import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiBarrel from '@api';
import type { StakeholderPrincipalContextValue } from '@contexts/StakeholderPrincipalContext';
import { SettingsDialog } from './SettingsDialog';
import { SETTINGS_NAV_GROUPS, getSettingsNavGroupsForStakeholder } from './shell/settingsNavModel';

const toastMock = {
  info: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  permission: vi.fn(),
  partial: vi.fn(),
};

const switchPrincipalMock = vi.fn(async () => true);

const stakeholderState: { value: StakeholderPrincipalContextValue } = {
  value: {
    memberships: [],
    activeMembership: null,
    activePrincipal: null,
    principalKind: null,
    activeRoleTier: null,
    activeGrants: [],
    targetNonprofitId: null,
    workspaceScopeId: null,
    grantedScopes: [],
    switchPrincipal: switchPrincipalMock,
    selectTargetNonprofit: vi.fn(),
    refreshMemberships: vi.fn(async () => undefined),
    isLoading: false,
    error: null,
  },
};

vi.mock('@contexts/StakeholderPrincipalContext', () => ({
  useStakeholderPrincipal: () => stakeholderState.value,
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-stakeholder', email: 'lead@acmecloud.com' } }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    setDashboardTab: vi.fn(),
    dashboardNonprofitId: 'org-1',
    userRole: 'admin',
  }),
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: { id: 'org-1', name: 'Oak Street Community Services' },
    team: [],
    refresh: vi.fn(),
    canManageOrganizationSettings: false,
  }),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMock,
}));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: () => false,
}));

describe('SettingsView stakeholder modal contract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stakeholderState.value = {
      ...stakeholderState.value,
      memberships: [],
      activeMembership: null,
      activePrincipal: null,
      principalKind: null,
      activeRoleTier: null,
      targetNonprofitId: null,
      workspaceScopeId: null,
    };
  });

  afterEach(() => {
    cleanup();
  });

  it('preserves 100% of SETTINGS_NAV_GROUPS for nonprofit and maps tailored tabs for all 5 other stakeholders', () => {
    expect(getSettingsNavGroupsForStakeholder(null)).toBe(SETTINGS_NAV_GROUPS);
    expect(getSettingsNavGroupsForStakeholder('nonprofit')).toBe(SETTINGS_NAV_GROUPS);

    for (const kind of ['board', 'foundation', 'corporate', 'donor', 'beneficiary'] as const) {
      const groups = getSettingsNavGroupsForStakeholder(kind);
      expect(groups.map((g) => g.label)).toEqual([
        'Organization / Charter / CSR Profile',
        'People & Multi-Hat Memberships',
        'Channels, Slack & MCP Scopes',
        'Matching / Grant / Giving Rules',
        'Mind Light Pass & Disbursements',
        'Audit, Provenance & Privacy',
        'Support',
      ]);
    }
  });

  it('renders Corporate CSR Settings tabs, PhilConnectorCard, matching rule persistence, and 1-link invite generation', async () => {
    vi.spyOn(
      apiBarrel.stakeholderSettingsDataApi,
      'loadStakeholderSettingsBundle',
    ).mockResolvedValue({
      data: {
        principal: {
          id: 'corp-acme',
          principal_kind: 'corporate',
          display_name: 'Acme Cloud',
          slug: 'acme-cloud',
          linked_nonprofit_id: null,
          ein: null,
          domain: 'acmecloud.com',
          metadata: {},
          created_by: 'u-stakeholder',
        },
        memberships: [],
        multiHatMemberships: [],
        bilateralGrants: [
          {
            id: 'grant-1',
            grantor_nonprofit_id: 'mind-light-test-nonprofit',
            grantee_principal_id: 'corp-acme',
            relationship_kind: 'corporate_csr_partner',
            granted_scopes: ['shifts:stage'],
            status: 'active',
            expires_at: null,
            created_by: 'u-1',
          },
        ],
        csrPolicy: {
          principal_id: 'corp-acme',
          annual_pool_cents: 50000000,
          deployed_cents: 0,
          match_ratio: 1,
          per_employee_cap_cents: 200000,
          team_grant_auto_limit_cents: 250000,
          cover_processing_fees: true,
          require_ca_ab488_verified: true,
          slack_team_id: 'T-ACME',
          mcp_enabled: true,
        },
        foundationRfps: [],
        passAllowances: [],
        navGroups: apiBarrel.getStakeholderSettingsNavGroups('corporate'),
      },
      error: null,
    });

    const rulesSpy = vi
      .spyOn(apiBarrel.stakeholderSettingsDataApi, 'upsertCorporateMatchingRules')
      .mockResolvedValue({
        data: {
          principal_id: 'corp-acme',
          annual_pool_cents: 75000000,
          deployed_cents: 0,
          match_ratio: 2,
          per_employee_cap_cents: 200000,
          team_grant_auto_limit_cents: 250000,
          cover_processing_fees: true,
          require_ca_ab488_verified: true,
          slack_team_id: 'T-ACME',
          mcp_enabled: true,
        },
        error: null,
      });

    const inviteSpy = vi.spyOn(apiBarrel, 'issueStakeholderInviteLink').mockResolvedValue({
      data: {
        invite: {
          id: 'inv-1',
          issuerNonprofitId: null,
          issuerPrincipalId: 'corp-acme',
          targetPrincipalKind: 'corporate',
          relationshipKind: 'principal_membership',
          grantedScopes: ['workspace:read'],
          invitedEmail: 'partner@acmecloud.com',
          acceptedBy: null,
          acceptedPrincipalId: null,
          expiresAt: '2026-12-12T00:00:00.000Z',
          createdAt: '2026-12-05T00:00:00.000Z',
        },
        token: 'tok-12345678901234567890123456789012',
        inviteUrl:
          'https://mindlight.studio/join?type=corporate&invite=tok-12345678901234567890123456789012',
      },
      error: null,
    });

    stakeholderState.value = {
      ...stakeholderState.value,
      principalKind: 'corporate',
      activeRoleTier: 'owner',
      workspaceScopeId: 'corp-acme',
      targetNonprofitId: 'mind-light-test-nonprofit',
      activePrincipal: {
        id: 'corp-acme',
        principalKind: 'corporate',
        displayName: 'Acme Cloud',
        slug: 'acme-cloud',
        linkedNonprofitId: null,
        ein: null,
        domain: 'acmecloud.com',
        metadata: {},
        createdBy: 'u-stakeholder',
        createdAt: '2026-12-05T00:00:00.000Z',
        updatedAt: '2026-12-05T00:00:00.000Z',
      },
      memberships: [
        {
          id: 'mem-corp',
          principalId: 'corp-acme',
          userId: 'u-stakeholder',
          roleTier: 'owner',
          title: 'CSR Lead',
          isDefault: true,
          status: 'active',
          createdAt: '2026-12-05T00:00:00.000Z',
          principal: {
            id: 'corp-acme',
            principalKind: 'corporate',
            displayName: 'Acme Cloud',
            slug: 'acme-cloud',
            linkedNonprofitId: null,
            ein: null,
            domain: 'acmecloud.com',
            metadata: {},
            createdBy: 'u-stakeholder',
            createdAt: '2026-12-05T00:00:00.000Z',
            updatedAt: '2026-12-05T00:00:00.000Z',
          },
        },
        {
          id: 'mem-board',
          principalId: 'board-oak',
          userId: 'u-stakeholder',
          roleTier: 'member',
          title: 'Treasurer',
          isDefault: false,
          status: 'active',
          createdAt: '2026-12-05T00:00:00.000Z',
          principal: {
            id: 'board-oak',
            principalKind: 'board',
            displayName: 'Oak Street Board',
            slug: 'oak-board',
            linkedNonprofitId: 'mind-light-test-nonprofit',
            ein: null,
            domain: null,
            metadata: {},
            createdBy: 'u-stakeholder',
            createdAt: '2026-12-05T00:00:00.000Z',
            updatedAt: '2026-12-05T00:00:00.000Z',
          },
        },
      ],
      activeMembership: {
        id: 'mem-corp',
        principalId: 'corp-acme',
        userId: 'u-stakeholder',
        roleTier: 'owner',
        title: 'CSR Lead',
        isDefault: true,
        status: 'active',
        createdAt: '2026-12-05T00:00:00.000Z',
      },
    };

    render(<SettingsDialog isOpen onClose={vi.fn()} />);

    expect(
      await screen.findByRole('heading', { name: 'Corporate CSR Profile' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Seats & Multi-Hat Memberships' }));
    const switchBtn = await screen.findByRole('button', { name: 'Switch hat' });
    fireEvent.click(switchBtn);
    expect(switchPrincipalMock).toHaveBeenCalledWith('mem-board');

    fireEvent.click(screen.getByRole('button', { name: /Slack & Bilateral Connectors/ }));
    expect(await screen.findByTestId('phil-connector-card-quickbooks')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Employee Matching & Volunteer Grant Rules' }),
    );
    fireEvent.change(await screen.findByLabelText('Annual CSR pool (USD)'), {
      target: { value: '750000' },
    });
    fireEvent.click(screen.getByTestId('save-csr-rules-btn'));
    await waitFor(() => {
      expect(rulesSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          principalId: 'corp-acme',
          annualPoolCents: 75000000,
        }),
      );
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Audit Trail, Bilateral Grants & Privacy' }),
    );
    fireEvent.click(await screen.findByTestId('issue-stakeholder-invite-btn'));
    await waitFor(() => {
      expect(inviteSpy).toHaveBeenCalled();
    });
    expect(await screen.findByTestId('issued-invite-url')).toHaveTextContent(
      'https://mindlight.studio/join?type=corporate',
    );
  });

  it('renders Zero-PII Mind Light Pass Settings and MCC guardrails for beneficiary principals', async () => {
    stakeholderState.value = {
      ...stakeholderState.value,
      principalKind: 'beneficiary',
      activeRoleTier: 'member',
      workspaceScopeId: 'ben-1',
      activePrincipal: null,
    };

    render(<SettingsDialog isOpen onClose={vi.fn()} panel="vault" />);
    expect(
      await screen.findByRole('heading', { name: 'Mind Light Pass & Disbursements' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check MCC' }));
    expect(screen.getByText(/Authorized for grocery/i)).toBeInTheDocument();
  });
});
