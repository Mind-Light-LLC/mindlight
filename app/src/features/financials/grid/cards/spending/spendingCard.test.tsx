import { fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  type CardPopupFilter,
  type CardSize,
  type CardSizeClass,
  type CardSlot,
} from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

vi.mock('../../../tabs/spending/money-event-inbox/MoneyEventInbox', () => ({
  default: (props: {
    nonprofitId: string | null | undefined;
    transactions: unknown[];
    onUpdated?: () => void;
  }) => (
    <div data-testid="mock-money-event-inbox">
      <span>{`inbox for ${props.nonprofitId ?? 'none'} (${props.transactions.length})`}</span>
      <button type="button" onClick={() => props.onUpdated?.()}>
        Trigger inbox update
      </button>
    </div>
  ),
}));

import { spendingCard } from './spendingCard';

const retry = vi.fn(async () => undefined);
const renderTab = vi.fn((tab: string, pill?: string | null) => `body for ${tab} ${pill}`);
const expense = { transaction_type: 'expense', transaction_date: '2026-11-02' };

/** Two charges to sort and one sorted to a program. */
function fixture(over: Partial<FinanceCardData> = {}): FinanceCardData {
  return {
    nonprofitId: 'org-1',
    readiness: { state: 'ready', retry },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    transactions: [
      { ...expense, id: 'c1', amount: 40, vendor_name: 'Office Depot' },
      { ...expense, id: 'c2', amount: 60, description: 'ACH SYSCO' },
      { ...expense, id: 's1', amount: 900, program_area: 'After School', category: 'Food' },
    ],
    renderTab,
    ...over,
  } as unknown as FinanceCardData;
}

function wrap(data: FinanceCardData, client = new QueryClient()) {
  return {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
      </QueryClientProvider>
    ),
  };
}

const SIZES: Record<CardSizeClass, CardSize> = {
  '1x1': { colSpan: 1, rowSpan: 1 },
  wide: { colSpan: 2, rowSpan: 1 },
  tall: { colSpan: 1, rowSpan: 2 },
  large: { colSpan: 2, rowSpan: 2 },
};

function slotAt(sizeClass: CardSizeClass, visibility: CardSlot['visibility'] = 'full'): CardSlot {
  const size = SIZES[sizeClass];
  return {
    card: spendingCard.card,
    visibility,
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

function renderFace(
  sizeClass: CardSizeClass,
  data: FinanceCardData = fixture(),
  options: {
    open?: (target?: CardPopupFilter) => void;
    visibility?: CardSlot['visibility'];
  } = {},
) {
  return render(
    <CardFace
      module={spendingCard}
      slot={slotAt(sizeClass, options.visibility)}
      open={options.open}
    />,
    wrap(data),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('spendingCard', () => {
  it('declares an action-queue expanded stencil with no legacy Popup', () => {
    const { card, reads, expanded, Popup } = spendingCard;
    expect(card).toMatchObject({ key: 'spending', group: 'money-totals', hasSummaryFace: false });
    expect([card.minSize, card.defaultSize, card.maxSize]).toEqual([
      { colSpan: 1, rowSpan: 1 },
      { colSpan: 1, rowSpan: 2 },
      { colSpan: 2, rowSpan: 2 },
    ]);
    expect(reads).toEqual([]);
    expect(Popup).toBeUndefined();
    expect(expanded).toMatchObject({ kind: 'action-queue', shape: 'ledger' });
    expect(renderTab).not.toHaveBeenCalled();
  });

  it('draws actions across 1x1, tall, wide, large, opens at clicked charge, and redacts summary', () => {
    const open = vi.fn();
    const tall = renderFace('tall', fixture(), { open });
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('charges')).toBeInTheDocument();
    const listItems = within(screen.getByRole('list', { name: '2 charges' })).getAllByRole(
      'listitem',
    );
    expect(listItems).toHaveLength(2);
    expect(listItems[0]).toHaveTextContent('Office Depot');
    expect(listItems[0]).toHaveTextContent('$40');
    expect(listItems[1]).toHaveTextContent('ACH SYSCO');
    expect(listItems[1]).toHaveTextContent('$60');

    fireEvent.click(screen.getByRole('button', { name: /Office Depot/ }));
    expect(open).toHaveBeenCalledWith({ item: 'c1' });
    fireEvent.click(screen.getByRole('button', { name: 'Open spending' }));
    expect(open).toHaveBeenLastCalledWith(undefined);
    tall.unmount();

    const oneByOne = renderFace('1x1', fixture(), { open });
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open spending' })).toBeNull();
    oneByOne.unmount();

    const wide = renderFace('wide', fixture(), { open });
    expect(screen.getByText('Office Depot')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open spending' })).toBeNull();
    wide.unmount();

    const large = renderFace('large', fixture(), { open });
    expect(screen.getByRole('button', { name: 'Open spending' })).toBeInTheDocument();
    large.unmount();

    renderFace('tall', fixture(), { visibility: 'summary' });
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Office Depot')).toBeNull();
    expect(screen.queryByText('ACH SYSCO')).toBeNull();
  });

  it('draws confirmed zero when every charge is sorted, and handles not-connected', () => {
    const sorted = fixture({
      transactions: [
        { ...expense, id: 's1', amount: 900, program_area: 'After School', category: 'Food' },
      ],
    });
    const view = renderFace('tall', sorted);
    expect(screen.getByText('Every charge on record is sorted.')).toBeInTheDocument();
    expect(view.container.querySelector('[data-zero="true"]')).not.toBeNull();

    const unlinked = fixture({
      transactions: [],
      connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
    } as unknown as Partial<FinanceCardData>);
    expect(renderHook(spendingCard.useCardState, wrap(unlinked)).result.current).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });
  });

  it('reads loading, failed with a retry, nothing recorded, then ready', () => {
    const { useCardState } = spendingCard;
    const stateOf = (over: object) =>
      renderHook(useCardState, wrap(fixture(over as Partial<FinanceCardData>))).result.current;
    expect(stateOf({ readiness: { state: 'loading', retry } })).toEqual({ status: 'loading' });
    const failed = stateOf({
      readFailures: { cash: false, transactions: true, revenueMix: false },
    });
    if (failed.status === 'error') failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
    const message = 'No spending is recorded yet, so there is nothing to sort.';
    expect(stateOf({ transactions: [] })).toMatchObject({
      status: 'empty',
      message,
      action: { label: 'Open spending' },
    });
    expect(stateOf({})).toEqual({ status: 'ready' });
  });
});
