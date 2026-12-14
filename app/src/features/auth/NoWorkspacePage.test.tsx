import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import NoWorkspacePage from './NoWorkspacePage';

const { mockAuth, mockProfile } = vi.hoisted(() => ({
  mockAuth: { current: { user: { email: 'giver@example.org' } } as Record<string, unknown> },
  mockProfile: { current: { profile: null as Record<string, unknown> | null } },
}));

vi.mock('@contexts/AuthContext', () => ({ useAuth: () => mockAuth.current }));
vi.mock('@contexts/UserProfileContext', () => ({ useProfile: () => mockProfile.current }));

const renderPage = (profile: Record<string, unknown> | null) => {
  mockProfile.current = { profile };
  return render(
    <MemoryRouter>
      <NoWorkspacePage />
    </MemoryRouter>,
  );
};

describe('NoWorkspacePage', () => {
  it('states plainly that the account has no nonprofit workspace', () => {
    renderPage({ user_type: 'donor' });
    expect(screen.getByText(/not attached to a nonprofit workspace/i)).toBeInTheDocument();
    expect(screen.getByText('giver@example.org')).toBeInTheDocument();
  });

  it('sends a donor to the giving map and their giving', () => {
    renderPage({ user_type: 'donor' });
    expect(screen.getByRole('link', { name: /open the giving map/i })).toHaveAttribute(
      'href',
      '/map',
    );
    expect(screen.getByRole('link', { name: /my giving/i })).toHaveAttribute('href', '/giving');
  });

  it('sends a funder to the funder view, matching the map auth button split', () => {
    renderPage({ user_type: 'donor', account_intent: 'funder' });
    expect(screen.getByRole('link', { name: /open your funder view/i })).toHaveAttribute(
      'href',
      '/funder',
    );
    expect(screen.getByRole('link', { name: /explore the giving map/i })).toHaveAttribute(
      'href',
      '/map',
    );
  });

  it('keeps a route out for someone who does run a nonprofit', () => {
    renderPage({ user_type: 'donor' });
    expect(screen.getByRole('link', { name: /i run a nonprofit/i })).toHaveAttribute(
      'href',
      '/create-account',
    );
  });

  // The whole point of the screen: the app already knows. Anything that fetches
  // or retries here reintroduces the four-second connection-error dead end.
  it('renders without a profile rather than blocking on one', () => {
    renderPage(null);
    expect(screen.getByText(/not attached to a nonprofit workspace/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open the giving map/i })).toBeInTheDocument();
  });
});
