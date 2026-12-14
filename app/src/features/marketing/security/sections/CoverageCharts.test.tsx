import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { COVERAGE } from '../securityData';
import CoverageCharts from './CoverageCharts';

vi.mock('@contexts/DeviceContext', () => ({
  useDevice: () => ({ isMobile: false }),
}));

vi.mock('framer-motion', () => {
  const passthroughDiv = React.forwardRef<HTMLDivElement, Record<string, unknown>>(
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
        <div ref={ref} {...dom}>
          {children as React.ReactNode}
        </div>
      );
    },
  );
  passthroughDiv.displayName = 'MotionDivPassthrough';

  const passthroughCircle = React.forwardRef<SVGCircleElement, Record<string, unknown>>(
    (rest, ref) => {
      const {
        animate: _animate,
        initial: _initial,
        transition: _transition,
        whileInView: _whileInView,
        viewport: _viewport,
        ...dom
      } = rest;
      return <circle ref={ref} {...dom} />;
    },
  );
  passthroughCircle.displayName = 'MotionCirclePassthrough';

  return {
    motion: { div: passthroughDiv, circle: passthroughCircle },
    useReducedMotion: () => true,
  };
});

describe('CoverageCharts', () => {
  it('renders each checkable coverage fact and its label', () => {
    render(<CoverageCharts />);
    expect(screen.getByRole('heading', { name: 'What the controls add up to.' })).toBeTruthy();
    for (const fact of COVERAGE) {
      expect(screen.getByText(fact.label)).toBeTruthy();
      expect(screen.getAllByText(fact.display).length).toBeGreaterThan(0);
    }
  });
});
