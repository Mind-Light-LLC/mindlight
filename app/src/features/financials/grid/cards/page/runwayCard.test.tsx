import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace, type CardSize, type CardSizeClass, type CardSlot } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

import { financeViewOnly, runwayCard } from './runwayCard';

const retry = vi.fn(async () => undefined);
const refetchAccounts = vi.fn(async () => undefined);
const renderTab = vi.fn((tab: string) => <p>body for {tab}</p>);

beforeEach(() => {
  vi.clearAllMocks();
});

/** The page's data as the runway face reads it: money free to spend, a burn, two accounts. */
function fixture(over: Partial<FinanceCardData> = {}): FinanceCardData {
  return {
    nonprofitId: 'org-1',
    readiness: { state: 'ready', retry },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: {
      bankBalance: 120000,
      cashKnown: true,
      cashAsOf: '2026-11-08T15:00:00Z',
      unrestricted: 90000,
      provenanceCounts: { manualAccounts: 2, plaidAccounts: 0, funds: 2, avgMonthlyBurn: 15000 },
    },
    monthlyBurn: 9000,
    transactions: [{ amount: 15000, transaction_type: 'expense', transaction_date: '2026-11-01' }],
    donations: [],
    funds: [{ id: 'f2', name: 'Youth grant', type: 'temporarily', balance: 30000 }],
    accounts: {
      manual: [
        { id: 'a1', nonprofit_id: 'org-1', name: 'Savings reserve', balance: 20000 },
        { id: 'a2', nonprofit_id: 'org-1', name: 'Operating checking', balance: 100000 },
      ],
      linked: [],
    },
    canOpenDonors: true,
    refetchAccounts,
    renderTab,
    navigate: vi.fn(),
    openDashboardTab: null,
    ...over,
  } as unknown as FinanceCardData;
}

const wrap = (data: FinanceCardData) => ({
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

function slot(sizeClass: CardSizeClass, visibility: CardSlot['visibility'] = 'full'): CardSlot {
  const size = SIZES[sizeClass];
  const controls = {
    arranging: false,
    busy: null,
    handle: null,
    onNextSize: null,
    onCornerDown: null,
  };
  return {
    card: runwayCard.card,
    visibility,
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls,
  };
}

function renderFace(
  sizeClass: CardSizeClass,
  data = fixture(),
  options: { open?: () => void; stale?: boolean; visibility?: CardSlot['visibility'] } = {},
) {
  return render(
    <CardFace
      module={runwayCard}
      slot={slot(sizeClass, options.visibility)}
      open={options.open}
      stale={options.stale}
    />,
    wrap(data),
  );
}

describe('runwayCard', () => {
  it('is Cash on hand, 1x1 to 4x2 and 2x2 by default, in the Money totals group', () => {
    const { card } = runwayCard;
    expect(card.key).toBe('runway');
    expect(card.page).toBe('finances');
    expect(card.group).toBe('money-totals');
    expect(card.hasSummaryFace).toBe(false);
    expect([card.minSize, card.defaultSize, card.maxSize]).toEqual([
      { colSpan: 1, rowSpan: 1 },
      { colSpan: 2, rowSpan: 2 },
      { colSpan: 4, rowSpan: 2 },
    ]);
  });

  it('draws months of runway and the area curve at 1x1 without the subline', () => {
    const view = renderFace('1x1');
    expect(screen.getByText('6.0')).toBeInTheDocument();
    expect(screen.getByText('months')).toBeInTheDocument();
    expect(view.container.querySelector('svg')).not.toBeNull();
    expect(screen.queryByText(/free to spend · \$15,000\/mo pace/)).toBeNull();
  });

  it('draws the subline and axis at wide, tall, and large, and adds the pop-up button on two-row spans', () => {
    const wide = renderFace('wide');
    expect(screen.getByText(/\$90,000 free to spend · \$15,000\/mo pace/)).toBeInTheDocument();
    expect(screen.getByText(/\$30,000 more is set aside in 1 fund\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See cash accounts' })).toBeNull();
    wide.unmount();

    const tall = renderFace('tall');
    expect(tall.container.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('6 mo')).toBeInTheDocument();
    expect(screen.queryByLabelText('Cash accounts')).toBeNull();
    tall.unmount();

    const open = vi.fn();
    renderFace('large', fixture(), { open });
    expect(screen.getByText(/Balances as of 2026-11-08\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'See cash accounts' }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('keeps summary visibility to totals and handles stale tight mode at 1x1', () => {
    const summaryView = renderFace('large', fixture(), { visibility: 'summary' });
    expect(screen.getByText('$90,000 free to spend · $15,000/mo pace')).toBeInTheDocument();
    expect(screen.queryByText(/Balances as of/)).toBeNull();
    summaryView.unmount();

    const tight = renderFace('1x1', fixture(), { stale: true });
    expect(screen.getByText('6.0')).toBeInTheDocument();
    expect(tight.container.querySelector('[data-tight="true"]')).not.toBeNull();
    expect(tight.container.querySelector('svg')).toBeNull();
  });

  it('shows dollars with a visual chart and no duplicate stutter or apology copy when burn is zero', () => {
    const noSpending = fixture({
      monthlyBurn: 0,
      transactions: [],
      cash: { ...fixture().cash, provenanceCounts: { avgMonthlyBurn: 0 } },
    } as Partial<FinanceCardData>);
    const view = renderFace('wide', noSpending);
    expect(screen.getByText('$90,000')).toBeInTheDocument();
    expect(screen.getByText('free to spend')).toBeInTheDocument();
    expect(screen.getByText('$30,000 set aside in restricted funds')).toBeInTheDocument();
    expect(view.container.querySelector('svg')).not.toBeNull();
    expect(screen.queryByText(/No spending is on record yet/)).toBeNull();
    expect(screen.queryByText('is free to spend')).toBeNull();
    expect(screen.queryByText('months')).toBeNull();
  });

  it('renders restricted funds and a projected spend-down curve when bank cash is unlinked', () => {
    const restrictedOrg = fixture({
      monthlyBurn: 0,
      transactions: [],
      funds: [{ id: 'f1', name: 'Youth grant', type: 'temporarily', balance: 1828906 }],
      programBudgets: {
        rows: [],
        totalPlanned: 3139356,
        totalActual: 0,
        budgetId: 'b1',
        loading: false,
        error: false,
        saving: false,
        setPlanned: async () => true,
        refetch: async () => undefined,
      },
      cash: {
        bankBalance: 0,
        cashKnown: false,
        cashAsOf: null,
        unrestricted: 0,
        provenanceCounts: { avgMonthlyBurn: 0 },
      },
    } as unknown as Partial<FinanceCardData>);
    const view = renderFace('tall', restrictedOrg);
    expect(screen.getByText('$1,828,906')).toBeInTheDocument();
    expect(screen.getByText('in restricted funds')).toBeInTheDocument();
    expect(screen.getByText('$261,613/mo planned pace · 1 fund')).toBeInTheDocument();
    expect(view.container.querySelector('svg')).not.toBeNull();
  });

  it('renders Review state when cashIssue is set', () => {
    const issue = fixture({
      cash: {
        ...fixture().cash,
        cashIssue: 'Cash accounts are out of sync.',
      },
    } as Partial<FinanceCardData>);
    renderFace('wide', issue);
    expect(screen.getByText('Review')).toBeInTheDocument();
    expect(screen.getByText('Review accounts')).toBeInTheDocument();
    expect(screen.getByText('Cash accounts are out of sync.')).toBeInTheDocument();
  });

  it('reads loading, failed with a retry, not-connected when unlinked, blank when truly zero, then ready', () => {
    const { useCardState } = runwayCard;
    const loading = fixture({ readiness: { state: 'loading', retry } } as Partial<FinanceCardData>);
    expect(renderHook(useCardState, wrap(loading)).result.current).toEqual({ status: 'loading' });

    const failed = fixture({
      readFailures: { cash: true, transactions: false, revenueMix: false },
    } as Partial<FinanceCardData>);
    const state = renderHook(useCardState, wrap(failed)).result.current;
    expect(state.status).toBe('error');
    if (state.status === 'error') state.retry();
    expect(retry).toHaveBeenCalledTimes(1);

    const blank = fixture({
      monthlyBurn: 0,
      transactions: [],
      funds: [],
      cash: {
        ...fixture().cash,
        bankBalance: 0,
        cashKnown: false,
        unrestricted: 0,
        provenanceCounts: { avgMonthlyBurn: 0 },
      },
    } as Partial<FinanceCardData>);
    expect(renderHook(useCardState, wrap(blank)).result.current).toMatchObject({
      status: 'empty',
      title: 'No cash balance on record',
      message: 'No cash balance is recorded yet, so runway cannot be counted.',
      action: { label: 'Record a cash balance' },
    });

    const unlinkedBlank = {
      ...blank,
      connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
    } as unknown as FinanceCardData;
    expect(renderHook(useCardState, wrap(unlinkedBlank)).result.current).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });

    expect(renderHook(useCardState, wrap(fixture())).result.current).toEqual({ status: 'ready' });
  });

  it('declares an expanded graph-explorer stencil and reads view-only for volunteers and interns', () => {
    expect(runwayCard.Popup).toBeUndefined();
    expect(runwayCard.expanded?.kind).toBe('graph-explorer');
    expect(runwayCard.expanded?.shape).toBe('wide');
    expect(financeViewOnly({ tier: 4, role: 'staff' })).toBeNull();
    expect(financeViewOnly({ tier: 5, role: 'volunteer' })).toBe('Staff on the Finances page');
  });
});
