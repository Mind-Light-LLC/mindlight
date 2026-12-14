import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PaymentSection from './PaymentSection';

vi.mock('framer-motion', () => {
  const passthrough = React.forwardRef<HTMLDivElement, Record<string, unknown>>(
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
        <div ref={ref} {...dom}>
          {children as React.ReactNode}
        </div>
      );
    },
  );
  passthrough.displayName = 'MotionDivPassthrough';
  return {
    motion: { div: passthrough },
  };
});

describe('PaymentSection', () => {
  it('renders section heading, subtitle, content, and math breakdown cards', () => {
    render(
      <PaymentSection
        title="DIRECT ROUTING"
        subtitle="Zero middleman custody"
        content="Funds settle directly into the nonprofit account."
        icon={<span data-testid="section-icon" />}
        isLast={false}
        math={[
          {
            label: 'Platform fee',
            value: '0%',
            description: 'Mind Light charges zero platform cut',
          },
        ]}
      />,
    );

    expect(screen.getByTestId('section-icon')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'DIRECT ROUTING' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Zero middleman custody' })).toBeTruthy();
    expect(screen.getByText('PLATFORM FEE')).toBeTruthy();
    expect(screen.getByText('0%')).toBeTruthy();
    expect(screen.getByText('Mind Light charges zero platform cut')).toBeTruthy();
  });
});
