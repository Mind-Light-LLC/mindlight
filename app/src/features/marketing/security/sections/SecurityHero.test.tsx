import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { HERO_LEAD } from '../securityClaims';
import SecurityHero from './SecurityHero';

vi.mock('@contexts/DeviceContext', () => ({
  useDevice: () => ({ isMobile: false }),
}));

vi.mock('framer-motion', () => {
  const passthrough = React.forwardRef<HTMLElement, Record<string, unknown>>(
    ({ children, ...rest }, ref) => {
      const { animate: _animate, initial: _initial, transition: _transition, ...dom } = rest;
      return (
        <div ref={ref as React.Ref<HTMLDivElement>} {...dom}>
          {children as React.ReactNode}
        </div>
      );
    },
  );
  passthrough.displayName = 'MotionPassthrough';
  return {
    motion: { div: passthrough, p: passthrough, h1: passthrough },
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useReducedMotion: () => true,
  };
});

describe('SecurityHero', () => {
  it('states that this page is the copy an ED can read without a call', () => {
    render(<SecurityHero />);
    expect(screen.getByText(/inspect/i)).toBeTruthy();
    expect(screen.getByText(HERO_LEAD)).toBeTruthy();
  });
});
