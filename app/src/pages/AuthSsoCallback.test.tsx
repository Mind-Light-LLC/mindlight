import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

const calls: string[] = [];

const getSessionAuth = vi.fn();
const provisionSsoMembershipAuth = vi.fn();
const fetchProfile = vi.fn();
const resolvePostAuthLandingPath = vi.fn();

vi.mock('@api/domains/auth', () => ({
  isAuthConfigured: () => true,
  getSessionAuth: (...args: unknown[]) => getSessionAuth(...args),
  provisionSsoMembershipAuth: (...args: unknown[]) => provisionSsoMembershipAuth(...args),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ fetchProfile }),
}));

vi.mock('@lib/auth/postAuthLanding', async (importOriginal) => ({
  // isSafeInternalPath stays real: it is the guard against `/\evil.com`, and a
  // stubbed version would assert nothing about the thing worth asserting.
  ...(await importOriginal<typeof import('@lib/auth/postAuthLanding')>()),
  resolvePostAuthLandingPath: (...args: unknown[]) => resolvePostAuthLandingPath(...args),
}));

const { default: AuthSsoCallback } = await import('@/pages/AuthSsoCallback');

function LandingProbe() {
  const { pathname } = useLocation();
  return <div data-testid="landed">{pathname}</div>;
}

function renderAt(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/auth/sso/callback" element={<AuthSsoCallback />} />
        <Route path="*" element={<LandingProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

const withSession = () =>
  getSessionAuth.mockResolvedValue({
    data: { session: { user: { id: 'user-1', email: 'someone@goodorg.org' } } },
    error: null,
  });

describe('AuthSsoCallback', () => {
  beforeEach(() => {
    calls.length = 0;
    vi.clearAllMocks();
    provisionSsoMembershipAuth.mockImplementation(async () => {
      calls.push('provision');
      return { status: 'provisioned', nonprofitId: 'org-1', role: 'staff' };
    });
    fetchProfile.mockImplementation(async () => {
      calls.push('fetchProfile');
      return { id: 'user-1' };
    });
    resolvePostAuthLandingPath.mockReturnValue({ path: '/dashboard', reason: 'team_member' });
  });

  it('provisions org membership BEFORE reading the profile', async () => {
    // The ordering is the whole reason this page exists separately from the OAuth
    // callback. resolvePostAuthLandingPath reads the membership row that
    // provisionSsoMembershipAuth creates; reversed, a correctly provisioned user
    // resolves against a profile that has no org and lands on /no-workspace.
    withSession();
    renderAt('/auth/sso/callback');

    await waitFor(() => expect(screen.getByTestId('landed')).toHaveTextContent('/dashboard'));
    expect(calls).toEqual(['provision', 'fetchProfile']);
  });

  it('honours a safe ?next only when the resolved landing is the map', async () => {
    withSession();
    resolvePostAuthLandingPath.mockReturnValue({ path: '/map', reason: 'no_org' });
    renderAt('/auth/sso/callback?next=/grants');

    await waitFor(() => expect(screen.getByTestId('landed')).toHaveTextContent('/grants'));
  });

  it('ignores ?next when the resolver picked a real workspace destination', async () => {
    withSession();
    renderAt('/auth/sso/callback?next=/grants');

    await waitFor(() => expect(screen.getByTestId('landed')).toHaveTextContent('/dashboard'));
  });

  it('rejects a protocol-relative ?next rather than leaving our origin', async () => {
    withSession();
    resolvePostAuthLandingPath.mockReturnValue({ path: '/map', reason: 'no_org' });
    renderAt('/auth/sso/callback?next=/\\evil.com');

    await waitFor(() => expect(screen.getByTestId('landed')).toHaveTextContent('/map'));
  });

  it('still lands the user when provisioning returns nothing', async () => {
    // A session GoTrue established by some non-SSO means is refused by the edge
    // function. That user is genuinely signed in, so they get the normal
    // no-workspace surface, not an error screen.
    withSession();
    provisionSsoMembershipAuth.mockResolvedValue(null);
    resolvePostAuthLandingPath.mockReturnValue({ path: '/no-workspace', reason: 'no_org' });
    renderAt('/auth/sso/callback');

    await waitFor(() => expect(screen.getByTestId('landed')).toHaveTextContent('/no-workspace'));
  });

  it('shows a recoverable error when the IdP round-trip left no session', async () => {
    getSessionAuth.mockResolvedValue({ data: { session: null }, error: null });
    renderAt('/auth/sso/callback');

    expect(await screen.findByText(/did not reach us/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /back to sign-in/i })).toBeInTheDocument();
    expect(provisionSsoMembershipAuth).not.toHaveBeenCalled();
  });
});
