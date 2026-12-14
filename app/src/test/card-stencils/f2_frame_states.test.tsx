import { fireEvent, render, screen } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { CardFace, CardFrame, type CardState } from '@features/widgets';
import { makeStencilModule, makeTestCard, slotAt } from './stencilTestHarness';

const CARD = makeTestCard({ key: 'cash', title: 'Cash on hand', page: 'finances' });

const READY_FACE = makeStencilModule('figure', {
  value: { display: '$48,200' },
  line: 'Across 3 accounts.',
});

describe('F2: 6 CardFrame States (Tier 1 & Tier 2)', () => {
  it('T1-1: marks data-state attribute for all 6 CardFrame states', () => {
    const states: Array<[string, CardState]> = [
      ['loading', { status: 'loading' }],
      ['error', { status: 'error', retry: vi.fn() }],
      [
        'not-connected',
        {
          status: 'not-connected',
          source: 'QuickBooks',
          action: { label: 'Connect', onClick: vi.fn() },
        },
      ],
      [
        'empty',
        {
          status: 'empty',
          title: 'Nothing recorded yet',
          message: 'Add your first entry.',
          action: { label: 'Add entry', onClick: vi.fn() },
        },
      ],
      ['ready', { status: 'ready' }],
      ['stale', { status: 'ready', stale: { updated: '3 days ago', refresh: vi.fn() } }],
    ];
    for (const [expectedAttr, state] of states) {
      const { container, unmount } = render(
        <CardFrame slot={slotAt(2, 1, { card: CARD })} icon={Inbox} state={state}>
          <CardFace module={READY_FACE} slot={slotAt(2, 1, { card: CARD })} />
        </CardFrame>,
      );
      expect(container.querySelector('article')).toHaveAttribute('data-state', expectedAttr);
      unmount();
    }
  });

  it('T1-2: renders stencil face only in ready and stale states, suppressing it in non-ready states', () => {
    const nonReady: CardState[] = [
      { status: 'loading' },
      { status: 'error', retry: vi.fn() },
      { status: 'not-connected', source: 'QuickBooks' },
      {
        status: 'empty',
        title: 'No entries',
        message: 'Records appear here.',
        action: { label: 'Start', onClick: vi.fn() },
      },
    ];
    for (const state of nonReady) {
      const { container, unmount } = render(
        <CardFrame slot={slotAt(2, 1, { card: CARD })} icon={Inbox} state={state}>
          <CardFace module={READY_FACE} slot={slotAt(2, 1, { card: CARD })} />
        </CardFrame>,
      );
      expect(container.querySelector('[data-stencil]')).toBeNull();
      expect(screen.queryByText('$48,200')).toBeNull();
      unmount();
    }
  });

  it('T1-3: stale state renders StaleNotice with age text, Refresh button, and ready face', () => {
    const refresh = vi.fn();
    render(
      <CardFrame
        slot={slotAt(2, 2, { card: CARD })}
        icon={Inbox}
        state={{ status: 'ready', stale: { updated: '3 days ago', refresh } }}
      >
        <CardFace module={READY_FACE} slot={slotAt(2, 2, { card: CARD })} stale />
      </CardFrame>,
    );
    expect(screen.getByTestId('card-stale')).toHaveTextContent('Last updated 3 days ago.');
    expect(screen.getByText('$48,200')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Cash on hand' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('T1-4: error state renders role=alert, honest message, and Try again button', () => {
    const retry = vi.fn();
    render(
      <CardFrame
        slot={slotAt(2, 1, { card: CARD })}
        icon={Inbox}
        state={{ status: 'error', retry }}
      >
        <CardFace module={READY_FACE} slot={slotAt(2, 1, { card: CARD })} />
      </CardFrame>,
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Cash on hand could not load. Nothing was changed.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('T1-5: empty and not-connected states render distinct titles without in-card action buttons', () => {
    const connectClick = vi.fn();
    const { unmount } = render(
      <CardFrame
        slot={slotAt(2, 2, { card: CARD })}
        icon={Inbox}
        state={{
          status: 'not-connected',
          source: 'your bank',
          action: { label: 'Connect your bank', onClick: connectClick },
        }}
      />,
    );
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect your bank' })).toBeNull();
    unmount();

    const addClick = vi.fn();
    render(
      <CardFrame
        slot={slotAt(2, 2, { card: CARD })}
        icon={Inbox}
        state={{
          status: 'empty',
          title: 'Nothing recorded yet',
          message: 'Records show here once added.',
          action: { label: 'Add the first one', onClick: addClick },
        }}
      />,
    );
    expect(screen.getByText('Nothing recorded yet')).toBeInTheDocument();
    expect(screen.getByText('Records show here once added.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add the first one' })).toBeNull();
  });

  it('T2-1: error retry transitions cleanly to ready without leaking stale numbers while errored', () => {
    let errored = true;
    const retry = vi.fn(() => {
      errored = false;
    });
    const slot = slotAt(2, 1, { card: CARD });
    const { rerender } = render(
      <CardFrame slot={slot} icon={Inbox} state={{ status: 'error', retry }}>
        <CardFace module={READY_FACE} slot={slot} />
      </CardFrame>,
    );
    expect(screen.queryByText('$48,200')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(errored).toBe(false);
    rerender(
      <CardFrame slot={slot} icon={Inbox} state={{ status: 'ready' }}>
        <CardFace module={READY_FACE} slot={slot} />
      </CardFrame>,
    );
    expect(screen.getByText('$48,200')).toBeInTheDocument();
  });

  it('T2-2: stale without refresh omits Refresh button while preserving StaleNotice and face', () => {
    const slot = slotAt(2, 2, { card: CARD });
    render(
      <CardFrame
        slot={slot}
        icon={Inbox}
        state={{ status: 'ready', stale: { updated: 'yesterday' } }}
      >
        <CardFace module={READY_FACE} slot={slot} stale />
      </CardFrame>,
    );
    expect(screen.getByTestId('card-stale')).toHaveTextContent('Last updated yesterday.');
    expect(screen.queryByRole('button', { name: /Refresh/ })).toBeNull();
    expect(screen.getByText('$48,200')).toBeInTheDocument();
  });

  it('T2-3: empty state renders optional V8Source footnote while omitting legacy in-card action buttons', () => {
    const primary = vi.fn();
    const secondary = vi.fn();
    render(
      <CardFrame
        slot={slotAt(2, 2, { card: CARD })}
        icon={Inbox}
        state={{
          status: 'empty',
          title: 'No grants yet',
          message: 'Add an active grant.',
          action: { label: 'Add grant', onClick: primary },
          secondaryAction: { label: 'Import CSV', onClick: secondary },
          footnote: 'Synced from Grants table.',
        }}
      />,
    );
    expect(screen.getByText('Synced from Grants table.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add grant' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Import CSV' })).toBeNull();
  });

  it('T2-4: not-connected with action: null hides the connect button', () => {
    render(
      <CardFrame
        slot={slotAt(2, 2, { card: CARD })}
        icon={Inbox}
        state={{ status: 'not-connected', source: 'Stripe', action: null }}
      />,
    );
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('T2-5: viewOnly footer names the authorized actor role while keeping title and face', () => {
    const slot = slotAt(2, 2, { card: CARD });
    render(
      <CardFrame slot={slot} icon={Inbox} state={{ status: 'ready' }} viewOnly="Finance">
        <CardFace module={READY_FACE} slot={slot} />
      </CardFrame>,
    );
    expect(screen.getByText('View only. Finance can act on this.')).toBeInTheDocument();
    expect(screen.getByText('Cash on hand')).toBeInTheDocument();
    expect(screen.getByText('$48,200')).toBeInTheDocument();
  });
});
