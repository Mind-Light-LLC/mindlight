import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PRACTICES } from '../securityData';
import PracticesGrid from './PracticesGrid';

vi.mock('@contexts/DeviceContext', () => ({
  useDevice: () => ({ isMobile: false }),
}));

vi.mock('framer-motion', () => {
  const passthrough = React.forwardRef<HTMLElement, Record<string, unknown>>(
    ({ children, ...rest }, ref) => {
      const {
        animate: _animate,
        initial: _initial,
        exit: _exit,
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
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useReducedMotion: () => true,
  };
});

describe('PracticesGrid', () => {
  it('renders all practice cards and expands mechanism details on click', () => {
    render(<PracticesGrid />);
    expect(screen.getByRole('heading', { name: 'Controls we hold ourselves to.' })).toBeTruthy();
    for (const practice of PRACTICES) {
      expect(screen.getByRole('heading', { name: practice.title })).toBeTruthy();
    }

    const firstButton = screen.getAllByRole('button')[0];
    expect(firstButton.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(firstButton);
    expect(firstButton.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(PRACTICES[0].how[0])).toBeTruthy();
  });
});
