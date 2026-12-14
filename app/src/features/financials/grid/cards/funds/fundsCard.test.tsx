import { fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  type CardModule,
  type CardPopupFilter,
  type CardSize,
  type CardSizeClass,
  type CardSlot,
} from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData as Data } from '../../financeCardData';

import { fundsCard, spendDownCard } from './fundsCard';

const retry = vi.fn(async () => undefined);
const renderTab = vi.fn((tab: string) => <p>body for {tab}</p>);

/** An off-cycle calendar day 21 days from today (rolls Dec 31 to Dec 30 so off-cycle urgency applies). */
function offCycleFromToday(days: number): string {
  const at = new Date();
  at.setDate(at.getDate() + days);
  if (at.getMonth() === 11 && at.getDate() === 31) {
    at.setDate(30);
  }
  const parts = [at.getFullYear(), at.getMonth() + 1, at.getDate()];
  return parts.map((part) => String(part).padStart(2, '0')).join('-');
}

/** The register as both faces read it: one free fund and three set aside. */
const FUNDS = [
  { id: 'f1', name: 'Operating', type: 'unrestricted', balance: 190200 },
  { id: 'f2', name: 'Endowment', type: 'permanently', balance: 50000 },
  {
    id: 'f3',
    name: 'Hernandez',
    type: 'temporarily',
    balance: 41800,
    expires_at: offCycleFromToday(200),
  },
  {
    id: 'f4',
    name: 'Housing',
    type: 'temporarily',
    balance: 3600,
    expires_at: offCycleFromToday(21),
  },
];
const BASE = {
  nonprofitId: 'org-1',
  readiness: { state: 'ready', retry },
  funds: FUNDS,
  renderTab,
};
const fixture = (over: Partial<Data> = {}) => ({ ...BASE, ...over }) as unknown as Data;
const wrap = (data: Data = fixture()) => ({
  wrapper: ({ children }: { children: ReactNode }) => (
    <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
  ),
});
const SIZES: Record<CardSizeClass, CardSize> = {
  '1x1': { colSpan: 1, rowSpan: 1 },
  wide: { colSpan: 2, rowSpan: 1 },
  tall: { colSpan: 1, rowSpan: 2 },
  large: { colSpan: 2, rowSpan: 2 },
};

function slotAt(
  module: CardModule,
  sizeClass: CardSizeClass,
  visibility: CardSlot['visibility'] = 'full',
): CardSlot {
  const size = SIZES[sizeClass];
  return {
    card: module.card,
    visibility,
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

/** Render through CardFace with matching size dimensions. */
const renderFace = (
  module: CardModule,
  sizeClass: CardSizeClass,
  data: Data = fixture(),
  options: {
    open?: (target?: CardPopupFilter) => void;
    visibility?: CardSlot['visibility'];
  } = {},
) =>
  render(
    <CardFace
      module={module}
      slot={slotAt(module, sizeClass, options.visibility)}
      open={options.open}
    />,
    wrap(data),
  );

/** The frame state each read gives: loading, failed (retried here), the empty sentence, ready. */
function states(module: CardModule, empty: Partial<Data>) {
  const state = (data: Data) => renderHook(module.useCardState, wrap(data)).result.current;
  const failed = state(fixture({ readiness: { state: 'error', retry } } as Partial<Data>));
  if (failed.status === 'error') failed.retry();
  return {
    loading: state(fixture({ readiness: { state: 'loading', retry } } as Partial<Data>)),
    failed: failed.status,
    empty: state(fixture(empty)),
    ready: state(fixture()),
  };
}

beforeEach(() => vi.clearAllMocks());

describe('fundsCard', () => {
  it('is Funds and restrictions, 1x1 to 2x2 and tall by default, in the Money totals group', () => {
    const { card } = fundsCard;
    expect([card.key, card.title, card.group]).toEqual([
      'funds',
      'Funds and restrictions',
      'money-totals',
    ]);
    expect([card.minSize, card.defaultSize, card.maxSize]).toEqual([
      { colSpan: 1, rowSpan: 1 },
      { colSpan: 1, rowSpan: 2 },
      { colSpan: 2, rowSpan: 2 },
    ]);
    expect([card.hasSummaryFace, fundsCard.reads]).toEqual([false, []]);
  });

  it('draws collision-free visual rows with name, dollar amount, and bar only, and opens at the clicked fund', () => {
    const open = vi.fn();
    renderFace(fundsCard, 'tall', fixture(), { open });
    expect(screen.getByText('$95,400')).toBeInTheDocument();
    expect(screen.getByText('in 3 restricted funds')).toBeInTheDocument();
    const rows = within(screen.getByRole('list', { name: 'Restricted funds.' })).getAllByRole(
      'listitem',
    );
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Housing$3,600');
    expect(rows[2]).toHaveTextContent('Endowment$50,000');
    expect(screen.queryByText(/Starting amounts are not recorded/)).toBeNull();
    expect(screen.queryByText(/Spend by /)).toBeNull();
    expect(screen.getByText(/1 fund to spend in \d+ days/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Housing/ }));
    expect(open).toHaveBeenCalledWith({ category: 'f4' });
  });

  it('keeps 6 restricted funds collision-free on tall with top 3 shown in subtitle and no extra listitem row', () => {
    const sixFunds = [
      { id: 'r1', name: 'Alpha', type: 'temporarily', balance: 50000, expires_at: '2028-12-31' },
      { id: 'r2', name: 'Beta', type: 'temporarily', balance: 40000, expires_at: '2028-12-31' },
      { id: 'r3', name: 'Gamma', type: 'temporarily', balance: 30000, expires_at: '2028-12-31' },
      { id: 'r4', name: 'Delta', type: 'temporarily', balance: 20000, expires_at: '2028-12-31' },
      { id: 'r5', name: 'Epsilon', type: 'temporarily', balance: 15000, expires_at: '2028-12-31' },
      { id: 'r6', name: 'Zeta', type: 'temporarily', balance: 10000, expires_at: '2028-12-31' },
    ];
    renderFace(fundsCard, 'tall', fixture({ funds: sixFunds } as Partial<Data>));
    expect(screen.getByText('$165,000')).toBeInTheDocument();
    expect(screen.getByText('in 6 restricted funds · top 3 shown')).toBeInTheDocument();
    const rows = within(screen.getByRole('list', { name: 'Restricted funds.' })).getAllByRole(
      'listitem',
    );
    expect(rows).toHaveLength(3);
    expect(screen.queryByText(/and 3 more/)).toBeNull();
    expect(screen.queryByText(/Starting amounts/)).toBeNull();
  });

  it('draws headline alone at 1x1 (without zeroLine), includes free split at large, and redacts fund names at summary', () => {
    const large = renderFace(fundsCard, 'large');
    expect(screen.getByText(/\$190,200 free to spend · \$95,400 set aside/)).toBeInTheDocument();
    large.unmount();

    const oneByOne = renderFace(fundsCard, '1x1');
    expect(screen.getByText('$95,400')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Restricted funds' })).toBeNull();
    expect(screen.queryByText('Every recorded fund is free to spend.')).toBeNull();
    oneByOne.unmount();

    renderFace(fundsCard, 'tall', fixture(), { visibility: 'summary' });
    expect(screen.getAllByText('$95,400').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Restricted funds')).toBeInTheDocument();
    expect(screen.queryByText('Housing')).toBeNull();
    expect(screen.queryByText('Endowment')).toBeNull();
  });

  it('says when every recorded fund is free to spend, and handles not-connected when unlinked', () => {
    const view = renderFace(
      fundsCard,
      'tall',
      fixture({ funds: FUNDS.slice(0, 1) } as Partial<Data>),
    );
    expect(screen.getByText('Every recorded fund is free to spend.')).toBeInTheDocument();
    expect(view.container.querySelector('[data-zero="true"]')).not.toBeNull();

    const unlinked = fixture({
      funds: [],
      connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
    } as unknown as Partial<Data>);
    expect(renderHook(fundsCard.useCardState, wrap(unlinked)).result.current).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });
  });

  it('reads each state for its frame, and opens FundAccountingTab directly without FundsWorkbench', async () => {
    const message = 'No funds are recorded yet, so nothing shows as set aside.';
    expect(states(fundsCard, { funds: [] })).toEqual({
      loading: { status: 'loading' },
      failed: 'error',
      empty: expect.objectContaining({ status: 'empty', message, action: expect.any(Object) }),
      ready: { status: 'ready' },
    });
    expect(retry).toHaveBeenCalledTimes(1);
    expect(fundsCard.Popup).toBeUndefined();
    expect(fundsCard.expanded?.kind).toBe('graph-explorer');
    expect(fundsCard.viewOnly?.({ tier: 5, role: 'volunteer' })).toBe('Staff on the Finances page');
  });
});

describe('spendDownCard', () => {
  it('is Grant spend-down, a fixed gallery card that says what it cannot show in popup source', () => {
    const { card } = spendDownCard;
    expect([card.key, card.title, card.group, card.fixed]).toEqual([
      'spend-down',
      'Grant spend-down',
      'money-totals',
      true,
    ]);
    expect(spendDownCard.popup.source).toMatch(/Starting amounts are not recorded/);
  });

  it('draws what is left to spend in funds with a spend-by date, and flags the nearest', () => {
    renderFace(spendDownCard, '1x1');
    expect(screen.getByText('$45,400')).toBeInTheDocument();
    expect(screen.getByText('in 2 funds with a spend-by date')).toBeInTheDocument();
    expect(screen.getByText(/1 fund to spend in \d+ days/)).toBeInTheDocument();
  });

  it('reads each state for its frame, and opens FundAccountingTab alone on its pop-up', async () => {
    const message = 'No restricted fund has a spend-by date recorded.';
    expect(states(spendDownCard, { funds: FUNDS.slice(0, 1) } as Partial<Data>)).toEqual({
      loading: { status: 'loading' },
      failed: 'error',
      empty: expect.objectContaining({ status: 'empty', message, action: expect.any(Object) }),
      ready: { status: 'ready' },
    });
    expect(spendDownCard.Popup).toBeUndefined();
    expect(spendDownCard.expanded?.kind).toBe('graph-explorer');
  });
});
