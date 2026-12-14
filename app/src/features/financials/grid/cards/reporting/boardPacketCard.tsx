/**
 * Board packet (`board-packet`), fixed at 1x1 in Money totals (pages.md; access.md). Checks
 * the latest completed month's gaps as checklist items and opens a `media-gallery` expanded
 * stencil listing saved board packages and the latest month's preparation tile.
 */
import { useState } from 'react';
import { FileText } from 'lucide-react';
import { useAuthSession } from '@contexts/AuthContext';
import {
  clampStencilText,
  defineCard,
  emptyCardState,
  type CardDefinition,
  type CardEmptyCopy,
  type CardState,
  type ChecklistModel,
  type ExpandedActionEvent,
  type ExpandedStencilContext,
  type MediaGalleryModel,
  type StencilView,
} from '@features/widgets';
import type { BoardPackDonation, BoardPackTxn } from '../../../utils/boardMoneyPackModel';
import {
  boardPackageGaps,
  transactionsInMonth,
} from '../../../tabs/reporting/board-package/boardPackageGaps';
import { completedMonths } from '../../../tabs/reporting/board-package/period';
import { prepareBoardPackage } from '../../../tabs/reporting/board-package/prepareBoardPackage';
import { useFinanceCardData, type FaceState, type FinanceCardData } from '../../financeCardData';
import type { FinanceCardModule, FinanceRowsRead, ReportArtifactRow } from '../../financeCardData';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';

export function defineReportingCard(
  key: string,
  title: string,
  group: CardDefinition['group'] = 'money-totals',
): CardDefinition {
  return defineCard({ key, title, page: 'finances', group, size: 'fixed' });
}

export function faceCardState(
  f: { state: FaceState; line: string },
  retry: () => void,
  empty: CardEmptyCopy,
): CardState {
  if (f.state === 'loading') return { status: 'loading' };
  if (f.state === 'error') return { status: 'error', retry };
  return f.state === 'empty' ? emptyCardState(empty, f.line) : { status: 'ready' };
}

export type BoardPacketInput = Pick<
  FinanceCardData,
  'readiness' | 'readFailures' | 'cash' | 'transactions' | 'donations'
> & { reportArtifacts?: FinanceRowsRead<ReportArtifactRow> };

export interface BoardPacketFace {
  state: FaceState;
  monthLabel: string;
  savedCount: number | null;
  nextDue: string | null;
  line: string;
  note: string | null;
  flag: string | null;
}

const NO_DATE = 'No date recorded for the next board meeting.';
const NONE = { savedCount: null, nextDue: null, note: null, flag: null };
const IDLE: FinanceRowsRead<ReportArtifactRow> = { status: 'idle', rows: [], retry: () => {} };

export function buildBoardPacketFace(input: BoardPacketInput, asOf = new Date()): BoardPacketFace {
  const [month] = completedMonths(asOf, 1);
  const monthLabel = month?.label ?? 'Latest month';
  const art = input.reportArtifacts ?? IDLE;
  const ready = input.readiness?.state ?? 'loading';
  const fail = input.readFailures;

  const hasError =
    art.status === 'error' || ready === 'error' || Boolean(fail?.cash || fail?.transactions);
  if (hasError) {
    const line = 'Board packet readiness could not be loaded.';
    return { ...NONE, state: 'error', monthLabel, line };
  }
  if (art.status !== 'ready' || ready !== 'ready') {
    return { ...NONE, state: 'loading', monthLabel, line: 'Checking your board packet.' };
  }

  const transactions = input.transactions ?? [];
  const cashKnown = Boolean(input.cash?.cashKnown);
  const savedCount = art.rows.length;
  if (savedCount === 0 && !cashKnown && transactions.length === 0) {
    const line = `No saved reports, cash balances or transactions are recorded yet. ${NO_DATE}`;
    return { ...NONE, state: 'empty', monthLabel, line };
  }

  const c = input.cash;
  const bal = cashKnown && typeof c?.bankBalance === 'number' ? c.bankBalance : null;
  const cash = { balance: bal, asOf: c?.cashAsOf ?? null, currency: c?.currency ?? null };
  const gapsIn = {
    transactions,
    donations: input.donations ?? [],
    cash,
    cashIssue: c?.cashIssue ?? null,
  };
  const gaps = month ? boardPackageGaps(month, gapsIn) : [];

  const top = art.rows[0];
  const st = String(top?.lifecycle_state ?? 'draft');
  const topLine = top
    ? `Latest: ${String(top.title || 'Board pack')} (v${Number(top.version ?? 1)}, ${st}).`
    : null;
  const okLine = `${monthLabel} cash and transactions are on record to draft.`;
  const line = topLine ?? (gaps.length === 0 ? okLine : gaps[0]);
  const gapFlag = `${gaps.length} ${gaps.length === 1 ? 'gap' : 'gaps'} for ${monthLabel}`;
  const flag = gaps.length > 0 ? gapFlag : top && st === 'draft' ? 'Draft on file' : null;
  return { state: 'ready', monthLabel, savedCount, nextDue: null, line, note: NO_DATE, flag };
}

function buildPacketChecklistItems(
  input: BoardPacketInput,
  asOf = new Date(),
): ChecklistModel['items'] {
  const [month] = completedMonths(asOf, 1);
  const monthLabel = month?.label ?? 'Latest month';
  const art = input.reportArtifacts ?? IDLE;
  const c = input.cash;
  const cashKnown = Boolean(c?.cashKnown);
  const bal = cashKnown && typeof c?.bankBalance === 'number' ? c.bankBalance : null;
  const cashMissing = bal === null || !Number.isFinite(bal);
  const txnCount = month ? transactionsInMonth(input.transactions ?? [], month) : 0;
  const txnsMissing = txnCount === 0;
  const top = art.rows[0];
  const st = String(top?.lifecycle_state ?? 'draft');
  const draftState = top
    ? st === 'draft'
      ? ('due' as const)
      : ('done' as const)
    : cashMissing || txnsMissing
      ? ('blocked' as const)
      : ('todo' as const);
  return [
    {
      id: 'cash',
      title: `${monthLabel} cash balance`,
      detail: cashMissing
        ? (c?.cashIssue ?? 'No bank balance on record')
        : 'Cash balance on record',
      state: cashMissing ? 'blocked' : 'done',
      status: cashMissing ? { label: 'Gap', tone: 'danger' } : undefined,
    },
    {
      id: 'transactions',
      title: `${monthLabel} transactions`,
      detail: txnsMissing
        ? `No transactions are recorded for ${monthLabel}`
        : `${txnCount} ${txnCount === 1 ? 'transaction' : 'transactions'} on record`,
      state: txnsMissing ? 'blocked' : 'done',
      status: txnsMissing ? { label: 'Gap', tone: 'danger' } : undefined,
    },
    {
      id: 'draft',
      title: 'Board packet draft',
      detail: top
        ? `${String(top.title || 'Board pack')} (v${Number(top.version ?? 1)}, ${st})`
        : NO_DATE,
      state: draftState,
      status:
        draftState === 'due'
          ? { label: 'Draft on file', tone: 'warn' }
          : draftState === 'todo'
            ? { label: 'Ready', tone: 'ok' }
            : undefined,
    },
  ];
}

function useBoardPacketChecklist(view: StencilView): ChecklistModel {
  const data = useFinanceCardData();
  const face = buildBoardPacketFace(data);
  if (face.state !== 'ready') {
    return { done: 0, total: 0, items: [], zeroLine: face.line };
  }
  const items = buildPacketChecklistItems(data);
  const done = items.filter((item) => item.state === 'done').length;
  return {
    done,
    total: items.length,
    items: view.visibility === 'summary' ? [] : items,
    zeroLine: face.line,
  };
}

export function retryBoardPacket(d: FinanceCardData): void {
  if (d.reportArtifacts?.status === 'error') d.reportArtifacts.retry();
  if (d.readiness?.state === 'error' || d.readFailures?.cash || d.readFailures?.transactions) {
    void d.readiness?.retry();
  }
}

function useBoardPacketState(): CardState {
  const d = useFinanceCardData();
  const waiting = useWaitingForTools();
  const f = buildBoardPacketFace(d);
  if (f.state === 'empty' && waiting) {
    return { status: 'not-connected', source: 'your bank and books' };
  }
  const empty = financeDoor('No board packet yet', f.line, 'Open reporting', 'financials');
  return faceCardState(f, () => retryBoardPacket(d), empty);
}

function useBoardPacketExpanded(ctx: ExpandedStencilContext): MediaGalleryModel {
  const data = useFinanceCardData();
  const { user } = useAuthSession() as { user?: { id?: unknown } | null };
  const actorId = typeof user?.id === 'string' && user.id.trim() ? user.id : null;
  const [preparing, setPreparing] = useState(false);
  const [prepared, setPrepared] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const asOf = new Date();
  const face = buildBoardPacketFace(data, asOf);

  if (face.state === 'loading') {
    return { loading: true, items: [], zeroLine: face.line };
  }
  if (face.state === 'error' || face.state === 'empty') {
    return {
      error: face.state === 'error' ? face.line : undefined,
      items: [],
      zeroLine: face.line,
    };
  }

  const [month] = completedMonths(asOf, 1);
  const c = data.cash;
  const bal = c?.cashKnown && typeof c?.bankBalance === 'number' ? c.bankBalance : null;
  const cash = { balance: bal, asOf: c?.cashAsOf ?? null, currency: c?.currency ?? null };
  const gaps = month
    ? boardPackageGaps(month, {
        transactions: data.transactions ?? [],
        donations: data.donations ?? [],
        cash,
        cashIssue: c?.cashIssue ?? null,
      })
    : [];
  const isSummary = ctx.visibility === 'summary';
  const canPrepare = Boolean(
    !ctx.readOnlyActor && !isSummary && actorId && data.nonprofit?.id && month && gaps.length === 0,
  );

  const items: MediaGalleryModel['items'] = isSummary
    ? [
        {
          id: 'summary-packet',
          eyebrow: clampStencilText(face.monthLabel, 'eyebrow'),
          title: 'Board packet readiness',
          meta: `${face.savedCount ?? 0} saved packages on record`,
          metric: clampStencilText(face.flag ?? 'Ready', 'chip'),
          action: { id: 'open-statements', label: 'Statements', tone: 'outline' },
        },
      ]
    : [
        ...(data.reportArtifacts?.rows ?? []).map((art) => ({
          id: art.id,
          eyebrow: clampStencilText(String(art.lifecycle_state ?? 'draft'), 'eyebrow'),
          title: clampStencilText(String(art.title || 'Board financial package'), 'rowTitle'),
          meta: `Version ${Number(art.version ?? 1)} saved on record`,
          metric: `v${Number(art.version ?? 1)}`,
          action: { id: 'open-statements', label: 'Statements', tone: 'outline' as const },
        })),
        {
          id: 'prepare-latest',
          eyebrow: clampStencilText(face.monthLabel, 'eyebrow'),
          title: clampStencilText(`${face.monthLabel} board package`, 'rowTitle'),
          meta: clampStencilText(
            actionError ?? (gaps.length === 0 ? 'Cash and transactions ready' : gaps[0]),
            'calloutNote',
          ),
          metric:
            gaps.length === 0 ? 'Ready' : `${gaps.length} ${gaps.length === 1 ? 'gap' : 'gaps'}`,
          action: canPrepare
            ? {
                id: 'prepare-packet',
                label: preparing ? 'Preparing...' : prepared ? 'Packet saved' : 'Prepare packet',
                tone: prepared ? 'done' : 'primary',
                disabled: preparing,
                confirm: {
                  prompt: `Prepare and save the ${face.monthLabel} board package?`,
                  confirmLabel: 'Prepare packet',
                },
              }
            : { id: 'open-books', label: 'Check books', tone: 'outline' },
        },
      ];

  const onAction = async (ev: ExpandedActionEvent) => {
    setActionError(null);
    if (ev.actionId === 'open-statements') {
      ctx.open('statements');
      return;
    }
    if (ev.actionId === 'open-books') {
      ctx.open('books-cpa');
      return;
    }
    if (ev.actionId === 'prepare-packet' && month && actorId && data.nonprofit) {
      setPreparing(true);
      try {
        await prepareBoardPackage({
          nonprofit: data.nonprofit as unknown as Record<string, unknown>,
          actorId,
          month,
          transactions: (data.transactions ?? []) as readonly BoardPackTxn[],
          donations: (data.donations ?? []) as readonly BoardPackDonation[],
          cash,
        });
        setPrepared(true);
        data.reportArtifacts?.retry();
        ctx.onDataMutated?.(['board-packet']);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Could not prepare the board package.');
      } finally {
        setPreparing(false);
      }
    }
  };

  return {
    headline: `${face.savedCount ?? 0} saved`,
    statusPill: face.flag ?? face.monthLabel,
    items,
    handlers: { onAction },
    zeroLine: face.line,
  };
}

const SOURCE =
  'From saved report artifacts, cash balances and ledger rows. Board meeting dates are not recorded yet.';

export const boardPacketCard: FinanceCardModule = {
  card: defineReportingCard('board-packet', 'Board packet'),
  icon: FileText,
  popup: {
    size: 'wide',
    sentence: 'Monthly financial packages prepared from recorded cash, gifts and transactions.',
    source: SOURCE,
  },
  useCardState: useBoardPacketState,
  stencil: { kind: 'checklist', useModel: useBoardPacketChecklist },
  expanded: { kind: 'media-gallery', useModel: useBoardPacketExpanded },
  viewOnly: financeViewOnly,
  reads: ['reportArtifacts'],
};
