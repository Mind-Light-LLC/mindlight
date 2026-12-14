import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CardFace, type CardSlot } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';
import { waitingCard } from './waitingCard';

const retry = vi.fn(async () => undefined);
const navigate = vi.fn();
const openDashboardTab = vi.fn();

const recentIsoDate = (daysAgo: number): string =>
  new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);

/** Two transactions to code and one gift to thank, with balances known. */
function fixture(over: Partial<FinanceCardData> = {}): FinanceCardData {
  const uncoded = {
    amount: 40,
    transaction_type: 'expense',
    transaction_date: recentIsoDate(2),
  };
  return {
    readiness: { state: 'ready', retry },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: { bankBalance: 1000, cashKnown: true },
    transactions: [uncoded, { ...uncoded, amount: 60 }],
    donations: [{ id: 'g1', amount: 50, status: 'completed', created_at: recentIsoDate(3) }],
    canOpenDonors: true,
    navigate,
    openDashboardTab,
    ...over,
  } as unknown as FinanceCardData;
}

const wrap = (data: FinanceCardData) => ({
  wrapper: ({ children }: { children: ReactNode }) => (
    <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
  ),
});

const slot: CardSlot = {
  card: waitingCard.card,
  visibility: 'full',
  savedSize: { colSpan: 1, rowSpan: 1 },
  size: { colSpan: 1, rowSpan: 1 },
  sizeClass: '1x1',
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
};

describe('waitingCard', () => {
  it('is Waiting on you, fixed at 1x1, in the Money totals group', () => {
    const { card } = waitingCard;
    expect(card.key).toBe('waiting');
    expect(card.page).toBe('finances');
    expect(card.group).toBe('money-totals');
    expect(card.fixed).toBe(true);
  });

  it("draws today's Needs you count with one line per kind of work", () => {
    render(<CardFace module={waitingCard} slot={slot} />, wrap(fixture()));
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('things')).toBeInTheDocument();
    expect(screen.getByText('Needs your review')).toBeInTheDocument();
    expect(screen.getByText('2 transactions to code · 1 gift to thank')).toBeInTheDocument();
  });

  it('says nothing is waiting at zero, which is a count and not a blank, and keeps summary counts-only', () => {
    const { useCardState } = waitingCard;
    const quiet = fixture({ transactions: [], donations: [] } as Partial<FinanceCardData>);
    const view = render(<CardFace module={waitingCard} slot={slot} />, wrap(quiet));
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('All caught up')).toBeInTheDocument();
    expect(screen.getByText('Nothing is waiting on you.')).toBeInTheDocument();
    expect(view.container.querySelector('[data-zero="true"]')).not.toBeNull();
    expect(renderHook(useCardState, wrap(quiet)).result.current).toEqual({ status: 'ready' });

    view.rerender(<CardFace module={waitingCard} slot={{ ...slot, visibility: 'summary' }} />);
    expect(screen.getByText('Nothing is waiting on you.')).toBeInTheDocument();
  });

  it('reads loading, failed with a retry, not-connected when unlinked blank, and never an empty list for a failed read', () => {
    const { useCardState } = waitingCard;
    const loading = fixture({ readiness: { state: 'loading', retry } } as Partial<FinanceCardData>);
    expect(renderHook(useCardState, wrap(loading)).result.current).toEqual({ status: 'loading' });
    const failed = fixture({
      readFailures: { cash: false, transactions: true, revenueMix: false },
    } as Partial<FinanceCardData>);
    const state = renderHook(useCardState, wrap(failed)).result.current;
    expect(state.status).toBe('error');
    if (state.status === 'error') state.retry();
    expect(retry).toHaveBeenCalledTimes(1);

    const unlinkedBlank = fixture({
      cash: { bankBalance: 0, cashKnown: false },
      transactions: [],
      donations: [],
      funds: [],
      connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
    } as unknown as Partial<FinanceCardData>);
    expect(renderHook(useCardState, wrap(unlinkedBlank)).result.current).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });
  });

  it('declares an expanded action-queue ledger stencil with no legacy Popup', () => {
    expect(waitingCard.Popup).toBeUndefined();
    expect(waitingCard.expanded?.kind).toBe('action-queue');
    expect(waitingCard.expanded?.shape).toBe('ledger');
  });
});
