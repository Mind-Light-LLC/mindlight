/**
 * Bills to pay (`bills`) as a stencil card module: one fact, so fixed at 1x1 (pages.md), in
 * the Money totals group (access.md), drawn as a calendar week strip and dated bill row.
 * When no vendor invoices are owed yet, active recurring bill schedules stand in so
 * operators see their upcoming monthly obligations instead of an empty connector prompt.
 */
import { useContext } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { Receipt } from 'lucide-react';
import { financialsApi } from '@api';
import {
  defineCard,
  emptyCardState,
  v8Usd,
  type CalendarModel,
  type CardState,
  type StencilView,
} from '@features/widgets';
import { splitExpenseDisplayName } from '../../../tabs/spending/rent-facilities-section/helpers';
import { useFinanceCardData } from '../../financeCardData';
import type { FinanceCardData, FinanceCardModule, FinanceRowsRead } from '../../financeCardData';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';
import { buildBillsFace, dueLabel } from './billsFace';
import type { BillDay, RecurringBillScheduleLike } from './billsFace';
import { useBillsExpanded } from './billsExpanded';

const fallbackClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const EMPTY_RECURRING: readonly RecurringBillScheduleLike[] = [];
const OWED = new Set(['draft', 'pending', 'approved', 'scheduled']);
const INACTIVE_RECURRING = new Set(['paused', 'cancelled', 'canceled', 'inactive', 'archived']);

const isoToday = (asOf: Date): string =>
  [asOf.getFullYear(), asOf.getMonth() + 1, asOf.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

function formatIsoDay(iso: string): { weekday: string; day: number } {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    weekday: dt.toLocaleDateString('en-US', { weekday: 'short' }),
    day: d,
  };
}

function mapWeek(days: readonly BillDay[], asOf: Date): CalendarModel['week'] {
  if (days.length === 7) {
    return days.map((d) => ({
      date: d.date,
      ...formatIsoDay(d.date),
      count: d.count,
      today: d.today,
    }));
  }
  return Array.from({ length: 7 }, (_, offset) => {
    const dt = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate() + offset);
    const iso = isoToday(dt);
    return {
      date: iso,
      weekday: dt.toLocaleDateString('en-US', { weekday: 'short' }),
      day: dt.getDate(),
      count: 0,
      today: offset === 0,
    };
  });
}

function nextRecurringIso(row: RecurringBillScheduleLike, asOf: Date): string | null {
  const dueDay = Number(row.due_day);
  if (Number.isInteger(dueDay) && dueDay >= 1 && dueDay <= 31) {
    const today = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());
    const daysThisMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const candidate = new Date(
      today.getFullYear(),
      today.getMonth(),
      Math.min(dueDay, daysThisMonth),
    );
    if (candidate >= today) return isoToday(candidate);
    const daysNextMonth = new Date(today.getFullYear(), today.getMonth() + 2, 0).getDate();
    return isoToday(
      new Date(today.getFullYear(), today.getMonth() + 1, Math.min(dueDay, daysNextMonth)),
    );
  }
  const raw = String(row.next_due ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

function formatBillAmount(
  amount: number | null | undefined,
  currency: string | null | undefined,
): string {
  const counted = typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0;
  if (!counted || !/^[A-Z]{3}$/.test(currency ?? '')) return 'Amount not recorded';
  if (currency === 'USD') return v8Usd(amount / 100);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency as string,
    maximumFractionDigits: 0,
  }).format(amount / 100);
}

function buildBillEntries(
  data: FinanceCardData,
  recurringExpenses: readonly RecurringBillScheduleLike[],
  asOf: Date,
): CalendarModel['entries'] {
  const today = isoToday(asOf);
  const owed = data.invoices.rows.filter((bill) => OWED.has(bill.status));
  if (owed.length > 0) {
    return owed
      .flatMap((bill) => {
        const due = String(bill.due_date ?? '').slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return [];
        const title =
          bill.vendors?.name?.trim() ||
          bill.description?.trim() ||
          bill.invoice_number?.trim() ||
          'Vendor bill';
        const statusTag =
          due < today ? 'Past due' : bill.status === 'pending' ? 'Needs approval' : null;
        return [
          {
            id: bill.id,
            title,
            detail: [formatBillAmount(bill.amount, bill.currency), statusTag]
              .filter(Boolean)
              .join(' · '),
            date: due,
            when: due === today ? 'Today' : dueLabel(due, 'short'),
          },
        ];
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }
  if (data.invoices.rows.length > 0) return [];
  return recurringExpenses
    .flatMap((row, idx) => {
      const status = String(row.status ?? 'active').toLowerCase();
      if (
        INACTIVE_RECURRING.has(status) ||
        row.category === 'payroll' ||
        (Number(row.amount) || 0) <= 0
      ) {
        return [];
      }
      const due = nextRecurringIso(row, asOf);
      if (!due) return [];
      return [
        {
          id: row.id ?? `recurring-${idx}`,
          title: splitExpenseDisplayName(row.name).cleanName || 'Recurring bill',
          detail: `${v8Usd((Number(row.amount) || 0) / 100)} · Recurring`,
          date: due,
          when: due === today ? 'Today' : dueLabel(due, 'short'),
        },
      ];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

function useBillsRecurringFallback(data: FinanceCardData): readonly RecurringBillScheduleLike[] {
  const ctxClient = useContext(QueryClientContext);
  const providerRead = (
    data as unknown as { recurringExpenses?: FinanceRowsRead<RecurringBillScheduleLike> }
  ).recurringExpenses;
  const hasProvider = Boolean(providerRead && providerRead.status !== 'idle');
  const orgId =
    typeof data.nonprofitId === 'string' && data.nonprofitId.trim() ? data.nonprofitId : null;
  const needsFallback =
    !hasProvider &&
    Boolean(ctxClient) &&
    orgId !== null &&
    data.invoices.status === 'ready' &&
    data.invoices.rows.length === 0;

  const query = useQuery(
    {
      queryKey: ['financials', 'card-grid', 'recurringExpenses', orgId],
      queryFn: async () => {
        const { data: rows, error } = await financialsApi.listRecurringExpenses(orgId as string);
        if (error) throw error;
        return Array.isArray(rows) ? (rows as RecurringBillScheduleLike[]) : [];
      },
      enabled: needsFallback,
      staleTime: 5 * 60 * 1000,
      retry: false,
    },
    ctxClient ?? fallbackClient,
  );

  if (hasProvider && providerRead) return providerRead.rows;
  return query.data ?? EMPTY_RECURRING;
}

function useBillsCalendar(view: StencilView): CalendarModel {
  const data = useFinanceCardData();
  const recurringExpenses = useBillsRecurringFallback(data);
  const asOf = new Date();
  const face = buildBillsFace({ invoices: data.invoices, recurringExpenses }, asOf);
  const week = mapWeek(face.days, asOf);
  if (face.state !== 'ready') {
    return { week, entries: [], zeroLine: face.line || 'No bills are due.' };
  }
  if (view.visibility === 'summary') {
    return {
      week,
      entries: [],
      zeroLine: 'No bills are due.',
      action: { label: 'Open bills' },
    };
  }
  return {
    week,
    entries: buildBillEntries(data, recurringExpenses, asOf),
    zeroLine: [face.line, face.note].filter(Boolean).join(' ') || 'No bills are due.',
    action: { label: 'Open bills' },
  };
}

/** The frame's state from the face: a failed read offers a retry, an unlinked org is not-connected. */
function useBillsState(): CardState {
  const data = useFinanceCardData();
  const waiting = useWaitingForTools();
  const recurringExpenses = useBillsRecurringFallback(data);
  const face = buildBillsFace({ invoices: data.invoices, recurringExpenses });
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'error') return { status: 'error', retry: data.invoices.retry };
  if (face.state === 'empty') {
    return waiting
      ? { status: 'not-connected', source: 'your bank and books' }
      : emptyCardState(
          financeDoor('No bills due', face.line, 'Record a bill', 'financials:spending:vendors'),
        );
  }
  return { status: 'ready' };
}

export const billsCard: FinanceCardModule = {
  card: defineCard({
    key: 'bills',
    title: 'Bills to pay',
    page: 'finances',
    group: 'money-totals',
    size: 'fixed',
  }),
  icon: Receipt,
  popup: {
    size: 'wide',
    sentence: 'Who you owe, when it is due, and what needs an approval.',
    source: 'From recorded vendor bills and active recurring schedules.',
    picture: true,
  },
  useCardState: useBillsState,
  stencil: { kind: 'calendar', useModel: useBillsCalendar },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useBillsExpanded },
  viewOnly: financeViewOnly,
  reads: ['invoices'],
};
