import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import PersonaDoorRow from './PersonaDoorRow';

// Keep the test on the real door catalog (pure module) without loading the
// whole auth feature barrel into jsdom.
vi.mock('@features/auth', async () =>
  vi.importActual('@features/auth/createAccount/accountTypeDoor'),
);

const authState: { user: { id: string } | null } = { user: null };
vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => authState,
}));

const renderRow = (props: React.ComponentProps<typeof PersonaDoorRow> = {}) =>
  render(
    <MemoryRouter>
      <PersonaDoorRow {...props} />
    </MemoryRouter>,
  );

describe('PersonaDoorRow', () => {
  beforeEach(() => {
    authState.user = null;
  });

  it('renders three doors: donor and funder to the waitlist, nonprofit to create-account', () => {
    renderRow();
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(3);

    // Donor and funder gauge pre-launch interest via the waitlist.
    const give = screen.getByRole('link', { name: /I want to give/ });
    expect(give.getAttribute('href')).toBe('/waitlist?persona=donor');

    const fund = screen.getByRole('link', { name: /We fund and grant/ });
    expect(fund.getAttribute('href')).toBe('/waitlist?persona=funder');

    // Nonprofit continues into the live create-account flow.
    const nonprofit = screen.getByRole('link', { name: /We are a nonprofit/ });
    expect(nonprofit.getAttribute('href')).toBe('/create-account?type=nonprofit');
  });

  it('renders nothing for a signed-in user', () => {
    authState.user = { id: 'u1' };
    const { container } = renderRow();
    expect(container.textContent).toBe('');
  });

  it('exposes the row as labelled navigation', () => {
    renderRow();
    expect(screen.getByRole('navigation', { name: 'Choose how you want to start' })).toBeTruthy();
  });
});
