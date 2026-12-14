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

const m = vi.hoisted(() => ({ report: vi.fn() }));
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return { ...actual, financialsApi: { ...actual.financialsApi, getComplianceReport: m.report } };
});

import { buildTaxFace, taxCard, type TaxDraftRead, type TaxFaceInput } from './taxCard';

const retryPage = vi.fn();
const AS_OF = new Date('2026-11-10T12:00:00Z');
const DRAFT: TaxDraftRead = {
  status: 'ready',
  hasNarrative: true,
  hasAnalysis: true,
  retry: () => {},
};

const SNAPSHOT_990: ReportedFinancialSnapshot = {
  assertionId: 'a990',
  fieldKey: 'financial_statement_fy2026',
  fiscalYear: 2026,
  asOfDate: '2026-06-30',
  asOfLabel: 'Jun 30, 2026',
  sourceKind: 'board_budget',
  sourceKindLabel: 'Board-Approved Budget',
  headerBadge:
    'As of Jun 30, 2026 · Board-Approved Comprehensive Consolidated Annual Operating Budget',
  auditorOrPreparer: null,
  totalRevenue: 3139357,
  totalExpenses: 3139357,
  programExpenses: 2357657,
  managementGeneralExpenses: 649847,
  fundraisingExpenses: 131853,
  cashAndEquivalents: 500000,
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
};

function makeData(over: Partial<FinanceCardData> = {}): FinanceCardData {
  const byFunction = { program: 8500, management: 1000, fundraising: 500, tagged: 9000 };
  const gift = { id: 'd1', status: 'completed', amount: 1200, created_at: '2026-05-02T00:00:00Z' };
  return {
    nonprofitId: 'org-1',
    nonprofit: { id: 'org-1', name: 'Bay Aid', fiscal_year_end: 'June' },
    readiness: { state: 'ready', retry: retryPage },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    donations: [gift],
    expenses: { ytd: 10000, byFunction },
    revenue: { grants: { awarded: 0 }, events: { ytd: 0 }, earned: { ytd: 0 } },
    cash: { bankBalance: 25000, cashKnown: true },
    ...over,
  } as unknown as FinanceCardData;
}

function wrap(over?: Partial<FinanceCardData>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const value = makeData(over);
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
    card: taxCard.card,
    page: 'finances',
    visibility: 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  const row = { id: 'c1', part_iii_narrative: 'Served 400.', part_iii_drafts: [] };
  m.report.mockResolvedValue({ data: row, error: null });
});

function slotAt(visibility: CardSlot['visibility'] = 'full'): CardSlot {
  return {
    card: taxCard.card,
    visibility,
    savedSize: taxCard.card.defaultSize,
    size: taxCard.card.defaultSize,
    sizeClass: '1x1',
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

describe('taxCard', () => {
  it('renders checklist stencil without em dashes, supports dossier-split expanded stencil, and covers states', async () => {
    const { card, reads, expanded, useCardState } = taxCard;
    expect(card).toMatchObject({ key: 'tax', group: 'money-totals', fixed: true });
    expect(reads).toEqual([]);
    expect(expanded?.kind).toBe('dossier-split');
    expect(taxCard.Popup).toBeUndefined();

    const base: TaxFaceInput = { ...makeData(), draft: DRAFT };
    const ready = buildTaxFace(base, AS_OF);
    expect(ready).toMatchObject({
      state: 'ready',
      readyCount: 4,
      totalCount: 4,
      nextDue: null,
      flag: null,
    });
    expect(ready.line).toBe('990 checks ready · Fiscal year ends June');

    const big = [
      { id: 'd2', status: 'completed', amount: 6000, created_at: '2026-06-01T00:00:00Z' },
    ];
    const noNar = { ...DRAFT, hasNarrative: false };
    expect(buildTaxFace({ ...base, donations: big, draft: noNar }, AS_OF)).toMatchObject({
      state: 'ready',
      readyCount: 2,
      flag: '2 to review',
    });

    const open = vi.fn();
    const faceView = render(
      <CardFace module={taxCard} slot={slotAt('full')} open={open} />,
      wrap({ donations: big }),
    );
    expect(await screen.findByText('3')).toBeInTheDocument();
    expect(screen.getByText('of 4 done')).toBeInTheDocument();
    expect(screen.getByText('Schedule B thresholds')).toBeInTheDocument();
    expect(screen.getByText('Review')).toBeInTheDocument();
    expect(faceView.container.textContent).not.toContain('\u2014');
    fireEvent.click(screen.getByRole('button', { name: /Schedule B thresholds/i }));
    expect(open).toHaveBeenCalledWith({ item: 'schedule-b' });
    faceView.unmount();

    const summary = render(<CardFace module={taxCard} slot={slotAt('summary')} />, wrap());
    expect(await screen.findByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Schedule B thresholds')).toBeNull();
    summary.unmount();

    m.report.mockResolvedValueOnce({ data: null, error: new Error('db down') });
    const errHook = renderHook(useCardState, wrap());
    await waitFor(() => expect(errHook.result.current.status).toBe('error'));
    if (errHook.result.current.status === 'error') errHook.result.current.retry();
    expect(m.report).toHaveBeenCalledTimes(4);

    const cash = { bankBalance: 0, cashKnown: false } as TaxFaceInput['cash'];
    const expenses = { ytd: 0 } as TaxFaceInput['expenses'];
    const draft = { ...DRAFT, hasNarrative: false, hasAnalysis: false };
    expect(buildTaxFace({ ...base, donations: [], expenses, cash, draft }, AS_OF).state).toBe(
      'empty',
    );

    m.report.mockResolvedValueOnce({ data: null, error: null });
    const unlinked = renderHook(
      useCardState,
      wrap({
        donations: [],
        expenses,
        cash,
        connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
      }),
    );
    await waitFor(() =>
      expect(unlinked.result.current).toEqual({
        status: 'not-connected',
        source: 'your bank and books',
      }),
    );
  });

  it('shows Form 990 Part IX functional breakdown in dossier-split expanded stencil and passes zero bubble overflow', async () => {
    const { card, expanded } = taxCard;
    const snapOver: Partial<FinanceCardData> = {
      donations: [],
      expenses: { ytd: 0 } as FinanceCardData['expenses'],
      cash: { bankBalance: 0, cashKnown: false } as FinanceCardData['cash'],
      reportedSnapshots: [SNAPSHOT_990],
    };
    const snapFace = buildTaxFace(
      { ...makeData(snapOver), draft: { ...DRAFT, hasNarrative: false, hasAnalysis: false } },
      AS_OF,
    );
    expect(snapFace.state).toBe('ready');
    expect(snapFace.readyCount).toBe(3);

    m.report.mockResolvedValueOnce({ data: null, error: null });
    const faceView = render(<CardFace module={taxCard} slot={slotAt('full')} />, wrap(snapOver));
    expect(await screen.findByText('3')).toBeInTheDocument();
    expect(screen.getByText('of 4 done')).toBeInTheDocument();
    expect(screen.getByText('Part III narrative draft')).toBeInTheDocument();
    expect(faceView.container.textContent).not.toContain('\u2014');
    faceView.unmount();

    m.report.mockResolvedValueOnce({ data: null, error: null });
    render(
      <ExpandedStencilSurface
        stencil={expanded!}
        context={expandedContext({ initialFilter: { item: 'part-ix' } })}
        title={card.title}
        icon={taxCard.icon}
        page="finances"
      />,
      wrap(snapOver),
    );
    expect(await screen.findByTestId('expanded-dossier-split')).toBeInTheDocument();
    expect(screen.getByText('Form 990 Part IX Functional Expenses')).toBeInTheDocument();
    expect(screen.getByText('$2,357,657', { exact: false })).toBeInTheDocument();
    assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));
  });
});
