/**
 * Up next (`up-next`), fixed at 1x1 (pages.md), showing upcoming financial deadlines on a
 * calendar stencil and expanding to a `calendar-matrix` across vendor bills, Board packet,
 * and 990 and filings.
 */
import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import {
  clampStencilText,
  compactSlotMoney,
  type CalendarMatrixModel,
  type CalendarModel,
  type CardState,
  type ExpandedStencilContext,
  type StencilView,
} from '@features/widgets';
import type { InvoiceRecord } from '../../../tabs/spending/VendorsInvoicesSection/types';
import { useFinanceCardData, type FaceState, type FinanceCardData } from '../../financeCardData';
import type { FinanceCardModule, FinanceRowsRead } from '../../financeCardData';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';
import { billsCard, buildBillsFace, type BillsFace } from '../spending';
import * as BP from './boardPacketCard';
import * as TX from './taxCard';

export type UpNextKey = 'bills' | 'board-packet' | 'tax';
export interface UpNextItem {
  key: UpNextKey;
  title: string;
  state: FaceState;
  nextDue: string | null;
}
export interface UpNextStack {
  state: FaceState;
  items: readonly UpNextItem[];
  bills: BillsFace;
  boardPacket: BP.BoardPacketFace;
  tax: TX.TaxFace;
  line: string;
}

const IDLE_INV: FinanceRowsRead<InvoiceRecord> = { status: 'idle', rows: [], retry: () => {} };
const CLOSED_INVOICE_STATUSES = new Set(['paid', 'rejected']);

const isoOf = (day: Date): string =>
  [day.getFullYear(), day.getMonth() + 1, day.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

function shortWhen(iso: string, today: string): string {
  if (iso === today) return 'Today';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function orderUpNextItems(items: readonly UpNextItem[]): UpNextItem[] {
  const rank = (i: UpNextItem): number => (i.state !== 'ready' ? 2 : i.nextDue !== null ? 0 : 1);
  return items
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const tier = rank(a.item) - rank(b.item);
      if (tier !== 0) return tier;
      const cmp =
        a.item.nextDue && b.item.nextDue ? a.item.nextDue.localeCompare(b.item.nextDue) : 0;
      return cmp || a.idx - b.idx;
    })
    .map(({ item }) => item);
}

export function buildUpNextStack(
  bills: BillsFace,
  boardPacket: BP.BoardPacketFace,
  tax: TX.TaxFace,
): UpNextStack {
  const raw: UpNextItem[] = [
    { key: 'bills', title: 'Bills to pay', state: bills.state, nextDue: bills.nextDue },
    {
      key: 'board-packet',
      title: 'Board packet',
      state: boardPacket.state,
      nextDue: boardPacket.nextDue,
    },
    { key: 'tax', title: '990 and filings', state: tax.state, nextDue: tax.nextDue },
  ];
  const base = { bills, boardPacket, tax };
  const st = raw.map((r) => r.state);
  if (st.includes('error'))
    return { ...base, state: 'error', items: raw, line: 'Upcoming items could not be loaded.' };
  if (st.includes('loading'))
    return { ...base, state: 'loading', items: raw, line: 'Checking what is due.' };
  const none = 'No bills, board packets or 990 figures are recorded yet.';
  return st.every((s) => s === 'empty')
    ? { ...base, state: 'empty', items: raw, line: none }
    : { ...base, state: 'ready', items: orderUpNextItems(raw), line: '' };
}

function useStackState() {
  const data: FinanceCardData = useFinanceCardData();
  const draft = TX.useTaxDraftRead(data.nonprofitId);
  const bills = buildBillsFace({ invoices: data.invoices ?? IDLE_INV });
  const stack = buildUpNextStack(
    bills,
    BP.buildBoardPacketFace(data),
    TX.buildTaxFace({ ...data, draft }),
  );
  return { data, draft, stack };
}

function retryStack(data: FinanceCardData, draft: TX.TaxDraftRead) {
  if (data.invoices?.status === 'error') data.invoices.retry();
  BP.retryBoardPacket(data);
  TX.retryTax(data, draft);
}

const invoiceTitle = (inv: InvoiceRecord): string =>
  inv.vendors?.name?.trim() ||
  inv.description?.trim() ||
  inv.invoice_number?.trim() ||
  'Vendor bill';

function useUpNextCalendar(view: StencilView): CalendarModel {
  const { data, stack } = useStackState();
  const asOf = new Date();
  const today = isoOf(asOf);
  const dated = (data.invoices ?? IDLE_INV).rows
    .filter((inv) => !CLOSED_INVOICE_STATUSES.has(String(inv.status ?? '').toLowerCase()))
    .flatMap((inv) => {
      const due = String(inv.due_date ?? '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return [];
      return [
        {
          id: `bill-${inv.id}`,
          title: invoiceTitle(inv),
          detail: `Status: ${inv.status || 'pending'}`,
          date: due,
          when: shortWhen(due, today),
        },
      ];
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const week = Array.from({ length: 7 }, (_, offset) => {
    const dt = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate() + offset);
    const date = isoOf(dt);
    return {
      date,
      weekday: dt.toLocaleDateString('en-US', { weekday: 'short' }),
      day: dt.getDate(),
      count: stack.state === 'ready' ? dated.filter((d) => d.date === date).length : 0,
      today: offset === 0,
    };
  });

  if (stack.state !== 'ready') {
    return { week, entries: [], zeroLine: stack.line || 'Nothing coming up.' };
  }
  if (view.visibility === 'summary') return { week, entries: [], zeroLine: 'Nothing coming up.' };
  const undatedReady = stack.items
    .filter((i) => i.state === 'ready' && i.nextDue === null)
    .map((i) => i.title);
  const zeroLine =
    undatedReady.length > 0
      ? `No dated deadlines. ${undatedReady.join(' and ')} have no date recorded.`
      : stack.bills.line || 'No upcoming deadlines recorded.';
  return { week, entries: dated, zeroLine };
}

function useUpNextCardState(): CardState {
  const { data, draft, stack } = useStackState();
  const waiting = useWaitingForTools();
  if (stack.state === 'empty' && waiting)
    return { status: 'not-connected', source: 'your bank and books' };
  return BP.faceCardState(
    stack,
    () => retryStack(data, draft),
    financeDoor('Nothing coming up', stack.line, 'Open bills', 'financials:spending:vendors'),
  );
}

interface MatrixEvent {
  id: string;
  dueDate: string | null;
  time: string;
  title: string;
  tag: string;
  accent?: boolean;
}

function useUpNextExpanded(ctx: ExpandedStencilContext): CalendarMatrixModel {
  const { data, stack } = useStackState();
  const [periodFilter, setPeriodFilter] = useState<string | null>(
    ctx.initialFilter?.period ?? null,
  );
  const asOf = new Date();
  const today = isoOf(asOf);

  if (stack.state === 'loading') {
    return { loading: true, columns: [], summary: '', zeroLine: stack.line };
  }
  const hasError = stack.state === 'error';
  if (hasError || stack.state === 'empty') {
    return {
      error: hasError ? stack.line : undefined,
      columns: [],
      summary: '',
      zeroLine: stack.line || 'No upcoming deadlines recorded.',
    };
  }

  const isSummary = ctx.visibility === 'summary';
  const openBills = (data.invoices ?? IDLE_INV).rows.filter(
    (inv) => !CLOSED_INVOICE_STATUSES.has(String(inv.status ?? '').toLowerCase()),
  );

  const allEvents: MatrixEvent[] = openBills.map((inv) => {
    const due = inv.due_date?.trim() ? inv.due_date.slice(0, 10) : null;
    const amt = typeof inv.amount === 'number' ? inv.amount : Number(inv.amount ?? 0);
    return {
      id: `bill-${inv.id}`,
      dueDate: due,
      time: due ? shortWhen(due, today) : 'No date',
      title: isSummary ? 'Vendor bill' : clampStencilText(invoiceTitle(inv), 'rowTitle'),
      tag: Number.isFinite(amt) && amt > 0 ? compactSlotMoney(amt, 'pill') : 'Vendor bill',
      accent: ctx.initialFilter?.item === `bill-${inv.id}` || due === today,
    };
  });

  if (stack.boardPacket.state === 'ready') {
    allEvents.push({
      id: 'board-packet',
      dueDate: stack.boardPacket.nextDue,
      time: stack.boardPacket.nextDue ? shortWhen(stack.boardPacket.nextDue, today) : 'No date',
      title: isSummary
        ? 'Board packet'
        : clampStencilText(`${stack.boardPacket.monthLabel} Board Packet`, 'rowTitle'),
      tag: 'Board packet',
      accent: ctx.initialFilter?.item === 'board-packet',
    });
  }

  if (stack.tax.state === 'ready') {
    allEvents.push({
      id: 'tax-990',
      dueDate: stack.tax.nextDue,
      time: stack.tax.nextDue ? shortWhen(stack.tax.nextDue, today) : 'No date',
      title: isSummary ? '990 and filings' : 'Form 990 Working Paper',
      tag: '990 filing',
      accent: ctx.initialFilter?.item === 'tax-990',
    });
  }

  const filtered = periodFilter ? allEvents.filter((e) => e.dueDate === periodFilter) : allEvents;
  const weekDays = Array.from({ length: 6 }, (_, offset) => {
    const dt = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate() + offset);
    const date = isoOf(dt);
    return {
      id: date,
      dayLabel: dt.toLocaleDateString('en-US', { weekday: 'short' }),
      dateLabel: String(dt.getDate()),
      today: offset === 0,
      events: filtered
        .filter((e) => e.dueDate === date)
        .map(({ id, time, title, tag, accent }) => ({ id, time, title, tag, accent })),
    };
  });
  const weekDates = new Set(weekDays.map((d) => d.id));
  const laterEvents = filtered
    .filter((e) => !e.dueDate || !weekDates.has(e.dueDate))
    .map(({ id, time, title, tag, accent }) => ({ id, time, title, tag, accent }));

  const columns: CalendarMatrixModel['columns'] = periodFilter
    ? [
        {
          id: periodFilter,
          dayLabel: 'Filtered',
          dateLabel: shortWhen(periodFilter, today),
          today: periodFilter === today,
          events: filtered.map(({ id, time, title, tag, accent }) => ({
            id,
            time,
            title,
            tag,
            accent,
          })),
        },
      ]
    : [
        ...weekDays,
        {
          id: 'later-undated',
          dayLabel: 'Later',
          dateLabel: 'Queue',
          events: laterEvents,
        },
      ];

  const datedCount = allEvents.filter((e) => e.dueDate !== null).length;
  const summaryText = periodFilter
    ? `Showing ${filtered.length} ${filtered.length === 1 ? 'item' : 'items'} for ${periodFilter}.`
    : `${datedCount} dated ${datedCount === 1 ? 'bill' : 'bills'} and ${allEvents.length - datedCount} undated reporting ${allEvents.length - datedCount === 1 ? 'item' : 'items'}.`;

  return {
    headline: `${allEvents.length} due`,
    statusPill: periodFilter ? shortWhen(periodFilter, today) : 'This week',
    lens: periodFilter
      ? {
          chips: [
            { id: 'filtered', label: shortWhen(periodFilter, today) },
            { id: 'all', label: 'Show all' },
          ],
          activeId: 'filtered',
        }
      : undefined,
    columns,
    summary: summaryText,
    headerActions:
      !ctx.readOnlyActor && !isSummary && data.navigate
        ? [{ id: 'open-bills', label: 'Open bills', tone: 'outline' }]
        : undefined,
    handlers: {
      onSelectChip: (ev) => {
        if (ev.groupId === 'lens' && ev.chipId === 'all') setPeriodFilter(null);
      },
      onSelectItem: (itemId) => {
        if (itemId.startsWith('bill-')) {
          if (data.navigate) data.navigate('spending', 'vendors');
          else ctx.open('bills');
        } else if (itemId === 'board-packet') {
          ctx.open('board-packet');
        } else if (itemId === 'tax-990') {
          ctx.open('tax');
        }
      },
      onAction: (ev) => {
        if (ev.actionId === 'open-bills') data.navigate?.('spending', 'vendors');
      },
    },
    zeroLine: stack.line || 'No upcoming deadlines recorded.',
  };
}

const READS = [...new Set([...(billsCard.reads ?? []), ...(BP.boardPacketCard.reads ?? [])])];
const SOURCE =
  'Only items with a recorded date are ordered by date. Board meeting and 990 dates are not recorded yet.';

export const upNextCard: FinanceCardModule = {
  card: BP.defineReportingCard('up-next', 'Up next'),
  icon: CalendarClock,
  popup: {
    size: 'wide',
    sentence: 'Bills to pay, your board packet and your 990, ordered by recorded due dates.',
    source: SOURCE,
  },
  useCardState: useUpNextCardState,
  stencil: { kind: 'calendar', useModel: useUpNextCalendar },
  expanded: { kind: 'calendar-matrix', shape: 'wide', useModel: useUpNextExpanded },
  viewOnly: financeViewOnly,
  reads: READS,
};
