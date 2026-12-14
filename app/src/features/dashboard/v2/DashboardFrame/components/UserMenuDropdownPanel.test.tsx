import { fireEvent, render, screen } from '@testing-library/react';
import { Settings } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import commonEn from '@/i18n/resources/en/common.json';
import dashboardEn from '@/i18n/resources/en/dashboard.json';
import UserMenuDropdownPanel, { type UserMenuDropdownPanelProps } from './UserMenuDropdownPanel';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const renderPanel = (overrides: Partial<UserMenuDropdownPanelProps> = {}) =>
  render(
    <UserMenuDropdownPanel
      fullName="Maya Ortiz"
      email="maya@example.org"
      isVerified={false}
      menuItems={[{ icon: Settings, label: 'Settings', onClick: vi.fn() }]}
      onLogout={vi.fn()}
      collapsed
      placement="beside"
      workspaces={[]}
      activeNonprofitId={null}
      onSelectWorkspace={vi.fn()}
      {...overrides}
    />,
  );

const twoWorkspaces: UserMenuDropdownPanelProps['workspaces'] = [
  { nonprofitId: 'np-harbor', name: 'Pacific Harbor', role: 'admin', title: 'Executive Director' },
  { nonprofitId: 'np-arts', name: 'Marina Arts', role: 'member' },
];

describe('UserMenuDropdownPanel', () => {
  it('keeps the account actions and Log out', () => {
    renderPanel();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'logOut' })).toBeInTheDocument();
  });

  it('carries no language control, which the product definition puts out of scope', () => {
    renderPanel();
    expect(screen.queryByLabelText(/language/i)).toBeNull();
    expect(screen.queryByText('English')).toBeNull();
  });

  it('opens on the person, with no logo row above them', () => {
    const { container, unmount } = renderPanel();
    expect(container.querySelector('img')).toBeNull();
    unmount();

    const withAvatar = renderPanel({ avatarUrl: 'https://example.org/maya.png' });
    const images = withAvatar.container.querySelectorAll('img');
    expect(images).toHaveLength(1);
    expect(images[0].getAttribute('src')).toBe('https://example.org/maya.png');

    fireEvent.error(images[0]!);
    expect(withAvatar.container.querySelector('img')).toBeNull();
  });

  it('shows the job title and seat in the open workspace in place of the email', () => {
    renderPanel({ workspaces: twoWorkspaces, activeNonprofitId: 'np-harbor' });
    expect(screen.getByText('Executive Director · Admin')).toBeInTheDocument();
    expect(screen.queryByText('maya@example.org')).toBeNull();
  });

  it('reads the open workspace, not the first one', () => {
    renderPanel({ workspaces: twoWorkspaces, activeNonprofitId: 'np-arts' });
    expect(screen.getByText('Member')).toBeInTheDocument();
    expect(screen.queryByText('Executive Director · Admin')).toBeNull();
  });

  it('falls back to the email when the open workspace has no title or seat', () => {
    renderPanel({
      workspaces: [{ nonprofitId: 'np-harbor', name: 'Pacific Harbor', role: null }],
      activeNonprofitId: 'np-harbor',
    });
    expect(screen.getByText('maya@example.org')).toBeInTheDocument();
  });

  it('labels the account actions in sentence case', () => {
    expect(dashboardEn.menu.myProfile).toBe('My profile');
    expect(dashboardEn.menu.billing).toBe('Billing and subscription');
    expect(dashboardEn.menu.help).toBe('Help and support');
    expect(commonEn.logOut).toBe('Log out');
  });
});
