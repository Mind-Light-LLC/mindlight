import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CardFace, type CardSize, type CardSizeClass, type CardSlot } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';
import { moneyFlowCard } from './moneyFlowCard';

const retry = vi.fn(async () => undefined);
const refetchAccounts = vi.fn(async () => undefined);
const navigate = vi.fn();
const expense = { transaction_type: 'expense', fund_type: 'unrestricted' };

/** $6K online into unrestricted and $4K by check into a restricted fund; $6K spent, $1K uncoded. */
const fixture = (over: Partial<FinanceCardData> = {}) =>
  ({
    readiness: { state: 'ready', retry },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: { cashKnown: true },
    donations: [
      { amount: 6000, status: 'completed', source: 'stripe', fund_id: 'f1' },
      { amount: 4000, status: 'completed', check_number: '9', fund_id: 'f2' },
    ],
    transactions: [
      { ...expense, amount: 5000, function_type: 'program' },
      { ...expense, amount: 1000 },
    ],
    funds: [
      { id: 'f1', restriction_type: 'unrestricted' },
      { id: 'f2', restriction_type: 'temporarily_restricted' },
    ],
    navigate,
    refetchAccounts,
    openDashboardTab: null,
    ...over,
  }) as unknown as FinanceCardData;
const wrap = (data: FinanceCardData) => ({
  wrapper: ({ children }: { children: ReactNode }) => (
    <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
  ),
});
const { card, useCardState } = moneyFlowCard;
const SIZES: Record<CardSizeClass, CardSize> = {
  '1x1': { colSpan: 1, rowSpan: 1 },
  wide: { colSpan: 2, rowSpan: 1 },
  tall: { colSpan: 1, rowSpan: 2 },
  large: { colSpan: 2, rowSpan: 2 },
};
const slotAt = (sizeClass: CardSizeClass): CardSlot => ({
  card,
  visibility: 'full',
  savedSize: SIZES[sizeClass],
  size: SIZES[sizeClass],
  sizeClass,
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
});

describe('moneyFlowCard', () => {
  it('is Money flow, 2x2 to 4x2 and 3x2 by default, in the Money totals group', () => {
    const facts = [card.key, card.title, card.group, moneyFlowCard.popup.size, moneyFlowCard.reads];
    expect(facts).toEqual(['money-flow', 'Money flow', 'money-totals', 'wide', []]);
    const { minSize: a, defaultSize: b, maxSize: c } = card;
    expect([a, b, c].map((z) => `${z.colSpan}x${z.rowSpan}`)).toEqual(['2x2', '3x2', '4x2']);
  });

  it('draws where money came from, what it may do and where it went via V8Sankey, and lets the headline speak below 2x2', () => {
    const open = vi.fn();
    const view = render(
      <CardFace module={moneyFlowCard} slot={slotAt('large')} open={open} />,
      wrap(fixture()),
    );
    expect(screen.getByText('$10K')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(
      /^Where it came from: Online giving \$6K, Checks and cash \$4K\./,
    );
    expect(screen.getByText('Online giving')).toBeInTheDocument();
    expect(screen.getByText('Programs')).toBeInTheDocument();
    const line = 'On record, $10K came in through 2 channels and $6K went out.';
    expect(screen.getByText(`${line} $1K of spending is not coded yet.`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open money flow' }));
    expect(open).toHaveBeenCalledTimes(1);

    view.rerender(<CardFace module={moneyFlowCard} slot={slotAt('1x1')} />);
    expect(screen.getByText('$10K')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(
      /^Where it came from: Online giving \$6K, Checks and cash \$4K\./,
    );
  });

  it('reads loading, failed with a retry of every read it draws on, not-connected when unlinked, nothing recorded, then ready', () => {
    const state = (over: Partial<FinanceCardData>) =>
      renderHook(useCardState, wrap(fixture(over))).result.current;
    const loading = { readiness: { state: 'loading', retry } } as Partial<FinanceCardData>;
    expect(state(loading)).toEqual({ status: 'loading' });
    const lost = { cash: false, transactions: true, revenueMix: false };
    const failed = state({ readFailures: lost } as Partial<FinanceCardData>);
    if (failed.status === 'error') failed.retry();
    expect([retry.mock.calls.length, refetchAccounts.mock.calls.length]).toEqual([1, 1]);
    expect(state({ donations: [], transactions: [] })).toMatchObject({
      status: 'empty',
      title: 'No money moving',
      message: 'Record a gift or code an expense and the flow is drawn here.',
      action: { label: 'Record a gift' },
    });
    expect(
      state({
        donations: [],
        transactions: [],
        connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
      } as Partial<FinanceCardData>),
    ).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });
    expect(state({})).toEqual({ status: 'ready' });
  });

  it('declares an expanded graph-explorer sankey stencil with no legacy Popup', () => {
    expect(moneyFlowCard.Popup).toBeUndefined();
    expect(moneyFlowCard.expanded?.kind).toBe('graph-explorer');
    expect(moneyFlowCard.expanded?.shape).toBe('wide');
  });

  it('renders ready flow on face and popup from restricted funds and reported snapshots when transactions are empty', () => {
    const committed = fixture({
      donations: [],
      transactions: [],
      funds: [{ id: 'rf-1', type: 'temporarily', balance: 1828906 }],
      reportedSnapshots: [
        {
          assertionId: 'a1',
          fieldKey: 'financial_statement_fy2026',
          fiscalYear: 2026,
          asOfDate: '2026-06-30',
          asOfLabel: 'Jun 30, 2026',
          sourceKind: 'board_budget',
          sourceKindLabel: 'Board-Approved Budget',
          headerBadge: 'As of Jun 30, 2026 · Board-Approved Budget',
          auditorOrPreparer: null,
          totalRevenue: 3139357,
          totalExpenses: 3139357,
          programExpenses: 2357657,
          managementGeneralExpenses: 649847,
          fundraisingExpenses: 131853,
          cashAndEquivalents: null,
          contractsReceivableNet: null,
          totalAssets: null,
          totalLiabilities: null,
          netAssetsWithoutRestrictions: null,
          netAssetsWithRestrictions: null,
          totalNetAssets: null,
          functionalSplit: {
            programAmount: 2357657,
            managementGeneralAmount: 649847,
            fundraisingAmount: 131853,
            basisTotal: 3139357,
            programPct: 75.1,
            managementGeneralPct: 20.7,
            fundraisingPct: 4.2,
          },
          evidenceQuote: null,
          sourceLocation: null,
          workspaceFileId: null,
          recordedAt: '2026-07-01T00:00:00Z',
        },
      ],
    });
    expect(renderHook(useCardState, wrap(committed)).result.current).toEqual({ status: 'ready' });
    render(<CardFace module={moneyFlowCard} slot={slotAt('large')} />, wrap(committed));
    expect(screen.getByRole('img')).toHaveAccessibleName(/Programs/);
  });
});
