import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CLEARANCE_NOTE, STANDARDS } from '../securityData';
import ClearancesSection from './ClearancesSection';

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
        whileHover: _whileHover,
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

describe('ClearancesSection', () => {
  it('renders every attributed standard and the clearance disclosure note', () => {
    render(<ClearancesSection />);
    expect(screen.getByRole('heading', { name: 'The bar we build to.' })).toBeTruthy();
    for (const standard of STANDARDS) {
      expect(screen.getByText(standard.name)).toBeTruthy();
    }
    expect(screen.getByText(CLEARANCE_NOTE)).toBeTruthy();
  });
});
