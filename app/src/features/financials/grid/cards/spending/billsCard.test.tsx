import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace, type CardPopupFilter, type CardSlot } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

vi.mock('../../../tabs/spending/VendorsInvoicesSection', () => ({
  default: (props: { nonprofitId?: string }) => (
    <p>{`vendor bills for ${props.nonprofitId ?? 'none'}`}</p>
  ),
}));

// Through the folder, as Up next imports it.
import { SPENDING_CARDS, billsCard, buildBillsFace, type BillsFace } from '.';

const retry = vi.fn();
const renderTab = vi.fn((tab: string, pill?: string | null) => `body for ${tab} ${pill}`);

const bill = (
  id: string,
  status: string,
  due: string | null,
  amount: number,
  vendorName?: string,
) => ({
  id,
  status,
  due_date: due,
  amount,
  currency: 'USD',
  vendors: vendorName ? { name: vendorName } : undefined,
});

/** Rent and food due this week, one bill past due, one with no due date. */
const BILLS = [
  bill('b1', 'pending', '2026-11-12', 420000, 'Bay Landlord'),
  bill('b2', 'approved', '2026-11-13', 215000, 'Sysco Foods'),
  bill('b3', 'scheduled', '2026-11-08', 130000, 'PG&E Electric'),
  bill('b4', 'draft', null, 50000, 'Office Supply Co'),
];

function fixture(
  rows: unknown[] = BILLS,
  status = 'ready',
  over: Record<string, unknown> = {},
): FinanceCardData {
  return {
    nonprofitId: 'org-1',
    invoices: { status, rows, retry },
    renderTab,
    ...over,
  } as unknown as FinanceCardData;
}

const wrap = (data: FinanceCardData) => ({
  wrapper: ({ children }: { children: ReactNode }) => (
    <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
  ),
});

function slotAt(visibility: CardSlot['visibility'] = 'full'): CardSlot {
  return {
    card: billsCard.card,
    visibility,
    savedSize: billsCard.card.defaultSize,
    size: billsCard.card.defaultSize,
    sizeClass: '1x1',
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

function renderFace(
  rows?: unknown[],
  over: Record<string, unknown> = {},
  options: {
    open?: (target?: CardPopupFilter) => void;
    visibility?: CardSlot['visibility'];
  } = {},
) {
  return render(
    <CardFace module={billsCard} slot={slotAt(options.visibility)} open={options.open} />,
    wrap(fixture(rows, 'ready', over)),
  );
}

describe('billsCard', () => {
  it('is Bills to pay, fixed at 1x1 in the Money totals group, using an action-queue expanded stencil', () => {
    const { card, reads, popup, expanded, Popup } = billsCard;
    expect(card).toMatchObject({ key: 'bills', group: 'money-totals', fixed: true });
    expect(card.hasSummaryFace).toBe(false);
    expect(reads).toEqual(['invoices']);
    expect(popup.picture).toBe(true);
    expect(Popup).toBeUndefined();
    expect(expanded).toMatchObject({ kind: 'action-queue', shape: 'ledger' });
    expect(renderTab).not.toHaveBeenCalled();
  });

  describe('face model and calendar math', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 10, 10, 9, 30));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('exports all 6 atomic spending cards and hands Up next the bills module', () => {
      const keys = SPENDING_CARDS.map((module) => module.card.key);
      expect(keys).toEqual([
        'spending',
        'bills',
        'recurring-expenses',
        'payroll',
        'allocation-bases',
        'requests',
      ]);
      const face: BillsFace = buildBillsFace(fixture(), new Date());
      expect(face.nextDue).toBe('2026-11-08');
    });

    it('draws the week strip and dated bill row, firing period and item targets on click, and redacts summary', () => {
      const open = vi.fn();
      const view = renderFace(BILLS, {}, { open });
      const strip = screen.getByRole('group', { name: 'This week' });
      expect(strip.children).toHaveLength(7);
      expect(strip.querySelector('[data-today="true"]')).not.toBeNull();

      expect(screen.getByText('PG&E Electric')).toBeInTheDocument();
      expect(screen.getByText('$1,300 · Past due')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Thu\s*12/i }));
      expect(open).toHaveBeenCalledWith({ period: '2026-11-12' });

      fireEvent.click(screen.getByRole('button', { name: /PG&E Electric/i }));
      expect(open).toHaveBeenCalledWith({ item: 'b3', period: '2026-11-08' });
      view.unmount();

      renderFace(BILLS, {}, { visibility: 'summary' });
      expect(screen.getByText('2 this week. Totals only.')).toBeInTheDocument();
      expect(screen.queryByText('PG&E Electric')).toBeNull();
      expect(screen.queryByText('Bay Landlord')).toBeNull();
    });

    it('shows upcoming monthly recurring bills instead of connector empty state when invoices are empty', () => {
      renderFace([], {
        connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
        recurringExpenses: {
          status: 'ready',
          rows: [
            {
              id: 'r1',
              name: 'Office Lease (GL 5600)',
              amount: 483561,
              frequency: 'monthly',
              due_day: 12,
              category: 'rent',
              status: 'active',
            },
          ],
          retry: () => undefined,
        },
      });
      expect(screen.getByText('Office Lease')).toBeInTheDocument();
      expect(screen.getByText('$4,836 · Recurring')).toBeInTheDocument();
      expect(screen.queryByText('Connect your bank and books')).toBeNull();
    });

    it('renders zeroLine honestly when owed bills have no due date without fabricating a date', () => {
      renderFace([bill('b5', 'approved', null, 80000, 'Undated Vendor')]);
      expect(screen.getByText('The one bill to pay has no due date recorded.')).toBeInTheDocument();
      expect(screen.queryByText('Undated Vendor')).toBeNull();
    });

    it('reads loading, failed with a retry, not-connected when unlinked, empty, then ready', () => {
      const { useCardState } = billsCard;
      const stateOf = (data: FinanceCardData) =>
        renderHook(useCardState, wrap(data)).result.current;
      expect(stateOf(fixture([], 'idle'))).toEqual({ status: 'loading' });
      expect(stateOf(fixture([], 'loading'))).toEqual({ status: 'loading' });
      const failed = stateOf(fixture([], 'error'));
      if (failed.status === 'error') failed.retry();
      expect(retry).toHaveBeenCalledTimes(1);
      expect(
        stateOf(
          fixture([], 'ready', {
            connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
          }),
        ),
      ).toEqual({ status: 'not-connected', source: 'your bank and books' });
      const message = 'No bills are recorded yet.';
      expect(stateOf(fixture([]))).toMatchObject({
        status: 'empty',
        message,
        action: { label: 'Record a bill' },
      });
      expect(stateOf(fixture())).toEqual({ status: 'ready' });
    });
  });
});
