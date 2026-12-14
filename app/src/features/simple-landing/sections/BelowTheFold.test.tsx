import React from 'react';
import { MemoryRouter } from 'react-router';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import BelowTheFold from './BelowTheFold';
import { KeepersLog } from './KeepersLog';

vi.mock('../components/NonprofitPicker', () => ({
  NonprofitPicker: ({ placeholder }: { placeholder?: string }) => (
    <input data-testid="picker" placeholder={placeholder ?? 'Search for your nonprofit'} />
  ),
}));

class MockIntersectionObserver {
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
}

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const renderArc = () =>
  render(
    <MemoryRouter>
      <BelowTheFold onPick={vi.fn()} />
    </MemoryRouter>,
  );

describe('BelowTheFold', () => {
  // Asserted as a sequence, not a set. This test was named "in reading order"
  // while only checking presence, so it would have passed against any
  // permutation, including the one this arc was reordered away from, where the
  // proof of the hero's claim sat fourth, below the night watch.
  const ARC_IN_ORDER = [
    'See the whole organization before the next question arrives.',
    'The machinery, working',
    'Every number shows its receipts',
    'While you slept',
    'The light is on.',
  ];

  it('renders the full section arc in reading order', () => {
    const { container } = renderArc();

    const rendered = ARC_IN_ORDER.map((heading) => screen.getByText(heading));
    rendered.forEach((node) => expect(node).toBeInTheDocument());

    // Document order, read off the DOM rather than assumed from the array.
    const all = Array.from(container.querySelectorAll<HTMLElement>('*'));
    const positions = rendered.map((node) => all.indexOf(node));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('leads with the workspace proof, not the vignettes', () => {
    const { container } = renderArc();
    const all = Array.from(container.querySelectorAll<HTMLElement>('*'));

    const forge = all.indexOf(
      screen.getByText('See the whole organization before the next question arrives.'),
    );
    const vignettes = all.indexOf(screen.getByText('The machinery, working'));

    expect(forge).toBeGreaterThan(-1);
    expect(forge).toBeLessThan(vignettes);
  });

  it('re-offers nonprofit search in the closing section', () => {
    renderArc();
    expect(screen.getAllByTestId('picker')).toHaveLength(1);
  });

  // Removed 2026-09-14 at Dishant's call. Pricing is /pricing's job and the
  // refusals belong on the trust pages; neither sits between the night watch
  // and the door any more. Pinned so they cannot drift back in unnoticed.
  it('carries neither the cost line nor the refusals', () => {
    renderArc();
    expect(screen.queryByText('Free until it earns its keep')).not.toBeInTheDocument();
    expect(screen.queryByText('Trust is what a machine refuses to do')).not.toBeInTheDocument();
    expect(screen.queryByText(/\$150/)).not.toBeInTheDocument();
  });

  it('holds the keeper’s log until real quotes exist', () => {
    renderArc();
    expect(screen.queryByText('The keeper’s log')).not.toBeInTheDocument();
  });
});

describe('KeepersLog', () => {
  it('renders nothing when the log is empty', () => {
    const { container } = render(<KeepersLog entries={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders dated entries when quotes exist', () => {
    render(
      <KeepersLog
        entries={[{ date: 'Mar 4', text: 'First grant through the machine.', attribution: 'ED' }]}
      />,
    );
    expect(screen.getByText('First grant through the machine.')).toBeInTheDocument();
    expect(screen.getByText('Mar 4')).toBeInTheDocument();
  });
});
