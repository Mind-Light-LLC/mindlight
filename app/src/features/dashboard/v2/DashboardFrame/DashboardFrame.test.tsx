import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./useDashboard', () => ({
  default: () => ({
    user: { id: 'u-1', email: 'ed@bayyouth.org', email_confirmed_at: '2026-01-01' },
    userMenuOpen: false,
    setUserMenuOpen: vi.fn(),
    userMenuRef: { current: null },
    navigate: vi.fn(),
    handleLogout: vi.fn(),
    confirmLogoutModalOpen: false,
    setConfirmLogoutModalOpen: vi.fn(),
    proceedWithLogout: vi.fn(),
    unsavedItems: [],
    isSandboxHovered: false,
    setIsSandboxHovered: vi.fn(),
  }),
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    allowedTabs: null,
    isDemoMode: false,
    isPro: false,
    isTrialExpired: false,
    isVerified: true,
    nonprofitId: 'np-1',
  }),
}));
vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@contexts/ThemeContext', () => ({
  useThemeOptional: () => ({ setThemeMode: vi.fn() }),
}));
vi.mock('@contexts/DashboardChromePrefsContext', () => ({
  DashboardChromePrefsProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@features/phil', () => ({
  WorkspacePhilSignalsProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  workspaceAccentVars: () => ({}),
  getPhilUiActionTargetTab: () => 'home',
  PHIL_UI_ACTION_EVENT: 'phil-ui-action',
}));
vi.mock('@features/skills', () => ({ SkillPalette: () => null }));
vi.mock('@config/workspaceRegistry', () => ({ LazyPhilConnectHost: () => null }));
vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));
vi.mock('@lib/financialsPhilContextBridge', () => ({ clearFinancialsPhilSubTab: vi.fn() }));
vi.mock('@lib/devLayerViewportGuard', () => ({ installDevLayerViewportGuard: vi.fn() }));
vi.mock('../TrialBanner', () => ({ default: () => null }));
vi.mock('../TrialExpiredModal', () => ({ default: () => null }));
vi.mock('./components/SandboxBanner', () => ({ default: () => null }));
vi.mock('./components/EmailVerificationBanner', () => ({ default: () => null }));
vi.mock('./components/ConfirmLogoutModal', () => ({ default: () => null }));
vi.mock('./components/UpgradeToVerifiedBanner', () => ({ default: () => null }));
vi.mock('./components/DashboardContentSurface', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('./components/SceneRail', () => ({
  default: ({ onOpenSettings }: { onOpenSettings: () => void }) => (
    <button type="button" onClick={onOpenSettings}>
      Open Settings
    </button>
  ),
}));
vi.mock('./components/SceneChrome', () => ({
  default: ({ philOpen }: { philOpen: boolean }) => (
    <div data-testid="scene-chrome" data-phil-open={String(philOpen)} />
  ),
}));

import DashboardFrame from './DashboardFrame';

describe('DashboardFrame', () => {
  it('opens the floating Phil island on open-phil without leaving the active tab', () => {
    const setActiveTab = vi.fn();
    try {
      sessionStorage.removeItem('mindlight_phil_handoff');
      render(
        <DashboardFrame
          activeTab="donors"
          setActiveTab={setActiveTab}
          nonprofit={{ id: 'np-1', name: 'Bay' }}
        >
          <div>Donors Body</div>
        </DashboardFrame>,
      );

      expect(screen.getByTestId('scene-chrome')).toHaveAttribute('data-phil-open', 'false');

      act(() => {
        window.dispatchEvent(
          new CustomEvent('open-phil', { detail: { prompt: 'Draft donor card note' } }),
        );
      });

      expect(setActiveTab).not.toHaveBeenCalledWith('phil');
      expect(screen.getByTestId('scene-chrome')).toHaveAttribute('data-phil-open', 'true');
      expect(JSON.parse(sessionStorage.getItem('mindlight_phil_handoff') ?? '{}')).toMatchObject({
        prompt: 'Draft donor card note',
      });
    } finally {
      sessionStorage.removeItem('mindlight_phil_handoff');
    }
  });

  it('routes rail settings action to settings without exposing a Chats door', () => {
    const setActiveTab = vi.fn();
    render(
      <DashboardFrame activeTab="home" setActiveTab={setActiveTab} nonprofit={{ id: 'np-1' }}>
        <div>Home</div>
      </DashboardFrame>,
    );
    expect(screen.queryByRole('button', { name: 'Open Chats' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open Settings' }));
    expect(setActiveTab).toHaveBeenCalledWith('settings');
  });
});
