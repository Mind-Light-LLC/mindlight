import type { ComponentProps } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import NavAuthActions, { resolvePersonaPillTarget } from './NavAuthActions';
import type { PersonaCta } from '@lib/auth/personaNavigation';

const dashboardCta: PersonaCta = {
  primaryLabel: 'Go to dashboard',
  primaryCompactLabel: 'My dashboard',
  primaryAction: 'link',
  primaryHref: '/dashboard/np-1',
};

const funderCta: PersonaCta = {
  primaryLabel: 'Funding desk',
  primaryCompactLabel: 'Funding desk',
  primaryAction: 'link',
  primaryHref: '/funder',
};

const donorCta: PersonaCta = {
  primaryLabel: 'My giving',
  primaryCompactLabel: 'My giving',
  primaryAction: 'link',
  primaryHref: '/giving',
};

const loadingCta: PersonaCta = {
  primaryLabel: 'Loading...',
  primaryAction: 'scroll',
};

const LocationProbe = () => {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
};

const renderActions = (props: Partial<ComponentProps<typeof NavAuthActions>> = {}) =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <NavAuthActions user={{ id: 'u1' }} personaCta={null} {...props} />
      <Routes>
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );

describe('NavAuthActions', () => {
  it('renders the Try it pill when signed out', () => {
    renderActions({ user: null });
    const login = screen.getByRole('link', { name: /try it/i });
    expect(login.getAttribute('href')).toBe('/login');
    expect(screen.queryByRole('button', { name: /open dashboard/i })).toBeNull();
  });

  it('toggles the Open dashboard dropdown with nonprofit href, My billing, hr separator, and Log out', async () => {
    const user = userEvent.setup();
    renderActions({ personaCta: dashboardCta });

    const trigger = screen.getByRole('button', { name: /open dashboard/i });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const menu = screen.getByRole('menu');
    expect(menu).toHaveAttribute('focusgroup', 'menu nomemory');
    expect(menu.querySelector('hr')).not.toBeNull();

    const dashItem = screen.getByRole('menuitem', { name: /open dashboard/i });
    expect(dashItem.getAttribute('href')).toBe('/dashboard/np-1');
    expect(dashItem).toHaveAttribute('target', '_blank');
    expect(dashItem).toHaveAttribute('rel', 'noopener noreferrer');

    const billingItem = screen.getByRole('menuitem', { name: /my billing/i });
    expect(billingItem.getAttribute('href')).toBe('/billing');
    expect(billingItem).not.toHaveAttribute('target');
    expect(screen.getByRole('menuitem', { name: /log out/i })).toBeTruthy();

    await user.click(billingItem);
    expect(screen.getByTestId('location').textContent).toBe('/billing');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('points Open dashboard at /funder for funders and /dashboard when personaCta is null or loading', async () => {
    const user = userEvent.setup();
    const { unmount } = renderActions({ personaCta: funderCta });
    await user.click(screen.getByRole('button', { name: /open dashboard/i }));
    expect(screen.getByRole('menuitem', { name: /open dashboard/i })).toHaveAttribute(
      'href',
      '/funder',
    );
    unmount();

    const second = renderActions({ personaCta: loadingCta });
    await user.click(screen.getByRole('button', { name: /open dashboard/i }));
    expect(screen.getByRole('menuitem', { name: /open dashboard/i })).toHaveAttribute(
      'href',
      '/dashboard',
    );
    second.unmount();

    renderActions({ personaCta: null });
    await user.click(screen.getByRole('button', { name: /open dashboard/i }));
    expect(screen.getByRole('menuitem', { name: /open dashboard/i })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  it('never renders a dropdown giving item', async () => {
    const user = userEvent.setup();
    renderActions({ personaCta: dashboardCta });
    await user.click(screen.getByRole('button', { name: /open dashboard/i }));
    expect(screen.queryByRole('menuitem', { name: /my giving/i })).toBeNull();
  });

  it('supports keyboard navigation, Escape focus restore, and outside click dismissal', async () => {
    const user = userEvent.setup();
    renderActions({ personaCta: dashboardCta, color: '#000' });

    const trigger = screen.getByRole('button', { name: /open dashboard/i });
    trigger.focus();

    await user.keyboard('{ArrowDown}');
    const dashItem = screen.getByRole('menuitem', { name: /open dashboard/i });
    const billingItem = screen.getByRole('menuitem', { name: /my billing/i });
    const logoutItem = screen.getByRole('menuitem', { name: /log out/i });
    expect(document.activeElement).toBe(dashItem);

    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(billingItem);

    await user.keyboard('{End}');
    expect(document.activeElement).toBe(logoutItem);

    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(dashItem);

    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(logoutItem);

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await user.click(trigger);
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('resolvePersonaPillTarget', () => {
  it('maps link CTAs to their href', () => {
    expect(resolvePersonaPillTarget(funderCta)).toEqual({
      href: '/funder',
      label: 'Funding desk',
    });
    expect(resolvePersonaPillTarget(donorCta)).toEqual({
      href: '/giving',
      label: 'My giving',
    });
  });

  it('renders no pill for scroll or openAuth primaries or a missing CTA', () => {
    expect(resolvePersonaPillTarget(loadingCta)).toBeNull();
    expect(
      resolvePersonaPillTarget({ primaryLabel: 'Get started', primaryAction: 'openAuth' }),
    ).toBeNull();
    expect(resolvePersonaPillTarget(null)).toBeNull();
  });

  it('prefers the compact label when present', () => {
    expect(resolvePersonaPillTarget(dashboardCta)?.label).toBe('My dashboard');
  });
});
