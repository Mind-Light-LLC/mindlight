/**
 * The Settings pop-up's own contract: a labelled modal dialog that closes on
 * Escape and on its close button, hands focus back to whatever opened it, opens
 * on the panel it was asked for, and carries the Agents and AI panel.
 *
 * The real `Modal`, `SettingsView`, `SettingsLayout` and `SettingsNav` render
 * here. Only the workspace contexts are stubbed, and the panel router is
 * stubbed for the dialog tests so they do not depend on every panel's data.
 */
import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const workspace = { setDashboardTab: vi.fn(), dashboardNonprofitId: 'org-1', userRole: 'admin' };

vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => workspace }));
vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: { id: 'org-1', name: 'Test Org' },
    team: [],
    refresh: vi.fn(),
    canManageOrganizationSettings: true,
  }),
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ info: vi.fn(), success: vi.fn(), error: vi.fn() }),
}));
vi.mock('@components/ui/ConfirmDialog', () => ({
  useConfirmDialog: () => vi.fn(async () => false),
}));
vi.mock('@components/ui/AlertDialog', () => ({
  useAlertDialog: () => ({ alert: vi.fn(), confirm: vi.fn() }),
}));
vi.mock('./shell/renderSettingsPanel', () => ({
  SettingsPanelContent: ({ activePanel }: { activePanel: string }) => (
    <p data-testid="panel">{activePanel}</p>
  ),
}));
vi.mock('@features/phil', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@features/phil')>()),
  PhilSettingsAgentAccess: ({ nonprofitId }: { nonprofitId: string }) => (
    <section data-testid="agent-access">Agent access for {nonprofitId}</section>
  ),
}));

import { SettingsDialog } from './SettingsDialog';
import { SETTINGS_NAV_GROUPS } from './shell/settingsNavModel';

function Opener({ panel = null }: { panel?: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open settings
      </button>
      <SettingsDialog isOpen={open} onClose={() => setOpen(false)} panel={panel} />
    </>
  );
}

describe('SettingsDialog', () => {
  afterEach(() => {
    cleanup();
    workspace.setDashboardTab.mockReset();
  });

  it('is a labelled modal dialog with one Settings title and white surface tokens', () => {
    render(<SettingsDialog isOpen onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    // The layout's own page header is dropped inside the dialog.
    expect(within(dialog).getAllByRole('heading', { name: 'Settings' })).toHaveLength(1);
    expect(within(dialog).queryByRole('heading', { level: 1 })).toBeNull();
    const plate = screen.getByTestId('settings-dialog');
    expect(plate.style.getPropertyValue('--ml-color-bg-app')).toBe('#ffffff');
    expect(plate.style.getPropertyValue('--ml-glass-overlay-bg-solid')).toBe('#ffffff');
  });

  it('closes from its close button', () => {
    const onClose = vi.fn();
    render(<SettingsDialog isOpen onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close settings' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape and gives focus back to the button that opened it', async () => {
    render(<Opener />);
    const opener = screen.getByRole('button', { name: 'Open settings' });
    opener.focus();
    fireEvent.click(opener);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document, { key: 'Escape' });

    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(opener);
  });

  it('opens on the panel a settings:<panel> link asked for', () => {
    render(<SettingsDialog isOpen onClose={vi.fn()} panel="billing" />);
    expect(screen.getByTestId('panel')).toHaveTextContent('billing');
    expect(screen.getByRole('button', { name: 'Billing' })).toHaveAttribute('aria-current', 'page');
  });

  it('opens on the Settings home when no panel is named', () => {
    render(<SettingsDialog isOpen onClose={vi.fn()} />);
    expect(screen.getByTestId('panel')).toHaveTextContent('org-profile');
  });

  it('forwards a rehomed workspace link to the workspace tab setter and resolves folded panel aliases inside Settings', () => {
    const { rerender } = render(<SettingsDialog isOpen onClose={vi.fn()} panel="reports" />);
    expect(workspace.setDashboardTab).toHaveBeenCalledWith('financials:reports');

    rerender(<SettingsDialog isOpen onClose={vi.fn()} panel="giving" />);
    expect(workspace.setDashboardTab).toHaveBeenCalledWith('discovery-map:public-profile');

    rerender(<SettingsDialog isOpen onClose={vi.fn()} panel="delete-account" />);
    expect(screen.getByTestId('panel')).toHaveTextContent('security');

    rerender(<SettingsDialog isOpen onClose={vi.fn()} panel="report-standards" />);
    expect(screen.getByTestId('panel')).toHaveTextContent('organization-profile');

    rerender(<SettingsDialog isOpen onClose={vi.fn()} panel="agents-ai" />);
    expect(screen.getByTestId('panel')).toHaveTextContent('phil-ai');

    rerender(<SettingsDialog isOpen onClose={vi.fn()} panel="skills" />);
    expect(screen.getByTestId('panel')).toHaveTextContent('phil-ai');

    rerender(<SettingsDialog isOpen onClose={vi.fn()} panel="scene" />);
    expect(screen.getByTestId('panel')).toHaveTextContent('org-profile');
    expect(screen.queryByRole('button', { name: 'Appearance' })).toBeNull();
  });

  it('keeps the unchanged panel ids resolving after the rail labels shortened', () => {
    const { rerender } = render(
      <SettingsDialog isOpen onClose={vi.fn()} panel="organization-profile" />,
    );
    expect(screen.getByTestId('panel')).toHaveTextContent('organization-profile');
    expect(screen.getByRole('button', { name: 'Organization' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    rerender(<SettingsDialog isOpen onClose={vi.fn()} panel="team-permissions" />);
    expect(screen.getByTestId('panel')).toHaveTextContent('team-permissions');
    expect(screen.getByRole('button', { name: 'Team' })).toHaveAttribute('aria-current', 'page');

    rerender(<SettingsDialog isOpen onClose={vi.fn()} panel="notifications" />);
    expect(screen.getByTestId('panel')).toHaveTextContent('org-profile');
    expect(screen.getByRole('button', { name: 'My profile' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('never truncates a rail label: every label is rendered whole', () => {
    render(<SettingsDialog isOpen onClose={vi.fn()} />);
    for (const group of SETTINGS_NAV_GROUPS) {
      for (const item of group.items) {
        const button = screen.getByRole('button', { name: new RegExp(`^${item.label}`) });
        expect(button).toBeInTheDocument();
        const labelNode = within(button).getByText(item.label);
        expect(labelNode.style.textOverflow).not.toBe('ellipsis');
        expect(labelNode.style.whiteSpace).not.toBe('nowrap');
      }
    }
  });
});

describe('Settings > Vault, Phil, and Help (Integrations moved to Connect Your Tools)', () => {
  afterEach(cleanup);

  it('removes Integrations from Settings while keeping Vault under Organization and Phil and Help under Workspace', () => {
    const orgGroup = SETTINGS_NAV_GROUPS.find((g) => g.label === 'Organization');
    const orgPanels = orgGroup?.items.map((item) => item.panel) ?? [];
    expect(orgPanels).not.toContain('integrations');
    expect(orgPanels).toContain('vault');
    expect(orgPanels).not.toContain('public-profile');
    expect(orgPanels).not.toContain('giving');

    const wsGroup = SETTINGS_NAV_GROUPS.find((g) => g.label === 'Workspace');
    const wsPanels = wsGroup?.items.map((item) => item.panel) ?? [];
    expect(wsPanels).toEqual(['phil-ai', 'support']);
    expect(wsGroup?.items.find((i) => i.panel === 'phil-ai')?.label).toBe('Phil');
    expect(wsGroup?.items.find((i) => i.panel === 'support')?.label).toBe('Help');
  });

  let SettingsPanelContent: (typeof import('./shell/renderSettingsPanel'))['SettingsPanelContent'];
  beforeAll(async () => {
    ({ SettingsPanelContent } = await vi.importActual<typeof import('./shell/renderSettingsPanel')>(
      './shell/renderSettingsPanel',
    ));
  }, 120_000);

  it('renders Vault with a Connect tools drawer launcher and forwards legacy integrations panel requests to Vault', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <SettingsPanelContent
          activePanel="integrations"
          nonprofit={{ id: 'org-1' }}
          canManage
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Vault' })).toBeInTheDocument();
    expect(screen.getByTestId('connector-vault-panel')).toBeInTheDocument();
    expect(screen.getByTestId('settings-vault-open-connect-tools')).toBeInTheDocument();
    expect(screen.queryByTestId('agent-access')).toBeNull();

    rerender(
      <QueryClientProvider client={queryClient}>
        <SettingsPanelContent
          activePanel="vault"
          nonprofit={{ id: 'org-1' }}
          canManage
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Vault' })).toBeInTheDocument();
    expect(screen.getByTestId('connector-vault-panel')).toBeInTheDocument();
  });

  it('renders the simplified Phil panel and honest Help panel without fake ticket buttons', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <SettingsPanelContent
          activePanel="phil-ai"
          nonprofit={{ id: 'org-1', name: 'Harbor Light' }}
          canManage
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Phil' })).toBeInTheDocument();
    expect(screen.getByText('Text Phil from your phone')).toBeInTheDocument();
    expect(screen.getByTestId('agent-access')).toHaveTextContent('Agent access for org-1');
    expect(screen.getByRole('switch', { name: 'Phil quality review' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Phil training consent' })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Phil on iMessage' })).toBeNull();

    rerender(
      <QueryClientProvider client={queryClient}>
        <SettingsPanelContent
          activePanel="support"
          nonprofit={{ id: 'org-1' }}
          canManage
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Help' })).toBeInTheDocument();
    expect(screen.getByText('Email Us')).toBeInTheDocument();
    expect(screen.getByText('System Status')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask Phil to open a ticket' })).toBeNull();
  });

  it('renders only light mode controls when ViewSettingsPanel mounts directly', () => {
    render(
      <SettingsPanelContent
        activePanel="scene"
        nonprofit={{ id: 'org-1' }}
        canManage
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Appearance' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /light workspace/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /deep blue, warm light/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Follow the clock/ })).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Phil may text me' })).toBeNull();
  });

  // Founder direction 2026-11-12: "it should be changeable in settings under
  // appearance". Warm is the default; picking a tone repaints Phil's chat.
  it('lets a person pick how their messages look in Phil, warm by default', () => {
    render(
      <SettingsPanelContent
        activePanel="scene"
        nonprofit={{ id: 'org-1' }}
        canManage
        onClose={vi.fn()}
      />,
    );
    const tones = within(screen.getByRole('group', { name: 'Message style' }));
    const warm = tones.getByRole('button', { name: /Warm/ });
    const solid = tones.getByRole('button', { name: /Solid/ });
    expect(warm).toHaveAttribute('aria-pressed', 'true');
    expect(tones.getByRole('button', { name: /Paper/ })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(solid);
    expect(solid).toHaveAttribute('aria-pressed', 'true');
    expect(warm).toHaveAttribute('aria-pressed', 'false');
    expect(window.localStorage.getItem('ml-message-bubble-tone')).toBe('solid');
    fireEvent.click(warm);
  });

  it('renders Notifications with the Phil-reach switches and a Save', () => {
    render(
      <SettingsPanelContent
        activePanel="notifications"
        nonprofit={{ id: 'org-1' }}
        canManage
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Follow the clock/ })).toBeNull();

    const textSwitch = screen.getByRole('switch', { name: 'Phil may text me' });
    expect(textSwitch).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(textSwitch);
    expect(textSwitch).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  });

  it('renders Team with approval routing and Open Routing without duplicate staff roster', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <SettingsPanelContent
          activePanel="team-permissions"
          nonprofit={{ id: 'org-1', name: 'Harbor Light' }}
          team={[
            {
              id: 'm1',
              full_name: 'Elena Morales',
              job_title: 'Executive director',
              role: 'owner',
              iphone_verified: true,
            },
          ]}
          canManage
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Team' })).toBeInTheDocument();
    expect(screen.getByText('Approval routing')).toBeInTheDocument();
    expect(screen.queryByText(/STAFF ROSTER/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open Routing' }));
    expect(workspace.setDashboardTab).toHaveBeenCalledWith('team:routing');
  });

  it('renders Organization with On every report section and Giving with volunteer hour rate', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <SettingsPanelContent
          activePanel="organization-profile"
          nonprofit={{ id: 'org-1', name: 'Harbor Light', ein: '00-0000000' }}
          canManage
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Organization' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'On every report' })).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <SettingsPanelContent
          activePanel="giving"
          nonprofit={{
            id: 'org-1',
            name: 'Harbor Light',
            allow_donations: true,
            stripe_account_id: null,
            charges_enabled: false,
            executive_director_name: 'Elena Morales',
          }}
          canManage
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Giving' })).toBeInTheDocument();
    expect(screen.getByText('Volunteer hour rate')).toBeInTheDocument();
    expect(screen.getByText(/\$33\.49, the published national rate/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    const rateInput = screen.getByLabelText('Volunteer hour rate');
    fireEvent.change(rateInput, { target: { value: '35.00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rate' }));
  });
});
