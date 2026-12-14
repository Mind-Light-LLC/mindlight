import React, { useRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHomepageScrollChoreography } from './useHomepageScrollChoreography';

function Harness({
  curtainTop,
  securityTop,
  pricingTop = 1200,
  closingTop = 3200,
  reducedMotion = false,
}: {
  curtainTop: number;
  securityTop: number;
  pricingTop?: number;
  closingTop?: number;
  reducedMotion?: boolean;
}): JSX.Element {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const curtainRef = useRef<HTMLDivElement | null>(null);
  const heroScrimRef = useRef<HTMLDivElement | null>(null);
  const heroContentRef = useRef<HTMLDivElement | null>(null);
  const topFadeRef = useRef<HTMLDivElement | null>(null);
  const bottomFadeRef = useRef<HTMLDivElement | null>(null);

  const { navTone } = useHomepageScrollChoreography(
    { rootRef, curtainRef, heroScrimRef, heroContentRef, topFadeRef, bottomFadeRef },
    reducedMotion,
    'targetCurrent',
  );

  return (
    <div ref={rootRef} data-testid="tone" data-tone={navTone}>
      <a href="#sec-hero" data-nav-spy="#sec-hero">
        Workspace
      </a>
      <a href="#sec-security" data-nav-spy="#sec-security">
        Security
      </a>
      <a href="#sec-pricing" data-nav-spy="#sec-pricing">
        Pricing
      </a>
      <div ref={topFadeRef} data-testid="top-fade" />
      <div ref={bottomFadeRef} data-testid="bottom-fade" />
      <div ref={heroScrimRef} />
      <div ref={heroContentRef} />
      <div
        ref={(el) => {
          curtainRef.current = el;
          if (el) {
            el.getBoundingClientRect = () =>
              ({ top: curtainTop, bottom: curtainTop + 3600, height: 3600 }) as DOMRect;
          }
        }}
      >
        <section
          id="sec-security"
          data-draw-section="true"
          data-scroll-fade="true"
          ref={(el) => {
            if (el) {
              el.getBoundingClientRect = () =>
                ({ top: securityTop, bottom: securityTop + 500, height: 500 }) as DOMRect;
            }
          }}
        />
        <section
          id="sec-pricing"
          ref={(el) => {
            if (el) {
              el.getBoundingClientRect = () =>
                ({ top: pricingTop, bottom: pricingTop + 600, height: 600 }) as DOMRect;
            }
          }}
        />
        <section
          id="sec-closing"
          ref={(el) => {
            if (el) {
              el.getBoundingClientRect = () =>
                ({ top: closingTop, bottom: closingTop + 400, height: 400 }) as DOMRect;
            }
          }}
        />
      </div>
    </div>
  );
}

describe('useHomepageScrollChoreography', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes hero, evening (security), white (pricing), and closing nav tones', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });

    const { rerender } = render(<Harness curtainTop={780} securityTop={780} pricingTop={1400} />);
    expect(screen.getByTestId('tone')).toHaveAttribute('data-tone', 'hero');
    expect(Number(screen.getByTestId('bottom-fade').style.opacity)).toBe(0);

    rerender(<Harness curtainTop={20} securityTop={20} pricingTop={700} />);
    act(() => {
      fireEvent.scroll(window);
    });
    expect(screen.getByTestId('tone')).toHaveAttribute('data-tone', 'morning');
    expect(screen.getByText('Security')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('top-fade').style.background).toContain('246, 241, 230');

    rerender(<Harness curtainTop={-600} securityTop={-600} pricingTop={20} closingTop={700} />);
    act(() => {
      fireEvent.scroll(window);
    });
    expect(screen.getByTestId('tone')).toHaveAttribute('data-tone', 'white');
    expect(screen.getByText('Pricing')).toHaveAttribute('aria-current', 'true');

    rerender(<Harness curtainTop={-1600} securityTop={-1600} pricingTop={-800} closingTop={20} />);
    act(() => {
      fireEvent.scroll(window);
    });
    expect(screen.getByTestId('tone')).toHaveAttribute('data-tone', 'closing');
  });
});
