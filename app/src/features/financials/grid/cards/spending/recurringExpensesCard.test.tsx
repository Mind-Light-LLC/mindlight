import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace, type CardSize, type CardSizeClass, type CardSlot } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';
import type { FinancePeriod } from '../../financePeriod';

const apiMocks = vi.hoisted(() => ({
  listRecurringExpenses: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  financialsApi: {
    listRecurringExpenses: apiMocks.listRecurringExpenses,
  },
}));

vi.mock('../../../tabs/spending/RentFacilitiesSection', () => ({
  default: (props: {
    nonprofitId?: string | null;
    transactions?: readonly unknown[];
    onTransactionsChanged?: () => void;
  }) => (
    <div>
      <span>{`recurring popup for ${props.nonprofitId ?? 'none'} (${props.transactions?.length ?? 0})`}</span>
      <button type="button" onClick={() => props.onTransactionsChanged?.()}>
        notify-transactions-changed
      </button>
    </div>
  ),
}));

import { buildRecurringExpensesFace, recurringExpensesCard } from './recurringExpensesCard';

const SCHEDULES = [
  {
    id: 'e1',
    name: 'HQ Lease (GL 5600)',
    amount: 483561,
    frequency: 'monthly',
    due_day: 1,
    category: 'rent',
    status: 'active',
  },
  {
    id: 'e2',
    name: 'Facility Utilities Pool (GL 5610)',
    amount: 120000,
    frequency: 'monthly',
    due_day: 15,
    category: 'utilities',
    status: 'active',
  },
  {
    id: 'e3',
    name: ' paused old plan',
    amount: 99900,
    frequency: 'monthly',
    due_day: 5,
    category: 'subscriptions',
    status: 'paused',
  },
];

function fixture(over: Record<string, unknown> = {}, period?: FinancePeriod): FinanceCardData {
  return {
    nonprofitId: 'org-1',
    period,
    readiness: { state: 'ready', retry: vi.fn() },
    transactions: [{ id: 't1', amount: 4835.61, transaction_type: 'expense' }],
    recurringExpenses: { status: 'ready', rows: SCHEDULES, retry: vi.fn() },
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
    card: recurringExpensesCard.card,
    visibility,
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

describe('recurringExpensesCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('converts integer cents to dollars, strips GL suffixes, and scales by period', () => {
    const monthFace = buildRecurringExpensesFace({
      recurringExpenses: { status: 'ready', rows: SCHEDULES, retry: () => undefined },
      period: 'month',
    });
    expect(monthFace).toMatchObject({
      state: 'ready',
      total: 6035.61,
      unit: '/ mo',
      count: 2,
      line: '2 active schedules',
    });
    expect(monthFace.rows.map((r) => r.label)).toEqual(['HQ Lease', 'Facility Utilities Pool']);

    const quarterFace = buildRecurringExpensesFace({
      recurringExpenses: { status: 'ready', rows: SCHEDULES, retry: () => undefined },
      period: 'quarter',
    });
    expect(quarterFace).toMatchObject({ total: 18106.83, unit: '/ qtr' });

    const yearFace = buildRecurringExpensesFace({
      recurringExpenses: { status: 'ready', rows: SCHEDULES, retry: () => undefined },
      period: 'year',
    });
    expect(yearFace).toMatchObject({ total: 72427.32, unit: '/ yr' });
  });

  it('renders headline alone at 1x1, meter rows at tall/large, redacts summary, and declares graph-explorer expanded stencil', () => {
    const { card, reads, expanded, Popup } = recurringExpensesCard;
    expect(card).toMatchObject({
      key: 'recurring-expenses',
      title: 'Recurring expenses',
      group: 'money-totals',
      defaultSize: { colSpan: 1, rowSpan: 2 },
    });
    expect(reads).toEqual(['recurringExpenses']);

    const data = fixture({}, 'month');
    const oneByOne = render(
      <CardFace module={recurringExpensesCard} slot={slotAt('1x1')} />,
      wrap(data),
    );
    expect(screen.getByText('$6,036')).toBeInTheDocument();
    expect(screen.getByText('/ mo')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Recurring schedules.' })).toBeNull();
    oneByOne.unmount();

    const open = vi.fn();
    const tall = render(
      <CardFace module={recurringExpensesCard} slot={slotAt('tall')} open={open} />,
      wrap(data),
    );
    const listItems = within(screen.getByRole('list', { name: 'Recurring schedules.' }))
      .getAllByRole('listitem')
      .map((el) => el.textContent);
    expect(listItems).toEqual(['HQ Lease$4,836', 'Facility Utilities Pool$1,200']);
    fireEvent.click(screen.getByRole('button', { name: /HQ Lease/ }));
    expect(open).toHaveBeenCalledWith({ category: 'e1' });
    tall.unmount();

    const summary = render(
      <CardFace module={recurringExpensesCard} slot={slotAt('tall', 'summary')} />,
      wrap(data),
    );
    expect(screen.getAllByText('2 active schedules').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('HQ Lease')).toBeNull();
    summary.unmount();

    const unlinked = fixture({
      recurringExpenses: { status: 'ready', rows: [], retry: vi.fn() },
      connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
    });
    expect(
      renderHook(() => recurringExpensesCard.useCardState(), wrap(unlinked)).result.current,
    ).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });

    expect(Popup).toBeUndefined();
    expect(expanded).toMatchObject({ kind: 'graph-explorer', shape: 'wide' });
  });

  it('falls back to listRecurringExpenses query when provider read is idle', async () => {
    apiMocks.listRecurringExpenses.mockResolvedValue({ data: [SCHEDULES[0]], error: null });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const data = fixture({ recurringExpenses: { status: 'idle', rows: [], retry: vi.fn() } });
    const { result } = renderHook(() => recurringExpensesCard.useCardState(), wrap(data, client));
    await waitFor(() => expect(result.current).toEqual({ status: 'ready' }));
    expect(apiMocks.listRecurringExpenses).toHaveBeenCalledWith('org-1');
  });
});
