import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import MobileNavMenu from './MobileNavMenu';
import { NAV_TOP_PRODUCT_CHILDREN } from '@/config/navigation';
import type { PersonaCta } from '@lib/auth/personaNavigation';

const mockNavigate = vi.fn();
const signOutAuthMock = vi.fn();
const assignMock = vi.fn();

vi.mock('@api/domains/auth', () => ({
  signOutAuth: () => signOutAuthMock(),
}));

vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const dashboardCta: PersonaCta = {
  primaryLabel: 'Go to dashboard',
  primaryCompactLabel: 'My dashboard',
  primaryAction: 'link',
  primaryHref: '/dashboard/np-1',
};

const funderCta: PersonaCta = {
  primaryLabel: 'Funding desk',
  primaryAction: 'link',
  primaryHref: '/funder',
};

const donorCta: PersonaCta = {
  primaryLabel: 'Go to dashboard',
  primaryCompactLabel: 'My dashboard',
  primaryAction: 'link',
  primaryHref: '/dashboard',
};

const renderMenu = ({
  user = { email: 'donor@mindlight.studio' },
  personaCta = null,
  onClose = vi.fn(),
}: {
  user?: { email?: string | null } | null;
  personaCta?: PersonaCta | null;
  onClose?: () => void;
} = {}) => {
  render(
    <MemoryRouter>
      <MobileNavMenu isOpen onClose={onClose} user={user} personaCta={personaCta} />
    </MemoryRouter>,
  );
  return { onClose };
};

describe('MobileNavMenu auth section', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    signOutAuthMock.mockReset();
    signOutAuthMock.mockResolvedValue({ error: null });
    assignMock.mockReset();
    localStorage.clear();
    Object.defineProperty(window, 'location', {
      value: { ...window.location, assign: assignMock },
      writable: true,
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows the Try it pill when signed out', () => {
    renderMenu({ user: null });
    const login = screen.getByRole('link', { name: /try it/i });
    expect(login.getAttribute('href')).toBe('/login');
    expect(screen.queryByRole('link', { name: /open dashboard/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /my billing/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /log out/i })).toBeNull();
  });

  it.each([
    ['nonprofit', dashboardCta, '/dashboard/np-1'],
    ['funder', funderCta, '/funder'],
    ['donor', donorCta, '/dashboard'],
    ['missing cta fallback', null, '/dashboard'],
  ])(
    'opens Open dashboard for %s at %s in a new tab and closes the drawer',
    (_persona, cta, href) => {
      const { onClose } = renderMenu({ personaCta: cta });

      const dashLink = screen.getByRole('link', { name: /open dashboard/i });
      expect(dashLink).toHaveAttribute('href', href);
      expect(dashLink).toHaveAttribute('target', '_blank');
      expect(dashLink).toHaveAttribute('rel', 'noopener noreferrer');

      fireEvent.click(dashLink);
      expect(mockNavigate).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalledTimes(1);
    },
  );

  it('routes My billing to /billing and closes the drawer', () => {
    const { onClose } = renderMenu({ personaCta: dashboardCta });

    fireEvent.click(screen.getByRole('button', { name: /my billing/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/billing');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('runs escapeSignOut and closes the drawer on Log out', async () => {
    localStorage.setItem('sb-mobile-auth-token', 'token');
    const { onClose } = renderMenu({
      personaCta: { primaryLabel: 'Loading...', primaryAction: 'scroll' },
    });

    expect(screen.getByText('donor@mindlight.studio')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /log out/i }));

    expect(onClose).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => {
      expect(assignMock).toHaveBeenCalledWith('/');
    });
    expect(localStorage.getItem('sb-mobile-auth-token')).toBeNull();
  });

  it('renders no My giving row while giving is parked', () => {
    renderMenu({ personaCta: dashboardCta });
    expect(screen.queryByRole('button', { name: /my giving/i })).toBeNull();
  });
});

describe('MobileNavMenu top links', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
  });

  it('sends Learn more to /how-we-work', () => {
    renderMenu({ user: null });
    fireEvent.click(screen.getByRole('button', { name: /^learn more$/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/how-we-work');
  });
});

describe('MobileNavMenu dropdown children', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
  });

  const openProduct = () => {
    renderMenu({ user: null });
    fireEvent.click(screen.getByRole('button', { name: /^product$/i }));
  };

  it('opens the Giving Map in a new tab instead of navigating the drawer away', () => {
    openProduct();
    const givingMap = screen.getByTestId('mobile-nav-child-giving-map');

    expect(givingMap.tagName).toBe('A');
    expect(givingMap).toHaveAttribute('href', '/map');
    expect(givingMap).toHaveAttribute('target', '_blank');
    expect(givingMap.getAttribute('rel')).toContain('noopener');
  });

  it('closes the drawer on the new-tab child without a client navigation', () => {
    renderMenu({ user: null });
    fireEvent.click(screen.getByRole('button', { name: /^product$/i }));
    fireEvent.click(screen.getByTestId('mobile-nav-child-giving-map'));

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('leaves ordinary children as in-place go() buttons', () => {
    openProduct();
    const grants = screen.getByTestId('mobile-nav-child-grants');

    expect(grants.tagName).toBe('BUTTON');
    fireEvent.click(grants);
    expect(mockNavigate).toHaveBeenCalledWith('/product/grants');
  });

  it('shows the four workspace areas under a Workspace caption, each with its description', () => {
    openProduct();
    const group = screen.getByRole('group', { name: 'Workspace' });

    for (const id of ['grants', 'donors', 'programs', 'finances']) {
      const child = NAV_TOP_PRODUCT_CHILDREN.find((c) => c.id === id);
      const el = within(group).getByTestId(`mobile-nav-child-${id}`);
      expect(el).toHaveTextContent(child?.label ?? '');
      expect(el).toHaveTextContent(child?.description ?? '');
    }
  });

  it('keeps Meet Phil and the Giving Map outside the Workspace group', () => {
    openProduct();
    const group = screen.getByRole('group', { name: 'Workspace' });

    expect(within(group).queryByTestId('mobile-nav-child-meet-phil')).toBeNull();
    expect(within(group).queryByTestId('mobile-nav-child-giving-map')).toBeNull();
    expect(screen.getByTestId('mobile-nav-child-meet-phil')).toBeInTheDocument();
  });

  it('lists Meet Phil first and routes it to /meet-phil', () => {
    openProduct();
    const children = screen.getAllByTestId(/^mobile-nav-child-/);
    expect(children[0]).toHaveAttribute('data-testid', 'mobile-nav-child-meet-phil');

    fireEvent.click(children[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/meet-phil');
  });

  it('gives Trust the same rich rows: Why Trust Us first, then a Policies group', () => {
    renderMenu({ user: null });
    fireEvent.click(screen.getByRole('button', { name: /^trust$/i }));

    const children = screen.getAllByTestId(/^mobile-nav-child-/);
    expect(children[0]).toHaveAttribute('data-testid', 'mobile-nav-child-why-trust-us');
    const group = screen.getByRole('group', { name: 'Policies' });
    expect(within(group).getByTestId('mobile-nav-child-privacy')).toHaveTextContent(
      /export or delete/,
    );
  });
});
