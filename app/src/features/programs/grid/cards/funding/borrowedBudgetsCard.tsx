/**
 * Program budgets (`finances.budgets`), borrowed from the Finances page (pages.md:
 * 1x1 to 2x2, default 1x2, group `money-totals`). Reads per-program budgets, spend,
 * and grant coverage from `ProgramsPageData` (`useProgramFinancials` over
 * `financial_transactions` and `v_grant_allocation_coverage`), and opens in place as
 * a stacked-bars `graph-explorer` with a door to Finances for budget edits.
 */
import { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import {
  cardSize as s,
  clampStencilText,
  compactSlotMoney,
  defineCard,
  emptyCardState,
  tabDoor,
  type CardModule,
  type CardState,
  type ChartModel,
  type ExpandedStencilContext,
  type GraphExplorerModel,
  type StencilView,
} from '@features/widgets';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { useProgramsPageData } from '../../data/programsPageContext';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { countOf, expandedReadState } from '../expandedModelState';

type BudgetsLens = 'all' | 'over' | 'on-track';

interface BudgetRow {
  readonly id: string;
  readonly name: string;
  readonly budget: number;
  readonly spend: number;
  readonly remaining: number;
  readonly over: boolean;
  readonly coverage: number | null;
}

function collectBudgetRows(data: ProgramsPageData): BudgetRow[] {
  const rows: BudgetRow[] = [];
  for (const program of data.programs) {
    const fin = data.financials[program.id];
    const budget = fin?.budget ?? (typeof program.budget === 'number' ? program.budget : null);
    if (typeof budget !== 'number' || budget <= 0) continue;
    const spend = typeof fin?.spend === 'number' && fin.spend > 0 ? fin.spend : 0;
    rows.push({
      id: program.id,
      name: program.name,
      budget,
      spend,
      remaining: Math.max(0, budget - spend),
      over: spend > budget,
      coverage: typeof fin?.coverage === 'number' ? fin.coverage : null,
    });
  }
  return rows.sort((a, b) => b.budget - a.budget);
}

function rowLabel(program: Pick<ProgramsPageProgram, 'name'>): string {
  return clampStencilText(program.name.trim() || 'Program', 'chip');
}

export function budgetsChartModel(data: ProgramsPageData, view: StencilView): ChartModel {
  const rows = collectBudgetRows(data);
  const totalBudget = rows.reduce((sum, r) => sum + r.budget, 0);
  const totalSpend = rows.reduce((sum, r) => sum + r.spend, 0);
  const overCount = rows.filter((r) => r.over).length;
  const maxRows = view.sizeClass === '1x1' ? 2 : view.sizeClass === 'wide' ? 3 : 4;
  const meterRows =
    view.visibility === 'summary'
      ? [
          {
            id: 'all-programs',
            label: 'All programs',
            display: compactSlotMoney(totalSpend, 'pill'),
            value: totalSpend,
            max: Math.max(totalBudget, totalSpend, 1),
          },
        ]
      : rows.slice(0, maxRows).map((r) => ({
          id: r.id,
          label: rowLabel(r),
          display: compactSlotMoney(r.spend > 0 ? r.spend : r.budget, 'pill'),
          value: r.spend > 0 ? r.spend : r.budget,
          max: Math.max(r.budget, r.spend, 1),
        }));

  return {
    headline: {
      display: totalBudget > 0 ? compactSlotMoney(totalBudget, 'header') : '$0',
      zero: totalBudget === 0,
      unit: 'planned',
    },
    status:
      overCount > 0
        ? { label: `${overCount} over plan`, tone: 'warn' }
        : rows.length > 0
          ? { label: countOf(rows.length, 'budget'), tone: 'ok' }
          : undefined,
    line:
      rows.length > 0
        ? `${compactSlotMoney(totalSpend, 'pill')} spent across ${countOf(rows.length, 'program')}.`
        : undefined,
    plot: { variant: 'meters', rows: meterRows },
    plotLabel: 'Program budgets against spending.',
    zeroLine: 'No program budgets set yet.',
  };
}

const MAX_BAR_PROGRAMS = 6; // capped to 6 stacked bars to fit wide expanded chart axis

export function budgetsExpandedModel(
  data: ProgramsPageData,
  ctx: ExpandedStencilContext,
  lens: BudgetsLens,
  setLens: (next: BudgetsLens) => void,
): GraphExplorerModel {
  const read = expandedReadState(data.reads.programs, data.reads.financials);
  const allRows = collectBudgetRows(data);
  const filtered =
    lens === 'over'
      ? allRows.filter((r) => r.over)
      : lens === 'on-track'
        ? allRows.filter((r) => !r.over)
        : allRows;

  const totalBudget = allRows.reduce((sum, r) => sum + r.budget, 0);
  const totalSpend = allRows.reduce((sum, r) => sum + r.spend, 0);
  const remaining = Math.max(0, totalBudget - totalSpend);
  const overCount = allRows.filter((r) => r.over).length;
  const covered = allRows.filter((r) => r.coverage !== null);
  const avgCoverage =
    covered.length > 0
      ? Math.round(covered.reduce((sum, r) => sum + (r.coverage ?? 0), 0) / covered.length)
      : null;

  const barRows = filtered.slice(0, MAX_BAR_PROGRAMS);
  const graph =
    barRows.length === 0
      ? null
      : ctx.visibility === 'summary'
        ? {
            kind: 'bars' as const,
            data: {
              cols: [[totalSpend, remaining]],
              slots: 1,
              ax: ['All programs'],
              channels: ['Spent', 'Remaining'],
            },
            channels: ['Spent', 'Remaining'],
          }
        : {
            kind: 'bars' as const,
            data: {
              cols: barRows.map((r) => [r.spend, r.remaining]),
              slots: barRows.length,
              ax: barRows.map((r) => clampStencilText(r.name, 'chip')),
              prior: barRows.map((r) => r.budget),
              channels: ['Spent', 'Remaining'],
            },
            channels: ['Spent', 'Remaining'],
          };

  const note =
    overCount > 0
      ? `${countOf(overCount, 'program')} over plan. Open Finances to adjust budget lines.`
      : allRows.length > 0
        ? `${compactSlotMoney(remaining, 'pill')} remaining across ${countOf(allRows.length, 'budgeted program')}.`
        : 'Set a budget on a program or in Finances to compare spending against plan.';

  return {
    ...read,
    headline: totalBudget > 0 ? compactSlotMoney(totalBudget, 'header') : '$0',
    headlineDelta:
      totalBudget > 0 ? `${Math.round((totalSpend / totalBudget) * 100)}% spent` : undefined,
    statusPill: overCount > 0 ? `${overCount} over plan` : `${allRows.length} budgeted`,
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All programs' },
        { id: 'over', label: 'Over plan' },
        { id: 'on-track', label: 'On track' },
      ],
    },
    headerActions: [{ id: 'open-finances', label: 'Open Finances', tone: 'outline' }],
    graph,
    callout: {
      eyebrow: clampStencilText('Spending vs plan', 'eyebrow'),
      value: compactSlotMoney(totalSpend, 'header'),
      note: clampStencilText(note, 'calloutNote'),
    },
    metrics: [
      { label: 'Planned', value: compactSlotMoney(totalBudget, 'pill') },
      { label: 'Spent', value: compactSlotMoney(totalSpend, 'pill') },
      { label: 'Grant coverage', value: avgCoverage === null ? 'Not linked' : `${avgCoverage}%` },
    ],
    zeroLine:
      lens === 'over'
        ? 'No programs are over budget.'
        : 'No program budgets set yet. Open Finances to build a budget.',
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'over' || chipId === 'on-track')
        ) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'open-finances') {
          ctx.collapse();
          dispatchDashboardTabNavigation('financials:budgets', 'Open Finances');
        }
      },
    },
  };
}

function useBudgetsState(): CardState {
  const data = useProgramsPageData();
  const hasError =
    data.reads.programs.state === 'failed' || data.reads.financials.state === 'failed';
  if (hasError) {
    return { status: 'error', retry: data.retry };
  }
  if (data.reads.programs.state === 'loading' || data.reads.financials.state === 'loading') {
    return { status: 'loading' };
  }
  if (collectBudgetRows(data).length === 0) {
    return emptyCardState({
      title: 'No program budgets yet',
      message: 'Set a budget on a program or in Finances to compare spending against plan.',
      action: tabDoor('financials:budgets', 'Open Finances'),
    });
  }
  return { status: 'ready' };
}

function useBudgetsChart(view: StencilView): ChartModel {
  const data = useProgramsPageData();
  return budgetsChartModel(data, view);
}

function useBudgetsExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useProgramsPageData();
  const [lens, setLens] = useState<BudgetsLens>('all');
  return budgetsExpandedModel(data, ctx, lens, setLens);
}

export const borrowedBudgetsCard: CardModule = {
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
  viewOnly: (viewer) => (viewer.tier >= 5 ? 'Staff on the Finances page' : null),
  useCardState: useBudgetsState,
  stencil: { kind: 'chart', useModel: useBudgetsChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useBudgetsExpanded },
};
