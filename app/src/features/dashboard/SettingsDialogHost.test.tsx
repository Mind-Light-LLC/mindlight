/**
 * The Settings pop-up, wired end to end through the shell's pieces: the rail
 * button, the tab route, and the host that mounts the dialog. The dialog body
 * is a stand-in here (its own contract is tested beside it in
 * features/settings); what this file proves is that every door reaches it and
 * that leaving Settings for another workspace takes the dialog down with it.
 */
import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_DASHBOARD_TAB } from '@lib/dashboardTabs';

const jump: { to: (tab: string) => void } = { to: () => undefined };

vi.mock('@config/workspaceRegistry', () => ({
  LazySettingsDialog: ({
    isOpen,
    onClose,
    panel,
  }: {
    isOpen: boolean;
    onClose: () => void;
    panel: string | null;
  }) =>
    isOpen ? (
      <div role="dialog" aria-label="Settings">
        <p>Panel: {panel ?? 'home'}</p>
        {/* Stands in for the Settings rail's Reports item, which calls
            WorkspaceContext.setDashboardTab: in the app that IS the routed setter. */}
        <button type="button" onClick={() => jump.to('financials:reports')}>
          Reports
        </button>
        <button type="button" onClick={onClose}>
          Close settings
        </button>
      </div>
    ) : null,
}));

vi.mock('@features/phil', () => ({
  DASHBOARD_TAB_ACCENTS: { phil: '#D4AF37' },
  WORKSPACE_NAV_PILLS: [
    { id: 'donors', label: 'Donors', icon: () => null, railGroup: 'primary', railOrder: 2 },
  ],
  useWorkspacePhilSignals: () => ({ tabSignals: {} }),
  usePhilApprovalBadge: () => ({ count: 0, routedToViewer: 0, loading: false, error: false }),
  philApprovalBadgeTitle: (_state: unknown, fallback: string): string => fallback,
}));

vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => undefined },
  useTranslation: () => ({
    t: (key: string, opts?: { defaultValue?: string }) =>
      key === 'menu.settings' ? 'Settings' : (opts?.defaultValue ?? key),
  }),
}));

vi.mock('@components/ui', () => ({ OrgLogo: () => null }));
vi.mock('@components/ui/AnimatedBadge', () => ({ AnimatedBadge: () => null }));
// The rail's inbox door reads its own data; it plays no part in these tests.
vi.mock('@features/phil-inbox', () => ({
  PhilInboxRailButton: () => null,
  usePhilInbox: () => ({ notices: [], unread: 0, loading: false, error: false }),
}));
vi.mock('./v2/DashboardFrame/components/UserMenu', () => ({
  default: () => null,
}));

import SceneRail from './v2/DashboardFrame/components/SceneRail';
import { useSettingsDialogRoute } from '@hooks/useSettingsDialogRoute';
import { SettingsDialogHost } from './SettingsDialogHost';

function Shell({ initialTab }: { initialTab: string }) {
  const [stored, setStored] = useState(initialTab);
  const route = useSettingsDialogRoute(stored, setStored);
  jump.to = route.setWorkspaceTab;
  return (
    <>
      <SceneRail
        activeTab={route.workspaceTab}
        setActiveTab={route.setWorkspaceTab}
        onOpenMemory={vi.fn()}
        onOpenFiles={vi.fn()}
        onOpenSettings={() => route.setWorkspaceTab('settings')}
      />
      <main data-testid="page">{route.workspaceTab}</main>
      <SettingsDialogHost {...route.settings} />
    </>
  );
}

describe('Settings pop-up from the rail', () => {
  it('opens over the current workspace when the rail button is pressed', async () => {
    render(<Shell initialTab="donors" />);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByTestId('scene-rail-settings'));

    expect(await screen.findByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByText('Panel: home')).toBeInTheDocument();
    expect(screen.getByTestId('page')).toHaveTextContent('donors');
  });

  it('opens a settings:<panel> deep link at that panel, over the default workspace', async () => {
    render(<Shell initialTab="settings:billing" />);

    expect(await screen.findByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByText('Panel: billing')).toBeInTheDocument();
    expect(screen.getByTestId('page')).toHaveTextContent(DEFAULT_DASHBOARD_TAB);
  });

  it('closes when a link inside Settings jumps to another workspace', async () => {
    render(<Shell initialTab="donors" />);
    fireEvent.click(screen.getByTestId('scene-rail-settings'));
    const reports = await screen.findByRole('button', { name: 'Reports' });

    act(() => reports.click());

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('page')).toHaveTextContent('financials:reports');
  });
});
