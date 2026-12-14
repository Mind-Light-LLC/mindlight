import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import StageMarkerSection from './StageMarkerSection';
import type { PersonaCta } from '@lib/auth/personaNavigation';

vi.mock('@features/auth', async () =>
  vi.importActual('@features/auth/createAccount/accountTypeDoor'),
);

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));

const signedOutCta: PersonaCta = {
  primaryLabel: 'Get started',
  primaryAction: 'link',
  primaryHref: '/login',
};

describe('StageMarkerSection', () => {
  it('states the pre-launch stage and the founder posture sentence', () => {
    render(
      <MemoryRouter>
        <StageMarkerSection personaCta={signedOutCta} signedOut />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Mind Light is pre-launch.' })).toBeTruthy();
    expect(
      screen.getByText(
        'The directory is live. Donations turn on per organization after free verification.',
      ),
    ).toBeTruthy();
  });

  it('repeats the persona CTA exactly once and shows the doors when signed out', () => {
    const { container } = render(
      <MemoryRouter>
        <StageMarkerSection personaCta={signedOutCta} signedOut />
      </MemoryRouter>,
    );
    expect(container.querySelectorAll('.ml-glass-cta--hero')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /We are a nonprofit/ })).toBeTruthy();
  });

  it('hides the persona doors for signed-in visitors', () => {
    render(
      <MemoryRouter>
        <StageMarkerSection
          personaCta={{ primaryLabel: 'My giving', primaryAction: 'link', primaryHref: '/giving' }}
          signedOut={false}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('link', { name: /We are a nonprofit/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'My giving' })).toBeTruthy();
  });
});
