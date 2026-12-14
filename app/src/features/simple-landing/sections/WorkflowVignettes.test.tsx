import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import WorkflowVignettes from './WorkflowVignettes';

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

let observerCallback: ObserverCallback | null = null;
const observe = vi.fn();
const disconnect = vi.fn();

class MockIntersectionObserver {
  constructor(callback: ObserverCallback) {
    observerCallback = callback;
  }
  observe = observe;
  disconnect = disconnect;
  unobserve = vi.fn();
}

beforeEach(() => {
  observerCallback = null;
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('WorkflowVignettes', () => {
  it('renders the section header and all three workflow vignettes', () => {
    render(<WorkflowVignettes />);

    expect(screen.getByText('The machinery, working')).toBeInTheDocument();
    expect(screen.getByText('A funding notice becomes a submission')).toBeInTheDocument();
    expect(screen.getByText('The field reports itself')).toBeInTheDocument();
    expect(screen.getByText('Every dollar lands somewhere real')).toBeInTheDocument();

    // Faithful product labels: pipeline stages and the donut dimension toggle.
    expect(screen.getByText('Submitted ✓')).toBeInTheDocument();
    expect(screen.getByText('Programs', { selector: '.fv-t' })).toBeInTheDocument();
    expect(screen.getByText('Vendors', { selector: '.fv-t' })).toBeInTheDocument();
  });

  it('holds the loops paused until scrolled into view, then plays', async () => {
    const { container } = render(<WorkflowVignettes />);
    const section = container.querySelector('#see-it-work');

    expect(section).not.toBeNull();
    expect(section).toHaveAttribute('data-play', '0');
    expect(observe).toHaveBeenCalled();

    observerCallback?.([{ isIntersecting: true }]);
    await waitFor(() => expect(section).toHaveAttribute('data-play', '1'));

    observerCallback?.([{ isIntersecting: false }]);
    await waitFor(() => expect(section).toHaveAttribute('data-play', '0'));
  });

  it('disconnects the observer on unmount', () => {
    const { unmount } = render(<WorkflowVignettes />);
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
