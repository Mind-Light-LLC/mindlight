import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardSlot,
  type ExpandedStencilContext,
} from '@features/widgets';
import { FinanceCardDataContext } from '../../financeCardData';
import type { FinanceCardData, ReportArtifactRow } from '../../financeCardData';
import { boardPacketCard, buildBoardPacketFace, type BoardPacketInput } from './boardPacketCard';

const retryArt = vi.fn();
const retryPage = vi.fn();
const NOV_10 = new Date(Date.UTC(2026, 10, 10, 15, 0));
const PACK = { id: 'a1', title: 'Oct Pack', version: 2, lifecycle_state: 'draft' };
const STRESS_PACK = {
  id: 'a2',
  title:
    'Metropolitan Community Housing & Comprehensive Youth Services Coalition Monthly Board Package',
  version: 14,
  lifecycle_state: 'board_review_pending_approval',
};

const makeData = (over: Partial<FinanceCardData> = {}) =>
  ({
    nonprofit: { id: 'org-1', name: 'Bay Aid' },
    readiness: { state: 'ready', retry: retryPage },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: { bankBalance: 85000, cashKnown: true, cashAsOf: '2026-10-31', currency: 'USD' },
    transactions: [{ transaction_date: '2026-10-14', amount: 1200 }],
    donations: [],
    reportArtifacts: {
      status: 'ready',
      rows: [PACK as unknown as ReportArtifactRow],
      retry: retryArt,
    },
    ...over,
  }) as unknown as FinanceCardData;

const wrap = (over?: Partial<FinanceCardData>) => ({
  wrapper: ({ children }: { children: ReactNode }) => (
    <FinanceCardDataContext.Provider value={makeData(over)}>
      {children}
    </FinanceCardDataContext.Provider>
  ),
});

function expandedContext(over: Partial<ExpandedStencilContext> = {}): ExpandedStencilContext {
  return {
    card: boardPacketCard.card,
    page: 'finances',
    visibility: 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOV_10);
});
afterEach(() => vi.useRealTimers());

function slotAt(visibility: CardSlot['visibility'] = 'full'): CardSlot {
  return {
    card: boardPacketCard.card,
    visibility,
    savedSize: boardPacketCard.card.defaultSize,
    size: boardPacketCard.card.defaultSize,
    sizeClass: '1x1',
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

describe('boardPacketCard', () => {
  it('checks gaps with checklist stencil, renders media-gallery expanded stencil, and covers all states', () => {
    const { card, reads, expanded, useCardState } = boardPacketCard;
    expect(card).toMatchObject({ key: 'board-packet', group: 'money-totals', fixed: true });
    expect(reads).toEqual(['reportArtifacts']);
    expect(expanded?.kind).toBe('media-gallery');
    expect(boardPacketCard.Popup).toBeUndefined();

    const openCard = vi.fn();
    const expView = render(
      <ExpandedStencilSurface
        stencil={expanded!}
        context={expandedContext({ open: openCard })}
        title={card.title}
        icon={boardPacketCard.icon}
        page="finances"
      />,
      wrap({
        reportArtifacts: {
          status: 'ready',
          rows: [PACK, STRESS_PACK] as unknown as ReportArtifactRow[],
          retry: retryArt,
        },
      }),
    );
    expect(screen.getByTestId('expanded-media-gallery')).toBeInTheDocument();
    expect(screen.getByText('Oct Pack')).toBeInTheDocument();
    assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Statements' })[0]!);
    expect(openCard).toHaveBeenCalledWith('statements');
    expView.unmount();

    const ready = buildBoardPacketFace(makeData() as BoardPacketInput, NOV_10);
    expect(ready).toMatchObject({
      state: 'ready',
      savedCount: 1,
      nextDue: null,
      flag: 'Draft on file',
    });
    expect(ready.line).toBe('Latest: Oct Pack (v2, draft).');

    const open = vi.fn();
    const gapped = render(
      <CardFace module={boardPacketCard} slot={slotAt('full')} open={open} />,
      wrap({ transactions: [] }),
    );
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('of 3 done')).toBeInTheDocument();
    expect(screen.getByText('October 2026 transactions')).toBeInTheDocument();
    expect(screen.getByText('Gap')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /October 2026 transactions/i }));
    expect(open).toHaveBeenCalledWith({ item: 'transactions' });
    gapped.unmount();

    const summary = render(
      <CardFace module={boardPacketCard} slot={slotAt('summary')} />,
      wrap({ transactions: [] }),
    );
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('October 2026 transactions')).toBeNull();
    summary.unmount();

    const loading = { status: 'loading' as const, rows: [], retry: retryArt };
    const loadState = renderHook(useCardState, wrap({ reportArtifacts: loading })).result.current;
    expect(loadState.status).toBe('loading');
    const errArt = { status: 'error' as const, rows: [], retry: retryArt };
    const readFailures = { cash: true, transactions: false, revenueMix: false };
    const failed = renderHook(useCardState, wrap({ reportArtifacts: errArt, readFailures })).result
      .current;
    if (failed.status === 'error') failed.retry();
    expect(retryArt).toHaveBeenCalledTimes(1);
    expect(retryPage).toHaveBeenCalledTimes(1);
    const cash = { bankBalance: 0, cashKnown: false } as FinanceCardData['cash'];
    const emptyArt = { status: 'ready' as const, rows: [], retry: retryArt };
    const empty = renderHook(
      useCardState,
      wrap({ reportArtifacts: emptyArt, cash, transactions: [] }),
    );
    expect(empty.result.current.status).toBe('empty');

    const unlinked = renderHook(
      useCardState,
      wrap({
        reportArtifacts: emptyArt,
        cash,
        transactions: [],
        connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
      }),
    );
    expect(unlinked.result.current).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });
  });
});
