import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const approvalBadge = vi.fn();
const inboxState = vi.fn();
const prefetchSpy = vi.hoisted(() => vi.fn());
const orgFlags = vi.hoisted(() => ({ genesis: false, store: false, preview: false }));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string) => {
    if (key === 'workspace.genesis') return orgFlags.genesis;
    if (key === 'workspace.store') return orgFlags.store;
    if (key === 'phil.workspace_preview') return orgFlags.preview;
    return false;
  },
}));

vi.mock('./v8CardPrefetch', () => ({
  prefetchV8WorkspacePage: (...args: unknown[]) => prefetchSpy(...args),
}));
vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@features/phil', () => {
  const navPill = (
    id: string,
    label: string,
    railGroup?: string,
    railOrder?: number,
    hidden?: boolean,
  ) => ({
    id,
    label,
    icon: ({ size = 16 }: { size?: number }) => (
      <svg data-testid="nav-icon" width={size} height={size} />
    ),
    railGroup,
    railOrder,
    hidden,
  });
  return {
    WORKSPACE_NAV_PILLS: [
      navPill('home', 'Home', 'primary', 0),
      navPill('phil', 'Phil', undefined, undefined, true),
      navPill('grants', 'Grants', 'primary', 4),
      navPill('donors', 'Donors', 'primary', 2),
      navPill('discovery-map', 'Giving Map'),
      navPill('programs', 'Programs', 'primary', 3),
      navPill('financials', 'Finances', 'primary', 1),
      navPill('events', 'Events'),
      navPill('campaigns', 'Campaigns'),
      navPill('team', 'Team'),
      navPill('verification', 'Compliance'),
    ],
    useWorkspacePhilSignals: () => ({ tabSignals: {} }),
    usePhilApprovalBadge: () => approvalBadge(),
    philApprovalBadgeTitle: (s: { count: number; error: boolean }, fb: string): string =>
      s.error || s.count === 0 ? fb : `${fb} (${s.count})`,
  };
});
vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({ t: (k: string, o?: { defaultValue?: string }) => o?.defaultValue ?? k }),
}));
// The real inbox door mounts in the rail footer; only its data hook is stubbed,
// so this suite proves where the door sits and what it shows.
vi.mock('@features/phil-inbox/usePhilInbox', () => ({ usePhilInbox: () => inboxState() }));
vi.mock('../v2/DashboardFrame/components/UserMenu', () => ({
  default: () => null,
}));
vi.mock('@components/ui', async () => {
  const { OrgLogo } =
    await vi.importActual<typeof import('@components/ui/OrgLogo')>('@components/ui/OrgLogo');
  return { OrgLogo };
});
vi.mock('@components/ui/AnimatedBadge', () => ({
  AnimatedBadge: ({
    count,
    className,
    style,
  }: {
    count: number;
    className?: string;
    style?: Record<string, string>;
  }) => (
    <span data-testid="badge" className={className} style={style}>
      {count}
    </span>
  ),
}));

import v8Styles from './v8Rail.module.css';
import { V8SceneRail } from './V8SceneRail';

const quietApprovals = { count: 0, routedToViewer: 0, loading: false, error: false };
const quietInbox = {
  notices: [] as Array<{ id: string; readAt: string | null }>,
  unread: 0,
  loading: false,
  error: false,
  ready: true,
  scope: 'org-1',
  setRead: vi.fn(),
  markAllRead: vi.fn(),
};
const baseProps = {
  activeTab: 'home',
  setActiveTab: vi.fn(),
  allowedTabs: null,
  orgLogoUrl: null,
  orgName: 'Bay Youth Garden',
  orgLocation: 'Oakland, CA',
  onOpenMemory: vi.fn(),
  onOpenChats: vi.fn(),
};
const pillIds = () =>
  Array.from(document.querySelectorAll('[data-walkthrough-anchor]')).map((el) =>
    el.getAttribute('data-walkthrough-anchor'),
  );

beforeEach(() => {
  window.localStorage.clear();
  orgFlags.genesis = false;
  orgFlags.store = false;
  orgFlags.preview = false;
  approvalBadge.mockReturnValue(quietApprovals);
  inboxState.mockReturnValue(quietInbox);
  vi.clearAllMocks();
});

describe('V8SceneRail', () => {
  it('renders 5 primary pages in v8 order, org location, More, footer, and custom workspaces', async () => {
    approvalBadge.mockReturnValue({ ...quietApprovals, count: 2 });
    inboxState.mockReturnValue({
      ...quietInbox,
      notices: [
        { id: 'n1', readAt: null },
        { id: 'n2', readAt: null },
        { id: 'n3', readAt: null },
      ],
      unread: 3,
    });
    const setActiveTab = vi.fn();
    const onOpenMemory = vi.fn();
    const onOpenSettings = vi.fn();
    const events: Array<{ id: string; label: string } | null> = [];
    const onWs = (e: Event) =>
      events.push((e as CustomEvent<{ id: string; label: string } | null>).detail);
    window.addEventListener('ml-custom-workspace-changed', onWs);

    render(
      <V8SceneRail
        {...baseProps}
        populatedTabs={['home']}
        badges={{ campaigns: 2 }}
        setActiveTab={setActiveTab}
        onOpenMemory={onOpenMemory}
        onOpenSettings={onOpenSettings}
      />,
    );

    expect(await screen.findByTestId('grid-nav-home')).toHaveAttribute('data-cw', 'home');
    expect(pillIds()).toEqual(['home', 'financials', 'grants', 'donors', 'programs']);
    expect(screen.getByTestId('grid-nav-finances')).toHaveTextContent('Finances');
    expect(screen.getByText('Oakland, CA')).toBeInTheDocument();

    const trigger = screen.getByTestId('grid-new-ws');
    fireEvent.click(trigger);
    fireEvent.keyDown(await screen.findByTestId('grid-new-sheet'), { key: 'Escape' });
    expect(screen.queryByTestId('grid-new-sheet')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.change(await screen.findByTestId('grid-new-name'), {
      target: { value: 'Food Pantry' },
    });
    fireEvent.click(screen.getByTestId('grid-new-create'));
    expect(setActiveTab).toHaveBeenCalledWith('programs');
    expect(screen.getByTestId('grid-nav-custom:programs:food-pantry')).toHaveAttribute(
      'data-cw',
      'programs',
    );
    expect(events).toEqual([{ id: 'custom:programs:food-pantry', label: 'Food Pantry' }]);
    fireEvent.click(screen.getByTestId('grid-nav-donors'));
    expect(window.localStorage.getItem('ml_active_custom_workspace_v1')).toBeNull();

    fireEvent.click(screen.getByTestId('scene-rail-more'));
    expect(pillIds()).toContain('campaigns');
    expect(screen.queryByTestId('scene-rail-chats')).toBeNull();
    const memory = screen.getByTestId('scene-rail-memory');
    const inbox = screen.getByTestId('scene-rail-inbox');
    const settings = screen.getByTestId('scene-rail-settings');
    expect(memory.compareDocumentPosition(inbox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(inbox.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(inbox.className).toBe(memory.className);
    expect(inbox).toHaveAccessibleName('Inbox (3 unread)');
    expect(inbox.querySelector('svg')).toHaveAttribute('width', '14');
    expect(inbox.querySelector('[data-testid="badge"]')).toHaveTextContent('3');
    fireEvent.click(memory);
    expect(onOpenMemory).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('scene-rail-settings'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('scene-rail-phone-menu'));
    expect(screen.getByTestId('scene-rail-phone-bar').parentElement).toHaveAttribute(
      'data-phone-open',
      'true',
    );
    window.removeEventListener('ml-custom-workspace-changed', onWs);
  });

  it('marks itself as navbar and renders custom org logo, Harbor Civic Arts demo logo, or monogram fallback', () => {
    const { rerender } = render(
      <V8SceneRail {...baseProps} orgLogoUrl="https://example.org/org-logo.png" />,
    );
    const nav = screen.getByTestId('workspace-navbar');
    expect(nav).toHaveAttribute('data-role', 'navbar');
    const logoBox = screen.getByTestId('v8-rail-org-logo');
    const img = logoBox.querySelector('img');
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute('src', 'https://example.org/org-logo.png');

    rerender(
      <V8SceneRail {...baseProps} orgLogoUrl={null} orgName="Harbor Civic Arts & Youth Center" />,
    );
    const harborImg = screen.getByTestId('v8-rail-org-logo').querySelector('img');
    expect(harborImg).not.toBeNull();
    expect(harborImg?.getAttribute('src')).toContain('data:image/svg+xml');

    rerender(<V8SceneRail {...baseProps} orgLogoUrl={null} orgName="Bay Youth Garden" />);
    expect(screen.getByTestId('v8-rail-org-logo').querySelector('img')).toBeNull();
    expect(screen.getByTestId('v8-rail-org-logo')).toHaveTextContent('B');
  });

  it('keeps Finances green and Donors rose on the rail tile glyph', () => {
    render(<V8SceneRail {...baseProps} />);
    const finances = screen.getByTestId('grid-nav-finances');
    const donors = screen.getByTestId('grid-nav-donors');
    expect(finances.style.getPropertyValue('--v8r-accent')).toBe('#22c55e');
    expect(donors.style.getPropertyValue('--v8r-accent')).toBe('#db2777');
    const css = readFileSync('src/features/dashboard/v8-rail/v8Rail.module.css', 'utf8');
    const glyph = 'color: var(--v8r-accent-deep, var(--v8r-accent, var(--v8r-muted)));';
    expect(css.split(glyph).length - 1).toBe(2);
  });

  it('renders More items smaller in their respective colors and lets users drag them into top-level workspaces', () => {
    render(<V8SceneRail {...baseProps} />);
    fireEvent.click(screen.getByTestId('scene-rail-more'));

    const eventsBtn = screen.getByTestId('grid-nav-events');
    const campaignsBtn = screen.getByTestId('grid-nav-campaigns');
    const teamBtn = screen.getByTestId('grid-nav-team');
    const complianceBtn = screen.getByTestId('grid-nav-verification');

    for (const [btn, cw] of [
      [eventsBtn, 'events'],
      [campaignsBtn, 'campaigns'],
      [teamBtn, 'team'],
      [complianceBtn, 'verification'],
    ] as const) {
      expect(btn).toHaveAttribute('data-cw', cw);
      expect(btn).toHaveAttribute('data-rail-group', 'more');
      expect(btn.className).toContain(v8Styles.riMore);
      expect(btn.querySelector('[data-testid="nav-icon"]')).toHaveAttribute('width', '12');
      expect(btn.getAttribute('draggable')).toBe('true');
    }

    const accents = [eventsBtn, campaignsBtn, teamBtn, complianceBtn].map((btn) =>
      btn.style.getPropertyValue('--v8r-accent'),
    );
    expect(new Set(accents).size).toBe(4);

    // Drag Events from More onto Grants in top-level workspaces
    const grantsBtn = screen.getByTestId('grid-nav-grants');
    fireEvent.dragStart(eventsBtn);
    fireEvent.dragOver(grantsBtn);
    fireEvent.drop(grantsBtn);
    fireEvent.dragEnd(eventsBtn);

    const promotedEvents = screen.getByTestId('grid-nav-events');
    expect(promotedEvents).toHaveAttribute('data-rail-group', 'primary');
    expect(promotedEvents.className).not.toContain(v8Styles.riMore);
    expect(promotedEvents.querySelector('[data-testid="nav-icon"]')).toHaveAttribute('width', '14');

    // Drag Campaigns from More onto the primary container group
    const primaryGroup = screen.getByTestId('v8-rail-primary-group');
    const currentCampaigns = screen.getByTestId('grid-nav-campaigns');
    fireEvent.dragStart(currentCampaigns);
    fireEvent.dragOver(primaryGroup);
    fireEvent.drop(primaryGroup);
    fireEvent.dragEnd(currentCampaigns);

    expect(screen.getByTestId('grid-nav-campaigns')).toHaveAttribute('data-rail-group', 'primary');

    // Drag Programs from primary onto More button to demote it
    const programsBtn = screen.getByTestId('grid-nav-programs');
    const moreBtn = screen.getByTestId('scene-rail-more');
    fireEvent.dragStart(programsBtn);
    fireEvent.dragOver(moreBtn);
    fireEvent.drop(moreBtn);
    fireEvent.dragEnd(programsBtn);

    expect(screen.getByTestId('grid-nav-programs')).toHaveAttribute('data-rail-group', 'more');
    expect(screen.getByTestId('grid-nav-programs').className).toContain(v8Styles.riMore);

    // Close More and verify the top-level nav bar order includes promoted items
    fireEvent.click(moreBtn);
    expect(pillIds()).toEqual(['home', 'financials', 'events', 'grants', 'donors', 'campaigns']);
    const saved = JSON.parse(
      window.localStorage.getItem('ml_rail_toolkit_v1:Bay Youth Garden') ?? '{}',
    ) as { primaryOrder?: string[]; moreOrder?: string[] };
    expect(saved.primaryOrder).toEqual([
      'home',
      'financials',
      'events',
      'grants',
      'donors',
      'campaigns',
    ]);
    expect(saved.moreOrder).toEqual(['team', 'verification', 'programs']);
  });

  it('warms target V8 workspace page on pill pointer enter and focus when orgId is present', () => {
    render(<V8SceneRail {...baseProps} orgId="np-1" />);

    fireEvent.pointerEnter(screen.getByTestId('grid-nav-grants'));
    expect(prefetchSpy).toHaveBeenCalledWith(null, 'np-1', 'grants');

    fireEvent.focus(screen.getByTestId('grid-nav-finances'));
    expect(prefetchSpy).toHaveBeenCalledWith(null, 'np-1', 'financials');
  });

  it('colors each workspace tab notification badge with its workspace badge palette instead of uniform black', () => {
    render(
      <V8SceneRail
        {...baseProps}
        badges={{
          financials: 3,
          grants: 2,
          donors: 1,
          programs: 4,
          campaigns: 5,
        }}
      />,
    );

    const financesBtn = screen.getByTestId('grid-nav-finances');
    const grantsBtn = screen.getByTestId('grid-nav-grants');
    const donorsBtn = screen.getByTestId('grid-nav-donors');
    const programsBtn = screen.getByTestId('grid-nav-programs');
    const moreBtn = screen.getByTestId('scene-rail-more');

    expect(financesBtn.style.getPropertyValue('--v8r-badge-bg')).toBe('#15803d');
    expect(grantsBtn.style.getPropertyValue('--v8r-badge-bg')).toBe('#7e22ce');
    expect(donorsBtn.style.getPropertyValue('--v8r-badge-bg')).toBe('#be185d');
    expect(programsBtn.style.getPropertyValue('--v8r-badge-bg')).toBe('#0f766e');

    for (const [btn, expectedCount] of [
      [financesBtn, '3'],
      [grantsBtn, '2'],
      [donorsBtn, '1'],
      [programsBtn, '4'],
    ] as const) {
      const badge = btn.querySelector('[data-testid="badge"]');
      expect(badge).not.toBeNull();
      expect(badge).toHaveTextContent(expectedCount);
      expect(badge?.className).toContain(v8Styles.v8WorkspaceBadge);
    }

    const moreBadge = moreBtn.querySelector('[data-testid="badge"]') as HTMLElement | null;
    expect(moreBadge).not.toBeNull();
    expect(moreBadge).toHaveTextContent('5');
    expect(moreBadge?.className).toContain(v8Styles.v8WorkspaceBadge);
    expect(moreBadge?.style.getPropertyValue('--v8r-badge-bg')).toBe('#1d4ed8');

    fireEvent.click(moreBtn);
    const campaignsBtn = screen.getByTestId('grid-nav-campaigns');
    expect(campaignsBtn.style.getPropertyValue('--v8r-badge-bg')).toBe('#1d4ed8');
    expect(campaignsBtn.querySelector('[data-testid="badge"]')?.className).toContain(
      v8Styles.v8WorkspaceBadge,
    );
  });

  it('condenses the sidebar to an icon rail via header button, edge rail, shortcut, and custom event', () => {
    render(<V8SceneRail {...baseProps} badges={{ donors: 1 }} onOpenSettings={vi.fn()} />);
    const dock = screen.getByTestId('workspace-navbar').parentElement;
    const toggle = screen.getByTestId('scene-rail-collapse');
    const edgeToggle = screen.getByTestId('scene-rail-edge-toggle');

    expect(dock).toHaveAttribute('data-collapsed', 'false');
    expect(toggle).toHaveAttribute('aria-label', 'Condense sidebar');
    expect(screen.getByTestId('grid-nav-grants')).not.toHaveAttribute('title');

    fireEvent.click(toggle);
    expect(dock).toHaveAttribute('data-collapsed', 'true');
    expect(window.localStorage.getItem('ml_v8_rail_collapsed_v1')).toBe('1');
    expect(toggle).toHaveAttribute('aria-label', 'Expand sidebar');
    expect(screen.getByTestId('grid-nav-grants')).toHaveAttribute('aria-label', 'Grants');
    expect(screen.getByTestId('grid-nav-grants')).toHaveAttribute('title', 'Grants');

    fireEvent.click(edgeToggle);
    expect(dock).toHaveAttribute('data-collapsed', 'false');
    expect(window.localStorage.getItem('ml_v8_rail_collapsed_v1')).toBeNull();

    // Cmd+B / Ctrl+B toggles when not focused in an editable field
    fireEvent.keyDown(window, { key: 'b', metaKey: true });
    expect(dock).toHaveAttribute('data-collapsed', 'true');

    const input = document.createElement('input');
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: 'b', metaKey: true });
    expect(dock).toHaveAttribute('data-collapsed', 'true');
    input.remove();

    fireEvent.keyDown(window, { key: 'b', ctrlKey: true });
    expect(dock).toHaveAttribute('data-collapsed', 'false');

    act(() => {
      window.dispatchEvent(new CustomEvent('ml:v8-rail-toggle', { detail: { collapsed: true } }));
    });
    expect(dock).toHaveAttribute('data-collapsed', 'true');

    act(() => {
      window.dispatchEvent(new CustomEvent('ml:v8-rail-toggle'));
    });
    expect(dock).toHaveAttribute('data-collapsed', 'false');

    const css = readFileSync('src/features/dashboard/v8-rail/v8Rail.module.css', 'utf8');
    expect(css).toContain('.v8WorkspaceBadge');
    expect(css).toMatch(/\.v8Dock\[data-collapsed='true'\]\s+\.v8WorkspaceBadge/);
  });

  it('supports right-clicking a custom workspace to recolor, rename via modal, and delete', async () => {
    const setActiveTab = vi.fn();
    render(<V8SceneRail {...baseProps} activeTab="programs" setActiveTab={setActiveTab} />);

    fireEvent.click(screen.getByTestId('grid-new-ws'));
    fireEvent.change(await screen.findByTestId('grid-new-name'), {
      target: { value: 'Case Management' },
    });
    fireEvent.click(screen.getByTestId('grid-new-create'));

    const pill = await screen.findByTestId('grid-nav-custom:programs:case-management');
    expect(pill).not.toHaveAttribute('title');

    // Right-click custom pill and change color swatch
    fireEvent.contextMenu(pill, { clientX: 90, clientY: 220 });
    expect(
      await screen.findByRole('menu', { name: 'Case Management workspace actions' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('context-swatch-donors'));
    expect(pill).toHaveAttribute('data-color-id', 'donors');
    expect(pill.style.getPropertyValue('--v8r-accent')).toBe('#db2777');

    // Right-click again and click Rename workspace: modal stays mounted after menu closes
    fireEvent.contextMenu(pill, { clientX: 90, clientY: 220 });
    fireEvent.click(await screen.findByTestId('rail-ctx-rename'));
    const renameInput = await screen.findByTestId('rail-rename-input');
    fireEvent.change(renameInput, { target: { value: 'Harbor Case Desk' } });
    fireEvent.click(screen.getByTestId('rail-rename-save'));
    expect(pill).toHaveTextContent('Harbor Case Desk');

    // Right-click and delete workspace
    fireEvent.contextMenu(pill, { clientX: 90, clientY: 220 });
    fireEvent.click(await screen.findByTestId('rail-ctx-delete'));
    expect(screen.queryByTestId('grid-nav-custom:programs:case-management')).toBeNull();
    expect(setActiveTab).toHaveBeenLastCalledWith('home');
  });

  it('gates the Genesis popover behind workspace.genesis and tabs behind workspace.store', async () => {
    const { rerender } = render(<V8SceneRail {...baseProps} orgId="np-1" />);
    const trigger = screen.getByTestId('grid-new-ws');
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');

    fireEvent.click(trigger);
    await screen.findByTestId('grid-new-sheet');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();

    orgFlags.genesis = true;
    orgFlags.store = true;
    rerender(<V8SceneRail {...baseProps} orgId="np-1" />);
    expect(screen.getByRole('dialog', { name: 'New workspace' })).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'How to start' })).toBeInTheDocument();
  });

  describe('Phil workspace preview (phil.workspace_preview)', () => {
    const preview = (detail: Record<string, unknown>) =>
      act(() => {
        window.dispatchEvent(new CustomEvent('mindlight:workspace-preview', { detail }));
      });
    const openPage = (detail: Record<string, unknown>) =>
      act(() => {
        window.dispatchEvent(new CustomEvent('mindlight:open-workspace-page', { detail }));
      });
    const seedVolunteers = () =>
      window.localStorage.setItem(
        'ml_rail_toolkit_v1:Bay Youth Garden',
        JSON.stringify({
          primaryOrder: [],
          moreOrder: [],
          customWorkspaces: [
            {
              id: 'custom:programs:volunteers',
              label: 'Volunteers',
              baseWorkspace: 'programs',
              pageId: 'page-9',
              group: 'primary',
              colorId: 'programs',
            },
          ],
        }),
      );

    it('flag off: renders exactly as before and ignores both preview events', () => {
      seedVolunteers();
      const setActiveTab = vi.fn();
      const { container } = render(<V8SceneRail {...baseProps} setActiveTab={setActiveTab} />);
      const before = container.innerHTML;
      preview({ open: true, cardId: 'card-1', name: 'Volunteers', colorId: 'programs' });
      openPage({ pageId: 'page-9', title: 'Volunteers', tab: 'programs' });
      expect(screen.queryByTestId('v8-rail-ghost-entry')).toBeNull();
      expect(container.innerHTML).toBe(before);
      expect(setActiveTab).not.toHaveBeenCalled();
    });

    it('flag on: shows a dashed ghost at the end of the primary group until the preview closes', () => {
      orgFlags.preview = true;
      render(<V8SceneRail {...baseProps} />);
      expect(screen.queryByTestId('v8-rail-ghost-entry')).toBeNull();

      preview({ open: true, cardId: 'card-1', name: 'Volunteers', colorId: 'programs' });
      const ghost = screen.getByTestId('v8-rail-ghost-entry');
      expect(ghost).toHaveClass(v8Styles.riGhost);
      expect(ghost).toHaveAccessibleName('Volunteers, draft workspace, not created yet');
      expect(ghost.tagName).toBe('DIV');
      expect(ghost.querySelector('button, a, input')).toBeNull();
      const group = screen.getByTestId('v8-rail-primary-group');
      expect(group.lastElementChild).toBe(ghost);
      expect(pillIds()).toEqual(['home', 'financials', 'grants', 'donors', 'programs']);

      preview({ open: false, cardId: 'other-card' });
      expect(screen.getByTestId('v8-rail-ghost-entry')).toBeInTheDocument();
      preview({ open: false, cardId: 'card-1' });
      expect(screen.queryByTestId('v8-rail-ghost-entry')).toBeNull();
    });

    it('flag on: opens the created page by pageId the way a rail click does', () => {
      orgFlags.preview = true;
      seedVolunteers();
      const setActiveTab = vi.fn();
      render(<V8SceneRail {...baseProps} activeTab="programs" setActiveTab={setActiveTab} />);
      const pill = screen.getByTestId('grid-nav-custom:programs:volunteers');
      expect(pill).not.toHaveAttribute('aria-current');
      openPage({ pageId: 'page-9', title: 'Volunteers', tab: 'programs' });
      expect(setActiveTab).toHaveBeenCalledWith('programs');
      expect(pill).toHaveAttribute('aria-current', 'page');
    });
  });
});
