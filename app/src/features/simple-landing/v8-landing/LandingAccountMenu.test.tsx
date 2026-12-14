import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LandingAccountMenu, signOutFromLandingMenu } from './LandingAccountMenu';
import type { NavSurfaceTone } from './useHomepageScrollChoreography';

const signOutAuthMock = vi.fn();
const useAuthMock = vi.fn();
const useProfileMock = vi.fn();

vi.mock('@api/domains/auth', () => ({
  signOutAuth: () => signOutAuthMock(),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => useProfileMock(),
}));

const assignMock = vi.fn();

const LocationProbe = () => {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
};

function renderMenu(navTone: NavSurfaceTone = 'hero') {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <div>
        <LandingAccountMenu navTone={navTone} />
        <button type="button">After menu</button>
      </div>
      <Routes>
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  signOutAuthMock.mockResolvedValue({ error: null });
  useAuthMock.mockReturnValue({ user: null });
  useProfileMock.mockReturnValue({ profile: null, profileLoading: false });
  Object.defineProperty(window, 'location', {
    value: { ...window.location, assign: assignMock },
    writable: true,
  });
});

afterEach(() => {
  localStorage.clear();
});

describe('LandingAccountMenu', () => {
  it('renders the Log in link when signed out', () => {
    renderMenu('hero');
    const cta = screen.getByTestId('landing-workspace-cta');
    expect(cta.tagName).toBe('A');
    expect(cta).toHaveTextContent('Log in');
    expect(cta).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('toggles the signed-in dropdown with nonprofit dashboard href, My billing, hr separator, and Log out', async () => {
    const user = userEvent.setup();
    useAuthMock.mockReturnValue({ user: { id: 'u-np' } });
    useProfileMock.mockReturnValue({
      profile: {
        user_type: 'nonprofit_admin',
        nonprofit_id: 'np-1',
        workspaceAccess: { accessState: 'active_admin', nonprofitId: 'np-1' },
      },
      profileLoading: false,
    });

    renderMenu('hero');
    const trigger = screen.getByTestId('landing-workspace-cta');
    expect(trigger.tagName).toBe('BUTTON');
    expect(trigger).toHaveTextContent('Open dashboard');
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const menu = screen.getByRole('menu');
    expect(menu).toHaveAttribute('focusgroup', 'menu nomemory');

    const dashItem = screen.getByRole('menuitem', { name: 'Open dashboard' });
    expect(dashItem).toHaveAttribute('href', '/dashboard/np-1');
    expect(dashItem).toHaveAttribute('target', '_blank');
    expect(dashItem).toHaveAttribute('rel', 'noopener noreferrer');

    const billingItem = screen.getByRole('menuitem', { name: 'My billing' });
    expect(billingItem).toHaveAttribute('href', '/billing');
    expect(billingItem).not.toHaveAttribute('target');

    expect(menu.querySelector('hr')).not.toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Log out' })).toBeInTheDocument();

    await user.click(billingItem);
    expect(screen.getByTestId('location')).toHaveTextContent('/billing');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('routes funder accounts to /funder and falls back to /dashboard while profile is loading', async () => {
    const user = userEvent.setup();
    useAuthMock.mockReturnValue({ user: { id: 'u-funder' } });
    useProfileMock.mockReturnValue({
      profile: { user_type: 'donor', account_intent: 'funder' },
      profileLoading: false,
    });

    const { unmount } = renderMenu('morning');
    await user.click(screen.getByTestId('landing-workspace-cta'));
    expect(screen.getByRole('menuitem', { name: 'Open dashboard' })).toHaveAttribute(
      'href',
      '/funder',
    );
    unmount();

    useProfileMock.mockReturnValue({ profile: null, profileLoading: true });
    renderMenu('white');
    await user.click(screen.getByTestId('landing-workspace-cta'));
    expect(screen.getByRole('menuitem', { name: 'Open dashboard' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  it('supports ArrowDown, ArrowUp, Home, End, Escape focus restore, Tab exit, and outside dismissal', async () => {
    const user = userEvent.setup();
    useAuthMock.mockReturnValue({ user: { id: 'u-1' } });
    renderMenu('evening');

    const trigger = screen.getByTestId('landing-workspace-cta');
    trigger.focus();

    await user.keyboard('{ArrowDown}');
    const dashItem = screen.getByRole('menuitem', { name: 'Open dashboard' });
    const billingItem = screen.getByRole('menuitem', { name: 'My billing' });
    const logoutItem = screen.getByRole('menuitem', { name: 'Log out' });
    expect(document.activeElement).toBe(dashItem);

    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(billingItem);

    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(logoutItem);

    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(dashItem);

    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(logoutItem);

    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(dashItem);

    await user.keyboard('{End}');
    expect(document.activeElement).toBe(logoutItem);

    const onOuterEscape = vi.fn();
    window.addEventListener('keydown', onOuterEscape);
    await user.keyboard('{Escape}');
    window.removeEventListener('keydown', onOuterEscape);

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(onOuterEscape).not.toHaveBeenCalled();

    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Open dashboard' }));

    await user.tab();
    expect(screen.queryByRole('menu')).toBeNull();

    await user.click(trigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('clears sb-* localStorage keys and redirects to / even when signOutAuth rejects', async () => {
    const user = userEvent.setup();
    signOutAuthMock.mockRejectedValueOnce(new Error('network error'));
    localStorage.setItem('sb-test-auth-token', '{"access_token":"tok"}');
    localStorage.setItem('ml-theme', 'morning');

    useAuthMock.mockReturnValue({ user: { id: 'u-1' } });
    renderMenu('closing');

    await user.click(screen.getByTestId('landing-workspace-cta'));
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));

    expect(localStorage.getItem('sb-test-auth-token')).toBeNull();
    expect(localStorage.getItem('ml-theme')).toBe('morning');
    expect(assignMock).toHaveBeenCalledWith('/');

    signOutAuthMock.mockRejectedValueOnce(new Error('offline'));
    localStorage.setItem('sb-second-token', 'stale');
    await signOutFromLandingMenu();
    expect(localStorage.getItem('sb-second-token')).toBeNull();
    expect(assignMock).toHaveBeenCalledTimes(2);
  });
});
