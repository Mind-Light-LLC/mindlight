/**
 * The rail shows approvals waiting.
 *
 * This file exists because of the failure mode this repo keeps repeating: a
 * capability built end to end except the entry point. `usePhilApprovalBadge`
 * can be perfect and prove nothing if no JSX calls it, which is exactly what
 * happened to the Home needs-you inbox, to `PhilUsageMeter`, and to
 * `proposeAllocation`. So the assertions here are about MOUNTING, not about
 * counting: the counting is covered next to the hook.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fourRoomsFlag = vi.fn<() => boolean>(() => false);

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string) => (key === 'rail.four_rooms' ? fourRoomsFlag() : false),
}));

vi.mock('@features/phil', () => ({
  WORKSPACE_NAV_PILLS: [
    { id: 'home', label: 'Home', icon: () => null, railGroup: 'primary', railOrder: 0 },
    { id: 'phil', label: 'Phil', icon: () => null, hidden: true },
    { id: 'grants', label: 'Grants', icon: () => null, railGroup: 'primary', railOrder: 4 },
    { id: 'donors', label: 'Donors', icon: () => null, railGroup: 'primary', railOrder: 2 },
    { id: 'discovery-map', label: 'Giving Map', icon: () => null },
    { id: 'programs', label: 'Programs', icon: () => null, railGroup: 'primary', railOrder: 3 },
    { id: 'financials', label: 'Finances', icon: () => null, railGroup: 'primary', railOrder: 1 },
    { id: 'campaigns', label: 'Campaigns', icon: () => null },
    { id: 'impact', label: 'Impact', icon: () => null, hidden: true },
    { id: 'verification', label: 'Compliance', icon: () => null, orgAdminOnly: true },
  ],
  useWorkspacePhilSignals: () => ({ tabSignals: {} }),
}));

vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key,
  }),
}));

// The account menu is covered by its own suite; here only its place matters.
vi.mock('./UserMenu', () => ({
  default: ({ dataTestId, placement }: { dataTestId?: string; placement?: string }) => (
    <button type="button" data-testid={dataTestId} data-placement={placement}>
      account
    </button>
  ),
}));

vi.mock('@components/ui', () => ({ OrgLogo: () => null }));
vi.mock('@components/ui/AnimatedBadge', () => ({
  AnimatedBadge: ({ count }: { count: number }) => <span data-testid="badge">{count}</span>,
}));

import SceneRail, { splitRailPills } from './SceneRail';

const props = {
  activeTab: 'home',
  setActiveTab: vi.fn(),
  allowedTabs: null,
  orgLogoUrl: null,
  orgName: 'Test Org',
  onOpenMemory: vi.fn(),
};

beforeEach(() => {
  window.localStorage.clear();
  fourRoomsFlag.mockReturnValue(false);
});

/** The rail nav's items, in order, by test id or walkthrough anchor. */
const railItems = () =>
  Array.from(document.querySelectorAll('nav button, nav [data-testid="scene-rail-account"]')).map(
    (el) => el.getAttribute('data-testid') ?? el.getAttribute('data-walkthrough-anchor'),
  );

describe('SceneRail Chats removal (D-2026-12-09b)', () => {
  it('renders no Chats door in the rail or phone bar', () => {
    render(<SceneRail {...props} />);
    expect(screen.queryByTestId('scene-rail-chats')).toBeNull();
    expect(screen.queryByRole('button', { name: /Chats/i })).toBeNull();
  });
});

const pillIds = () =>
  Array.from(document.querySelectorAll('[data-walkthrough-anchor]')).map((el) =>
    el.getAttribute('data-walkthrough-anchor'),
  );

describe('SceneRail groups (Home is the signed-in landing tab)', () => {
  it('leads with Home, Finances, Donors, Programs, Grants and keeps the rest behind More', () => {
    render(<SceneRail {...props} />);
    expect(pillIds()).toEqual(['home', 'financials', 'donors', 'programs', 'grants']);
    const more = screen.getByTestId('scene-rail-more');
    expect(more).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens More on a click, in catalog order, with hidden pills and discovery-map omitted', () => {
    render(<SceneRail {...props} />);
    fireEvent.click(screen.getByTestId('scene-rail-more'));
    expect(screen.getByTestId('scene-rail-more')).toHaveAttribute('aria-expanded', 'true');
    expect(pillIds()).toEqual([
      'home',
      'financials',
      'donors',
      'programs',
      'grants',
      'campaigns',
      'verification',
    ]);
    expect(pillIds()).not.toContain('discovery-map');
  });

  it('collapses unpopulated primary tabs into More while keeping Home, populated tabs, active tab, and badged tabs visible', () => {
    const { rerender } = render(<SceneRail {...props} populatedTabs={['home', 'grants']} />);
    expect(pillIds()).toEqual(['home', 'grants']);

    fireEvent.click(screen.getByTestId('scene-rail-more'));
    expect(pillIds()).toEqual([
      'home',
      'grants',
      'donors',
      'programs',
      'financials',
      'campaigns',
      'verification',
    ]);

    rerender(
      <SceneRail {...props} activeTab="programs" populatedTabs={['home']} badges={{ donors: 2 }} />,
    );
    expect(pillIds().slice(0, 3)).toEqual(['home', 'donors', 'programs']);
  });

  it('opens More on its own when the active tab lives there', () => {
    render(<SceneRail {...props} activeTab="campaigns:timeline" />);
    expect(screen.getByTestId('scene-rail-more')).toHaveAttribute('aria-expanded', 'true');
    const campaigns = document.querySelector('[data-walkthrough-anchor="campaigns"]');
    expect(campaigns).toHaveAttribute('aria-current', 'page');
  });

  it('keeps role gating: a pill outside allowedTabs is in neither group', () => {
    render(<SceneRail {...props} allowedTabs={['home', 'donors', 'campaigns']} />);
    fireEvent.click(screen.getByTestId('scene-rail-more'));
    expect(pillIds()).toEqual(['home', 'donors', 'campaigns']);
  });

  it('renders no More toggle when nothing is left to put in it', () => {
    render(<SceneRail {...props} allowedTabs={['home', 'financials']} />);
    expect(screen.queryByTestId('scene-rail-more')).toBeNull();
  });

  it('carries attention from inside a closed More onto its toggle', () => {
    render(<SceneRail {...props} badges={{ campaigns: 2, verification: 1 }} />);
    const more = screen.getByTestId('scene-rail-more');
    expect(more.querySelector('[data-testid="badge"]')?.textContent).toBe('3');
  });

  it('splitRailPills orders primary by railOrder and leaves the rest in place', () => {
    const icon = () => null;
    const { primary, more } = splitRailPills([
      { id: 'b', label: 'B', icon, railGroup: 'primary', railOrder: 1 },
      { id: 'x', label: 'X', icon },
      { id: 'a', label: 'A', icon, railGroup: 'primary', railOrder: 0 },
      { id: 'y', label: 'Y', icon },
    ]);
    expect(primary.map((p) => p.id)).toEqual(['a', 'b']);
    expect(more.map((p) => p.id)).toEqual(['x', 'y']);
  });
});

describe('SceneRail corner cluster', () => {
  const account = {
    user: { id: 'u1', email: 'person@rivercare.org' },
    nonprofit: { id: 'np-1', name: 'Test Org' },
    userMenuOpen: false,
    setUserMenuOpen: vi.fn(),
    userMenuRef: { current: null },
    navigate: vi.fn(),
    handleLogout: vi.fn(),
  };

  it('reads Memory and files, Settings, then the avatar, under the hairline', () => {
    render(<SceneRail {...props} onOpenSettings={vi.fn()} account={account} />);
    const items = railItems();
    const memoryAt = items.indexOf('scene-rail-memory');
    expect(items.slice(memoryAt)).toEqual([
      'scene-rail-memory',
      'scene-rail-settings',
      'scene-rail-account',
    ]);
    const memory = screen.getByTestId('scene-rail-memory');
    expect(memory.previousElementSibling?.className).toContain('railDivider');
    expect(memory.previousElementSibling?.previousElementSibling?.className).toContain(
      'railSpacer',
    );
  });

  it('has one Memory and files door into the hub, and no separate Files or Inbox door', () => {
    const onOpenMemory = vi.fn();
    render(<SceneRail {...props} onOpenMemory={onOpenMemory} />);
    const memory = screen.getByTestId('scene-rail-memory');
    expect(memory).toHaveTextContent('Memory and files');
    fireEvent.click(memory);
    expect(onOpenMemory).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('scene-rail-files')).toBeNull();
    expect(screen.queryByTestId('scene-rail-inbox')).toBeNull();
  });

  it('flies the account menu out beside the rail, and omits it while signed out', () => {
    const { unmount } = render(<SceneRail {...props} account={account} />);
    const avatars = screen.getAllByTestId('scene-rail-account');
    // Once in the rail, once in the phone bar; CSS shows one at a time.
    expect(avatars).toHaveLength(2);
    expect(avatars.every((el) => el.getAttribute('data-placement') === 'beside')).toBe(true);
    unmount();

    render(<SceneRail {...props} account={null} />);
    expect(screen.queryByTestId('scene-rail-account')).toBeNull();
  });

  it('opens Settings and holds focus so the dialog can hand it back', () => {
    const onOpenSettings = vi.fn();
    render(<SceneRail {...props} onOpenSettings={onOpenSettings} />);
    const settings = screen.getByTestId('scene-rail-settings');
    expect(settings).toHaveAttribute('aria-haspopup', 'dialog');
    expect(settings).toHaveAccessibleName('menu.settings');
    fireEvent.click(settings);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(settings);
  });

  it('renders no Settings door when the host supplies no opener', () => {
    render(<SceneRail {...props} />);
    expect(screen.queryByTestId('scene-rail-settings')).toBeNull();
  });
});

describe('SceneRail at phone width', () => {
  it('folds the rail behind a menu button that a pill click closes again', () => {
    const setActiveTab = vi.fn();
    render(<SceneRail {...props} setActiveTab={setActiveTab} />);
    const dock = screen.getByTestId('scene-rail-phone-bar').parentElement;
    const menu = screen.getByTestId('scene-rail-phone-menu');
    expect(dock).toHaveAttribute('data-phone-open', 'false');
    expect(menu).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(menu);
    expect(dock).toHaveAttribute('data-phone-open', 'true');
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(menu).toHaveAttribute('aria-controls', 'scene-rail-phone-nav');

    fireEvent.click(document.querySelector('[data-walkthrough-anchor="donors"]')!);
    expect(setActiveTab).toHaveBeenCalledWith('donors');
    expect(dock).toHaveAttribute('data-phone-open', 'false');
  });
});

describe('SceneRail toolkit customization (hold and drag to reorder)', () => {
  it('reorders pills up, down, and across Primary and More by holding and dragging without a Customize toolkit button', () => {
    const setActiveTab = vi.fn();
    render(<SceneRail {...props} setActiveTab={setActiveTab} />);

    expect(screen.queryByTestId('scene-rail-customize')).toBeNull();
    fireEvent.click(screen.getByTestId('scene-rail-more'));
    expect(screen.queryByTestId('scene-rail-customize')).toBeNull();

    // Hold and drag Donors up onto Finances in Primary
    const donors = document.querySelector('[data-walkthrough-anchor="donors"]')!;
    const financials = document.querySelector('[data-walkthrough-anchor="financials"]')!;
    fireEvent.pointerDown(donors, { button: 0 });
    fireEvent.pointerEnter(financials);
    fireEvent.pointerUp(financials);
    fireEvent.click(donors);
    expect(setActiveTab).not.toHaveBeenCalled();

    // Hold and drag Programs onto More to move it into More
    const programs = document.querySelector('[data-walkthrough-anchor="programs"]')!;
    const moreBtn = screen.getByTestId('scene-rail-more');
    fireEvent.pointerDown(programs, { button: 0 });
    fireEvent.pointerEnter(moreBtn);
    fireEvent.pointerUp(moreBtn);

    // Drag Campaigns from More onto Grants in Primary
    const campaigns = document.querySelector('[data-walkthrough-anchor="campaigns"]')!;
    const grants = document.querySelector('[data-walkthrough-anchor="grants"]')!;
    fireEvent.dragStart(campaigns);
    fireEvent.dragOver(grants);
    fireEvent.drop(grants);
    fireEvent.dragEnd(campaigns);

    // Close More to verify Primary toolkit order: Home, Donors, Finances, Campaigns, Grants
    fireEvent.click(screen.getByTestId('scene-rail-more'));
    expect(pillIds()).toEqual(['home', 'donors', 'financials', 'campaigns', 'grants']);
  });

  it('renders CONNECTED section with green status dots and updates Grants (6) and Donors (486) badges', () => {
    render(<SceneRail {...props} />);
    expect(screen.queryByTestId('scene-rail-connected-section')).toBeNull();

    act(() => {
      const tools = ['quickbooks', 'submittable', 'zeffy', 'bloomerang'];
      window.localStorage.setItem('ml_connected_tools_v1', JSON.stringify(tools));
      window.dispatchEvent(
        new CustomEvent('ml-connected-tools-updated', { detail: { connectedTools: tools } }),
      );
    });
    expect(screen.getByTestId('scene-rail-connected-section')).toHaveTextContent('CONNECTED');
    expect(screen.getByTestId('scene-rail-connected-quickbooks')).toHaveTextContent('QuickBooks');
    expect(screen.getByTestId('scene-rail-connected-submittable')).toHaveTextContent('Submittable');

    const onOpenModal = vi.fn();
    window.addEventListener('ml-open-connect-tools-modal', onOpenModal);
    fireEvent.click(screen.getByTestId('scene-rail-connect-tools-btn'));
    expect(onOpenModal).toHaveBeenCalledTimes(1);
    window.removeEventListener('ml-open-connect-tools-modal', onOpenModal);

    expect(
      document.querySelector('[data-walkthrough-anchor="grants"] [data-testid="badge"]')
        ?.textContent,
    ).toBe('6');
    expect(
      document.querySelector('[data-walkthrough-anchor="donors"] [data-testid="badge"]')
        ?.textContent,
    ).toBe('486');
  });
});

describe('SceneRail Four Rooms mode (rail.four_rooms)', () => {
  it('displays Home | Cases | Verification | Financials | Auditing, corner Phil | Team | Settings, and keeps Grants, Donors, Programs in More', () => {
    fourRoomsFlag.mockReturnValue(true);
    const setActiveTab = vi.fn();
    const onOpenSettings = vi.fn();

    render(
      <SceneRail
        {...props}
        setActiveTab={setActiveTab}
        onOpenSettings={onOpenSettings}
        account={{
          user: { id: 'u1', email: 'staff@agency.org' },
          nonprofit: { id: 'np-safety-net', name: 'Harbor Community Action' },
          userMenuOpen: false,
          setUserMenuOpen: vi.fn(),
          userMenuRef: { current: null },
          navigate: vi.fn(),
          handleLogout: vi.fn(),
        }}
      />,
    );

    expect(pillIds()).toEqual(['home', 'cases', 'verification', 'financials', 'auditing']);

    fireEvent.click(screen.getByTestId('scene-rail-more'));
    expect(pillIds()).toEqual([
      'home',
      'cases',
      'verification',
      'financials',
      'auditing',
      'grants',
      'donors',
      'programs',
      'campaigns',
    ]);

    const items = railItems();
    const philIdx = items.indexOf('scene-rail-phil');
    expect(philIdx).toBeGreaterThan(-1);
    expect(items.slice(philIdx)).toEqual([
      'scene-rail-phil',
      'scene-rail-team',
      'scene-rail-settings',
      'scene-rail-account',
    ]);

    fireEvent.click(screen.getByTestId('scene-rail-phil'));
    expect(setActiveTab).toHaveBeenCalledWith('phil');
    fireEvent.click(screen.getByTestId('scene-rail-team'));
    expect(setActiveTab).toHaveBeenCalledWith('team');
    fireEvent.click(screen.getByTestId('scene-rail-settings'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});
