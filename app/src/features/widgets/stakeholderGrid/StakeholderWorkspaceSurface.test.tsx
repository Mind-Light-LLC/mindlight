import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKSPACE_STAKEHOLDER_KINDS, roomsForStakeholder, stakeholderWorkspacesApi } from '@api';
import { DashboardChromePrefsProvider } from '@contexts/DashboardChromePrefsContext';
import { StakeholderPhilActionHost } from '@features/phil';
import { StakeholderWorkspaceSurface } from './StakeholderWorkspaceSurface';
import type { StakeholderRoomLiveBundle } from './useStakeholderRoomData';

const toastMock = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  permission: vi.fn(),
  partial: vi.fn(),
};

vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMock,
}));

const EMPTY_LIVE_BUNDLE: Partial<StakeholderRoomLiveBundle> = {
  layouts: [],
  customWorkspaces: [],
  storeRows: [],
  memberships: [],
  bilateralGrants: [],
  csrPolicy: null,
  shiftHolds: [],
  rfps: [],
  granteeProjection: null,
  passAllowances: [],
};

describe('StakeholderWorkspaceSurface', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders Day-Zero setup doors and catalog action cards across all stakeholder workspaces', () => {
    for (const kind of WORKSPACE_STAKEHOLDER_KINDS) {
      const { container, unmount } = render(
        <StakeholderWorkspaceSurface
          principalKind={kind}
          principalId={`p-${kind}`}
          workspaceScopeId={`scope-${kind}`}
          activeTab="home"
          initialBundle={EMPTY_LIVE_BUNDLE}
        />,
      );
      expect(screen.getByTestId('stakeholder-workspace-surface')).toHaveAttribute(
        'data-stakeholder-kind',
        kind,
      );
      expect(screen.getByTestId('phil-workspace-setup-card')).toBeInTheDocument();
      expect(
        container.querySelectorAll(
          '[data-testid^="stakeholder-card-"]:not([data-testid="stakeholder-card-grid"])',
        ).length,
      ).toBeGreaterThan(0);
      unmount();
    }
  });

  it('renders populated Board fiduciary charts and quiet provenance badges', () => {
    render(
      <>
        <StakeholderWorkspaceSurface
          principalKind="board"
          principalId="board-oak"
          workspaceScopeId="mind-light-test-nonprofit:preview:board"
          targetNonprofitId="mind-light-test-nonprofit"
          orgName="Oak Street Community Services"
          activeTab="fiduciary"
          testOrgPreviewSampleMode
        />
        <StakeholderPhilActionHost
          workspaceScopeId="mind-light-test-nonprofit:preview:board"
          principalName="Oak Street Community Services"
        />
      </>,
    );

    expect(screen.getByTestId('stakeholder-card-board-financials')).toHaveAttribute(
      'data-span',
      '2x2',
    );
    expect(screen.getByTestId('stakeholder-card-board-reserve-floor')).toHaveAttribute(
      'data-span',
      '2x1',
    );

    const badge = screen.getByTestId('provenance-badge-board-financials');
    fireEvent.click(badge);
    expect(screen.getByTestId('phil-citation-drawer')).toBeInTheDocument();
  });

  it('supports Arrange span resizing and V8CardTray hide/restore persisted via stakeholderWorkspacesApi', async () => {
    const saveSpy = vi.spyOn(stakeholderWorkspacesApi, 'saveCardLayouts').mockResolvedValue([]);

    render(
      <StakeholderWorkspaceSurface
        principalKind="board"
        principalId="board-oak"
        workspaceScopeId="board-oak"
        activeTab="fiduciary"
        initialBundle={EMPTY_LIVE_BUNDLE}
      />,
    );

    fireEvent.click(screen.getByTestId('stakeholder-arrange-toggle'));
    expect(screen.getByTestId('grid-tray')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('card-span-board-financials-4x1'));
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(
        'board-oak',
        'fiduciary',
        expect.arrayContaining([
          expect.objectContaining({
            cardKey: 'board-financials',
            sizeSpan: '4x1',
            hidden: false,
          }),
        ]),
      );
    });
    expect(screen.getByTestId('stakeholder-card-board-financials')).toHaveAttribute(
      'data-span',
      '4x1',
    );

    fireEvent.click(screen.getByTestId('card-hide-board-financials'));
    expect(screen.queryByTestId('stakeholder-card-board-financials')).toBeNull();

    fireEvent.click(screen.getByTestId('grid-tray-board-financials'));
    expect(screen.getByTestId('stakeholder-card-board-financials')).toBeInTheDocument();
  });

  it('persists card reshaping across Board tab switches in :preview: scopes via localStorage without Supabase RLS calls', () => {
    window.localStorage.clear();
    const saveSpy = vi.spyOn(stakeholderWorkspacesApi, 'saveCardLayouts').mockResolvedValue([]);

    const { rerender } = render(
      <StakeholderWorkspaceSurface
        principalKind="board"
        principalId="test-preview-principal-board"
        workspaceScopeId="mind-light-test-nonprofit:preview:board"
        activeTab="fiduciary"
        testOrgPreviewSampleMode
      />,
    );

    expect(screen.getByTestId('stakeholder-card-board-financials')).toHaveAttribute(
      'data-span',
      '2x2',
    );
    fireEvent.click(screen.getByTestId('stakeholder-arrange-toggle'));
    fireEvent.click(screen.getByTestId('card-span-board-financials-4x1'));
    expect(screen.getByTestId('stakeholder-card-board-financials')).toHaveAttribute(
      'data-span',
      '4x1',
    );
    expect(saveSpy).not.toHaveBeenCalled();

    rerender(
      <StakeholderWorkspaceSurface
        principalKind="board"
        principalId="test-preview-principal-board"
        workspaceScopeId="mind-light-test-nonprofit:preview:board"
        activeTab="audit-review"
        testOrgPreviewSampleMode
      />,
    );
    expect(screen.getByTestId('stakeholder-card-review-form-ratios')).toHaveAttribute(
      'data-span',
      '2x2',
    );

    rerender(
      <StakeholderWorkspaceSurface
        principalKind="board"
        principalId="test-preview-principal-board"
        workspaceScopeId="mind-light-test-nonprofit:preview:board"
        activeTab="fiduciary"
        testOrgPreviewSampleMode
      />,
    );
    expect(screen.getByTestId('stakeholder-card-board-financials')).toHaveAttribute(
      'data-span',
      '4x1',
    );
  });

  it('opens CardPopup workbench with PDF preview, plain-English audit pane, and Ask Phil trigger', async () => {
    const openIslandEvents: Event[] = [];
    const onOpenIsland = (ev: Event) => openIslandEvents.push(ev);
    window.addEventListener('ml-open-phil-island', onOpenIsland);

    render(
      <StakeholderWorkspaceSurface
        principalKind="board"
        principalId="board-oak"
        workspaceScopeId="mind-light-test-nonprofit:preview:board"
        targetNonprofitId="mind-light-test-nonprofit"
        orgName="Oak Street Community Services"
        activeTab="fiduciary"
        testOrgPreviewSampleMode
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Unrestricted vs restricted cash' }));

    const workbench = await screen.findByTestId('workbench-board-financials');
    expect(workbench).toBeInTheDocument();
    expect(screen.getByTestId('inspector-records-pane')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('inspector-tab-pdf'));
    expect(screen.getByTestId('inspector-pdf-pane')).toBeInTheDocument();
    expect(screen.getByTestId('packet-preview-sheet')).toHaveAttribute('data-page-size', 'letter');

    fireEvent.click(screen.getByTestId('inspector-tab-audit'));
    const auditPane = screen.getByTestId('inspector-audit-pane');
    expect(auditPane).toHaveTextContent(
      'Active members on both sides of an active workspace grant',
    );
    expect(auditPane.textContent).not.toContain('@api/');
    expect(auditPane.textContent).not.toContain('bilateral_workspace_grants');

    fireEvent.click(screen.getByTestId('ask-phil-card-btn'));
    expect(openIslandEvents.length).toBeGreaterThan(0);
    window.removeEventListener('ml-open-phil-island', onOpenIsland);
  });

  it('applies canonical discipline accent vars, opens 3-tab PDF/Audit/Relay Side Portal, and publishes bounded site grids', async () => {
    render(
      <StakeholderWorkspaceSurface
        principalKind="board"
        principalId="board-oak"
        workspaceScopeId="board-oak"
        orgName="Oak Street Community Services"
        activeTab="audit-review"
        initialBundle={EMPTY_LIVE_BUNDLE}
      />,
    );

    const surface = screen.getByTestId('stakeholder-workspace-surface');
    expect(surface.style.getPropertyValue('--v8-accent')).toBe('#7e22ce');
    expect(surface.style.getPropertyValue('--ml-discipline-spec-hex')).toBe('#6ee7b7');
    expect(screen.getByTestId('stakeholder-room-agent-strip')).toHaveTextContent(
      'Phil 990 & Audit Agent',
    );
    expect(screen.getByTestId('authority-badge-review-form-ratios')).toHaveTextContent(
      'Human-Only',
    );

    fireEvent.click(screen.getByTestId('relay-card-review-form-ratios'));
    expect(await screen.findByTestId('inspector-relay-pane')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('inspector-send-relay-btn'));

    expect(await screen.findByTestId('stakeholder-relay-receipt-banner')).toHaveTextContent(
      'IRS Form 990 Part IX Functional Expense Audit Copy.pdf',
    );

    fireEvent.click(screen.getByTestId('stakeholder-publish-grid-btn'));
    expect(await screen.findByTestId('publish-site-grid-section')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('relay-grid-to-board'));
    expect(screen.getByTestId('stakeholder-relay-receipt-banner')).toHaveTextContent(
      'Send to Board',
    );
  });

  it('omits duplicate inner room tablist when mounted inside V8DashboardFrame chrome (VS-016)', () => {
    render(
      <DashboardChromePrefsProvider inV8Shell>
        <StakeholderWorkspaceSurface
          principalKind="board"
          principalId="board-oak"
          workspaceScopeId="board-oak"
          activeTab="home"
          initialBundle={EMPTY_LIVE_BUNDLE}
        />
      </DashboardChromePrefsProvider>,
    );

    expect(screen.queryByRole('tablist', { name: 'Stakeholder rooms' })).toBeNull();
    expect(screen.getByTestId('stakeholder-arrange-toggle')).toBeInTheDocument();
  });

  it('enforces #ECEAE4 evening ink and workspace-accent primary buttons without #09090b in stakeholderGrid.module.css (VS-004, VS-017)', () => {
    const css = readFileSync(path.join(__dirname, 'stakeholderGrid.module.css'), 'utf8');
    expect(css).toMatch(/--v8-ink:\s*#eceae4;/i);
    expect(css).not.toContain('#09090b');
    expect(css).not.toMatch(/--v8-ink:\s*var\(--scene-ink,\s*#ffffff\)/i);
    expect(css).toContain(
      'background: var(--ml-discipline-fill, var(--wg-accent-deep, var(--v8-accent)));',
    );
  });

  it('applies per-workspace --wg-s1..--wg-s5 palette tokens and marks cards stale when latestRecordUpdatedAtIso is newer', () => {
    const paletteCss = readFileSync(path.join(__dirname, 'stakeholderPalette.module.css'), 'utf8');
    expect(paletteCss).toContain('.palette.palette');
    expect(paletteCss).toContain('--wg-s1:');
    expect(paletteCss).toContain('--wg-s5:');
    expect(paletteCss).toContain("[data-ml-scene='evening']");

    render(
      <StakeholderWorkspaceSurface
        principalKind="board"
        principalId="board-oak"
        workspaceScopeId="mind-light-test-nonprofit:preview:board"
        orgName="Oak Street Community Services"
        activeTab="fiduciary"
        latestRecordUpdatedAtIso="2099-01-01T00:00:00.000Z"
        testOrgPreviewSampleMode
      />,
    );

    expect(screen.getByTestId('stakeholder-card-board-financials')).toHaveAttribute(
      'data-state',
      'stale',
    );
    expect(screen.getAllByTestId('card-stale').length).toBeGreaterThan(0);
  });

  it('applies per-workspace colors for beneficiary rooms and custom workspaces while keeping Beneficiary Home free of action cards and portal section', () => {
    const { rerender } = render(
      <StakeholderWorkspaceSurface
        principalKind="beneficiary"
        principalId="ben-1"
        workspaceScopeId="ben-1"
        orgName="Mind Light Household"
        activeTab="appointments"
        initialBundle={EMPTY_LIVE_BUNDLE}
      />,
    );

    const appointmentsSurface = screen.getByTestId('stakeholder-workspace-surface');
    expect(appointmentsSurface.style.getPropertyValue('--wg-accent')).toBe('#f4703a');
    expect(appointmentsSurface.style.getPropertyValue('--v8-accent')).toBe('#c2410c');
    expect(appointmentsSurface.style.getPropertyValue('--ml-discipline-spec-hex')).toBe('#fb923c');

    rerender(
      <StakeholderWorkspaceSurface
        principalKind="beneficiary"
        principalId="ben-1"
        workspaceScopeId="ben-1"
        orgName="Mind Light Household"
        activeTab="custom:cw-ben-gold"
        customWorkspaceId="cw-ben-gold"
        initialBundle={{
          ...EMPTY_LIVE_BUNDLE,
          customWorkspaces: [
            {
              id: 'cw-ben-gold',
              workspaceScopeId: 'ben-1',
              scopeKind: 'beneficiary',
              slug: 'transit-support',
              label: 'Transit Support',
              iconName: 'Calendar',
              colorId: 'gold',
              sourceMode: 'blank',
              schemaColumns: [],
              provenanceSummary: 'Custom household workspace',
              sortOrder: 0,
              createdBy: 'ben-1',
              createdAt: '2026-12-07T00:00:00.000Z',
              updatedAt: '2026-12-07T00:00:00.000Z',
            },
          ],
        }}
      />,
    );

    const customSurface = screen.getByTestId('stakeholder-workspace-surface');
    expect(customSurface.style.getPropertyValue('--wg-accent')).toBe('#d97706');
    expect(customSurface.style.getPropertyValue('--v8-accent')).toBe('#b45309');

    rerender(
      <StakeholderWorkspaceSurface
        principalKind="beneficiary"
        principalId="ben-1"
        workspaceScopeId="mind-light-test-nonprofit:preview:beneficiary"
        orgName="Mind Light Household"
        activeTab="home"
        testOrgPreviewSampleMode
      />,
    );
    expect(screen.getByTestId('beneficiary-portal-section')).toBeInTheDocument();
    expect(screen.queryByTestId('stakeholder-empty-workspace-well')).toBeNull();
    const firstBeneficiaryCard = roomsForStakeholder('beneficiary')[0].cards[0];
    expect(screen.getByTestId(`stakeholder-card-${firstBeneficiaryCard.key}`)).toBeInTheDocument();
  });
});
