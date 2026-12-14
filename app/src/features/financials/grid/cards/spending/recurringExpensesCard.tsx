/**
 * Recurring expenses (`recurring-expenses`): standalone action card (1x1 to 2x2, 1x2 default)
 * for leases, utilities, insurance, and software schedules. Converts integer cents (`amount / 100`)
 * to dollars, scales monthly totals by the page's chosen period, and opens `RentFacilitiesSection`
 * with provider quotes, edit modal, and 1-click bank payment matching.
 */
import { useContext } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { Repeat } from 'lucide-react';
import { financialsApi } from '@api';
import {
  cardSize as s,
  defineCard,
  v8Usd,
  type CardState,
  type ChartModel,
  type StencilView,
} from '@features/widgets';
import {
  frequencyMonthlyFactor,
  splitExpenseDisplayName,
  type RecurringExpenseRecord,
} from '../../../tabs/spending/rent-facilities-section/helpers';
import { useFinanceCardData } from '../../financeCardData';
import type {
  FaceState,
  FinanceCardData,
  FinanceCardModule,
  FinanceRowsRead,
} from '../../financeCardData';
import type { FinancePeriod } from '../../financePeriod';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';
import { useRecurringExpensesExpanded } from './recurringBasesExpanded';
import { faceCardState } from './spendingCard';

const fallbackClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const INACTIVE_STATUSES = new Set(['paused', 'cancelled', 'canceled', 'inactive', 'archived']);

export interface RecurringExpenseFaceRow {
  id: string;
  label: string;
  amount: number;
  sharePct: number;
}

export interface RecurringExpensesFace {
  state: FaceState;
  total: number | null;
  unit: string;
  count: number;
  line: string;
  rows: readonly RecurringExpenseFaceRow[];
}

const NONE = { total: null, unit: '/ mo', count: 0, rows: [] };

function periodMultiplier(period?: FinancePeriod): { factor: number; unit: string } {
  if (period === 'quarter') return { factor: 3, unit: '/ qtr' };
  if (period === 'year') return { factor: 12, unit: '/ yr' };
  return { factor: 1, unit: '/ mo' };
}

export function buildRecurringExpensesFace(input: {
  recurringExpenses: FinanceRowsRead<RecurringExpenseRecord>;
  period?: FinancePeriod;
}): RecurringExpensesFace {
  const { status, rows } = input.recurringExpenses;
  if (status === 'error') {
    return { ...NONE, state: 'error', line: 'Recurring expenses could not be loaded.' };
  }
  if (status !== 'ready') {
    return { ...NONE, state: 'loading', line: 'Loading recurring expenses.' };
  }

  const active = rows.filter(
    (row) => !INACTIVE_STATUSES.has(String(row.status ?? 'active').toLowerCase()),
  );
  if (active.length === 0) {
    return { ...NONE, state: 'empty', line: 'No recurring expenses are recorded yet.' };
  }

  const { factor, unit } = periodMultiplier(input.period);
  const scaled = active
    .map((row) => {
      const monthlyDollars =
        ((Number(row.amount) || 0) / 100) * frequencyMonthlyFactor(row.frequency);
      const amount = Math.round(monthlyDollars * factor * 100) / 100;
      return {
        id: row.id,
        label: splitExpenseDisplayName(row.name).cleanName || 'Expense',
        amount,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const total = Math.round(scaled.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;
  const top = Math.max(1, scaled[0]?.amount ?? 1);
  const faceRows: RecurringExpenseFaceRow[] = scaled.map((item) => ({
    ...item,
    sharePct: Math.min(100, Math.round((item.amount / top) * 100)),
  }));

  return {
    state: 'ready',
    total,
    unit,
    count: active.length,
    line: `${active.length} active ${active.length === 1 ? 'schedule' : 'schedules'}`,
    rows: faceRows,
  };
}

export function useRecurringExpensesRead(
  data: FinanceCardData,
): FinanceRowsRead<RecurringExpenseRecord> {
  const ctxClient = useContext(QueryClientContext);
  const providerRead = (
    data as unknown as { recurringExpenses?: FinanceRowsRead<RecurringExpenseRecord> }
  ).recurringExpenses;
  const hasProvider = Boolean(providerRead && providerRead.status !== 'idle');
  const orgId =
    typeof data.nonprofitId === 'string' && data.nonprofitId.trim() ? data.nonprofitId : null;

  const query = useQuery(
    {
      queryKey: ['financials', 'card-grid', 'recurringExpenses', orgId],
      queryFn: async () => {
        const { data: rows, error } = await financialsApi.listRecurringExpenses(orgId as string);
        if (error) throw error;
        return Array.isArray(rows) ? (rows as RecurringExpenseRecord[]) : [];
      },
      enabled: !hasProvider && orgId !== null,
      staleTime: 5 * 60 * 1000,
      retry: false,
    },
    ctxClient ?? fallbackClient,
  );

  if (hasProvider && providerRead) return providerRead;
  if (!orgId) return { status: 'loading', rows: [], retry: () => undefined };
  const status = query.isError ? 'error' : query.isPending ? 'loading' : 'ready';
  return {
    status,
    rows: query.data ?? [],
    retry: () => void query.refetch(),
  };
}

function useRecurringExpensesChart(view: StencilView): ChartModel {
  const data = useFinanceCardData();
  const recurringExpenses = useRecurringExpensesRead(data);
  const face = buildRecurringExpensesFace({ recurringExpenses, period: data.period });
  if (face.state !== 'ready' || face.total === null) {
    return {
      headline: { display: '$0', zero: true, unit: face.unit },
      plot: { variant: 'meters', rows: [] },
      plotLabel: 'Recurring expenses.',
      zeroLine: face.line || 'No recurring expenses are recorded yet.',
    };
  }
  const summary = view.visibility === 'summary';
  const top = Math.max(1, ...face.rows.map((row) => row.amount));
  const rows = summary
    ? face.count > 0
      ? [
          {
            id: 'recurring',
            label: face.line,
            display: `${v8Usd(face.total)} ${face.unit}`,
            value: face.total,
            max: Math.max(1, face.total),
          },
        ]
      : []
    : face.rows.map((row) => ({
        id: row.id,
        label: row.label,
        display: v8Usd(row.amount),
        value: row.amount,
        max: top,
      }));
  return {
    headline: {
      display: v8Usd(face.total),
      zero: face.total === 0,
      unit: face.unit,
    },
    line: face.line,
    plot: { variant: 'meters', rows },
    plotLabel: summary ? 'Recurring schedules total.' : 'Recurring schedules.',
    zeroLine: 'No recurring expenses are recorded yet.',
    action: { label: 'Open recurring expenses' },
  };
}

function useRecurringExpensesState(): CardState {
  const data = useFinanceCardData();
  const waiting = useWaitingForTools();
  const read = useRecurringExpensesRead(data);
  const face = buildRecurringExpensesFace({ recurringExpenses: read, period: data.period });
  if (face.state === 'empty' && waiting) {
    return { status: 'not-connected', source: 'your bank and books' };
  }
  return faceCardState(
    face.state,
    face.line,
    read.retry,
    financeDoor(
      'No recurring expenses yet',
      face.line,
      'Add a recurring expense',
      'financials:spending:recurring',
    ),
  );
}

export const recurringExpensesCard: FinanceCardModule = {
  card: defineCard({
    key: 'recurring-expenses',
    title: 'Recurring expenses',
    page: 'finances',
    group: 'money-totals',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(1, 2), s(2, 1), s(2, 2)],
      defaultSize: s(1, 2),
    },
  }),
  icon: Repeat,
  popup: {
    size: 'wide',
    sentence: 'Leases, utilities, insurance, and subscriptions on a fixed schedule.',
    source: 'Recorded recurring schedules and matched bank payments.',
  },
  useCardState: useRecurringExpensesState,
  stencil: { kind: 'chart', useModel: useRecurringExpensesChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useRecurringExpensesExpanded },
  viewOnly: financeViewOnly,
  reads: ['recurringExpenses'],
};
