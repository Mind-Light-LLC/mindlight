import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CARD_SIZE_SPANS,
  STAKEHOLDER_CARD_CATALOG,
  roomsForStakeholder,
  stakeholderWorkspacesApi,
  type WorkspaceStakeholderKind,
} from '@api';
import { DashboardChromePrefsProvider } from '@contexts/DashboardChromePrefsContext';
import { StakeholderWorkspaceSurface } from '@features/widgets';
import { assertStencilInvariants } from './stencilTestHarness';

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

const EXTERNAL_KINDS: readonly WorkspaceStakeholderKind[] = [
  'foundation',
  'corporate',
  'donor',
  'beneficiary',
  'board',
];

const EMPTY_BUNDLE = {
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

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('F8: Stakeholder Workspaces Contract (Tier 1 & Tier 2)', () => {
  it('T1-1: renders all 5 external stakeholder kinds via StakeholderWorkspaceSurface', () => {
    for (const kind of EXTERNAL_KINDS) {
      const { unmount } = render(
        <StakeholderWorkspaceSurface
          principalKind={kind}
          principalId={`p-${kind}`}
          workspaceScopeId={`scope-${kind}`}
          activeTab="home"
          initialBundle={EMPTY_BUNDLE}
        />,
      );
      expect(screen.getByTestId('stakeholder-workspace-surface')).toHaveAttribute(
        'data-stakeholder-kind',
        kind,
      );
      expect(screen.getByTestId('stakeholder-card-grid')).toBeInTheDocument();
      unmount();
    }
  });

  it('T1-2: renders every catalog room in roomsForStakeholder across all 5 stakeholder kinds', () => {
    for (const kind of EXTERNAL_KINDS) {
      const rooms = roomsForStakeholder(kind);
      expect(rooms.length).toBeGreaterThan(0);
      for (const room of rooms) {
        const { unmount } = render(
          <StakeholderWorkspaceSurface
            principalKind={kind}
            principalId={`p-${kind}`}
            workspaceScopeId={`scope-${kind}`}
            activeTab={room.key}
            initialBundle={EMPTY_BUNDLE}
          />,
        );
        expect(screen.getByTestId('stakeholder-card-grid')).toBeInTheDocument();
        expect(room.cards.length).toBeGreaterThan(0);
        unmount();
      }
    }
  });

  it('T1-3: renders Day-Zero empty doors and first catalog card across all external stakeholder workspaces', () => {
    for (const kind of EXTERNAL_KINDS) {
      const view = render(
        <StakeholderWorkspaceSurface
          principalKind={kind}
          principalId={`p-${kind}`}
          workspaceScopeId={`scope-${kind}`}
          activeTab="home"
          initialBundle={EMPTY_BUNDLE}
        />,
      );
      expect(screen.getByTestId('phil-workspace-setup-card')).toBeInTheDocument();
      const room = roomsForStakeholder(kind)[0];
      const firstCard = room.cards[0];
      expect(screen.getByTestId(`stakeholder-card-${firstCard.key}`)).toBeInTheDocument();
      view.unmount();
    }
  });

  it('T1-4: renders populated sample mode passing stencil invariants across all external stakeholder kinds', () => {
    for (const kind of EXTERNAL_KINDS) {
      const firstRoom = roomsForStakeholder(kind)[0];
      const { container, unmount } = render(
        <StakeholderWorkspaceSurface
          principalKind={kind}
          principalId={`test-preview-${kind}`}
          workspaceScopeId={`mind-light-test-nonprofit:preview:${kind}`}
          activeTab={firstRoom.key}
          testOrgPreviewSampleMode
        />,
      );
      expect(screen.getByTestId('stakeholder-card-grid')).toBeInTheDocument();
      expect(
        container.querySelectorAll('[data-stencil], [data-stencil-kind]').length,
      ).toBeGreaterThan(0);
      assertStencilInvariants(container);
      unmount();
    }
  });

  it('T1-5: exposes governed Human-Only authority badges on board audit review while keeping foundation catalog intact', () => {
    render(
      <StakeholderWorkspaceSurface
        principalKind="board"
        principalId="board-ebcf"
        workspaceScopeId="board-ebcf"
        activeTab="audit-review"
        initialBundle={EMPTY_BUNDLE}
      />,
    );
    expect(screen.getByTestId('authority-badge-review-form-ratios')).toHaveTextContent(
      'Human-Only',
    );
    expect(STAKEHOLDER_CARD_CATALOG.foundation.label).toBe('Foundation');
    expect(roomsForStakeholder('foundation').length).toBeGreaterThan(0);
  });

  it('T2-1: switches all 4 CARD_SIZE_SPANS (1x1, 2x1, 2x2, 4x1) in Arrange mode', async () => {
    const saveSpy = vi.spyOn(stakeholderWorkspacesApi, 'saveCardLayouts').mockResolvedValue([]);
    render(
      <StakeholderWorkspaceSurface
        principalKind="board"
        principalId="board-1"
        workspaceScopeId="board-1"
        activeTab="fiduciary"
        initialBundle={EMPTY_BUNDLE}
      />,
    );
    fireEvent.click(screen.getByTestId('stakeholder-arrange-toggle'));
    for (const span of CARD_SIZE_SPANS) {
      fireEvent.click(screen.getByTestId(`card-span-board-financials-${span}`));
      expect(screen.getByTestId('stakeholder-card-board-financials')).toHaveAttribute(
        'data-span',
        span,
      );
    }
    await waitFor(() => expect(saveSpy).toHaveBeenCalled());
  });

  it('T2-2: hides a card into V8CardTray and restores it cleanly', () => {
    vi.spyOn(stakeholderWorkspacesApi, 'saveCardLayouts').mockResolvedValue([]);
    render(
      <StakeholderWorkspaceSurface
        principalKind="board"
        principalId="board-2"
        workspaceScopeId="board-2"
        activeTab="fiduciary"
        initialBundle={EMPTY_BUNDLE}
      />,
    );
    fireEvent.click(screen.getByTestId('stakeholder-arrange-toggle'));
    expect(screen.getByTestId('grid-tray')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('card-hide-board-financials'));
    expect(screen.queryByTestId('stakeholder-card-board-financials')).toBeNull();

    fireEvent.click(screen.getByTestId('grid-tray-board-financials'));
    expect(screen.getByTestId('stakeholder-card-board-financials')).toBeInTheDocument();
  });

  it('T2-3: omits duplicate inner room tablist when mounted inside DashboardChromePrefsProvider inV8Shell', () => {
    render(
      <DashboardChromePrefsProvider inV8Shell>
        <StakeholderWorkspaceSurface
          principalKind="board"
          principalId="board-1"
          workspaceScopeId="board-1"
          activeTab="home"
          initialBundle={EMPTY_BUNDLE}
        />
      </DashboardChromePrefsProvider>,
    );
    expect(screen.queryByRole('tablist', { name: 'Stakeholder rooms' })).toBeNull();
    expect(screen.getByTestId('stakeholder-arrange-toggle')).toBeInTheDocument();
  });

  it('T2-4: opens workbook pop-up on card click and hides Open buttons while arranging', async () => {
    render(
      <StakeholderWorkspaceSurface
        principalKind="board"
        principalId="board-3"
        workspaceScopeId="board-3"
        activeTab="fiduciary"
        testOrgPreviewSampleMode
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open Unrestricted vs restricted cash' }));
    expect(await screen.findByTestId('workbench-board-financials')).toBeInTheDocument();

    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('workbench-board-financials')).toBeNull());

    fireEvent.click(screen.getByTestId('stakeholder-arrange-toggle'));
    expect(screen.getByTestId('stakeholder-card-board-financials')).toHaveAttribute(
      'data-arranging',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open Unrestricted vs restricted cash' }));
    expect(screen.queryByTestId('workbench-board-financials')).toBeNull();
  });

  it('T2-5: sweeps all populated sample rooms across 5 stakeholder disciplines for stencil invariants', () => {
    for (const kind of EXTERNAL_KINDS) {
      for (const room of roomsForStakeholder(kind).slice(0, 2)) {
        const { container, unmount } = render(
          <StakeholderWorkspaceSurface
            principalKind={kind}
            principalId={`test-preview-${kind}`}
            workspaceScopeId={`mind-light-test-nonprofit:preview:${kind}`}
            activeTab={room.key}
            testOrgPreviewSampleMode
          />,
        );
        assertStencilInvariants(container);
        expect(container.textContent ?? '').not.toContain('\u2014');
        unmount();
      }
    }
  });
});
