import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Wallet } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { CardFrame } from './CardFrame';
import type { CardSlot, CardState } from './CardFrame';
import { cardSize, defineCard } from './cardSizes';

const CARD = defineCard({
  key: 'cash',
  title: 'Cash on hand',
  page: 'finances',
  group: 'money-totals',
  size: { min: cardSize(1, 1), max: cardSize(2, 2) },
});

const SLOT: CardSlot = {
  card: CARD,
  visibility: 'full',
  savedSize: { colSpan: 1, rowSpan: 2 },
  size: { colSpan: 1, rowSpan: 2 },
  sizeClass: 'tall',
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
};

function draw(state: CardState) {
  return render(
    <CardFrame slot={SLOT} icon={Wallet} state={state} onOpen={vi.fn()}>
      <p>The face</p>
    </CardFrame>,
  );
}

const STATES: readonly [string, CardState][] = [
  ['loading', { status: 'loading' }],
  ['error', { status: 'error', retry: vi.fn() }],
  ['not-connected', { status: 'not-connected', source: 'your bank' }],
  [
    'empty',
    {
      status: 'empty',
      title: 'Nothing recorded yet',
      message: 'Records show here as they are added.',
      action: { label: 'Add the first one', onClick: vi.fn() },
    },
  ],
  ['ready', { status: 'ready' }],
  ['stale', { status: 'ready', stale: { updated: '3 days ago', refresh: vi.fn() } }],
];

describe('CardFrame states', () => {
  it.each(STATES)('marks the %s state on the card', (name, state) => {
    draw(state);
    expect(screen.getByRole('article', { name: 'Cash on hand' })).toHaveAttribute(
      'data-state',
      name,
    );
  });

  it('draws the face only when ready, stale or not', () => {
    const drawn = STATES.filter(([, state]) => {
      draw(state);
      const shown = screen.queryByText('The face') !== null;
      cleanup();
      return shown;
    }).map(([name]) => name);
    expect(drawn).toEqual(['ready', 'stale']);
  });

  it("draws a stale card's face under a notice of its age, with a refresh", () => {
    const refresh = vi.fn();
    draw({ status: 'ready', stale: { updated: '3 days ago', refresh } });
    expect(screen.getByTestId('card-stale')).toHaveTextContent('Last updated 3 days ago.');
    expect(screen.getByText('The face')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Cash on hand' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('says a stale card has no refresh by leaving the button out', () => {
    draw({ status: 'ready', stale: { updated: 'yesterday' } });
    expect(screen.getByTestId('card-stale')).toHaveTextContent('Last updated yesterday.');
    expect(screen.queryByRole('button', { name: /Refresh/ })).toBeNull();
  });

  it('keeps the stale notice off every other state', () => {
    for (const [name, state] of STATES) {
      draw(state);
      expect(screen.queryByTestId('card-stale') !== null).toBe(name === 'stale');
      cleanup();
    }
  });

  it('retries a card that could not load, without drawing a number', () => {
    const retry = vi.fn();
    draw({ status: 'error', retry });
    expect(screen.getByRole('alert')).toHaveTextContent('Cash on hand could not load.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('omits the long not-connected description on compact 1x1 cards so content stays inside corners', () => {
    const compactSlot: CardSlot = {
      ...SLOT,
      savedSize: { colSpan: 1, rowSpan: 1 },
      size: { colSpan: 1, rowSpan: 1 },
      sizeClass: 'compact',
    };
    render(
      <CardFrame
        slot={compactSlot}
        icon={Wallet}
        state={{ status: 'not-connected', source: 'your bank and books' }}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.queryByText(/Nothing is wired to your bank and books yet/i)).toBeNull();
    cleanup();

    draw({ status: 'not-connected', source: 'your bank and books' });
    expect(screen.getByText(/Nothing is wired to your bank and books yet/i)).toBeInTheDocument();
  });
});
