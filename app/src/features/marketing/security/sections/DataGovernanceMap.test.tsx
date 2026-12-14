import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { GOVERNANCE_FLOW_NOTE, GOVERNANCE_ROWS } from '../securityData';
import DataGovernanceMap from './DataGovernanceMap';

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
    motion: { div: passthrough, p: passthrough },
    useReducedMotion: () => true,
  };
});

describe('DataGovernanceMap', () => {
  it('renders every audience governance row and flow note', () => {
    render(<DataGovernanceMap />);
    expect(screen.getByRole('heading', { name: 'Who can see your data.' })).toBeTruthy();
    for (const row of GOVERNANCE_ROWS) {
      expect(screen.getByRole('heading', { name: row.who })).toBeTruthy();
    }
    expect(screen.getByText(GOVERNANCE_FLOW_NOTE)).toBeTruthy();
  });
});
