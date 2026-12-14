/**
 * Program budgets (`budgets`): 1x1 to 2x2, tall by default (pages.md), Money totals group
 * (access.md); Programs places this module as `finances.budgets` with Finances' figures.
 * Its closed face draws meter bars via `buildBudgetsFace`; its expanded surface is
 * `graph-explorer` (stacked-bars, wide) comparing spent vs remaining plan per program.
 */
import { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { cardSize as s, defineCard, emptyCardState, v8Usd } from '@features/widgets';
import type {
  CardSizeClass,
  CardState,
  ChartModel,
  ExpandedStencilContext,
  GraphExplorerModel,
  StencilView,
} from '@features/widgets';
import { useFinanceCardData } from '../../financeCardData';
import type { FinanceCardModule } from '../../financeCardData';
import {
  countOf,
  doorAction,
  faceRead,
  headerUsd,
  openDoor,
  pillUsd,
} from '../page/financeExpanded';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';
import { buildBudgetsFace } from './budgetsFace';
import { useActiveBudget } from './budgetsRead';

type BudgetsLens = 'all' | 'over' | 'under';

/** Expanded stacked-bar chart fits 6 program columns cleanly without overlapping labels. */
const EXPANDED_BUDGET_BAR_CAP = 6;

function useBudgetsFace(size: CardSizeClass) {
  const data = useFinanceCardData();
  const budget = useActiveBudget(data.nonprofitId);
  return { data, budget, face: buildBudgetsFace({ ...data, budget }, size) };
}

function useBudgetsChart(view: StencilView): ChartModel {
  const fetchSize: CardSizeClass = view.sizeClass === '1x1' ? 'large' : view.sizeClass;
  const { face } = useBudgetsFace(fetchSize);
  if (face.state !== 'ready' || face.totalPlanned === null) {
    return {
      headline: { display: '$0', zero: true, unit: face.unit },
      plot: { variant: 'meters', rows: [] },
      plotLabel: 'Program budgets.',
      zeroLine: face.line || 'No program has a planned amount yet.',
    };
  }
  const hasSpend = (face.totalSpent ?? 0) > 0;
  const topPlanned = Math.max(1, ...face.rows.map((row) => row.planned));
  const summary = view.visibility === 'summary';
  const overCount = Math.max(0, (face.withPlan ?? 0) - (face.onBudget ?? 0));
  const count = face.withPlan ?? face.rows.length;
  const noun = count === 1 ? 'program' : 'programs';
  const totalSpent = face.totalSpent ?? 0;
  const rows = summary
    ? count > 0
      ? [
          {
            id: 'programs',
            label: `${count} ${noun}`,
            display: hasSpend
              ? `${v8Usd(totalSpent)} / ${v8Usd(face.totalPlanned)}`
              : v8Usd(face.totalPlanned),
            value: hasSpend ? totalSpent : face.totalPlanned,
            max: Math.max(1, face.totalPlanned),
          },
        ]
      : []
    : face.rows.map((row) => ({
        id: row.key,
        label: row.name,
        display: hasSpend ? `${v8Usd(row.spent)} / ${v8Usd(row.planned)}` : v8Usd(row.planned),
        value: hasSpend ? row.spent : row.planned,
        max: hasSpend ? Math.max(1, row.planned) : topPlanned,
      }));
  const status: ChartModel['status'] = summary
    ? overCount > 0
      ? {
          label: overCount === 1 ? '1 program is over' : `${overCount} programs are over`,
          tone: 'danger',
        }
      : undefined
    : face.flag
      ? { label: face.flag, tone: 'danger' }
      : undefined;
  return {
    headline: {
      display: v8Usd(face.totalPlanned),
      zero: face.totalPlanned === 0,
      unit: face.unit,
    },
    status,
    line: face.line,
    plot: { variant: 'meters', rows },
    plotLabel: summary ? 'Program budgets against plan.' : 'Programs against their plan.',
    zeroLine: 'No program has a planned amount yet.',
    action: { label: 'Open budgets' },
  };
}

function useBudgetsExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const { data, face } = useBudgetsFace('large');
  const [lens, setLens] = useState<BudgetsLens>('all');
  const summary = ctx.visibility === 'summary';
  const totalPlanned = face.totalPlanned ?? 0;
  const totalSpent = face.totalSpent ?? 0;
  const remaining = Math.max(0, totalPlanned - totalSpent);
  const overCount = Math.max(0, (face.withPlan ?? 0) - (face.onBudget ?? 0));

  const filtered = face.rows.filter((row) => {
    if (lens === 'over') return row.spent > row.planned;
    if (lens === 'under') return row.spent <= row.planned;
    return true;
  });

  const shown = filtered.slice(0, EXPANDED_BUDGET_BAR_CAP);
  const cols = summary
    ? totalPlanned > 0
      ? [[totalSpent, remaining]]
      : []
    : shown.map((row) => [row.spent, Math.max(0, row.planned - row.spent)]);
  const ax = summary
    ? [countOf(face.withPlan ?? face.rows.length, 'program')]
    : shown.map((row) => (row.name.length > 14 ? `${row.name.slice(0, 13)}…` : row.name));
  const channels = ['Spent', 'Remaining'];

  return {
    ...faceRead(face.state, face.line || 'Program budgets could not be loaded.'),
    headline: headerUsd(totalPlanned),
    headlineDelta: face.unit,
    statusPill: overCount > 0 ? `${overCount} over plan` : face.withPlan ? 'On budget' : undefined,
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All programs' },
        { id: 'over', label: 'Over plan' },
        { id: 'under', label: 'On plan' },
      ],
    },
    headerActions: [
      doorAction('card:funds', 'Funds'),
      doorAction('card:spending', 'Spending'),
      ...(!summary ? [doorAction('brief:budgets', 'Budget brief')] : []),
    ],
    graph:
      cols.length > 0
        ? {
            kind: 'bars',
            data: { cols, slots: cols.length, ax, channels },
            channels,
          }
        : null,
    callout: {
      eyebrow: totalSpent > totalPlanned ? 'Over annual plan' : 'Remaining in plan',
      value: headerUsd(totalSpent > totalPlanned ? totalSpent - totalPlanned : remaining),
      note:
        face.line ||
        `${pillUsd(totalSpent)} spent against ${pillUsd(totalPlanned)} planned across ${countOf(face.withPlan ?? face.rows.length, 'program')}.`,
    },
    metrics: [
      { label: 'Planned', value: pillUsd(totalPlanned) },
      { label: 'Spent', value: pillUsd(totalSpent) },
      { label: 'Remaining', value: pillUsd(remaining) },
      { label: 'Over plan', value: String(overCount) },
    ],
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens' && (chipId === 'all' || chipId === 'over' || chipId === 'under')) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => openDoor(actionId, ctx, data),
    },
    zeroLine: face.line || 'No program has a planned amount yet.',
  };
}

/** The frame's state: a failed read is retried where it failed, an unlinked org is not-connected. */
function useBudgetsState(): CardState {
  const { data, budget, face } = useBudgetsFace('1x1');
  const waiting = useWaitingForTools();
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'empty') {
    return waiting
      ? { status: 'not-connected', source: 'your bank and books' }
      : emptyCardState(
          financeDoor('No budget on record', face.line, 'Plan a budget', 'financials'),
        );
  }
  if (face.state !== 'error') return { status: 'ready' };
  const retry = () => {
    if (budget.status === 'error') budget.retry();
    if (data.readFailures.transactions || data.readiness.state === 'error') {
      void data.readiness.retry();
    }
  };
  return { status: 'error', retry };
}

export const budgetsCard: FinanceCardModule = {
  card: defineCard({
    key: 'budgets',
    title: 'Program budgets',
    page: 'finances',
    group: 'money-totals',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(1, 2), s(2, 2)],
      defaultSize: s(1, 2),
    },
  }),
  icon: ClipboardList,
  popup: {
    size: 'wide',
    sentence: 'Each program against the plan made for it.',
    source:
      "Plans from the active budget. The card counts spending coded to each program inside the budget's period, as the Budget vs Actual report does.",
  },
  useCardState: useBudgetsState,
  stencil: { kind: 'chart', useModel: useBudgetsChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useBudgetsExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};
