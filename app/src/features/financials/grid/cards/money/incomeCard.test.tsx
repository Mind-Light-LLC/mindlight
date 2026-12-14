import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CardFace, type CardSize, type CardSizeClass, type CardSlot } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

vi.mock('./IncomePopup', () => ({
  default: () => <p>focused income popup</p>,
}));

import { incomeCard } from './incomeCard';

const YEAR = new Date().getFullYear();
const retry = vi.fn(async () => undefined);
const renderTab = vi.fn((tab: string) => <p>body for {tab}</p>);
const gift = (amount: number, month: string, extra: Record<string, unknown>) => ({
  amount,
  status: 'completed',
  created_at: `${YEAR}-${month}-02T10:00:00Z`,
  donor_id: 'd1',
  fund_id: 'f1',
  ...extra,
});
/** Two gifts this year from one donor, one with no restriction recorded. */
const fixture = (over: Partial<FinanceCardData> = {}) =>
  ({
    readiness: { state: 'ready', retry },
    donations: [
      gift(1200, '01', { source: 'stripe' }),
      gift(300, '02', { check_number: '7', fund_id: null }),
    ],
    renderTab,
    ...over,
  }) as unknown as FinanceCardData;
const wrap = (data: FinanceCardData) => ({
  wrapper: ({ children }: { children: ReactNode }) => (
    <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
  ),
});
const { card, useCardState } = incomeCard;
const SIZES: Record<CardSizeClass, CardSize> = {
  '1x1': { colSpan: 1, rowSpan: 1 },
  wide: { colSpan: 2, rowSpan: 1 },
  tall: { colSpan: 1, rowSpan: 2 },
  large: { colSpan: 2, rowSpan: 2 },
};
const slotAt = (
  sizeClass: CardSizeClass,
  visibility: CardSlot['visibility'] = 'full',
): CardSlot => ({
  card,
  visibility,
  savedSize: SIZES[sizeClass],
  size: SIZES[sizeClass],
  sizeClass,
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
});
const renderFace = (
  sizeClass: CardSizeClass,
  data = fixture(),
  options: { open?: () => void; visibility?: CardSlot['visibility'] } = {},
) =>
  render(
    <CardFace
      module={incomeCard}
      slot={slotAt(sizeClass, options.visibility)}
      open={options.open}
    />,
    wrap(data),
  );

describe('incomeCard', () => {
  it('is Money coming in, 1x1 to 4x2 and 2x2 by default, in the Money totals group', () => {
    const facts = [card.key, card.title, card.group, incomeCard.popup.picture, incomeCard.reads];
    expect(facts).toEqual(['income', 'Money coming in', 'money-totals', true, []]);
    const { minSize: a, defaultSize: b, maxSize: c } = card;
    expect([a, b, c].map((z) => `${z.colSpan}x${z.rowSpan}`)).toEqual(['1x1', '2x2', '4x2']);
  });

  it("draws this year's gifts and bars at 1x1, omitting the line, axis, and series legend", () => {
    const view = renderFace('1x1');
    expect(screen.getByText('$1,500')).toBeInTheDocument();
    expect(screen.getByText('this year')).toBeInTheDocument();
    expect(view.container.querySelector('[data-variant="bars"]')).not.toBeNull();
    expect(screen.queryByText(/2 gifts from 1 donor/)).toBeNull();
    expect(screen.queryByText('Online giving')).toBeNull();
  });

  it("counts the page's period beside the total, leaving out gifts from before it", () => {
    const now = new Date();
    const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map((n) => String(n).padStart(2, '0'))
      .join('-');
    const donations = [
      { amount: 80, status: 'completed', created_at: `${today}T12:00:00`, donor_id: 'd1' },
      { amount: 900, status: 'completed', created_at: `${YEAR - 1}-06-01`, donor_id: 'd1' },
    ];
    renderFace('wide', fixture({ donations, period: 'month' } as Partial<FinanceCardData>));
    expect(screen.getByText('$80')).toBeInTheDocument();
    expect(screen.getByText('this month')).toBeInTheDocument();
    expect(screen.getByText(/1 gift from 1 donor/)).toBeInTheDocument();
  });

  it('draws stacked bars and series legend at wide and large, with the pop-up button on two-row spans', () => {
    const wide = renderFace('wide');
    expect(screen.getByRole('list', { name: 'Series' })).toHaveTextContent('Online giving');
    expect(screen.getByText('Checks and cash')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open income' })).toBeNull();
    wide.unmount();

    const open = vi.fn();
    renderFace('large', fixture(), { open });
    expect(screen.getByText('Online giving')).toBeInTheDocument();
    expect(screen.getByText('Checks and cash')).toBeInTheDocument();
    expect(screen.getByText(/Bars count gifts\./)).toBeInTheDocument();
    expect(screen.getByText('1 needs a restriction')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open income' }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('names the four biggest channels in the legend, counts the rest in the line, and hides notes at summary', () => {
    const donations = [
      gift(100, '01', {}),
      gift(1200, '01', { source: 'stripe' }),
      gift(250, '02', { event_id: 'e1' }),
      gift(300, '02', { check_number: '7' }),
      gift(200, '03', { crm_contact_id: 'c1' }),
    ];
    const data = fixture({ donations } as Partial<FinanceCardData>);
    const view = renderFace('large', data);
    for (const shown of ['Online giving', 'Checks and cash', 'Events', 'Donor platform and CRM']) {
      expect(screen.getByText(shown)).toBeInTheDocument();
    }
    expect(screen.getByText(/and 1 more/)).toBeInTheDocument();
    expect(screen.queryByText('Recorded by hand')).toBeNull();

    view.rerender(<CardFace module={incomeCard} slot={slotAt('large', 'summary')} />);
    expect(screen.queryByText(/Bars count gifts\./)).toBeNull();
    expect(screen.queryByText(/and 1 more/)).toBeNull();
  });

  it('reads loading, failed with a retry, a year with no gifts, not-connected when unlinked, then ready', () => {
    const state = (over: Partial<FinanceCardData>) =>
      renderHook(useCardState, wrap(fixture(over))).result.current;
    const loading = { readiness: { state: 'loading', retry } } as Partial<FinanceCardData>;
    expect(state(loading)).toEqual({ status: 'loading' });
    const failed = state({ readiness: { state: 'error', retry } } as Partial<FinanceCardData>);
    if (failed.status === 'error') failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(state({ donations: [] })).toMatchObject({
      status: 'empty',
      title: 'No gifts this year',
      message: 'No gifts are recorded this year yet.',
      action: { label: 'Record a gift' },
    });

    const unlinked = {
      donations: [],
      connected: { stripe: false, plaid: true, quickbooks: false, donorPlatform: false },
    } as Partial<FinanceCardData>;
    expect(state(unlinked)).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });

    expect(state({})).toEqual({ status: 'ready' });
  });

  it('declares an expanded graph-explorer stencil without a legacy Popup', () => {
    expect(incomeCard.Popup).toBeUndefined();
    expect(incomeCard.expanded?.kind).toBe('graph-explorer');
    expect(incomeCard.expanded?.shape).toBe('wide');
  });
});
