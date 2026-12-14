import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import HeroSection from './HeroSection';
import TrustStripSection from './TrustStripSection';
import StageMarkerSection from './StageMarkerSection';
import type { PersonaCta } from '@lib/auth/personaNavigation';

vi.mock('@features/auth', async () =>
  vi.importActual('@features/auth/createAccount/accountTypeDoor'),
);

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));

vi.mock('@contexts/DeviceContext', () => ({
  useDevice: () => ({ shouldReduceMotion: true }),
}));

const signedOutCta: PersonaCta = {
  primaryLabel: 'Get started',
  primaryAction: 'link',
  primaryHref: '/login',
};

const BANNED_STRINGS = [
  'Live Donation',
  'Funder Match',
  'Settled',
  'Sarah J.',
  'Marcus V.',
  'Emma W.',
  '$0.94',
  '98%',
  'Simulated preview',
  'MLII',
  'mindlight.org',
  'mindlight.com',
  '\u2014', // the em dash character (house style bans it in public copy)
];

const PERCENT_ALLOWLIST = new Set(['0%', '100%']);

const renderFullPageCopy = () =>
  render(
    <MemoryRouter>
      <HeroSection
        showArrow
        scrollToContent={() => {}}
        personaCta={signedOutCta}
        signedOut
        loadingPhase="network"
      />
      <TrustStripSection />
      <StageMarkerSection personaCta={signedOutCta} signedOut />
    </MemoryRouter>,
  );

describe('homepage claim integrity', () => {
  it('renders zero dollar figures anywhere on the page', () => {
    const { container } = renderFullPageCopy();
    expect(container.textContent ?? '').not.toMatch(/\$\d/);
  });

  it('keeps every percent token inside the {0%, 100%} allowlist', () => {
    const { container } = renderFullPageCopy();
    const text = container.textContent ?? '';
    const matches = text.match(/\d+(?:\.\d+)?%/g) ?? [];
    expect(matches.length).toBeGreaterThan(0);
    for (const match of matches) {
      expect(PERCENT_ALLOWLIST.has(match), `percent token "${match}" is not allowlisted`).toBe(
        true,
      );
    }
  });

  it('contains none of the banned fabricated-activity or domain strings', () => {
    const { container } = renderFullPageCopy();
    const text = container.textContent ?? '';
    for (const banned of BANNED_STRINGS) {
      expect(text.includes(banned), `banned string "${banned}" found on the page`).toBe(false);
    }
  });

  it('renders the corrected tagline', () => {
    const { container } = renderFullPageCopy();
    expect(container.textContent).toContain(
      'Where nonprofits manage their work, and funders see a verified record.',
    );
  });

  it('keeps heading levels in order: exactly one h1, no skipped levels', () => {
    const { container } = renderFullPageCopy();
    const headings = Array.from(container.querySelectorAll('h1, h2, h3, h4, h5, h6'));
    const levels = headings.map((heading) => Number(heading.tagName.charAt(1)));

    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    expect(levels[0]).toBe(1);
    for (let i = 1; i < levels.length; i += 1) {
      expect(
        levels[i] - levels[i - 1],
        `heading level jumps from h${levels[i - 1]} to h${levels[i]}`,
      ).toBeLessThanOrEqual(1);
    }
  });
});
