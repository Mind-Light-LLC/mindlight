import { fireEvent, render, screen } from '@testing-library/react';
import { MotionConfig } from 'framer-motion';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserProfileContext } from '@contexts/UserProfileContext';
import { isConfirmedNonprofitId, resetConfirmedNonprofitIdsForTests } from '@lib/dashboardPathFor';
import useDashboard from '../useDashboard';
import UserMenu from './UserMenu';

const mockRouterNavigate = vi.fn();

vi.mock('react-router', () => ({
  useNavigate: () => mockRouterNavigate,
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1', email: 'dishant@mindlight.studio' }, signOut: vi.fn() }),
}));

vi.mock('@contexts/UnsavedChangesContext', () => ({
  useUnsavedChanges: () => ({ unsavedItems: [] }),
}));

vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({ t: (key: string) => key }),
}));

const HARBOR_ID = 'pacific-harbor-community-trust';
const APCC_UUID = 'aa8145c3-81e8-4457-b148-d1b5ca55a65e';
const CURRENT_ID = 'mind-light-test-nonprofit';

const multiOrgProfile: Record<string, unknown> = {
  id: 'user-1',
  full_name: 'Dishant Pujara',
  user_type: 'platform_admin',
  nonprofit_id: CURRENT_ID,
  workspaceAccess: {
    accessState: 'platform_admin',
    identityType: 'platform_admin',
    nonprofitId: CURRENT_ID,
    memberships: [
      { nonprofitId: CURRENT_ID, nonprofitName: 'Mind Light Test Nonprofit', role: 'admin' },
      { nonprofitId: HARBOR_ID, nonprofitName: 'Pacific Harbor', role: 'admin' },
      { nonprofitId: APCC_UUID, nonprofitName: 'All Peoples Community Center', role: 'admin' },
    ],
  },
};

function DualMountUserMenuHarness({ navigate }: { navigate: (path: string) => void }) {
  const { user, userMenuOpen, setUserMenuOpen, userMenuRef, handleLogout } = useDashboard();
  const nonprofit = { id: CURRENT_ID, name: 'Mind Light Test Nonprofit' };

  return (
    <MotionConfig reducedMotion="user">
      <UserProfileContext.Provider
        value={{
          profile: multiOrgProfile,
          profileLoading: false,
          fetchProfile: async () => multiOrgProfile,
          clearProfile: () => {},
        }}
      >
        <div data-testid="desktop-rail">
          <UserMenu
            user={user}
            nonprofit={nonprofit}
            collapsed
            placement="beside"
            dataTestId="desktop-account-trigger"
            userMenuOpen={userMenuOpen}
            setUserMenuOpen={setUserMenuOpen}
            userMenuRef={userMenuRef}
            setActiveTab={vi.fn()}
            handleLogout={handleLogout}
            navigate={navigate}
          />
        </div>
        <div data-testid="phone-bar" style={{ display: 'none' }}>
          <UserMenu
            user={user}
            nonprofit={nonprofit}
            collapsed
            placement="beside"
            dataTestId="phone-account-trigger"
            userMenuOpen={userMenuOpen}
            setUserMenuOpen={setUserMenuOpen}
            userMenuRef={userMenuRef}
            setActiveTab={vi.fn()}
            handleLogout={handleLogout}
            navigate={navigate}
          />
        </div>
      </UserProfileContext.Provider>
    </MotionConfig>
  );
}

describe('UserMenu workspace switcher across desktop and phoneBar mounts', () => {
  beforeEach(() => {
    localStorage.clear();
    resetConfirmedNonprofitIdsForTests();
    mockRouterNavigate.mockReset();
  });

  it('switches to Pacific Harbor on desktop mousedown + click without click-outside dismissing the menu', () => {
    const navigate = vi.fn();
    render(<DualMountUserMenuHarness navigate={navigate} />);

    const desktopTrigger = screen.getByTestId('desktop-account-trigger');
    fireEvent.click(desktopTrigger);
    expect(desktopTrigger).toHaveAttribute('aria-expanded', 'true');

    const harborButtons = screen.getAllByRole('button', { name: 'Pacific Harbor' });
    fireEvent.mouseDown(harborButtons[0]);
    expect(desktopTrigger).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(harborButtons[0]);
    expect(localStorage.getItem('mindlight_active_workspace_id')).toBe(HARBOR_ID);
    expect(isConfirmedNonprofitId(HARBOR_ID)).toBe(true);
    expect(navigate).toHaveBeenCalledWith(`/dashboard/${HARBOR_ID}`);
  });

  it('confirms uuid-keyed workspaces when selected from the switcher', () => {
    const navigate = vi.fn();
    render(<DualMountUserMenuHarness navigate={navigate} />);

    fireEvent.click(screen.getByTestId('desktop-account-trigger'));
    const apccButtons = screen.getAllByRole('button', { name: 'All Peoples Community Center' });
    fireEvent.mouseDown(apccButtons[0]);
    fireEvent.click(apccButtons[0]);

    expect(localStorage.getItem('mindlight_active_workspace_id')).toBe(APCC_UUID);
    expect(isConfirmedNonprofitId(APCC_UUID)).toBe(true);
    expect(navigate).toHaveBeenCalledWith(`/dashboard/${APCC_UUID}`);
  });

  it('renders Google OAuth user_metadata.picture in the trigger and dropdown when profile.avatar_url is empty', () => {
    render(
      <MotionConfig reducedMotion="user">
        <UserProfileContext.Provider
          value={{
            profile: { ...multiOrgProfile, avatar_url: null },
            profileLoading: false,
            fetchProfile: async () => multiOrgProfile,
            clearProfile: () => {},
          }}
        >
          <UserMenu
            user={{
              id: 'user-1',
              email: 'dishant@mindlight.studio',
              user_metadata: {
                full_name: 'Dishant Pujara',
                picture: 'https://lh3.googleusercontent.com/a/dishant-photo',
              },
            }}
            nonprofit={{ id: CURRENT_ID, name: 'Mind Light Test Nonprofit' }}
            collapsed
            placement="beside"
            dataTestId="oauth-account-trigger"
            userMenuOpen
            setUserMenuOpen={vi.fn()}
            userMenuRef={{ current: null }}
            setActiveTab={vi.fn()}
            handleLogout={vi.fn()}
          />
        </UserProfileContext.Provider>
      </MotionConfig>,
    );

    const imgs = document.querySelectorAll('img');
    expect(imgs).toHaveLength(2);
    expect(imgs[0]).toHaveAttribute('src', 'https://lh3.googleusercontent.com/a/dishant-photo');
    expect(imgs[1]).toHaveAttribute('src', 'https://lh3.googleusercontent.com/a/dishant-photo');
  });
});
