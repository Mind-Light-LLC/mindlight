import { fireEvent, render, renderHook, screen, within } from '@testing-library/react';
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
import type { ActiveBudgetRead } from './budgetsRead';

const read = vi.hoisted(() => ({ current: null as ActiveBudgetRead | null }));
const retry = vi.hoisted(() => ({ budget: vi.fn(), page: vi.fn(), reread: vi.fn() }));
vi.mock('./budgetsRead', () => ({
  useActiveBudget: () => read.current,
  useRereadActiveBudget: () => retry.reread,
}));
vi.mock('@features/phil', () => ({
  OPEN_SIDE_PORTAL_EVENT: 'ml-open-side-portal',
  openSidePortal: vi.fn(),
}));
vi.mock('@api', () => ({
  FLAG_LINE_MAX: 280,
  api: {
    updateWhere: vi.fn(async () => ({ data: [{ id: 'b1' }], error: null })),
  },
  financialsApi: {
    listBudgets: vi.fn(async () => ({ data: [], error: null })),
    createBudget: vi.fn(async () => ({ data: { id: 'b1' }, error: null })),
  },
}));

import { budgetsCard } from './budgetsCard';

const YEAR = new Date().getFullYear();
const RECORD = { id: 'b1', name: 'Plan', status: 'active', fiscalYear: null, totalAmount: 190000 };
const PROGRAMS = [
  { id: 'p1', name: 'Youth Housing' },
  { id: 'p4', name: 'Mentoring' },
];
const LINES = [
  { id: 'l1', programId: 'p1', category: null, plannedAmount: 150000 },
  { id: 'l4', programId: 'p4', category: null, plannedAmount: 40000 },
];

/** The active budget covering this whole year, with or without its plan. */
function budget(status: ActiveBudgetRead['status'] = 'ready', lines = LINES): ActiveBudgetRead {
  const record = { ...RECORD, periodStart: `${YEAR}-01-01`, periodEnd: `${YEAR}-12-31` };
  const value = status === 'ready' ? { budget: record, lines, programs: PROGRAMS } : null;
  return { status, value, retry: retry.budget };
}

const spend = (amount: number, program_id: string) => {
  return { amount, transaction_type: 'expense', transaction_date: `${YEAR}-01-01`, program_id };
};
const DATA = {
  nonprofitId: 'org-1',
  nonprofit: { id: 'org-1' },
  readiness: { state: 'ready', retry: retry.page },
  readFailures: { cash: false, transactions: false, revenueMix: false },
  transactions: [spend(138000, 'p1'), spend(41600, 'p4')],
  cash: { currency: 'USD' },
} as unknown as FinanceCardData;

function wrapWith(over: Partial<FinanceCardData> = {}) {
  const value = { ...DATA, ...over } as FinanceCardData;
  return {
    wrapper: ({ children }: { children: ReactNode }) => (
      <FinanceCardDataContext.Provider value={value}>{children}</FinanceCardDataContext.Provider>
    ),
  };
}

const SIZES: Record<CardSizeClass, CardSize> = {
  '1x1': { colSpan: 1, rowSpan: 1 },
  wide: { colSpan: 2, rowSpan: 1 },
  tall: { colSpan: 1, rowSpan: 2 },
  large: { colSpan: 2, rowSpan: 2 },
};

/** Render through CardFace with matching size dimensions. */
function renderFace(
  sizeClass: CardSizeClass,
  over: Partial<FinanceCardData> = {},
  options: {
    open?: (target?: CardPopupFilter) => void;
    visibility?: CardSlot['visibility'];
  } = {},
) {
  const size = SIZES[sizeClass];
  const slot: CardSlot = {
    card: budgetsCard.card,
    visibility: options.visibility ?? 'full',
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
  return render(<CardFace module={budgetsCard} slot={slot} open={options.open} />, wrapWith(over));
}

beforeEach(() => {
  vi.clearAllMocks();
  read.current = budget();
});

describe('budgetsCard', () => {
  it('is Program budgets, 1x1 to 2x2 and tall by default, in the Money totals group', () => {
    const { card } = budgetsCard;
    expect([card.key, card.title, card.group, card.hasSummaryFace]).toEqual([
      'budgets',
      'Program budgets',
      'money-totals',
      false,
    ]);
    expect([card.minSize, card.defaultSize, card.maxSize]).toEqual([
      { colSpan: 1, rowSpan: 1 },
      { colSpan: 1, rowSpan: 2 },
      { colSpan: 2, rowSpan: 2 },
    ]);
    expect(budgetsCard.reads).toEqual([]);
  });

  it('leads with the planned dollar headline, concise subtitle, and visual spent / planned bars, opening at the clicked program', () => {
    const open = vi.fn();
    renderFace('tall', {}, { open });
    expect(screen.getByText('$190,000')).toBeInTheDocument();
    expect(screen.getByText('planned')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 programs on pace')).toBeInTheDocument();
    const list = within(screen.getByRole('list', { name: 'Programs against their plan.' }));
    const rows = list.getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Mentoring$41,600 / $40,000',
      'Youth Housing$138,000 / $150,000',
    ]);
    expect(screen.getByText('Mentoring is over')).toBeInTheDocument();
    expect(screen.queryByText(/The mark on each bar is today/)).toBeNull();
    expect(screen.queryByText(/No period is recorded/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Mentoring/ }));
    expect(open).toHaveBeenCalledWith({ category: 'p4' });
  });

  it('draws headline alone at 1x1 without zeroLine, and hides program names at summary', () => {
    const oneByOne = renderFace('1x1');
    expect(screen.getByText('$190,000')).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByText('No program has a planned amount yet.')).toBeNull();
    oneByOne.unmount();

    renderFace('tall', {}, { visibility: 'summary' });
    expect(screen.getByText('$190,000')).toBeInTheDocument();
    expect(screen.getByText('1 program is over')).toBeInTheDocument();
    expect(screen.getByText('2 programs')).toBeInTheDocument();
    expect(screen.queryByText('Mentoring')).toBeNull();
    expect(screen.queryByText('Youth Housing')).toBeNull();
  });

  it('scales headline and rows by period (month / quarter) and shows planned dollars cleanly when $0 is spent', () => {
    const monthly = renderFace('large', { period: 'month', transactions: [] });
    expect(screen.getByText('$15,833')).toBeInTheDocument();
    expect(screen.getByText('planned / mo')).toBeInTheDocument();
    expect(screen.getByText('2 programs · $0 spent')).toBeInTheDocument();
    const rows = within(
      screen.getByRole('list', { name: 'Programs against their plan.' }),
    ).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual(['Youth Housing$12,500', 'Mentoring$3,333']);
    monthly.unmount();

    renderFace('wide', { period: 'quarter', transactions: [] });
    expect(screen.getByText('$47,500')).toBeInTheDocument();
    expect(screen.getByText('planned / qtr')).toBeInTheDocument();
  });

  it('reads loading, failed with a retry of the read that failed, not-connected when unlinked, a blank plan, then ready', () => {
    const state = (over: Partial<FinanceCardData> = {}) =>
      renderHook(budgetsCard.useCardState, wrapWith(over)).result.current;
    read.current = budget('loading');
    expect(state()).toEqual({ status: 'loading' });
    read.current = budget('error');
    const failed = state();
    if (failed.status === 'error') failed.retry();
    expect([retry.budget.mock.calls.length, retry.page.mock.calls.length]).toEqual([1, 0]);
    read.current = budget('ready', []);
    expect(
      state({
        connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
      } as Partial<FinanceCardData>),
    ).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });
    const message = 'No program has a planned amount in "Plan" yet.';
    expect(state()).toMatchObject({
      status: 'empty',
      message,
      action: { label: 'Plan a budget' },
    });
    read.current = budget();
    expect(state()).toEqual({ status: 'ready' });
  });

  it('declares an expanded graph-explorer stencil without a legacy Popup', () => {
    expect(budgetsCard.Popup).toBeUndefined();
    expect(budgetsCard.expanded?.kind).toBe('graph-explorer');
    expect(budgetsCard.expanded?.shape).toBe('wide');
  });
});
