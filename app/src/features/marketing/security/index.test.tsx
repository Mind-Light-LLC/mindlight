import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { FORBIDDEN_SECURITY_OVERCLAIMS, HERO_LEAD, SECURITY_CLAIMS } from './securityClaims';
import SecurityPage from './index';

vi.mock('@contexts/DeviceContext', () => ({
  useDevice: () => ({ isMobile: false }),
}));

vi.mock('./sections/SecurityFooterCta', () => ({
  default: () => <footer>privacy standards</footer>,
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
        exit: _exit,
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
    motion: {
      div: passthrough,
      p: passthrough,
      h1: passthrough,
      circle: passthrough,
    },
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useReducedMotion: () => true,
  };
});

describe('SecurityPage', () => {
  it('shows every ED fact and none of the known overclaims', () => {
    render(<SecurityPage />);

    expect(screen.getByText(/inspect/i)).toBeTruthy();
    expect(screen.getByText(HERO_LEAD)).toBeTruthy();
    for (const claim of SECURITY_CLAIMS) {
      expect(screen.getByRole('heading', { level: 3, name: claim.title })).toBeTruthy();
    }

    const pageText = document.body.textContent?.toLowerCase() ?? '';
    for (const needle of FORBIDDEN_SECURITY_OVERCLAIMS) {
      expect(pageText, needle).not.toContain(needle);
    }
  });
});
