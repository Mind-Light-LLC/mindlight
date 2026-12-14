/**
 * Money flow (`money-flow`) as a card module: 2x2 to 4x2 and 3x2 by default (pages.md), in the
 * Money totals group (access.md). Where money came from, what it may do and where it went,
 * drawn with `V8Sankey` over the Overview's own model on both the closed chart stencil and
 * the expanded `graph-explorer` (sankey, wide) surface.
 */
import { useMemo, useState } from 'react';
import { Shuffle } from 'lucide-react';
import { cardSize as s, defineCard, emptyCardState } from '@features/widgets';
import type {
  CardState,
  ChartModel,
  ExpandedStencilContext,
  GraphExplorerModel,
  StencilView,
} from '@features/widgets';
import { useMoneyFlow } from '../../../components/overview/useMoneyFlow';
import { fmtCompact } from '../../../utils/incomeFormatters';
import type { MoneyFlowModel } from '../../../utils/moneyFlowModel';
import { useFinanceCardData } from '../../financeCardData';
import type { FinanceCardModule } from '../../financeCardData';
import { doorAction, faceRead, headerUsd, openDoor, pillUsd } from '../page/financeExpanded';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';
import {
  buildMoneyFlowFace,
  flowRecords,
  resolveFallbackMoneyFlow,
  type FlowScope,
  type MoneyFlowFace,
  type MoneyFlowFallbackInput,
} from './moneyFlowFace';

type FlowLens = 'all' | 'in' | 'out';

/** The page's data and the flow drawn from it, with fallback to committed funds and reported splits. */
function useFlow(): {
  data: ReturnType<typeof useFinanceCardData>;
  model: MoneyFlowModel;
  face: MoneyFlowFace;
  scope: FlowScope;
} {
  const data = useFinanceCardData();
  const { period, donations: allGifts, transactions: allCharges } = data;
  const records = useMemo(
    () => flowRecords({ period, donations: allGifts, transactions: allCharges }),
    [period, allGifts, allCharges],
  );
  const liveModel = useMoneyFlow({
    donations: records.donations,
    transactions: records.transactions,
    funds: data.funds,
    balancesKnown: data.cash.cashKnown,
    readFailed: data.readFailures.cash || data.readFailures.transactions,
  });
  const fallback: MoneyFlowFallbackInput = {
    period,
    funds: data.funds,
    fundTotals: data.fundTotals,
    grants: data.grants,
    compositionRollup: data.compositionRollup,
    revenue: data.revenue,
    expenses: data.expenses,
    reportedSnapshots: data.reportedSnapshots,
  };
  const { model } = resolveFallbackMoneyFlow(liveModel, fallback);
  const face = buildMoneyFlowFace(data.readiness, liveModel, records.scope, fallback);
  return { data, model, face, scope: records.scope };
}

function useMoneyFlowChart(_view: StencilView): ChartModel {
  const { face, scope } = useFlow();
  const leadUsd = face.inUsd > 0 ? face.inUsd : face.outUsd;
  if (face.state !== 'ready') {
    return {
      headline: { display: '$0', zero: true, unit: scope.words ?? 'on record' },
      plot: { variant: 'sankey', flow: face.flow },
      plotLabel: 'Money flow.',
      zeroLine: 'Record a gift or code an expense and the flow is drawn here.',
    };
  }
  return {
    headline: {
      display: fmtCompact(leadUsd),
      zero: leadUsd === 0,
      unit: scope.words ?? 'on record',
    },
    line: face.line,
    plot: { variant: 'sankey', flow: face.flow },
    plotLabel: face.summary || 'Where money came from, what it may do, and where it went.',
    zeroLine: 'Record a gift or code an expense and the flow is drawn here.',
    action: { label: 'Open money flow' },
  };
}

function useMoneyFlowExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const { data, face, scope } = useFlow();
  const [lens, setLens] = useState<FlowLens>('all');
  const summary = ctx.visibility === 'summary';
  const net = face.inUsd - face.outUsd;
  const hasFlow = face.flow.src.length > 0 && face.flow.dst.length > 0;
  const calloutEyebrow = lens === 'in' ? 'Money in' : lens === 'out' ? 'Money out' : 'Net flow';
  const calloutValue =
    lens === 'in'
      ? headerUsd(face.inUsd)
      : lens === 'out'
        ? headerUsd(face.outUsd)
        : headerUsd(net);
  const flow = summary
    ? {
        src: [['Money in', Math.max(1, face.inUsd)]] as const,
        mid: [['Funds', Math.max(1, face.inUsd, face.outUsd)]] as const,
        dst: [['Money out', Math.max(1, face.outUsd)]] as const,
        a: [[0, 0, Math.max(1, face.inUsd)]] as const,
        b: [[0, 0, Math.max(1, face.outUsd)]] as const,
      }
    : face.flow;

  return {
    ...faceRead(face.state, face.line || 'Money flow could not be loaded.'),
    headline: headerUsd(face.inUsd > 0 ? face.inUsd : face.outUsd),
    headlineDelta: scope.words ?? 'on record',
    statusPill: net >= 0 ? 'Net positive' : 'Net draw',
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'Full flow' },
        { id: 'in', label: 'Sources' },
        { id: 'out', label: 'Uses' },
      ],
    },
    headerActions: [
      doorAction('card:income', 'Money in'),
      doorAction('card:funds', 'Funds'),
      doorAction('card:spending', 'Spending'),
      ...(!summary ? [doorAction('brief:money-flow', 'Flow brief')] : []),
    ],
    graph: hasFlow ? { kind: 'sankey', flow, colHeaders: ['Sources', 'Funds', 'Uses'] } : null,
    callout: {
      eyebrow: calloutEyebrow,
      value: calloutValue,
      note:
        face.summary || face.line || 'Where money came from, what it may do, and where it went.',
    },
    metrics: [
      { label: 'Money in', value: pillUsd(face.inUsd) },
      { label: 'Money out', value: pillUsd(face.outUsd) },
      { label: 'Net', value: pillUsd(net) },
      { label: 'Sources', value: String(face.flow.src.length) },
    ],
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens' && (chipId === 'all' || chipId === 'in' || chipId === 'out')) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => openDoor(actionId, ctx, data),
    },
    zeroLine: 'Record a gift or code an expense and the flow is drawn here.',
  };
}

/** A failed read retries the page's reads, cash included, since the flow reads both. */
function useFlowState(): CardState {
  const { data, face } = useFlow();
  const waiting = useWaitingForTools();
  if (face.state === 'loading' || face.state === 'ready') return { status: face.state };
  if (face.state === 'empty') {
    return waiting
      ? { status: 'not-connected', source: 'your bank and books' }
      : emptyCardState(financeDoor('No money moving', face.line, 'Record a gift', 'donors'));
  }
  const retry = () => void Promise.all([data.readiness.retry(), data.refetchAccounts()]);
  return { status: 'error', retry };
}

export const moneyFlowCard: FinanceCardModule = {
  card: defineCard({
    key: 'money-flow',
    title: 'Money flow',
    page: 'finances',
    group: 'money-totals',
    size: {
      min: s(2, 2),
      max: s(4, 2),
      presets: [s(2, 2), s(3, 2), s(4, 2)],
      defaultSize: s(3, 2),
    },
  }),
  icon: Shuffle,
  popup: {
    size: 'wide',
    sentence: 'Where money came from, what it may do and where it went.',
    source:
      'From gifts, restricted funds, coded spending, and reported statements in the chosen period.',
  },
  useCardState: useFlowState,
  stencil: { kind: 'chart', useModel: useMoneyFlowChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useMoneyFlowExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};
