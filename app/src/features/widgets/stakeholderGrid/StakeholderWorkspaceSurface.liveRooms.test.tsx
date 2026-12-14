import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CorporateEmployeeRosterRow, FoundationGrantAward } from '@api';
import { StakeholderWorkspaceSurface } from './StakeholderWorkspaceSurface';
import { EMPTY_FOUNDATION_GMS_BUNDLE } from './foundationLiveProjections';
import { EMPTY_STAKEHOLDER_BUNDLE } from './useStakeholderRoomData';

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    permission: vi.fn(),
    partial: vi.fn(),
  }),
}));

const LIVE_AWARD: FoundationGrantAward = {
  id: 'aw-1',
  foundation_principal_id: 'fdn-live',
  nonprofit_id: 'np-1',
  rfp_id: null,
  submission_id: null,
  advised_fund_id: null,
  tenant_id: 'fdn-live',
  award_number: 'EBCF-2026-01',
  award_title: 'Oakland Pantry Grant',
  award_amount_cents: 120_000_000,
  disbursed_cents: 60_000_000,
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
  updated_at: '2026-11-20T00:00:00Z',
  deleted_at: null,
};

const LIVE_EMPLOYEE: CorporateEmployeeRosterRow = {
  id: 'emp-1',
  corporate_principal_id: 'corp-live',
  tenant_id: 'corp-live',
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
  updated_at: '2026-12-01T00:00:00Z',
  deleted_at: null,
};

describe('StakeholderWorkspaceSurface live rooms', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders live Foundation and Corporate primary room action cards when live bundles are populated', () => {
    const { container, unmount } = render(
      <StakeholderWorkspaceSurface
        principalKind="foundation"
        principalId="fdn-live"
        workspaceScopeId="fdn-live"
        activeTab="home"
        initialBundle={{
          ...EMPTY_STAKEHOLDER_BUNDLE,
          foundationGms: { ...EMPTY_FOUNDATION_GMS_BUNDLE, awards: [LIVE_AWARD] },
        }}
      />,
    );
    expect(screen.queryByTestId('stakeholder-empty-workspace-well')).toBeNull();
    expect(
      container.querySelectorAll(
        '[data-testid^="stakeholder-card-"]:not([data-testid="stakeholder-card-grid"])',
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('stakeholder-arrange-toggle')).toBeInTheDocument();
    unmount();

    const corpView = render(
      <StakeholderWorkspaceSurface
        principalKind="corporate"
        principalId="corp-live"
        workspaceScopeId="corp-live"
        activeTab="home"
        initialBundle={{
          ...EMPTY_STAKEHOLDER_BUNDLE,
          corporateCsr: {
            corporateName: 'Acme Cloud',
            fiscalYear: 2026,
            policy: null,
            employees: [LIVE_EMPLOYEE],
            matchRequests: [],
            payoutBatches: [],
            volunteerLogs: [],
            shiftHolds: [],
          },
        }}
      />,
    );
    expect(screen.queryByTestId('stakeholder-empty-workspace-well')).toBeNull();
    expect(
      corpView.container.querySelectorAll(
        '[data-testid^="stakeholder-card-"]:not([data-testid="stakeholder-card-grid"])',
      ).length,
    ).toBeGreaterThan(0);
  });

  it('renders action cards and agent strip across secondary rooms for Foundation and Corporate workspaces', () => {
    const { container, unmount } = render(
      <StakeholderWorkspaceSurface
        principalKind="foundation"
        principalId="fdn-live"
        workspaceScopeId="fdn-live"
        activeTab="drawdowns"
        initialBundle={{
          ...EMPTY_STAKEHOLDER_BUNDLE,
          latestRecordUpdatedAtIso: '2026-12-07T00:00:00Z',
          foundationGms: { ...EMPTY_FOUNDATION_GMS_BUNDLE, awards: [LIVE_AWARD] },
        }}
      />,
    );
    expect(screen.queryByTestId('stakeholder-empty-workspace-well')).toBeNull();
    expect(
      container.querySelectorAll(
        '[data-testid^="stakeholder-card-"]:not([data-testid="stakeholder-card-grid"])',
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('stakeholder-room-agent-strip')).toBeInTheDocument();
    unmount();

    const corpView = render(
      <StakeholderWorkspaceSurface
        principalKind="corporate"
        principalId="corp-live"
        workspaceScopeId="corp-live"
        activeTab="channels"
        initialBundle={{
          ...EMPTY_STAKEHOLDER_BUNDLE,
          corporateCsr: {
            corporateName: 'Acme Cloud',
            fiscalYear: 2026,
            policy: null,
            employees: [LIVE_EMPLOYEE],
            matchRequests: [],
            payoutBatches: [],
            volunteerLogs: [],
            shiftHolds: [],
          },
        }}
      />,
    );
    expect(screen.queryByTestId('stakeholder-empty-workspace-well')).toBeNull();
    expect(
      corpView.container.querySelectorAll(
        '[data-testid^="stakeholder-card-"]:not([data-testid="stakeholder-card-grid"])',
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('stakeholder-room-agent-strip')).toBeInTheDocument();
  });
});
