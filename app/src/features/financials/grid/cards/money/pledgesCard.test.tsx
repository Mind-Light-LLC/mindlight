import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { PledgeWithInstallments } from '@api';
import { CardFace, type CardSlot } from '@features/widgets';
import { FinanceCardDataContext } from '../../financeCardData';
import type { FinanceCardData, FinanceRowsRead } from '../../financeCardData';
import { buildPledgesFace, pledgesCard } from './pledgesCard';

type Read = FinanceRowsRead<PledgeWithInstallments>;
const retry = vi.fn();
const due = (due_date: string, status = 'scheduled') => ({ due_date, amount: 1000, status });
/** $3,000 promised and $1,000 paid: one payment long late, one far ahead. */
const pledge = (over: Record<string, unknown> = {}) =>
  ({
    id: 'p1',
    total_amount: 3000,
    received_amount: 1000,
    status: 'active',
    installments: [due('2000-01-01', 'received'), due('2000-02-01'), due('2999-03-01')],
    ...over,
  }) as unknown as PledgeWithInstallments;
const read = (rows: PledgeWithInstallments[], status: Read['status'] = 'ready'): Read => {
  return { status, rows, retry };
};
const renderTab = vi.fn((tab: string) => <p>body for {tab}</p>);
const openDashboardTab = vi.fn();
const wrap = (pledges: Read) => ({
  wrapper: ({ children }: { children: ReactNode }) => (
    <FinanceCardDataContext.Provider
      value={{ pledges, renderTab, openDashboardTab } as unknown as FinanceCardData}
    >
      {children}
    </FinanceCardDataContext.Provider>
  ),
});
const { card, useCardState } = pledgesCard;
const slotAt = (visibility: CardSlot['visibility'] = 'full'): CardSlot => ({
  card,
  visibility,
  savedSize: { colSpan: 1, rowSpan: 1 },
  size: { colSpan: 1, rowSpan: 1 },
  sizeClass: '1x1',
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
});

describe('pledgesCard', () => {
  it('is Pledges owed, fixed at 1x1 in the Donor names group, and switches on the pledge read', () => {
    const facts = [card.key, card.title, card.group, card.fixed, pledgesCard.reads];
    expect(facts).toEqual(['pledges', 'Pledges owed', 'donor-detail', true, ['pledges']]);
  });

  it('counts what active pledges promise and have not paid, the next payment and the late ones, and omits detail at summary', () => {
    const closed = pledge({ id: 'p2', status: 'cancelled', received_amount: 0 });
    expect(buildPledgesFace(read([pledge(), closed]))).toEqual({
      state: 'ready',
      owed: 2000,
      line: 'on 1 active pledge',
      detail: 'Next, $1,000 due March 1.',
      flag: '1 payment late',
    });
    const view = render(<CardFace module={pledgesCard} slot={slotAt()} />, wrap(read([pledge()])));
    expect(screen.getByText('$2,000')).toBeInTheDocument();
    expect(screen.getByText('owed')).toBeInTheDocument();
    expect(screen.getByText('1 payment late')).toBeInTheDocument();
    expect(screen.getByText('on 1 active pledge · Next, $1,000 due March 1.')).toBeInTheDocument();

    view.rerender(<CardFace module={pledgesCard} slot={slotAt('summary')} />);
    expect(screen.getByText('on 1 active pledge')).toBeInTheDocument();
    expect(screen.queryByText(/March 1/)).toBeNull();
  });

  it('says nothing is owed when every pledge is closed, and never reads a failed read as none', () => {
    const closed = buildPledgesFace(read([pledge({ status: 'fulfilled' })]));
    expect(closed).toMatchObject({
      state: 'ready',
      owed: null,
      line: 'Nothing is owed on the pledges on record.',
    });
    const fulfilledView = render(
      <CardFace module={pledgesCard} slot={slotAt()} />,
      wrap(read([pledge({ status: 'fulfilled' })])),
    );
    expect(screen.getByText('$0')).toBeInTheDocument();
    expect(screen.getByText('Fulfilled')).toBeInTheDocument();
    expect(screen.getByText('Nothing is owed on the pledges on record.')).toBeInTheDocument();
    expect(fulfilledView.container.querySelector('[data-zero="true"]')).not.toBeNull();

    const states = (['error', 'loading', 'idle'] as const).map((s) =>
      buildPledgesFace(read([], s)),
    );
    expect(states.map((face) => face.state)).toEqual(['error', 'loading', 'loading']);
  });

  it('offers Donors when none is recorded, retries a failed read, and opens Receivables', () => {
    const state = (pledges: Read) => renderHook(useCardState, wrap(pledges)).result.current;
    const empty = state(read([]));
    expect(empty).toMatchObject({
      status: 'empty',
      message: 'No pledges are recorded yet. Donors records them, under Commitments.',
    });
    if (empty.status === 'empty') empty.action?.onClick();
    expect(openDashboardTab).toHaveBeenCalledWith('donors:commitments');
    expect(state(read([], 'error'))).toEqual({ status: 'error', retry });
    expect(pledgesCard.Popup).toBeUndefined();
    expect(pledgesCard.expanded?.kind).toBe('graph-explorer');
  });
});
