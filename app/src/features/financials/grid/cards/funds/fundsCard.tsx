/**
 * The fund register cards, in the Money totals group (access.md): `funds` (1x1 to 2x2, tall
 * by default) and the gallery's `spend-down` (fixed 1x1). Both open in place as
 * `graph-explorer` (gantt, wide) showing restricted funds, spend-by timelines, and
 * unrestricted reserves from the live fund register.
 */
import { useState } from 'react';
import { Hourglass, Lock } from 'lucide-react';
import { cardSize as s, defineCard, emptyCardState, v8Usd } from '@features/widgets';
import type {
  CardState,
  ChartModel,
  ExpandedStencilContext,
  FigureModel,
  GanttLaneDatum,
  GraphExplorerModel,
  StencilView,
} from '@features/widgets';
import { useFinanceCardData } from '../../financeCardData';
import type { FaceState, FinanceCardModule } from '../../financeCardData';
import {
  countOf,
  doorAction,
  faceRead,
  headerUsd,
  openDoor,
  pillUsd,
} from '../page/financeExpanded';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';
import {
  NO_STARTING_AMOUNT,
  buildFundsFace,
  buildSpendDownFace,
  restrictedFunds,
  type FundLine,
} from './fundsFace';

type FundsLens = 'all' | 'restricted' | 'due';
const TONES: readonly GanttLaneDatum['tone'][] = ['s1', 's2', 's3', 's4'];
/** Expanded Gantt timeline fits 6 fund lanes cleanly without vertical scroll clutter. */
const EXPANDED_FUND_LANE_CAP = 6;

/** The frame's state from a face: a failed read offers a retry, an unlinked org is not-connected. */
function frameState(
  face: { state: FaceState; line: string },
  waiting: boolean,
  retry: () => void,
  title: string,
  label: string,
  tab: string,
): CardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'error') return { status: 'error', retry };
  if (face.state === 'empty') {
    return waiting
      ? { status: 'not-connected', source: 'your bank and books' }
      : emptyCardState(financeDoor(title, face.line, label, tab));
  }
  return { status: 'ready' };
}

function useFundsChart(view: StencilView): ChartModel {
  const data = useFinanceCardData();
  const face = buildFundsFace(data, view.sizeClass);
  if (face.state !== 'ready' || face.setAside === null) {
    return {
      headline: { display: '$0', zero: true, unit: 'set aside' },
      plot: { variant: 'meters', rows: [] },
      plotLabel: 'Restricted funds.',
      zeroLine: face.line || 'Every recorded fund is free to spend.',
    };
  }
  const lines = restrictedFunds(data.funds, new Date());
  const topLeft = Math.max(1, ...lines.map((row) => row.left));
  const passed = lines.some((row) => row.left > 0 && (row.days ?? 0) < 0);
  const summary = view.visibility === 'summary';
  const count = lines.length;
  const rows = summary
    ? count > 0
      ? [
          {
            id: 'restricted',
            label: 'Restricted funds',
            display: v8Usd(face.setAside),
            value: face.setAside,
            max: Math.max(1, face.setAside),
          },
        ]
      : []
    : lines.map((row) => ({
        id: row.id,
        label: row.name,
        display: v8Usd(row.left),
        value: row.left,
        max: topLeft,
      }));
  const baseCountLine = count
    ? `in ${count} restricted ${count === 1 ? 'fund' : 'funds'}`
    : undefined;
  const line = summary
    ? baseCountLine
    : count === 0
      ? undefined
      : face.split
        ? `${face.line} · ${v8Usd(face.split.free)} free to spend · ${v8Usd(face.split.setAside)} set aside`
        : face.line;
  return {
    headline: {
      display: v8Usd(face.setAside),
      zero: face.setAside === 0,
      unit: 'set aside',
    },
    status: face.flag ? { label: face.flag, tone: passed ? 'danger' : 'warn' } : undefined,
    line,
    plot: { variant: 'meters', rows },
    plotLabel: summary ? 'Restricted funds total.' : 'Restricted funds.',
    zeroLine: 'Every recorded fund is free to spend.',
    action: { label: 'Open funds' },
  };
}

function useSpendDownFigure(_view: StencilView): FigureModel {
  const data = useFinanceCardData();
  const face = buildSpendDownFace(data);
  if (face.state !== 'ready' || face.left === null) {
    return {
      value: { display: '$0', zero: true, unit: 'left to spend' },
      line: face.line,
    };
  }
  const passed = restrictedFunds(data.funds, new Date()).some(
    (row) => row.left > 0 && (row.days ?? 0) < 0,
  );
  return {
    value: {
      display: v8Usd(face.left),
      zero: face.left === 0,
      unit: 'left to spend',
    },
    status: face.flag ? { label: face.flag, tone: passed ? 'danger' : 'warn' } : undefined,
    line: face.line,
  };
}

function toFundLanes(
  lines: readonly FundLine[],
  maxLeft: number,
  summary: boolean,
): GanttLaneDatum[] {
  if (summary) {
    const total = lines.reduce((sum, l) => sum + l.left, 0);
    if (total <= 0) return [];
    return [
      {
        id: 'restricted-summary',
        label: countOf(lines.length, 'restricted fund'),
        sublabel: 'Active spend-down',
        startPct: 4,
        widthPct: 72,
        tone: 's1',
        amountLabel: pillUsd(total),
        warn: lines.some((l) => l.days !== null && l.days <= 60),
      },
    ];
  }
  return lines.slice(0, EXPANDED_FUND_LANE_CAP).map((row, idx) => {
    const widthPct = Math.max(8, Math.min(92, Math.round((row.left / Math.max(1, maxLeft)) * 88)));
    const urgent = row.days !== null && row.days <= 60;
    const sublabel =
      row.days === null
        ? 'No end date'
        : row.days < 0
          ? `${Math.abs(row.days)}d past due`
          : `${row.days}d left`;
    return {
      id: row.id,
      label: row.name,
      sublabel,
      startPct: 4,
      widthPct,
      tone: TONES[idx % TONES.length] ?? 's1',
      amountLabel: pillUsd(row.left),
      warn: urgent,
    };
  });
}

function useFundsExplorerModel(
  ctx: ExpandedStencilContext,
  initialLens: FundsLens,
): GraphExplorerModel {
  const data = useFinanceCardData();
  const [lens, setLens] = useState<FundsLens>(initialLens);
  const face = buildFundsFace(data, 'large');
  const summary = ctx.visibility === 'summary';
  const restricted = restrictedFunds(data.funds, new Date());
  const freeTotal = face.split?.free ?? 0;
  const setAside = face.setAside ?? 0;

  const filtered = restricted.filter((row) => {
    if (lens === 'due') return row.days !== null && row.days <= 90;
    return true;
  });
  const topLeft = Math.max(1, ...restricted.map((r) => r.left), freeTotal);
  const lanes = toFundLanes(filtered, topLeft, summary);
  if (!summary && lens === 'all' && freeTotal > 0 && lanes.length < 6) {
    lanes.push({
      id: 'unrestricted-pool',
      label: 'Unrestricted operating',
      sublabel: 'Free to spend',
      startPct: 4,
      widthPct: Math.max(8, Math.min(92, Math.round((freeTotal / topLeft) * 88))),
      tone: 's4',
      amountLabel: pillUsd(freeTotal),
    });
  }
  const urgentCount = restricted.filter((r) => r.days !== null && r.days <= 60).length;

  return {
    ...faceRead(face.state, face.line || 'Funds could not be loaded.'),
    headline: headerUsd(setAside),
    headlineDelta: countOf(restricted.length, 'restricted fund'),
    statusPill: face.flag ?? (urgentCount > 0 ? `${urgentCount} closing soon` : 'On track'),
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All funds' },
        { id: 'restricted', label: 'Restricted' },
        { id: 'due', label: 'Due within 90d' },
      ],
    },
    headerActions: [
      doorAction('card:runway', 'Cash runway'),
      doorAction('card:budgets', 'Program budgets'),
      ...(!summary ? [doorAction(`brief:${ctx.card.key}`, 'Funds brief')] : []),
    ],
    graph:
      lanes.length > 0
        ? { kind: 'gantt', lanes, axis: ['Start', 'Active', 'Closeout'], todayPct: 35 }
        : null,
    callout: {
      eyebrow: 'Set aside in restricted funds',
      value: headerUsd(setAside),
      note:
        face.split && !summary
          ? `${pillUsd(face.split.free)} free to spend alongside ${pillUsd(face.split.setAside)} restricted. ${NO_STARTING_AMOUNT}`
          : `${face.line} ${NO_STARTING_AMOUNT}`,
    },
    metrics: [
      { label: 'Restricted', value: pillUsd(setAside) },
      { label: 'Free to spend', value: pillUsd(freeTotal) },
      { label: 'Funds', value: String(data.funds.length) },
      { label: 'Due <= 60d', value: String(urgentCount) },
    ],
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'restricted' || chipId === 'due')
        ) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => openDoor(actionId, ctx, data),
    },
    zeroLine: face.line || 'Every recorded fund is free to spend.',
  };
}

function useFundsExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  return useFundsExplorerModel(ctx, 'all');
}

function useSpendDownExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  return useFundsExplorerModel(ctx, 'restricted');
}

function useFundsState(): CardState {
  const data = useFinanceCardData();
  return frameState(
    buildFundsFace(data, '1x1'),
    useWaitingForTools(),
    () => void data.readiness.retry(),
    'No funds on record',
    'Record a fund',
    'financials',
  );
}

function useSpendDownState(): CardState {
  const data = useFinanceCardData();
  return frameState(
    buildSpendDownFace(data),
    useWaitingForTools(),
    () => void data.readiness.retry(),
    'Nothing left to spend down',
    'Open funds',
    'financials',
  );
}

const FROM_REGISTER = "From your fund register: each fund's type, balance and spend-by date.";

export const fundsCard: FinanceCardModule = {
  card: defineCard({
    key: 'funds',
    title: 'Funds and restrictions',
    page: 'finances',
    group: 'money-totals',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(1, 2), s(2, 2)],
      defaultSize: s(1, 2),
    },
  }),
  icon: Lock,
  popup: {
    size: 'wide',
    sentence: 'What you can spend freely, and what is promised to a purpose.',
    source: `${FROM_REGISTER} ${NO_STARTING_AMOUNT}`,
  },
  useCardState: useFundsState,
  stencil: { kind: 'chart', useModel: useFundsChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useFundsExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};

export const spendDownCard: FinanceCardModule = {
  card: defineCard({
    key: 'spend-down',
    title: 'Grant spend-down',
    page: 'finances',
    group: 'money-totals',
    size: 'fixed',
  }),
  icon: Hourglass,
  popup: {
    size: 'wide',
    sentence: 'How much is left in each restricted fund, and how long you have to spend it.',
    source: `${FROM_REGISTER} ${NO_STARTING_AMOUNT}`,
  },
  useCardState: useSpendDownState,
  stencil: { kind: 'figure', useModel: useSpendDownFigure },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useSpendDownExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};
