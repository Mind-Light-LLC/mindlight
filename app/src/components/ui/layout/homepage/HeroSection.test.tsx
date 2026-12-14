import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import HeroSection from './HeroSection';
import type { PersonaCta } from '@lib/auth/personaNavigation';

vi.mock('@features/auth', async () =>
  vi.importActual('@features/auth/createAccount/accountTypeDoor'),
);

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));

const deviceState = { shouldReduceMotion: false };
vi.mock('@contexts/DeviceContext', () => ({
  useDevice: () => deviceState,
}));

const signedOutCta: PersonaCta = {
  primaryLabel: 'Get started',
  primaryAction: 'link',
  primaryHref: '/login',
};

const renderHero = (props: Partial<React.ComponentProps<typeof HeroSection>> = {}) =>
  render(
    <MemoryRouter>
      <HeroSection
        showArrow
        scrollToContent={() => {}}
        personaCta={signedOutCta}
        signedOut
        loadingPhase="network"
        {...props}
      />
    </MemoryRouter>,
  );

describe('HeroSection', () => {
  beforeEach(() => {
    deviceState.shouldReduceMotion = false;
  });

  it('renders the h1 and the exact corrected tagline', () => {
    renderHero();
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading.textContent).toContain('Mind');
    expect(heading.textContent).toContain('Light');
    expect(
      screen.getByText('Where nonprofits manage their work, and funders see a verified record.'),
    ).toBeTruthy();
  });

  it('shows the chevron only when showArrow is true and fires on Enter / Space', () => {
    const scrollToContent = vi.fn();
    renderHero({ scrollToContent });
    const chevron = screen.getByRole('button', { name: 'Open the network' });
    expect(chevron.textContent).toContain('OPEN THE NETWORK');

    fireEvent.keyDown(chevron, { key: 'Enter' });
    fireEvent.keyDown(chevron, { key: ' ' });
    expect(scrollToContent).toHaveBeenCalledTimes(2);
  });

  it('hides the chevron when showArrow is false', () => {
    renderHero({ showArrow: false });
    expect(screen.queryByRole('button', { name: 'Open the network' })).toBeNull();
  });

  it('suppresses the chevron bounce under reduced motion', () => {
    deviceState.shouldReduceMotion = true;
    renderHero();
    const chevron = screen.getByRole('button', { name: 'Open the network' });
    expect(chevron.style.animation).toBe('none');
  });

  it('mounts the persona doors only for signed-out visitors', () => {
    renderHero();
    expect(screen.getByRole('link', { name: /I want to give/ })).toBeTruthy();
  });

  it('omits the persona doors when signed in', () => {
    renderHero({
      signedOut: false,
      personaCta: { primaryLabel: 'My giving', primaryAction: 'link', primaryHref: '/giving' },
    });
    expect(screen.queryByRole('link', { name: /I want to give/ })).toBeNull();
  });

  it('contains no simulation remnants', () => {
    const { container } = renderHero();
    const text = container.textContent ?? '';
    expect(text).not.toContain('Simulated preview');
    expect(text).not.toContain('Donation Stream');
    expect(text).not.toContain('Settled');
  });
});
