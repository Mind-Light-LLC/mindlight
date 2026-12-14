import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import SecurityFooterCta from './SecurityFooterCta';

vi.mock('@contexts/DeviceContext', () => ({
  useDevice: () => ({ isMobile: false }),
}));

vi.mock('framer-motion', () => {
  const passthrough = React.forwardRef<HTMLElement, Record<string, unknown>>(
    ({ children, ...rest }, ref) => {
      const {
        animate: _animate,
        initial: _initial,
        transition: _transition,
        whileInView: _whileInView,
        viewport: _viewport,
        ...dom
      } = rest;
      return (
        <div ref={ref as React.Ref<HTMLDivElement>} {...dom}>
          {children as React.ReactNode}
        </div>
      );
    },
  );
  passthrough.displayName = 'MotionPassthrough';
  return {
    motion: { div: passthrough },
    useReducedMotion: () => true,
  };
});

describe('SecurityFooterCta', () => {
  it('links to vulnerability reporting email and privacy standards page', () => {
    render(
      <MemoryRouter>
        <SecurityFooterCta />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'See something? Tell us.' })).toBeTruthy();
    const reportLink = screen.getByRole('link', { name: /report a vulnerability/i });
    expect(reportLink.getAttribute('href')).toBe(
      'mailto:contact@mindlight.studio?subject=Security%20report',
    );
    const privacyLink = screen.getByRole('link', { name: /privacy standards/i });
    expect(privacyLink.getAttribute('href')).toBe('/privacy');
  });
});
