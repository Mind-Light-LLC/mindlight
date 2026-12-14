import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type ExpandedStencilContext,
} from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

const m = vi.hoisted(() => ({
  periods: vi.fn(),
  lines: vi.fn(),
  changeStatus: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    financialsApi: {
      ...actual.financialsApi,
      listFiscalPeriods: m.periods,
      listTrialBalanceLines: m.lines,
    },
    fiscalPeriodsApi: {
      ...actual.fiscalPeriodsApi,
      changeStatus: m.changeStatus,
    },
  };
});

import { booksCpaCard } from './booksCpaCard';
import { buildBooksCpaFace } from './booksCpaFace';

const STRESS_NAME =
  'Metropolitan Community Housing & Comprehensive Youth Services Coalition Organization of Northern California';

function makeData(over: Partial<FinanceCardData> = {}): FinanceCardData {
  return {
    nonprofitId: 'org-1',
    nonprofit: { id: 'org-1', name: 'Bright Harbor Youth' },
    readiness: { state: 'ready', retry: vi.fn() },
    readFailures: {},
    cash: { cashKnown: true, bankBalance: 100000 },
    transactions: [
      {
        id: 'qb-1',
        source: 'quickbooks',
        transaction_type: 'expense',
        transaction_date: '2026-11-28',
        amount: -1000,
        function_type: 'program',
        receipt_url: 'https://files.example/r.pdf',
      },
      {
        id: 'plaid-1',
        source: 'plaid',
        transaction_type: 'expense',
        transaction_date: '2026-11-28',
        amount: -1000,
      },
    ],
    funds: [{ id: 'f1', restriction_type: 'restricted', balance: 40000 }],
    connected: { stripe: false, plaid: true, quickbooks: true, donorPlatform: false },
    ...over,
  } as unknown as FinanceCardData;
}

function wrap(over: Partial<FinanceCardData> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <FinanceCardDataContext.Provider value={makeData(over)}>
          {children}
        </FinanceCardDataContext.Provider>
      </QueryClientProvider>
    ),
  };
}

function expandedContext(over: Partial<ExpandedStencilContext> = {}): ExpandedStencilContext {
  return {
    card: booksCpaCard.card,
    page: 'finances',
    visibility: 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.periods.mockResolvedValue({
    data: [{ id: 'p-1', label: 'Nov 2026', status: 'draft' }],
    error: null,
  });
  m.lines.mockResolvedValue({
    data: [
      { account_name: 'Cash', debit: 100000, credit: 0 },
      { account_name: 'Net Assets', debit: 0, credit: 100000 },
    ],
    error: null,
  });
  m.changeStatus.mockResolvedValue({ data: { id: 'p-1', status: 'closed' }, error: null });
});

describe('booksCpaFace and booksCpaCard expanded stencil', () => {
  it('returns empty state when no bank, books, or transactions exist', () => {
    const face = buildBooksCpaFace({
      readiness: { state: 'ready', retry: vi.fn() } as never,
      readFailures: {},
      cash: { cashKnown: false } as never,
      transactions: [],
      funds: [],
      connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
      trialBalance: { status: 'ready', lines: [], periodLabel: null, retry: vi.fn() },
    });

    expect(face.state).toBe('empty');
    expect(face.summary).toBeNull();
  });

  it('builds 4 passing checklist items when books balance and feeds tie out', () => {
    const face = buildBooksCpaFace({
      readiness: { state: 'ready', retry: vi.fn() } as never,
      readFailures: {},
      cash: { cashKnown: true, bankBalance: 100000 } as never,
      transactions: makeData().transactions,
      funds: makeData().funds,
      connected: makeData().connected,
      trialBalance: {
        status: 'ready',
        periodLabel: 'Nov 2026',
        lines: [
          { account_name: 'Cash', debit: 100000, credit: 0 },
          { account_name: 'Net Assets', debit: 0, credit: 100000 },
        ],
        retry: vi.fn(),
      },
    });

    expect(face.state).toBe('ready');
    expect(face.summary?.cpaReady).toBe(true);
    expect(face.items).toHaveLength(4);
    expect(face.items.every((item) => item.state === 'done')).toBe(true);
  });

  it('renders dossier-split expanded stencil, closes period with confirm, and passes zero bubble overflow under stress', async () => {
    expect(booksCpaCard.expanded?.kind).toBe('dossier-split');
    expect(booksCpaCard.Popup).toBeUndefined();

    m.periods.mockResolvedValueOnce({
      data: [{ id: 'p-1', label: STRESS_NAME, status: 'draft' }],
      error: null,
    });

    const onDataMutated = vi.fn();
    render(
      <ExpandedStencilSurface
        stencil={booksCpaCard.expanded!}
        context={expandedContext({ onDataMutated })}
        title={booksCpaCard.card.title}
        icon={booksCpaCard.icon}
        page="finances"
      />,
      wrap({ nonprofit: { id: 'org-1', name: STRESS_NAME } as FinanceCardData['nonprofit'] }),
    );

    expect(await screen.findByTestId('expanded-dossier-split')).toBeInTheDocument();
    expect(screen.getByText('4/4')).toBeInTheDocument();
    assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));

    fireEvent.click(screen.getByRole('button', { name: 'Close period' }));
    const confirmBtns = screen.getAllByRole('button', { name: 'Close period' });
    fireEvent.click(confirmBtns[confirmBtns.length - 1]!);
    await waitFor(() => expect(m.changeStatus).toHaveBeenCalledWith('org-1', 'p-1', 'close'));
    expect(onDataMutated).toHaveBeenCalledWith(['books-cpa', 'statements']);
  });
});
