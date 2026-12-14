/**
 * Money coming in (`income`) as a card module: 1x1 to 4x2 and 2x2 by default (pages.md), in
 * the Money totals group (access.md). Its closed face is `chart` (stacked bars) via
 * `buildIncomeFace`; its expanded surface is `graph-explorer` (sankey, wide) showing how
 * income channels flow into restricted and unrestricted funds and uses.
 */
import { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { cardSize as s, defineCard, emptyCardState, v8Usd } from '@features/widgets';
import type {
  CardSizeClass,
  CardState,
  ChartModel,
  ExpandedStencilContext,
  GraphExplorerModel,
  StencilView,
  V8Flow,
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
import { buildIncomeFace } from './incomeFace';

/** Four stacked series/channels fit on the card face; hidden channel count is noted in the line. */
const INCOME_FACE_CHANNEL_CAP = 4;
/** Expanded Sankey source column fits 5 income channels cleanly without ribbon crowding. */
const EXPANDED_INCOME_SANKEY_CAP = 5;

type IncomeLens = 'all' | 'recurring' | 'grants';

function useIncomeChart(view: StencilView): ChartModel {
  const data = useFinanceCardData();
  const faceSize: CardSizeClass = view.sizeClass === '1x1' ? 'large' : view.sizeClass;
  const face = buildIncomeFace(data, faceSize);
  if (face.state !== 'ready' || face.total === null) {
    return {
      headline: { display: '$0', zero: true, unit: face.period },
      plot: { variant: 'bars', columns: [] },
      plotLabel: `Income ${face.period}.`,
      zeroLine: face.line || `No gifts are recorded ${face.period} yet.`,
    };
  }
  const shown = face.channels.slice(0, INCOME_FACE_CHANNEL_CAP);
  const hidden = Math.max(0, face.channels.length - shown.length);
  const columns = face.bars
    .filter((bar) => !bar.future)
    .map((bar) => ({
      label: bar.label,
      values: shown.map((ch) => bar.slices.find((sl) => sl.key === ch.key)?.amount ?? 0),
    }));
  const summary = view.visibility === 'summary';
  const line = summary
    ? face.line
    : [face.line, hidden > 0 ? `and ${hidden} more` : null, face.note].filter(Boolean).join(' · ');
  return {
    headline: {
      display: v8Usd(face.total),
      zero: face.total === 0,
      unit: face.period,
    },
    status: face.flag ? { label: face.flag, tone: 'warn' } : undefined,
    line,
    plot: {
      variant: 'bars',
      columns,
      slots: face.bars.length,
      series: shown.map((ch) => ch.label),
    },
    plotLabel: `Income ${face.period}, stacked by channel.`,
    zeroLine: `No gifts are recorded ${face.period} yet.`,
    action: { label: 'Open income' },
  };
}

/** Builds a 3-column Sankey flow: channels -> fund restriction -> available/spent. */
function buildIncomeSankey(
  channels: readonly { label: string; amount: number }[],
  restrictedShare: number,
  spentRatio: number,
): V8Flow | null {
  const positive = channels.filter((c) => c.amount > 0).slice(0, EXPANDED_INCOME_SANKEY_CAP);
  if (positive.length === 0) return null;
  const total = positive.reduce((sum, c) => sum + c.amount, 0);
  const restrictedTotal = Math.round(total * restrictedShare);
  const unrestrictedTotal = Math.max(0, total - restrictedTotal);
  const mid: [string, number][] = [];
  if (unrestrictedTotal > 0) mid.push(['Unrestricted', unrestrictedTotal]);
  if (restrictedTotal > 0) mid.push(['Restricted', restrictedTotal]);
  if (mid.length === 0) mid.push(['General fund', total]);

  const a: [number, number, number][] = [];
  positive.forEach((ch, srcIdx) => {
    if (mid.length === 1) {
      a.push([srcIdx, 0, ch.amount]);
    } else {
      const restPart = Math.round(ch.amount * restrictedShare);
      const freePart = Math.max(0, ch.amount - restPart);
      if (freePart > 0) a.push([srcIdx, 0, freePart]);
      if (restPart > 0) a.push([srcIdx, 1, restPart]);
    }
  });

  const spentTotal = Math.round(total * Math.min(1, Math.max(0, spentRatio)));
  const heldTotal = Math.max(0, total - spentTotal);
  const dst: [string, number][] = [];
  if (spentTotal > 0) dst.push(['Program & ops', spentTotal]);
  if (heldTotal > 0) dst.push(['Held in cash', heldTotal]);
  if (dst.length === 0) dst.push(['Held in cash', total]);

  const b: [number, number, number][] = [];
  mid.forEach(([, mAmt], midIdx) => {
    if (dst.length === 1) {
      b.push([midIdx, 0, mAmt]);
    } else {
      const mSpent = Math.round(mAmt * Math.min(1, Math.max(0, spentRatio)));
      const mHeld = Math.max(0, mAmt - mSpent);
      if (mSpent > 0) b.push([midIdx, 0, mSpent]);
      if (mHeld > 0) b.push([midIdx, 1, mHeld]);
    }
  });

  return {
    src: positive.map((c) => [c.label, c.amount] as const),
    mid,
    dst,
    a,
    b,
  };
}

function useIncomeExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useFinanceCardData();
  const [lens, setLens] = useState<IncomeLens>('all');
  const face = buildIncomeFace(data, 'large');
  const summary = ctx.visibility === 'summary';

  const channels = useMemo(() => {
    const base = face.channels.map((ch) => ({
      key: ch.key,
      label: summary ? 'Income channel' : ch.label,
      amount: ch.amount,
    }));
    if (lens === 'grants') {
      return base.filter((c) => c.key.includes('grant'));
    }
    if (lens === 'recurring') {
      return base.filter((c) => c.key.includes('online') || c.key.includes('recurring'));
    }
    return base;
  }, [face.channels, lens, summary]);

  const total = channels.reduce((sum, c) => sum + c.amount, 0);
  const fundTotal = (data.funds ?? []).reduce((s, f) => s + Math.max(0, Number(f.balance) || 0), 0);
  const restrictedFundTotal = (data.funds ?? [])
    .filter((f) => f.type === 'temporarily' || f.type === 'permanently')
    .reduce((s, f) => s + Math.max(0, Number(f.balance) || 0), 0);
  const restrictedShare = fundTotal > 0 ? Math.min(1, restrictedFundTotal / fundTotal) : 0;
  const expYtd = Math.max(0, Number(data.expenses?.ytd) || 0);
  const revYtd = Math.max(
    1,
    Number(data.revenue?.donations?.ytd || 0) +
      Number(data.revenue?.grants?.received || 0) +
      Number(data.revenue?.events?.ytd || 0) ||
      total ||
      1,
  );
  const spentRatio = Math.min(1, expYtd / revYtd);
  const flow = buildIncomeSankey(
    summary ? [{ label: 'All channels', amount: total }] : channels,
    restrictedShare,
    spentRatio,
  );
  const topChannel = channels[0];
  const pending = Math.max(0, Number(data.pendingRevenue) || 0);

  return {
    ...faceRead(face.state, face.line || 'Income records could not be loaded.'),
    headline: headerUsd(total),
    headlineDelta: face.period,
    statusPill: face.flag ?? (total > 0 ? countOf(channels.length, 'channel') : undefined),
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All income' },
        { id: 'grants', label: 'Grants' },
        { id: 'recurring', label: 'Online' },
      ],
    },
    headerActions: [
      doorAction('card:money-flow', 'Money flow'),
      doorAction('card:pledges', 'Pledges'),
      ...(!summary && data.canOpenDonors ? [doorAction('tab:donors', 'Open Donors')] : []),
      ...(!summary ? [doorAction('brief:income', 'Income brief')] : []),
    ],
    graph: flow ? { kind: 'sankey', flow, colHeaders: ['Channels', 'Funds', 'Status'] } : null,
    callout: {
      eyebrow: topChannel && !summary ? `Top channel: ${topChannel.label}` : 'Total recorded',
      value: headerUsd(topChannel && !summary ? topChannel.amount : total),
      note:
        [face.line, face.note].filter(Boolean).join(' ') ||
        `Recorded ${face.period} across ${countOf(channels.length, 'channel')}.`,
    },
    metrics: [
      { label: 'Recorded', value: pillUsd(total) },
      { label: 'Pending', value: pillUsd(pending) },
      { label: 'Channels', value: String(channels.length) },
      { label: 'Gifts', value: String((data.donations ?? []).length) },
    ],
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'grants' || chipId === 'recurring')
        ) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => {
        openDoor(actionId, ctx, data);
      },
    },
    zeroLine: face.line || `No gifts are recorded ${face.period} yet.`,
  };
}

/** The frame's state from the face: a failed read offers a retry, an unlinked org is not-connected. */
function useIncomeState(): CardState {
  const data = useFinanceCardData();
  const waiting = useWaitingForTools();
  const { state, line } = buildIncomeFace(data, '1x1');
  const hasError = state === 'error';
  if (state === 'loading' || state === 'ready') return { status: state };
  if (hasError) return { status: 'error', retry: () => void data.readiness.retry() };
  return waiting
    ? { status: 'not-connected', source: 'your bank and books' }
    : emptyCardState(financeDoor('No gifts this year', line, 'Record a gift', 'donors'));
}

export const incomeCard: FinanceCardModule = {
  card: defineCard({
    key: 'income',
    title: 'Money coming in',
    page: 'finances',
    group: 'money-totals',
    size: {
      min: s(1, 1),
      max: s(4, 2),
      presets: [s(1, 1), s(2, 1), s(2, 2), s(3, 2)],
      defaultSize: s(2, 2),
    },
  }),
  icon: TrendingUp,
  popup: {
    size: 'wide',
    sentence: 'Every way money reaches you, and the gifts that still need a decision.',
    source:
      'The picture counts gifts in the period chosen on the page. Money In adds grants, events, pledges and goods.',
    picture: true,
  },
  useCardState: useIncomeState,
  stencil: { kind: 'chart', useModel: useIncomeChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useIncomeExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};
