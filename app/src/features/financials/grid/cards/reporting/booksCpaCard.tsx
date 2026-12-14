/**
 * Books & CPA ready (`books-cpa`), unifying Trial Balance (Dr = Cr), Bank-to-Books
 * deduplication, Restricted Cash backing, and Form 990 Part IX readiness on the
 * `dossier-split` expanded stencil.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookCheck } from 'lucide-react';
import { financialsApi, fiscalPeriodsApi } from '@api';
import {
  clampStencilText,
  compactSlotMoney,
  type CardState,
  type ChecklistModel,
  type DossierSplitModel,
  type ExpandedAction,
  type ExpandedActionEvent,
  type ExpandedStencilContext,
  type StencilView,
} from '@features/widgets';
import { buildCpaBinderCsv, type TrialBalanceLineInput } from '../../../utils/booksBalanceEngine';
import { useFinanceCardData, type FinanceCardModule } from '../../financeCardData';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';
import { defineReportingCard, faceCardState } from './boardPacketCard';
import { buildBooksCpaFace, type TrialBalanceReadState } from './booksCpaFace';

interface PeriodRow {
  id?: string;
  label?: string | null;
  status?: string | null;
  period_start?: string | null;
  period_end?: string | null;
}

interface TrialBalanceRead extends TrialBalanceReadState {
  periodId: string | null;
  periodStatus: string | null;
}

async function fetchLatestTrialBalance(nonprofitId: string): Promise<{
  lines: TrialBalanceLineInput[];
  periodLabel: string | null;
  periodId: string | null;
  periodStatus: string | null;
}> {
  const periodsRes = await financialsApi.listFiscalPeriods(nonprofitId);
  if (periodsRes.error) throw periodsRes.error;
  const periods = (periodsRes.data ?? []) as PeriodRow[];
  for (const period of periods) {
    if (!period?.id) continue;
    const linesRes = await financialsApi.listTrialBalanceLines(period.id);
    if (linesRes.error) throw linesRes.error;
    const lines = (linesRes.data ?? []) as TrialBalanceLineInput[];
    if (lines.length > 0) {
      const periodLabel =
        period.label ||
        (period.period_start && period.period_end
          ? `${period.period_start} to ${period.period_end}`
          : null);
      return {
        lines,
        periodLabel,
        periodId: period.id,
        periodStatus: period.status ?? null,
      };
    }
  }
  return { lines: [], periodLabel: null, periodId: null, periodStatus: null };
}

function useTrialBalanceRead(nonprofitId?: string | null): TrialBalanceRead {
  const orgId = typeof nonprofitId === 'string' && nonprofitId.trim() ? nonprofitId : null;
  const query = useQuery({
    queryKey: ['financials', 'card-grid', 'books-cpa-tb', orgId],
    queryFn: () => fetchLatestTrialBalance(orgId as string),
    enabled: orgId !== null,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const status: TrialBalanceReadState['status'] =
    orgId === null ? 'idle' : query.isError ? 'error' : query.isPending ? 'loading' : 'ready';

  return {
    status,
    lines: query.data?.lines ?? [],
    periodLabel: query.data?.periodLabel ?? null,
    periodId: query.data?.periodId ?? null,
    periodStatus: query.data?.periodStatus ?? null,
    retry: () => void query.refetch(),
  };
}

function downloadCsvFile(csv: string, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function useBooksCpaChecklist(view: StencilView): ChecklistModel {
  const data = useFinanceCardData();
  const trialBalance = useTrialBalanceRead(data.nonprofit?.id);
  const face = buildBooksCpaFace({ ...data, trialBalance });
  if (face.state !== 'ready') {
    return { done: 0, total: 0, items: [], zeroLine: face.line };
  }
  const done = face.items.filter((item) => item.state === 'done').length;
  return {
    done,
    total: face.items.length,
    items: view.visibility === 'summary' ? [] : face.items,
    zeroLine: face.line,
  };
}

function useBooksCpaState(): CardState {
  const data = useFinanceCardData();
  const waiting = useWaitingForTools();
  const trialBalance = useTrialBalanceRead(data.nonprofit?.id);
  const face = buildBooksCpaFace({ ...data, trialBalance });
  if (face.state === 'empty' && waiting) {
    return { status: 'not-connected', source: 'your bank and books' };
  }
  const empty = financeDoor(
    'No balanced books synced yet',
    face.line,
    'Connect bank or books',
    'financials',
  );
  return faceCardState(
    face,
    () => {
      trialBalance.retry();
      void data.readiness?.retry();
    },
    empty,
  );
}

function useBooksCpaExpanded(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useFinanceCardData();
  const trialBalance = useTrialBalanceRead(data.nonprofit?.id ?? data.nonprofitId);
  const face = buildBooksCpaFace({ ...data, trialBalance });
  const [selectedId, setSelectedId] = useState<string | null>(ctx.initialFilter?.item ?? null);
  const [exported, setExported] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closed, setClosed] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (face.state === 'loading') {
    return {
      loading: true,
      listTitle: 'Balance checks',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: face.line,
    };
  }
  if (face.state === 'error' || !face.summary) {
    return {
      error: face.state === 'error' ? face.line : undefined,
      listTitle: 'Balance checks',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: face.line,
    };
  }

  const summary = face.summary;
  const fn = summary.functional;
  const fnTotal = fn.taggedExpenses > 0 ? fn.taggedExpenses : 0;
  const pct = (val: number) => (fnTotal > 0 ? Math.round((val / fnTotal) * 100) : 0);
  const orgName = String(data.nonprofit?.name ?? 'Organization');
  const orgId =
    data.nonprofitId ?? (typeof data.nonprofit?.id === 'string' ? data.nonprofit.id : null);
  const isSummary = ctx.visibility === 'summary';
  const canAct = !ctx.readOnlyActor && !isSummary;
  const periodCanClose =
    Boolean(orgId && trialBalance.periodId) &&
    trialBalance.periodStatus !== 'closed' &&
    trialBalance.periodStatus !== 'locked' &&
    !closed;

  const items: DossierSplitModel['items'] = isSummary
    ? [
        {
          id: 'summary-balance',
          title: 'Balance checks',
          sub: `${summary.passingCount} of ${summary.totalChecks} checks passing`,
          badge: summary.cpaReady ? 'CPA ready' : 'Review',
        },
        {
          id: 'part-ix',
          title: 'Form 990 Part IX',
          sub: `${fn.coveragePct}% functionally tagged`,
          badge: compactSlotMoney(fn.taggedExpenses, 'pill'),
        },
      ]
    : [
        ...summary.invariants.map((inv) => ({
          id: inv.id,
          title: clampStencilText(inv.label, 'rowTitle'),
          sub: clampStencilText(inv.detail, 'calloutNote'),
          badge: clampStencilText(inv.metric, 'chip'),
        })),
        {
          id: 'part-ix',
          title: 'Form 990 Part IX',
          sub: `${fn.coveragePct}% tagged across ${summary.overlap.deduplicatedCount} rows`,
          badge: fn.meetsThreshold ? 'Ready' : 'Review',
        },
      ];

  const activeId =
    selectedId && items.some((item) => item.id === selectedId)
      ? selectedId
      : (items[0]?.id ?? null);

  const actions: ExpandedAction[] = [];
  if (canAct) {
    actions.push({
      id: 'export-binder',
      label: exported ? 'CPA binder saved' : 'Export CPA binder',
      tone: exported ? 'done' : 'outline',
    });
    if (periodCanClose) {
      actions.push({
        id: 'close-period',
        label: closing ? 'Closing period...' : 'Close period',
        tone: 'primary',
        disabled: closing,
        confirm: {
          prompt: `Close ${trialBalance.periodLabel ?? 'the current fiscal period'} for ${orgName}?`,
          confirmLabel: 'Close period',
        },
      });
    }
  }

  const inv = summary.invariants.find((item) => item.id === activeId);
  const periodEyebrow = trialBalance.periodLabel
    ? clampStencilText(`Ledger · ${trialBalance.periodLabel}`, 'eyebrow')
    : 'Balanced ledger';

  const detail: DossierSplitModel['detail'] =
    activeId === 'part-ix'
      ? {
          eyebrow: 'Form 990 Part IX',
          title: 'Functional expense breakdown',
          subtitle: fn.meetsThreshold
            ? `Derived from ${fn.coveragePct}% functionally tagged expenses across ${summary.overlap.deduplicatedCount} rows.`
            : `${fn.coveragePct}% tagged (${fn.uncodedCount} uncoded, ${fn.missingReceiptsCount} missing receipts >= $75).`,
          pairs: [
            {
              label: 'Program',
              value: `${compactSlotMoney(fn.program, 'header')} (${pct(fn.program)}%)`,
            },
            {
              label: 'Management & Gen',
              value: `${compactSlotMoney(fn.management, 'header')} (${pct(fn.management)}%)`,
            },
            {
              label: 'Fundraising',
              value: `${compactSlotMoney(fn.fundraising, 'header')} (${pct(fn.fundraising)}%)`,
            },
            { label: 'Coverage', value: `${fn.coveragePct}%` },
          ],
          actions,
        }
      : inv
        ? {
            eyebrow: periodEyebrow,
            title: clampStencilText(inv.label, 'rowTitle'),
            subtitle: actionError ?? inv.detail,
            pairs: [
              { label: 'Status', value: inv.status.toUpperCase() },
              { label: 'Variance / Metric', value: inv.metric },
              {
                label: 'Active feeds',
                value: summary.connectedSources.join(', ') || 'None connected',
              },
              {
                label: 'Deduplicated rows',
                value: `${summary.overlap.deduplicatedCount} (${summary.overlap.matchedPairs} matched)`,
              },
            ],
            actions,
          }
        : {
            eyebrow: periodEyebrow,
            title: summary.cpaReady
              ? 'All 4 balance checks pass'
              : `${summary.passingCount} of ${summary.totalChecks} checks passing`,
            subtitle: 'Totals only. Full invariant breakdown requires finance detail access.',
            pairs: [
              {
                label: 'Passing checks',
                value: `${summary.passingCount} of ${summary.totalChecks}`,
              },
              { label: 'Part IX coverage', value: `${fn.coveragePct}%` },
            ],
            actions: [],
          };

  const onAction = async (event: ExpandedActionEvent) => {
    setActionError(null);
    if (event.actionId === 'open-statements') {
      ctx.open('statements');
      return;
    }
    if (event.actionId === 'export-binder') {
      const csv = buildCpaBinderCsv(summary, orgName);
      const slug =
        orgName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'org';
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadCsvFile(csv, `${slug}-cpa-binder-${dateStamp}.csv`);
      setExported(true);
      return;
    }
    if (event.actionId === 'close-period' && orgId && trialBalance.periodId) {
      setClosing(true);
      try {
        const res = await fiscalPeriodsApi.changeStatus(orgId, trialBalance.periodId, 'close');
        if (res.error) {
          setActionError(res.error.message || 'Could not close the fiscal period.');
        } else {
          setClosed(true);
          trialBalance.retry();
          ctx.onDataMutated?.(['books-cpa', 'statements']);
        }
      } finally {
        setClosing(false);
      }
    }
  };

  return {
    headline: `${summary.passingCount}/${summary.totalChecks}`,
    statusPill: closed
      ? 'Period closed'
      : summary.cpaReady
        ? 'CPA ready'
        : `${summary.totalChecks - summary.passingCount} open`,
    listTitle: 'Balance checks',
    items,
    selectedId: activeId,
    detail,
    headerActions: canAct
      ? [{ id: 'open-statements', label: 'Statements', tone: 'quiet' }]
      : undefined,
    handlers: {
      onSelectItem: (id) => setSelectedId(id),
      onAction,
    },
    zeroLine: face.line,
  };
}

const SOURCE =
  'From reconciled bank feeds (Plaid), general-ledger ERPs (QuickBooks, Sage Intacct, Financial Edge), trial balance lines, and restricted fund balances.';

export const booksCpaCard: FinanceCardModule = {
  card: defineReportingCard('books-cpa', 'Books & CPA ready'),
  icon: BookCheck,
  popup: {
    size: 'wide',
    sentence:
      'All 4 mathematical balance invariants, bank-to-book deduplication, and CPA binder export in one view.',
    source: SOURCE,
  },
  useCardState: useBooksCpaState,
  stencil: { kind: 'checklist', useModel: useBooksCpaChecklist },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useBooksCpaExpanded },
  viewOnly: financeViewOnly,
  reads: ['statements'],
};
