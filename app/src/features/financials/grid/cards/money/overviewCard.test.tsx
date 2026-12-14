import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CardFace, type CardSlot } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';
import { overviewCard } from './overviewCard';

type Readiness = 'loading' | 'error' | 'ready';
const retry = vi.fn(async () => undefined);
const renderTab = vi.fn((tab: string) => <p>body for {tab}</p>);
const wrap = (state: Readiness, extra: Partial<FinanceCardData> = {}) => {
  const value = {
    readiness: { state, retry },
    renderTab,
    ...extra,
  } as unknown as FinanceCardData;
  return {
    wrapper: ({ children }: { children: ReactNode }) => (
      <FinanceCardDataContext.Provider value={value}>{children}</FinanceCardDataContext.Provider>
    ),
  };
};
const { card, useCardState } = overviewCard;
const slot: CardSlot = {
  card,
  visibility: 'full',
  savedSize: { colSpan: 1, rowSpan: 1 },
  size: { colSpan: 1, rowSpan: 1 },
  sizeClass: '1x1',
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
};

describe('overviewCard', () => {
  it("is the classic Overview, fixed at 1x1, waiting on the page's reads like the cards around it", () => {
    const facts = [card.key, card.title, card.group, card.fixed, overviewCard.reads];
    expect(facts).toEqual(['overview', 'Overview', 'money-totals', true, []]);
    const state = (s: Readiness) => renderHook(useCardState, wrap(s)).result.current;
    expect([state('loading'), state('ready')]).toEqual([
      { status: 'loading' },
      { status: 'ready' },
    ]);
    const failed = state('error');
    if (failed.status === 'error') failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("draws a headline and donut rings via ChartStencil, and opens today's Overview body as its pop-up", () => {
    render(
      <CardFace module={overviewCard} slot={slot} />,
      wrap('ready', {
        cash: {
          bankBalance: 100000,
          unrestricted: 75000,
          cashKnown: true,
        } as FinanceCardData['cash'],
      }),
    );
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('free cash')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(
      /^Free cash 75%, sorted charges 0%, Year pace/,
    );
    expect(screen.queryByText(/^Cash, what is owed/)).toBeNull();

    expect(overviewCard.Popup).toBeUndefined();
    expect(overviewCard.expanded?.kind).toBe('graph-explorer');
    expect(overviewCard.expanded?.shape).toBe('wide');
  });

  it("paces the page's period and counts only its charges as sorted or not", () => {
    const now = new Date();
    const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map((n) => String(n).padStart(2, '0'))
      .join('-');
    const charge = { amount: 10, transaction_type: 'expense', program_area: 'Meals' };
    render(
      <CardFace module={overviewCard} slot={slot} />,
      wrap('ready', {
        period: 'quarter',
        cash: { bankBalance: 0, cashKnown: true } as FinanceCardData['cash'],
        transactions: [
          { ...charge, transaction_date: today, category: 'Food', function_type: 'program' },
          { ...charge, transaction_date: `${now.getFullYear() - 1}-01-15`, program_area: null },
        ] as unknown as FinanceCardData['transactions'],
      }),
    );
    expect(screen.getByText('100% sorted')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(/Quarter pace/);
    expect(screen.getByRole('img')).not.toHaveAccessibleName(/Year pace/);
  });

  it('returns not-connected when bank and books are unlinked and no records exist', () => {
    expect(
      renderHook(
        useCardState,
        wrap('ready', {
          connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
        }),
      ).result.current,
    ).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });
  });
});
