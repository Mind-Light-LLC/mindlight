/**
 * Overview (`overview`), a gallery card fixed at 1x1 (pages.md), in the Money totals group
 * (access.md): concentric v8 rings and legend on the closed face, and a `graph-explorer`
 * (stacked-bars, wide) expanded surface comparing period income and spending with free-cash
 * and coding readiness metrics.
 */
import { useState } from 'react';
import { LayoutDashboard } from 'lucide-react';
import { defineCard } from '@features/widgets';
import type {
  CardState,
  ChartModel,
  ExpandedStencilContext,
  GraphExplorerModel,
  StencilView,
} from '@features/widgets';
import { classifyAttributionNeeds } from '../../../utils/operatingFinanceModel';
import { useFinanceCardData } from '../../financeCardData';
import type { FinanceCardData, FinanceCardModule } from '../../financeCardData';
import { PERIOD_NOUN, dayOf, inPeriod, periodBounds, periodPace } from '../../financePeriod';
import { doorAction, headerUsd, openDoor, pillUsd } from '../page/financeExpanded';
import { financeViewOnly, useFinanceTools, useWaitingForTools } from '../page/runwayCard';

const PARTS = 'Cash, what is owed, charges to code, money flow and what needs you, on one page.';

type OverviewLens = 'both' | 'income' | 'spending';

function isBlankWaiting(data: Partial<FinanceCardData>, waiting: boolean): boolean {
  return (
    waiting &&
    !data.cash?.cashKnown &&
    !(data.transactions?.length || data.donations?.length || (data.expenses?.ytd ?? 0) > 0)
  );
}

function buildOverviewRings(data: Partial<FinanceCardData>, now = new Date()) {
  const period = data.period ?? 'year';
  const pace = Math.max(0.02, periodPace(period, now));
  const bounds = periodBounds(period, now);
  const bank = data.cash?.cashKnown ? Math.max(0, Number(data.cash.bankBalance) || 0) : 0;
  const free = data.cash?.cashKnown
    ? Math.max(0, Number(data.cash.unrestricted ?? data.cash.bankBalance) || 0)
    : 0;
  const exp = (data.transactions ?? []).filter(
    (tx) =>
      (tx?.transaction_type ?? 'expense') === 'expense' &&
      (!data.period || inPeriod(dayOf(tx?.transaction_date), bounds)),
  );
  const sorted = exp.filter((tx) => !classifyAttributionNeeds(tx).needsAttention).length;
  const freePct = bank > 0 ? Math.min(100, Math.round((free / bank) * 100)) : 0;
  const sortedPct = exp.length > 0 ? Math.round((sorted / exp.length) * 100) : 0;
  const pacePct = Math.round(pace * 100);
  const rings = [
    { id: 'free-cash', label: 'Free cash', display: `${freePct}%`, pct: freePct },
    { id: 'sorted', label: 'Sorted', display: `${sortedPct}%`, pct: sortedPct },
    {
      id: 'pace',
      label: `${PERIOD_NOUN[period]} pace`,
      display: `${pacePct}%`,
      pct: pacePct,
    },
  ] as const;
  return {
    bank,
    free,
    freePct,
    sortedPct,
    pacePct,
    hasBank: bank > 0,
    hasExpenses: exp.length > 0,
    period,
    rings,
  };
}

function useOverviewChart(_view: StencilView): ChartModel {
  const data = useFinanceCardData();
  const { freePct, sortedPct, pacePct, hasBank, hasExpenses, period, rings } =
    buildOverviewRings(data);
  const status: ChartModel['status'] = hasExpenses
    ? { label: `${sortedPct}% sorted`, tone: sortedPct === 100 ? 'ok' : 'warn' }
    : undefined;
  return {
    headline: {
      display: `${freePct}%`,
      zero: !hasBank && !hasExpenses,
      unit: 'free cash',
    },
    status,
    line: PARTS,
    plot: { variant: 'donut', rings },
    plotLabel: `Free cash ${freePct}%, sorted charges ${sortedPct}%, ${PERIOD_NOUN[period]} pace ${pacePct}%.`,
    zeroLine: 'No cash or spending is on record yet.',
  };
}

function useOverviewExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useFinanceCardData();
  const [lens, setLens] = useState<OverviewLens>('both');
  const summary = ctx.visibility === 'summary';
  const tools = useFinanceTools(data);
  const { bank, free, freePct, sortedPct, pacePct, hasBank, hasExpenses, period } =
    buildOverviewRings(data);
  const revYtd = Math.max(
    0,
    Number(data.revenue?.donations?.ytd || 0) +
      Number(data.revenue?.grants?.received || 0) +
      Number(data.revenue?.events?.ytd || 0),
  );
  const expYtd = Math.max(0, Number(data.expenses?.ytd) || 0);
  const restricted = Math.max(0, bank - free);
  const hasData = hasBank || hasExpenses || revYtd > 0 || expYtd > 0;

  const cols: readonly (readonly number[])[] =
    lens === 'income'
      ? [[revYtd], [Math.max(0, Number(data.pendingRevenue) || 0)], [free]]
      : lens === 'spending'
        ? [[expYtd], [Math.max(0, Number(data.monthlyBurn) || 0)], [restricted]]
        : [
            [free, restricted],
            [revYtd, 0],
            [0, expYtd],
          ];
  const ax =
    lens === 'income'
      ? ['Revenue', 'Pending', 'Free cash']
      : lens === 'spending'
        ? ['Spent YTD', 'Mo. burn', 'Restricted']
        : ['Cash', 'Income', 'Spending'];
  const channels =
    lens === 'income'
      ? ['Recorded']
      : lens === 'spending'
        ? ['Outflows']
        : ['Unrestricted / In', 'Restricted / Out'];

  return {
    loading: data.readiness.state === 'loading',
    error: data.readiness.state === 'error' ? 'Overview figures could not be loaded.' : undefined,
    headline: headerUsd(free),
    headlineDelta: `${freePct}% free`,
    statusPill: hasExpenses ? `${sortedPct}% sorted` : `${pacePct}% of ${PERIOD_NOUN[period]}`,
    lens: {
      activeId: lens,
      chips: [
        { id: 'both', label: 'Snapshot' },
        { id: 'income', label: 'Income' },
        { id: 'spending', label: 'Spending' },
      ],
    },
    headerActions: [
      doorAction('card:runway', 'Runway'),
      doorAction('card:waiting', 'Waiting'),
      ...(tools.waitingForTools
        ? [doorAction('connect:tools', 'Connect tools')]
        : [doorAction('card:funds', 'Funds')]),
      ...(!summary ? [doorAction('brief:overview', 'Finance brief')] : []),
    ],
    graph: hasData
      ? {
          kind: 'bars',
          data: { cols, slots: cols.length, ax, channels },
          channels,
        }
      : null,
    callout: {
      eyebrow: `${PERIOD_NOUN[period]} overview`,
      value: headerUsd(revYtd - expYtd),
      note: `Free cash ${pillUsd(free)} of ${pillUsd(bank)}. ${sortedPct}% of period charges are coded.`,
    },
    metrics: [
      { label: 'Free cash', value: pillUsd(free), delta: `${freePct}%` },
      { label: 'Income YTD', value: pillUsd(revYtd) },
      { label: 'Spending YTD', value: pillUsd(expYtd) },
      { label: 'Coded', value: `${sortedPct}%` },
    ],
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'both' || chipId === 'income' || chipId === 'spending')
        ) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => openDoor(actionId, ctx, data),
    },
    zeroLine: 'No cash or spending is on record yet.',
  };
}

function useOverviewState(): CardState {
  const data = useFinanceCardData();
  const waiting = useWaitingForTools();
  if (data.readiness.state === 'loading') return { status: 'loading' };
  if (data.readiness.state === 'error') {
    return { status: 'error', retry: () => void data.readiness.retry() };
  }
  if (isBlankWaiting(data, waiting)) {
    return { status: 'not-connected', source: 'your bank and books' };
  }
  return { status: 'ready' };
}

export const overviewCard: FinanceCardModule = {
  card: defineCard({
    key: 'overview',
    title: 'Overview',
    page: 'finances',
    group: 'money-totals',
    size: 'fixed',
  }),
  icon: LayoutDashboard,
  popup: {
    size: 'wide',
    sentence: 'The Finances overview as it was, every part on one page.',
    source: 'The same records as the cards on this page.',
  },
  useCardState: useOverviewState,
  stencil: { kind: 'chart', useModel: useOverviewChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useOverviewExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};
