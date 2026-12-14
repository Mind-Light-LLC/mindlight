import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardSlot,
  type ExpandedStencilContext,
} from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

const m = vi.hoisted(() => ({ report: vi.fn() }));
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return { ...actual, financialsApi: { ...actual.financialsApi, getComplianceReport: m.report } };
});

import type { BillsFace } from '../spending';
import type { BoardPacketFace } from './boardPacketCard';
import type { TaxFace } from './taxCard';
import { REPORTING_CARDS } from '.';
import * as R from './upNextCard';

const retryInv = vi.fn();
const retryArt = vi.fn();
const retryPage = vi.fn();
const navigate = vi.fn();
const BILL = {
  id: 'b1',
  status: 'pending',
  due_date: '2026-11-12',
  amount: 1500,
  description: 'Audit retainer',
};
const STRESS_BILL = {
  id: 'b2',
  status: 'pending',
  due_date: '2026-11-13',
  amount: 42500,
  description:
    'Metropolitan Community Legal Services & Comprehensive Annual Audit Compliance Retainer Invoice',
};

const makeData = (over: Partial<FinanceCardData> = {}) =>
  ({
    nonprofitId: 'org-1',
    nonprofit: { id: 'org-1', name: 'Bay Aid' },
    readiness: { state: 'ready', retry: retryPage },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: { bankBalance: 40000, cashKnown: true, cashAsOf: '2026-11-01', currency: 'USD' },
    transactions: [{ transaction_date: '2026-10-10', amount: 500 }],
    donations: [{ id: 'd1', status: 'completed', amount: 800, created_at: '2026-05-01T00:00:00Z' }],
    expenses: { ytd: 5000 },
    revenue: {},
    invoices: { status: 'ready', rows: [BILL], retry: retryInv },
    reportArtifacts: { status: 'ready', rows: [], retry: retryArt },
    navigate,
    ...over,
  }) as unknown as FinanceCardData;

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

function slotAt(visibility: CardSlot['visibility'] = 'full'): CardSlot {
  return {
    card: R.upNextCard.card,
    visibility,
    savedSize: R.upNextCard.card.defaultSize,
    size: R.upNextCard.card.defaultSize,
    sizeClass: '1x1',
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

function expandedContext(over: Partial<ExpandedStencilContext> = {}): ExpandedStencilContext {
  return {
    card: R.upNextCard.card,
    page: 'finances',
    visibility: 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  const row = { id: 'c1', part_iii_narrative: 'Narrative.', part_iii_drafts: [] };
  m.report.mockResolvedValue({ data: row, error: null });
});

describe('upNextCard and REPORTING_CARDS', () => {
  it('lists all seven reporting cards in pages.md order and orders dated items ahead of undated ones', () => {
    expect(REPORTING_CARDS.map((c) => [c.card.key, c.card.group, c.card.fixed])).toEqual([
      ['up-next', 'money-totals', true],
      ['books-cpa', 'money-totals', true],
      ['board-packet', 'money-totals', true],
      ['tax', 'money-totals', true],
      ['statements', 'money-totals', true],
      ['donor-giving', 'donor-detail', true],
      ['audit', 'accounts-and-payroll', true],
    ]);
    const ordered = R.orderUpNextItems([
      { key: 'board-packet', title: 'Board packet', state: 'ready', nextDue: null },
      { key: 'tax', title: '990 and filings', state: 'ready', nextDue: '2026-12-01' },
      { key: 'bills', title: 'Bills to pay', state: 'ready', nextDue: '2026-11-14' },
    ]);
    expect(ordered.map((i) => i.key)).toEqual(['bills', 'tax', 'board-packet']);
    const noBills = R.buildUpNextStack(
      { state: 'empty', nextDue: null } as BillsFace,
      { state: 'ready', nextDue: null } as BoardPacketFace,
      { state: 'ready', nextDue: null } as TaxFace,
    );
    expect(noBills.items.map((i) => i.key)).toEqual(['board-packet', 'tax', 'bills']);
  });

  describe('calendar stencil, calendar-matrix expanded surface, and frame states', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 10, 10, 9, 30));
    });
    afterEach(() => vi.useRealTimers());

    it('renders calendar week strip, supports initialFilter in calendar-matrix, and covers states', async () => {
      const { card, reads, expanded, useCardState } = R.upNextCard;
      expect(reads).toEqual(['invoices', 'reportArtifacts']);
      expect(expanded?.kind).toBe('calendar-matrix');
      expect(R.upNextCard.Popup).toBeUndefined();

      const open = vi.fn();
      const faceView = render(
        <CardFace module={R.upNextCard} slot={slotAt('full')} open={open} />,
        wrap(),
      );
      expect(await screen.findByText('Audit retainer')).toBeInTheDocument();
      const strip = screen.getByRole('group', { name: 'This week' });
      expect(strip.children).toHaveLength(7);
      expect(strip.querySelector('[data-today="true"]')).not.toBeNull();

      fireEvent.click(screen.getByRole('button', { name: /Thu\s*12/i }));
      expect(open).toHaveBeenCalledWith({ period: '2026-11-12' });

      fireEvent.click(screen.getByRole('button', { name: /Audit retainer/i }));
      expect(open).toHaveBeenCalledWith({ item: 'bill-b1', period: '2026-11-12' });
      faceView.unmount();

      const summaryView = render(
        <CardFace module={R.upNextCard} slot={slotAt('summary')} />,
        wrap(),
      );
      expect(await screen.findByText('1 this week. Totals only.')).toBeInTheDocument();
      expect(screen.queryByText('Audit retainer')).toBeNull();
      summaryView.unmount();

      const undatedView = render(
        <CardFace module={R.upNextCard} slot={slotAt('full')} />,
        wrap({ invoices: { status: 'ready', rows: [], retry: retryInv } }),
      );
      expect(
        await screen.findByText(
          'No dated deadlines. Board packet and 990 and filings have no date recorded.',
        ),
      ).toBeInTheDocument();
      undatedView.unmount();

      const expView = render(
        <ExpandedStencilSurface
          stencil={expanded!}
          context={expandedContext({ initialFilter: { period: '2026-11-12', item: 'bill-b1' } })}
          title={card.title}
          icon={R.upNextCard.icon}
          page="finances"
        />,
        wrap({
          invoices: {
            status: 'ready',
            rows: [BILL, STRESS_BILL] as unknown as FinanceCardData['invoices']['rows'],
            retry: retryInv,
          },
        }),
      );
      expect(await screen.findByTestId('expanded-calendar-matrix')).toBeInTheDocument();
      expect(screen.getByText('Audit retainer')).toBeInTheDocument();
      expect(screen.queryByText('Form 990 Working Paper')).toBeNull();
      assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));

      fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
      expect(screen.getByText('Form 990 Working Paper')).toBeInTheDocument();
      assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));

      fireEvent.click(screen.getByRole('button', { name: 'Open bills' }));
      expect(navigate).toHaveBeenCalledWith('spending', 'vendors');
      expView.unmount();

      const errInv = { status: 'error' as const, rows: [], retry: retryInv };
      const failed = renderHook(useCardState, wrap({ invoices: errInv }));
      await waitFor(() => expect(failed.result.current.status).toBe('error'));
      if (failed.result.current.status === 'error') failed.result.current.retry();
      expect(retryInv).toHaveBeenCalledTimes(1);

      m.report.mockResolvedValueOnce({ data: null, error: null });
      const blank = {
        cash: { bankBalance: 0, cashKnown: false } as FinanceCardData['cash'],
        transactions: [],
        donations: [],
        expenses: { ytd: 0 } as FinanceCardData['expenses'],
        invoices: { status: 'ready' as const, rows: [], retry: retryInv },
        reportArtifacts: { status: 'ready' as const, rows: [], retry: retryArt },
      };
      const empty = renderHook(useCardState, wrap(blank));
      await waitFor(() => expect(empty.result.current.status).toBe('empty'));

      m.report.mockResolvedValueOnce({ data: null, error: null });
      const unlinked = renderHook(
        useCardState,
        wrap({
          ...blank,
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
  });
});
