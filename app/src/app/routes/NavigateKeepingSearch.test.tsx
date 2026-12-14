import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { NavigateKeepingSearch } from '@/app/routes/NavigateKeepingSearch';

function LandingProbe() {
  const { pathname, search } = useLocation();
  return <div data-testid="landed">{`${pathname}${search}`}</div>;
}

function renderAt(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/join" element={<NavigateKeepingSearch to="/onboarding" />} />
        <Route path="/onboarding" element={<LandingProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('NavigateKeepingSearch', () => {
  it('carries the invite token across the /join redirect', () => {
    // The whole point: useNonprofitIntakeController reads `token` from the URL on
    // /onboarding, and accept_team_invitation cannot run without it.
    renderAt('/join?token=abc-123');
    expect(screen.getByTestId('landed')).toHaveTextContent('/onboarding?token=abc-123');
  });

  it('preserves every param, not just the first', () => {
    renderAt('/join?token=abc-123&ref=email');
    expect(screen.getByTestId('landed')).toHaveTextContent('/onboarding?token=abc-123&ref=email');
  });

  it('redirects cleanly when there is no query string', () => {
    renderAt('/join');
    expect(screen.getByTestId('landed')).toHaveTextContent('/onboarding');
  });
});
