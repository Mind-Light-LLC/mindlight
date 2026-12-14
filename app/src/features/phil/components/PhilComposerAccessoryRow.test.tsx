import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhilComposerAccessoryRow } from './PhilComposerAccessoryRow';

describe('PhilComposerAccessoryRow', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    cleanup();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  it('mounts the phil-composer-allowance readiness marker on desktop and tablet viewports', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    render(<PhilComposerAccessoryRow>Autonomy</PhilComposerAccessoryRow>);
    expect(screen.getByText('Autonomy')).toBeInTheDocument();
    expect(screen.getByTestId('phil-composer-allowance')).toBeInTheDocument();
  });

  it('omits the phil-composer-allowance marker below 768px so phone captures skip optional waits cleanly', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query === '(max-width: 767px)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    render(<PhilComposerAccessoryRow>Autonomy</PhilComposerAccessoryRow>);
    expect(screen.getByText('Autonomy')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-composer-allowance')).toBeNull();
  });
});
