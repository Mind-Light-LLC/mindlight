import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardSlot,
  type ExpandedStencilContext,
} from '@features/widgets';
import type { ReportedFinancialSnapshot } from '../../../utils/reportedFinancialSnapshotModel';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

const m = vi.hoisted(() => ({ periods: vi.fn(), lines: vi.fn() }));
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  const financialsApi = {
    ...actual.financialsApi,
    listFiscalPeriods: m.periods,
    listTrialBalanceLines: m.lines,
  };
  return { ...actual, financialsApi };
});

import { buildStatementsFace, statementsCard } from './statementsCard';

const APCC_SNAPSHOT: ReportedFinancialSnapshot = {
  assertionId: 'assert-1',
  fieldKey: 'financial_statement_fy2026',
  fiscalYear: 2026,
  asOfDate: '2026-06-30',
  asOfLabel: 'Jun 30, 2026',
  sourceKind: 'board_budget',
  sourceKindLabel: 'Board-Approved Budget',
  headerBadge: 'As of Jun 30, 2026 · Board-Approved Budget',
  auditorOrPreparer: 'Finance Committee',
  totalRevenue: 3139357,
  totalExpenses: 3139357,
  programExpenses: 2357657,
  managementGeneralExpenses: 649847,
  fundraisingExpenses: 131853,
  cashAndEquivalents: 612000,
  contractsReceivableNet: null,
  totalAssets: 2440906,
  totalLiabilities: 112000,
  netAssetsWithoutRestrictions: 500000,
  netAssetsWithRestrictions: 1828906,
  totalNetAssets: 2328906,
  functionalSplit: {
    programAmount: 2357657,
    managementGeneralAmount: 649847,
    fundraisingAmount: 131853,
    basisTotal: 3139357,
    programPct: 75.1,
    managementGeneralPct: 20.7,
    fundraisingPct: 4.2,
  },
  evidenceQuote: 'FY2026 Operating Budget approved $3,139,357.',
  sourceLocation:
    'Page 2 of Audited Consolidated Financial Statements and Comprehensive Annual Operating Budget',
  workspaceFileId: 'wf-1',
  recordedAt: '2026-07-01T00:00:00Z',
};

function wrap(
  statements: FinanceCardData['statements'] = 'available',
  over: Partial<FinanceCardData> = {},
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const value = {
    nonprofitId: 'org-1',
    statements,
    readiness: { state: 'ready', retry: vi.fn() },
    ...over,
  } as unknown as FinanceCardData;
  return {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <FinanceCardDataContext.Provider value={value}>{children}</FinanceCardDataContext.Provider>
      </QueryClientProvider>
    ),
  };
}

function expandedContext(over: Partial<ExpandedStencilContext> = {}): ExpandedStencilContext {
  return {
    card: statementsCard.card,
    page: 'finances',
    visibility: 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.periods.mockResolvedValue({ data: [{ id: 'p-1' }], error: null });
  m.lines.mockResolvedValue({ data: [{ id: 'l-1' }], error: null });
});

function slotAt(visibility: CardSlot['visibility'] = 'full'): CardSlot {
  return {
    card: statementsCard.card,
    visibility,
    savedSize: statementsCard.card.defaultSize,
    size: statementsCard.card.defaultSize,
    sizeClass: '1x1',
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

describe('statementsCard', () => {
  it('handles checking, read-failed with live retry, honest no-data, and media-gallery expanded stencil', async () => {
    const { card, reads, expanded, useCardState } = statementsCard;
    expect(card).toMatchObject({ key: 'statements', group: 'money-totals', fixed: true });
    expect(reads).toEqual(['statements']);
    expect(expanded?.kind).toBe('media-gallery');
    expect(statementsCard.Popup).toBeUndefined();
    expect(buildStatementsFace('checking').state).toBe('loading');
    expect(buildStatementsFace('no-data').state).toBe('empty');

    const errHook = renderHook(useCardState, wrap('read-failed'));
    if (errHook.result.current.status === 'error') errHook.result.current.retry();
    await waitFor(() => expect(errHook.result.current).toEqual({ status: 'ready' }));
    expect(m.periods).toHaveBeenCalledWith('org-1');

    const faceView = render(
      <CardFace module={statementsCard} slot={slotAt('full')} />,
      wrap('available'),
    );
    expect(screen.getByText('Ready')).toBeInTheDocument();
    expect(screen.getByText('trial balance')).toBeInTheDocument();
    expect(screen.getByText('Trial balance on record')).toBeInTheDocument();
    faceView.unmount();

    const openCard = vi.fn();
    render(
      <ExpandedStencilSurface
        stencil={expanded!}
        context={expandedContext({ open: openCard })}
        title={card.title}
        icon={statementsCard.icon}
        page="finances"
      />,
      wrap('available'),
    );
    expect(screen.getByTestId('expanded-media-gallery')).toBeInTheDocument();
    expect(screen.getByText('Statement of Financial Position')).toBeInTheDocument();
    assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Inspect books' })[0]!);
    expect(openCard).toHaveBeenCalledWith('books-cpa');
  });

  it('leads with reported statement figure on figure stencil and renders snapshot tiles in expanded stencil', () => {
    const { card, expanded, useCardState } = statementsCard;
    const snapWrap = wrap('no-data', { reportedSnapshots: [APCC_SNAPSHOT] });

    expect(renderHook(useCardState, snapWrap).result.current).toEqual({ status: 'ready' });
    const faceView = render(<CardFace module={statementsCard} slot={slotAt('full')} />, snapWrap);
    expect(screen.getAllByText('$3,139,357').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('FY2026 budget')).toBeInTheDocument();
    expect(screen.getByText('Board-Approved Budget')).toBeInTheDocument();
    expect(screen.getByText('75.1% Program · 20.7% M&G · 4.2% Fundraising')).toBeInTheDocument();
    faceView.unmount();

    const summary = render(<CardFace module={statementsCard} slot={slotAt('summary')} />, snapWrap);
    expect(screen.getAllByText('$3,139,357').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('75.1% Program · 20.7% M&G · 4.2% Fundraising')).toBeNull();
    summary.unmount();

    const openCard = vi.fn();
    render(
      <ExpandedStencilSurface
        stencil={expanded!}
        context={expandedContext({ open: openCard })}
        title={card.title}
        icon={statementsCard.icon}
        page="finances"
      />,
      snapWrap,
    );
    expect(screen.getByText('FY2026 Board-Approved Budget')).toBeInTheDocument();
    expect(screen.getByText('Total Net Assets')).toBeInTheDocument();
    assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));
    fireEvent.click(screen.getByRole('button', { name: 'View 990 split' }));
    expect(openCard).toHaveBeenCalledWith('tax');
  });
});
