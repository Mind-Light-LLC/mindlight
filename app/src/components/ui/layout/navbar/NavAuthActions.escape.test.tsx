import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import NavAuthActions, { escapeSignOut } from './NavAuthActions';

/**
 * Signed-in users must always have a working escape hatch on the public navbar,
 * even when no persona workspace resolves or the dashboard refuses entry.
 */

const signOutAuth = vi.fn();
vi.mock('@api/domains/auth', () => ({ signOutAuth: () => signOutAuth() }));

const assign = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  signOutAuth.mockResolvedValue({ error: null });
  localStorage.clear();
  Object.defineProperty(window, 'location', {
    value: { ...window.location, assign },
    writable: true,
  });
});

afterEach(() => localStorage.clear());

const linkCta = {
  primaryAction: 'link' as const,
  primaryHref: '/dashboard/np-1',
  primaryLabel: 'My dashboard',
  primaryCompactLabel: 'My dashboard',
};

const renderNav = (props: Record<string, unknown>) =>
  render(
    <MemoryRouter>
      <NavAuthActions user={null} personaCta={null} {...props} />
    </MemoryRouter>,
  );

describe('the signed-in navbar always offers a way out', () => {
  it('exposes Open dashboard, My billing, and Log out inside the Open dashboard menu', async () => {
    const user = userEvent.setup();
    renderNav({ user: { id: 'u1' }, personaCta: linkCta });

    await user.click(screen.getByRole('button', { name: /open dashboard/i }));
    expect(screen.getByRole('menuitem', { name: /open dashboard/i })).toHaveAttribute(
      'href',
      '/dashboard/np-1',
    );
    expect(screen.getByRole('menuitem', { name: /my billing/i })).toHaveAttribute(
      'href',
      '/billing',
    );
    expect(screen.getByRole('menuitem', { name: /log out/i })).toBeTruthy();
  });

  it('still renders the Open dashboard menu with Log out even when NO persona pill resolves', async () => {
    const user = userEvent.setup();
    renderNav({ user: { id: 'u1' }, personaCta: null });

    await user.click(screen.getByRole('button', { name: /open dashboard/i }));
    expect(screen.getByRole('menuitem', { name: /open dashboard/i })).toHaveAttribute(
      'href',
      '/dashboard',
    );
    expect(screen.getByRole('menuitem', { name: /my billing/i })).toHaveAttribute(
      'href',
      '/billing',
    );
    expect(screen.getByRole('menuitem', { name: /log out/i })).toBeTruthy();
  });

  it('shows Try it and no Open dashboard menu when signed out', () => {
    renderNav({ user: null, personaCta: null });
    expect(screen.getByText('Try it')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /open dashboard/i })).toBeNull();
  });

  it('clicking Log out in the dropdown clears the session and leaves', async () => {
    localStorage.setItem('sb-zdcbqrqriawuutsbambd-auth-token', '{"access_token":"x"}');
    const user = userEvent.setup();
    renderNav({ user: { id: 'u1' }, personaCta: linkCta });

    await user.click(screen.getByRole('button', { name: /open dashboard/i }));
    await user.click(screen.getByRole('menuitem', { name: /log out/i }));

    expect(localStorage.getItem('sb-zdcbqrqriawuutsbambd-auth-token')).toBeNull();
    expect(assign).toHaveBeenCalledWith('/');
  });
});

describe('the escape works when everything else is broken', () => {
  it('still clears and redirects when signOut THROWS', async () => {
    signOutAuth.mockRejectedValue(new Error('network down'));
    localStorage.setItem('sb-x-auth-token', 'stale');

    await escapeSignOut();

    expect(localStorage.getItem('sb-x-auth-token')).toBeNull();
    expect(assign).toHaveBeenCalledWith('/');
  });

  it('still clears and redirects when signOut returns an error', async () => {
    signOutAuth.mockResolvedValue({ error: { message: 'session not found' } });
    localStorage.setItem('sb-y-auth-token', 'stale');

    await escapeSignOut();

    expect(localStorage.getItem('sb-y-auth-token')).toBeNull();
    expect(assign).toHaveBeenCalledWith('/');
  });

  it('leaves non-supabase keys alone', async () => {
    localStorage.setItem('sb-z-auth-token', 'stale');
    localStorage.setItem('ml-scene-mode', 'evening');

    await escapeSignOut();

    expect(localStorage.getItem('sb-z-auth-token')).toBeNull();
    expect(localStorage.getItem('ml-scene-mode')).toBe('evening');
  });

  it('redirects with a HARD navigation, not a router push', async () => {
    await escapeSignOut();
    expect(assign).toHaveBeenCalledWith('/');
  });
});
