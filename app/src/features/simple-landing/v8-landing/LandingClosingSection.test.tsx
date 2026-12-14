import { MemoryRouter } from 'react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingClosingSection } from './LandingClosingSection';

describe('LandingClosingSection', () => {
  it('renders the dark closing band with Mind Light mark, white schedule CTA, and legal links', () => {
    const onOpenSchedule = vi.fn();
    vi.stubGlobal('scrollTo', vi.fn());

    render(
      <MemoryRouter>
        <LandingClosingSection onOpenSchedule={onOpenSchedule} reducedMotion />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'The light is on.' })).toBeInTheDocument();
    expect(screen.getByAltText('Mind Light')).toHaveAttribute(
      'src',
      '/images/mind-light-mark-white.png',
    );
    expect(screen.queryByText(/GET STARTED ON MINDLIGHT\.STUDIO/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Schedule a meeting/i }));
    expect(onOpenSchedule).toHaveBeenCalledTimes(1);

    expect(
      screen.getByText('© 2026 Mind Light, P.B.C. · mindlight.studio · US-FED & US-CA'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Compare plans' })).toHaveAttribute('href', '/pricing');
    expect(screen.getByRole('link', { name: /Text Phil on iMessage/i })).toHaveAttribute(
      'href',
      '/login?mode=text-phil',
    );
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute(
      'href',
      '/?legal=privacy',
    );
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/?legal=terms');
    expect(screen.getByRole('link', { name: 'Legal' })).toHaveAttribute('href', '/?legal=legal');

    fireEvent.click(screen.getByRole('button', { name: 'Network' }));
    vi.unstubAllGlobals();
  });
});
