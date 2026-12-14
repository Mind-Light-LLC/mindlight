/**
 * Cash on hand (`runway`) as a card module: the Finances page's primary card, 1x1 to
 * 4x2 and 2x2 by default (pages.md), in the Money totals group (access.md). Its closed
 * face is `chart` (area) over `buildRunwayFace`, and its expanded surface is
 * `graph-explorer` (area + runway battery, wide) showing free cash, monthly burn,
 * restricted reserves, and cash accounts.
 */
import { useState } from 'react';
import { Landmark } from 'lucide-react';
import { cardSize as s, defineCard, emptyCardState, tabDoor, v8Usd } from '@features/widgets';
import type {
  CardEmptyCopy,
  CardState,
  CardViewer,
  ChartModel,
  ExpandedStencilContext,
  GraphExplorerModel,
  StencilView,
} from '@features/widgets';
import { useFinanceCardData } from '../../financeCardData';
import type { FinanceCardData, FinanceCardModule } from '../../financeCardData';
import { countOf, doorAction, faceRead, headerUsd, openDoor, pillUsd } from './financeExpanded';
import { buildRunwayFace } from './runwayFace';
import type { RunwayFace } from './runwayFace';

/** Volunteers and interns look only (access.md, "Act"): staff on this page tidy the record. */
export function financeViewOnly(viewer: CardViewer): string | null {
  return viewer.tier >= 5 ? 'Staff on the Finances page' : null;
}

export const usd = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;

export function useFinanceTools(data: Partial<Pick<FinanceCardData, 'connected'>>) {
  let stored: string[] = [];
  try {
    const raw: unknown = JSON.parse(window.localStorage?.getItem('ml_connected_tools_v1') ?? '[]');
    if (Array.isArray(raw)) stored = raw.filter((x): x is string => typeof x === 'string');
  } catch {
    /* ignore */
  }
  const bankConnected = Boolean(data.connected?.plaid) || stored.includes('plaid');
  const booksConnected = Boolean(data.connected?.quickbooks) || stored.includes('quickbooks');
  const waitingForTools =
    (data.connected != null || stored.length > 0) && !(bankConnected && booksConnected);
  return { bankConnected, booksConnected, waitingForTools };
}

export const useWaitingForTools = (): boolean =>
  useFinanceTools(useFinanceCardData()).waitingForTools;

export function financeDoor(
  title: string,
  message: string,
  label: string,
  tab: string,
): CardEmptyCopy {
  return { title, message, action: tabDoor(tab, label) };
}

function runwayStatus(face: RunwayFace): ChartModel['status'] {
  if (face.flag) return { label: face.flag, tone: 'danger' };
  if (face.band === 'healthy') return { label: 'Healthy', tone: 'ok' };
  if (face.band === 'watch') return { label: 'Watch', tone: 'warn' };
  return undefined;
}

function useRunwayChart(view: StencilView): ChartModel {
  const data = useFinanceCardData();
  const face = buildRunwayFace(data, view.sizeClass);
  if (face.state !== 'ready') {
    return {
      headline: { display: '$0', zero: true },
      plot: { variant: 'area', points: [] },
      plotLabel: 'Cash on hand.',
      zeroLine: face.line || 'No cash balance is recorded yet.',
    };
  }
  if (face.figure === null) {
    return {
      headline: { display: 'Review' },
      status: { label: face.flag ?? 'Review accounts', tone: 'warn' },
      line: view.visibility === 'summary' ? face.line : (face.note ?? face.line),
      plot: { variant: 'area', points: [] },
      plotLabel: 'Cash accounts need review before runway can be counted.',
      zeroLine: face.line,
      action: { label: 'Review accounts' },
    };
  }
  const isMonths = face.figure.unit === 'months';
  const asOfLine =
    view.sizeClass === 'large' && view.visibility !== 'summary' && face.asOf
      ? `Balances as of ${face.asOf}.`
      : null;
  const line =
    view.visibility === 'summary'
      ? face.line
      : [face.line, face.detail, face.note, asOfLine].filter(Boolean).join(' ');
  const plotLabel = isMonths
    ? 'Projected cash runway over 12 months.'
    : face.figure.label === 'in restricted funds'
      ? 'Projected spend-down of restricted funds over 12 months.'
      : 'Cash balances across accounts.';
  return {
    headline: {
      display: isMonths ? face.figure.value.toFixed(1) : v8Usd(face.figure.value),
      unit: isMonths ? 'months' : (face.figure.label ?? 'free to spend'),
    },
    status: runwayStatus(face),
    line,
    plot: { variant: 'area', points: face.series, axis: face.axis },
    plotLabel,
    zeroLine: 'No cash balance is recorded yet.',
    action: { label: 'See cash accounts' },
  };
}

function useRunwayExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useFinanceCardData();
  const tools = useFinanceTools(data);
  const [lensId, setLensId] = useState<'free' | 'total'>('free');
  const face = buildRunwayFace(data, 'large');
  const summary = ctx.visibility === 'summary';
  const bankBalance = data.cash?.cashKnown ? Math.max(0, Number(data.cash.bankBalance) || 0) : 0;
  const freeCash = data.cash?.cashKnown
    ? Math.max(0, Number(data.cash.unrestricted ?? bankBalance) || 0)
    : 0;
  const restricted = Math.max(0, bankBalance - freeCash);
  const burn =
    Number(data.cash?.provenanceCounts?.avgMonthlyBurn) > 0
      ? Number(data.cash.provenanceCounts.avgMonthlyBurn)
      : Math.max(0, Number(data.monthlyBurn) || 0);
  const months =
    face.figure?.unit === 'months'
      ? face.figure.value
      : burn > 0
        ? (lensId === 'total' ? bankBalance : freeCash) / burn
        : undefined;
  const totalSeries =
    lensId === 'total' && restricted > 0
      ? face.series.map((point) => point + restricted)
      : face.series;
  const topAccount = face.accounts[0];
  const note = summary
    ? face.line
    : topAccount
      ? `${face.line} Largest account: ${topAccount.name} (${pillUsd(topAccount.balance)}).`
      : [face.line, face.note].filter(Boolean).join(' ');
  const accountsCount = face.accounts.length;
  return {
    ...faceRead(face.state, face.line || 'Cash accounts could not be loaded.'),
    headline:
      face.figure?.unit === 'months'
        ? `${face.figure.value.toFixed(1)} mo`
        : headerUsd(lensId === 'total' ? bankBalance : freeCash),
    headlineDelta: burn > 0 ? `${pillUsd(burn)}/mo burn` : undefined,
    statusPill: runwayStatus(face)?.label,
    lens: {
      activeId: lensId,
      chips: [
        { id: 'free', label: 'Free cash' },
        { id: 'total', label: 'All cash' },
      ],
    },
    headerActions: [
      doorAction('card:funds', 'Open funds'),
      doorAction('card:recurring-expenses', 'Recurring burn'),
      ...(tools.waitingForTools
        ? [doorAction('connect:tools', 'Connect bank')]
        : !summary
          ? [doorAction('brief:runway', 'Runway brief')]
          : []),
    ],
    graph:
      totalSeries.length > 0
        ? {
            kind: 'area',
            points: totalSeries,
            axis: face.axis,
            runwayMonths:
              months !== undefined ? Math.max(0, Math.round(months * 10) / 10) : undefined,
            runwayLabel: lensId === 'total' ? 'Total cash runway' : 'Unrestricted runway',
          }
        : null,
    callout: {
      eyebrow: lensId === 'total' ? 'Total cash on hand' : 'Free to spend',
      value: headerUsd(lensId === 'total' ? bankBalance : freeCash),
      note: note || 'Record a cash account or connect a bank to project runway.',
    },
    metrics: [
      { label: 'Free cash', value: pillUsd(freeCash) },
      { label: 'Restricted', value: pillUsd(restricted) },
      { label: 'Monthly burn', value: burn > 0 ? pillUsd(burn) : 'Not set' },
      {
        label: 'Accounts',
        value: summary ? String(accountsCount) : countOf(accountsCount, 'account'),
        delta: face.asOf ?? undefined,
      },
    ],
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens' && (chipId === 'free' || chipId === 'total')) setLensId(chipId);
      },
      onAction: ({ actionId }) => {
        openDoor(actionId, ctx, data);
      },
    },
    zeroLine: face.line || 'No cash balance is recorded yet.',
  };
}

/** The frame's state from the face: a failed read offers a retry, an unlinked org is not-connected. */
function useRunwayState(): CardState {
  const data = useFinanceCardData();
  const waiting = useWaitingForTools();
  const face = buildRunwayFace(data, '1x1');
  const hasError = face.state === 'error';
  if (face.state === 'loading') return { status: 'loading' };
  if (hasError) return { status: 'error', retry: () => void data.readiness.retry() };
  if (face.state === 'empty') {
    return waiting
      ? { status: 'not-connected', source: 'your bank and books' }
      : emptyCardState(
          financeDoor(
            'No cash balance on record',
            face.line,
            'Record a cash balance',
            'financials:funds',
          ),
        );
  }
  return { status: 'ready' };
}

export const runwayCard: FinanceCardModule = {
  card: defineCard({
    key: 'runway',
    title: 'Cash on hand',
    page: 'finances',
    group: 'money-totals',
    size: {
      min: s(1, 1),
      max: s(4, 2),
      presets: [s(1, 1), s(2, 1), s(2, 2), s(4, 2)],
      defaultSize: s(2, 2),
    },
  }),
  icon: Landmark,
  popup: {
    size: 'wide',
    sentence: 'How long the money that is free to spend can keep you running.',
    source: 'From your cash accounts and fund register, the same figures the Overview divides.',
    picture: true,
  },
  useCardState: useRunwayState,
  stencil: { kind: 'chart', useModel: useRunwayChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useRunwayExpanded },
  viewOnly: financeViewOnly,
  reads: ['programBudgets', 'recurringExpenses'],
};
