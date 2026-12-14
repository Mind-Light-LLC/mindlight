import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { DiscoveryMapAuthButton } from './DiscoveryMapAuthButton';

const h = vi.hoisted(() => ({
  user: null as { id: string } | null,
  profile: null as Record<string, unknown> | null,
  isDonor: true,
  signOut: vi.fn(),
  mergeLocalFavoritesToProfile: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: h.user, signOut: h.signOut }),
  useUserRole: () => ({ isDonor: h.isDonor }),
}));
vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: h.profile }),
}));
vi.mock('@lib/auth/mergeLocalFavorites', () => ({
  mergeLocalFavoritesToProfile: h.mergeLocalFavoritesToProfile,
}));

function renderButton(onOpenSignIn = vi.fn()) {
  render(
    <MemoryRouter>
      <DiscoveryMapAuthButton onOpenSignIn={onOpenSignIn} />
    </MemoryRouter>,
  );
  return onOpenSignIn;
}

describe('DiscoveryMapAuthButton', () => {
  beforeEach(() => {
    h.user = null;
    h.profile = null;
    h.isDonor = true;
    h.signOut.mockClear();
    h.mergeLocalFavoritesToProfile.mockClear();
  });

  it('signed-out: renders the glass Sign in pill and fires onOpenSignIn on click', () => {
    const onOpenSignIn = renderButton();
    const pill = screen.getByRole('button', { name: 'Sign in' });
    expect(pill.className).toContain('discoveryGlassPanel');
    expect(pill.className).toContain('discoveryGlassPill');
    fireEvent.click(pill);
    expect(onOpenSignIn).toHaveBeenCalledTimes(1);
  });

  it('nonprofit workspace profile: renders the Dashboard link with the resolved URL', () => {
    h.user = { id: 'user-1' };
    h.profile = {
      id: 'user-1',
      workspaceAccess: { accessState: 'active_admin', nonprofitId: 'np-7' },
    };
    h.isDonor = false;
    renderButton();
    const link = screen.getByRole('link', { name: 'Dashboard' });
    expect(link.getAttribute('href')).toBe('/dashboard/np-7');
    expect(screen.queryByText('My giving')).toBeNull();
    expect(screen.queryByText('Portfolio')).toBeNull();
  });

  it('donor: renders My giving (to /giving), Billing, and Out; no event dispatch remains', () => {
    h.user = { id: 'user-1' };
    h.profile = { id: 'user-1', user_type: 'donor', account_intent: 'donor' };
    renderButton();

    const hubListener = vi.fn();
    window.addEventListener('toggle-personal-hub', hubListener);
    const givingLink = screen.getByRole('link', { name: 'My giving' });
    fireEvent.click(givingLink);
    window.removeEventListener('toggle-personal-hub', hubListener);

    expect(hubListener).not.toHaveBeenCalled();
    expect(givingLink.getAttribute('href')).toBe('/giving');
    expect(screen.getByRole('link', { name: 'Billing' }).getAttribute('href')).toBe('/billing');
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    expect(screen.queryByText('Portfolio')).toBeNull();
  });

  it('funder intent: renders Portfolio linking to the funder placeholder', () => {
    h.user = { id: 'user-2' };
    h.profile = { id: 'user-2', user_type: 'donor', account_intent: 'funder' };
    renderButton();

    const portfolioLink = screen.getByRole('link', { name: 'Portfolio' });
    expect(portfolioLink.getAttribute('href')).toBe('/funder');
    expect(screen.queryByText('My giving')).toBeNull();
    expect(screen.getByRole('link', { name: 'Billing' }).getAttribute('href')).toBe('/billing');
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  it('funder intent with a workspace: renders Dashboard, not Portfolio (workspace wins)', () => {
    h.user = { id: 'user-3' };
    h.profile = {
      id: 'user-3',
      account_intent: 'funder',
      workspaceAccess: { accessState: 'active_member', nonprofitId: 'np-9' },
    };
    h.isDonor = false;
    renderButton();
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe(
      '/dashboard/np-9',
    );
    expect(screen.queryByText('Portfolio')).toBeNull();
  });

  it('donor first sign-in merges local favorites once', () => {
    h.user = { id: 'user-4' };
    h.profile = { id: 'user-4', user_type: 'donor' };
    renderButton();
    expect(h.mergeLocalFavoritesToProfile).toHaveBeenCalledWith('user-4');
  });
});
