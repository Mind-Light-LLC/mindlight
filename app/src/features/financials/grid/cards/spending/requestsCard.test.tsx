import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CardFace, type CardSlot } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

vi.mock('../../../tabs/spending/ExpenseRequestsSection', () => ({
  default: (props: { nonprofitId?: string | null }) => (
    <p>{`expense requests for ${props.nonprofitId ?? 'none'}`}</p>
  ),
}));

import { buildRequestsFace, requestsCard } from './requestsCard';

const retry = vi.fn();
const renderTab = vi.fn((tab: string, pill?: string | null) => `body for ${tab} ${pill}`);

const request = (id: string, status: string, cents: number, created?: string) => ({
  id,
  status,
  amount: cents,
  created_at: created,
});

/** Two waiting (one under review), one approved, one paid back, one turned down. */
const ROWS = [
  request('r1', 'submitted', 12050, '2026-11-09T18:00:00Z'),
  request('r2', 'under_review', 21900, '2026-11-08T18:00:00Z'),
  request('r3', 'approved', 5000, '2026-11-01T18:00:00Z'),
  request('r4', 'reimbursed', 9000, '2026-10-20T18:00:00Z'),
  request('r5', 'rejected', 7000, '2026-10-02T18:00:00Z'),
];

function fixture(rows: unknown[] = ROWS, status = 'ready'): FinanceCardData {
  return {
    nonprofitId: 'org-1',
    expenseRequests: { status, rows, retry },
    renderTab,
  } as unknown as FinanceCardData;
}

const wrap = (data: FinanceCardData) => ({
  wrapper: ({ children }: { children: ReactNode }) => (
    <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
  ),
});

function slotAt(visibility: CardSlot['visibility'] = 'full'): CardSlot {
  return {
    card: requestsCard.card,
    visibility,
    savedSize: requestsCard.card.defaultSize,
    size: requestsCard.card.defaultSize,
    sizeClass: '1x1',
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

describe('requestsCard', () => {
  it('is a fixed gallery card in the Money totals group, using an action-queue expanded stencil', () => {
    const { card, reads, expanded, Popup } = requestsCard;
    expect(card).toMatchObject({ key: 'requests', group: 'money-totals', fixed: true });
    expect(card.hasSummaryFace).toBe(false);
    expect(reads).toEqual(['expenseRequests']);
    expect(Popup).toBeUndefined();
    expect(expanded).toMatchObject({ kind: 'action-queue', shape: 'ledger' });
    expect(renderTab).not.toHaveBeenCalled();
  });

  it('draws how many wait for an approval, status chip, confirmed zero, and summary visibility', () => {
    const full = render(<CardFace module={requestsCard} slot={slotAt('full')} />, wrap(fixture()));
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('requests')).toBeInTheDocument();
    expect(screen.getByText('Needs approval')).toBeInTheDocument();
    expect(
      screen.getByText(
        'are waiting for an approval · $340 · The oldest was recorded on November 8.',
      ),
    ).toBeInTheDocument();
    full.unmount();

    const summary = render(
      <CardFace module={requestsCard} slot={slotAt('summary')} />,
      wrap(fixture()),
    );
    expect(screen.getByText('are waiting for an approval · $340')).toBeInTheDocument();
    expect(screen.queryByText(/The oldest was recorded/)).toBeNull();
    summary.unmount();

    const zeroView = render(
      <CardFace module={requestsCard} slot={slotAt('full')} />,
      wrap(fixture(ROWS.slice(2))),
    );
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('All clear')).toBeInTheDocument();
    expect(screen.getByText('Nothing is waiting for an approval.')).toBeInTheDocument();
    expect(zeroView.container.querySelector('[data-zero="true"]')).not.toBeNull();
  });

  it('names one as one, leaves out a date none records, and counts zero as a count', () => {
    expect(buildRequestsFace(fixture([request('r6', 'pending', 4000)]))).toMatchObject({
      waiting: 1,
      unit: 'request',
      line: 'is waiting for an approval · $40',
      note: null,
    });
    expect(buildRequestsFace(fixture(ROWS.slice(2)))).toMatchObject({
      state: 'ready',
      waiting: 0,
      line: 'Nothing is waiting for an approval.',
    });
  });

  it('reads loading, failed with a retry, no requests, then ready', () => {
    const { useCardState } = requestsCard;
    const stateOf = (data: FinanceCardData) => renderHook(useCardState, wrap(data)).result.current;
    expect(stateOf(fixture([], 'idle'))).toEqual({ status: 'loading' });
    const failed = stateOf(fixture([], 'error'));
    if (failed.status === 'error') failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
    const message = 'No expense requests are recorded yet.';
    expect(stateOf(fixture([]))).toMatchObject({
      status: 'empty',
      message,
      action: { label: 'Open requests' },
    });
    expect(stateOf(fixture())).toEqual({ status: 'ready' });
  });
});
