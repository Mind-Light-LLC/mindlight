import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import HeroCtaButton from './HeroCtaButton';
import type { PersonaCta } from '@lib/auth/personaNavigation';

const linkCta: PersonaCta = {
  primaryLabel: 'Get started',
  primaryAction: 'link',
  primaryHref: '/login',
};

const donorCta: PersonaCta = {
  primaryLabel: 'My giving',
  primaryAction: 'link',
  primaryHref: '/giving',
  secondaryLabel: 'Explore the map',
  secondaryAction: 'scroll',
};

const renderCta = (props: Partial<React.ComponentProps<typeof HeroCtaButton>> = {}) =>
  render(
    <MemoryRouter>
      <HeroCtaButton cta={linkCta} variant="primary" {...props} />
    </MemoryRouter>,
  );

describe('HeroCtaButton', () => {
  it('renders a link CTA as a real anchor with its href', () => {
    renderCta();
    const link = screen.getByRole('link', { name: 'Get started' });
    expect(link.getAttribute('href')).toBe('/login');
  });

  it('renders the donor My giving CTA as a link to /giving', () => {
    renderCta({ cta: donorCta, variant: 'primary' });
    const link = screen.getByRole('link', { name: 'My giving' });
    expect(link.getAttribute('href')).toBe('/giving');
  });

  it('fires onExplore for a scroll CTA', () => {
    const onExplore = vi.fn();
    renderCta({ cta: donorCta, variant: 'secondary', onExplore });
    fireEvent.click(screen.getByRole('button', { name: 'Explore the map' }));
    expect(onExplore).toHaveBeenCalledTimes(1);
  });

  it('fires onOpenAuth for an openAuth CTA', () => {
    const onOpenAuth = vi.fn();
    renderCta({
      cta: { primaryLabel: 'Sign in', primaryAction: 'openAuth' },
      onOpenAuth,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(onOpenAuth).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when the variant has no label', () => {
    const { container } = renderCta({ cta: linkCta, variant: 'secondary' });
    expect(container.textContent).toBe('');
  });

  it('renders nothing for a link CTA without an href', () => {
    const { container } = renderCta({
      cta: { primaryLabel: 'Broken', primaryAction: 'link' },
    });
    expect(container.textContent).toBe('');
  });

  it('applies the gold class to primary and the outline class to secondary', () => {
    renderCta({ cta: donorCta, variant: 'primary' });
    expect(screen.getByRole('link', { name: 'My giving' }).className).toContain(
      'ml-glass-cta--aurora-gold',
    );
    renderCta({ cta: donorCta, variant: 'secondary' });
    expect(screen.getByRole('button', { name: 'Explore the map' }).className).toContain(
      'ml-glass-cta--outline-dark',
    );
  });
});
