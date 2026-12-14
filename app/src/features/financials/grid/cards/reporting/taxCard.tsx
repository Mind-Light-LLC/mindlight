/**
 * 990 and filings (`tax`), fixed at 1x1 in Money totals (pages.md; access.md). Counts ready
 * checklist items over `build990Data`, Schedule B thresholds, stored compliance draft, and
 * opens a `dossier-split` expanded stencil with Form 990 Part IX functional breakdown.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Shield } from 'lucide-react';
import {
  clampStencilText,
  compactSlotMoney,
  type CardState,
  type ChecklistModel,
  type DossierSplitModel,
  type ExpandedStencilContext,
  type StencilView,
} from '@features/widgets';
import { toComplianceDraft } from '../../../hooks/complianceDraftModel';
import { loadComplianceDraft } from '../../../hooks/complianceDraftPersistence';
import { build990Data } from '../../../utils/form990Utils';
import type { FunctionalExpenseSplit } from '../../../utils/reportedFinancialSnapshotModel';
import { buildScheduleBWatchlist } from '../../../utils/scheduleBUtils';
import { buildFilingChecklist, type FilingChecklistItem } from '../../../utils/taxFilingChecklist';
import { useFinanceCardData } from '../../financeCardData';
import type { FaceState, FinanceCardData, FinanceCardModule } from '../../financeCardData';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';
import { defineReportingCard, faceCardState } from './boardPacketCard';

export interface TaxDraftRead {
  status: 'idle' | 'loading' | 'error' | 'ready';
  hasNarrative: boolean;
  hasAnalysis: boolean;
  retry: () => void;
}
export type TaxFaceInput = Pick<
  FinanceCardData,
  'nonprofit' | 'readiness' | 'readFailures' | 'donations' | 'expenses' | 'revenue' | 'cash'
> & {
  reportedSnapshots?: FinanceCardData['reportedSnapshots'];
  draft: TaxDraftRead;
};

export interface TaxFace {
  state: FaceState;
  readyCount: number | null;
  totalCount: number;
  nextDue: string | null;
  line: string;
  note: string | null;
  flag: string | null;
  functionalSplit: FunctionalExpenseSplit | null;
  items?: readonly FilingChecklistItem[];
}

const NO_DATE = 'No date recorded for the next 990.';
const NONE = {
  readyCount: null,
  totalCount: 4,
  nextDue: null,
  note: null,
  flag: null,
  functionalSplit: null,
};

const sanitizeText = (text: string): string =>
  text.replace(/\s*\u2014\s*/g, ': ').replace(/\u2014/g, '-');

export function useTaxDraftRead(
  nonprofitId?: string | null,
  fiscalYear = new Date().getUTCFullYear(),
): TaxDraftRead {
  const orgId = typeof nonprofitId === 'string' && nonprofitId.trim() ? nonprofitId : null;
  const q = useQuery({
    queryKey: ['financials', 'card-grid', 'tax-draft', orgId, fiscalYear],
    queryFn: async () => {
      const d = toComplianceDraft(await loadComplianceDraft(orgId as string, fiscalYear));
      return { hasAnalysis: Boolean(d), hasNarrative: Boolean(d?.partIIINarrative.trim()) };
    },
    enabled: orgId !== null,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const status = orgId === null ? 'idle' : q.isError ? 'error' : q.isPending ? 'loading' : 'ready';
  const { hasNarrative = false, hasAnalysis = false } = q.data ?? {};
  return { status, hasNarrative, hasAnalysis, retry: () => void q.refetch() };
}

export function buildTaxFace(input: TaxFaceInput, asOf = new Date()): TaxFace {
  const ready = input.readiness?.state ?? 'loading';
  const f = input.readFailures;
  const { draft } = input;
  const readBad = Boolean(f?.cash || f?.transactions || f?.revenueMix);
  if (ready === 'error' || draft.status === 'error' || readBad) {
    return { ...NONE, state: 'error', line: '990 readiness could not be loaded.' };
  }
  if (ready !== 'ready' || draft.status === 'loading') {
    return { ...NONE, state: 'loading', line: 'Checking 990 readiness.' };
  }

  const snap = input.reportedSnapshots?.[0];
  const snapSplit = snap?.functionalSplit ?? null;
  const liveExpenseYtd = Number(input.expenses?.ytd ?? input.expenses?.thisMonth ?? 0);
  const effectiveExpenses =
    liveExpenseYtd > 0 || !snap || (snap.totalExpenses ?? 0) <= 0
      ? (input.expenses ?? undefined)
      : {
          ytd: snap.totalExpenses ?? 0,
          byFunction: snapSplit
            ? {
                program: snapSplit.programAmount,
                management: snapSplit.managementGeneralAmount,
                fundraising: snapSplit.fundraisingAmount,
                tagged: snapSplit.basisTotal,
              }
            : undefined,
        };
  const liveGrantRev = Number(input.revenue?.grants?.awarded ?? 0);
  const liveEventRev = Number(input.revenue?.events?.ytd ?? 0);
  const liveEarnedRev = Number(input.revenue?.earned?.ytd ?? 0);
  const donations = input.donations ?? [];
  const effectiveRevenue =
    donations.length > 0 || liveGrantRev + liveEventRev + liveEarnedRev > 0 || !snap
      ? (input.revenue ?? undefined)
      : { grants: { awarded: snap.totalRevenue } };
  const effectiveCash =
    input.cash?.cashKnown || !snap || snap.cashAndEquivalents === null
      ? (input.cash ?? undefined)
      : { bankBalance: snap.cashAndEquivalents };

  const data990 = build990Data({
    nonprofit: input.nonprofit as { name?: string; ein?: string; fiscal_year_end?: string },
    donations: donations as Array<{ status?: string; amount?: number }>,
    expenses: effectiveExpenses,
    revenue: effectiveRevenue,
    cashData: effectiveCash,
  });

  const noMoney =
    data990.totalRevenue <= 0 && data990.totalExpenses <= 0 && !input.cash?.cashKnown && !snap;
  if (noMoney && donations.length === 0 && !draft.hasAnalysis) {
    const line = `No gifts, spending or balances are recorded yet for your 990. ${NO_DATE}`;
    return { ...NONE, state: 'empty', line };
  }

  const scheduleB = buildScheduleBWatchlist(donations, { asOf });
  const list = buildFilingChecklist({ data990, scheduleB, ...draft });
  const readyCount = list.filter((item) => item.status === 'ready').length;
  const review = list.length - readyCount;
  const fyRaw = input.nonprofit?.fiscal_year_end;
  const fyEnd = typeof fyRaw === 'string' ? fyRaw.trim() : '';
  const line = snapSplit
    ? `${snapSplit.programPct}% Program · Form 990 Part IX`
    : `990 checks ready${fyEnd ? ` · Fiscal year ends ${fyEnd}` : ''}`;
  const note = snapSplit
    ? `${snapSplit.managementGeneralPct}% M&G · ${snapSplit.fundraisingPct}% Fundraising`
    : NO_DATE;
  const flag = review > 0 ? `${review} to review` : null;
  const totalCount = list.length;
  return {
    state: 'ready',
    readyCount,
    totalCount,
    nextDue: null,
    line,
    note,
    flag,
    functionalSplit: snapSplit,
    items: list,
  };
}

function useTaxChecklist(view: StencilView): ChecklistModel {
  const data = useFinanceCardData();
  const face = buildTaxFace({ ...data, draft: useTaxDraftRead(data.nonprofitId) });
  if (face.state !== 'ready' || face.readyCount === null) {
    return { done: 0, total: 0, items: [], zeroLine: face.line };
  }
  const items =
    view.visibility === 'summary'
      ? []
      : (face.items ?? []).map((item) => ({
          id: item.id,
          title: sanitizeText(item.title),
          detail: sanitizeText(item.detail),
          state:
            item.status === 'ready'
              ? ('done' as const)
              : item.action === 'connect-source'
                ? ('blocked' as const)
                : ('due' as const),
          status: item.status === 'review' ? { label: 'Review', tone: 'warn' as const } : undefined,
        }));
  return {
    done: face.readyCount,
    total: face.totalCount,
    items,
    zeroLine: face.line,
  };
}

export function retryTax(d: FinanceCardData, draft: TaxDraftRead): void {
  if (draft.status === 'error') draft.retry();
  const f = d.readFailures;
  if (d.readiness?.state === 'error' || f?.cash || f?.transactions || f?.revenueMix) {
    void d.readiness?.retry();
  }
}

function useTaxState(): CardState {
  const d = useFinanceCardData();
  const waiting = useWaitingForTools();
  const draft = useTaxDraftRead(d.nonprofitId);
  const f = buildTaxFace({ ...d, draft });
  if (f.state === 'empty' && waiting) {
    return { status: 'not-connected', source: 'your bank and books' };
  }
  const empty = financeDoor('Nothing to file yet', f.line, 'Open reporting', 'financials');
  return faceCardState(f, () => retryTax(d, draft), empty);
}

function useTaxExpanded(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useFinanceCardData();
  const draft = useTaxDraftRead(data.nonprofitId);
  const face = buildTaxFace({ ...data, draft });
  const [selectedId, setSelectedId] = useState<string | null>(ctx.initialFilter?.item ?? null);

  if (face.state === 'loading') {
    return {
      loading: true,
      listTitle: '990 checks',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: face.line,
    };
  }
  if (face.state === 'error' || face.state === 'empty') {
    return {
      error: face.state === 'error' ? face.line : undefined,
      listTitle: '990 checks',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: face.line,
    };
  }

  const snap = data.reportedSnapshots?.[0];
  const split = snap?.functionalSplit ?? null;
  const isSummary = ctx.visibility === 'summary';
  const fyRaw = data.nonprofit?.fiscal_year_end;
  const fyEnd = typeof fyRaw === 'string' && fyRaw.trim() ? fyRaw.trim() : 'Not recorded';

  const items: DossierSplitModel['items'] = isSummary
    ? [
        {
          id: 'summary-990',
          title: 'Form 990 readiness',
          sub: `${face.readyCount ?? 0} of ${face.totalCount} checks ready`,
          badge: clampStencilText(face.flag ?? 'Ready', 'chip'),
        },
      ]
    : [
        ...(face.items ?? []).map((item) => ({
          id: item.id,
          title: clampStencilText(sanitizeText(item.title), 'rowTitle'),
          sub: clampStencilText(sanitizeText(item.detail), 'calloutNote'),
          badge: item.status === 'ready' ? 'Ready' : 'Review',
        })),
        ...(split && snap
          ? [
              {
                id: 'part-ix',
                title: 'Form 990 Part IX',
                sub: clampStencilText(`FY${snap.fiscalYear} · ${snap.headerBadge}`, 'calloutNote'),
                badge: `${split.programPct}% prog`,
              },
            ]
          : []),
      ];

  const activeId =
    selectedId && items.some((item) => item.id === selectedId)
      ? selectedId
      : (items[0]?.id ?? null);
  const check = (face.items ?? []).find((i) => i.id === activeId);
  const navActions =
    ctx.readOnlyActor || isSummary
      ? []
      : [
          { id: 'open-books', label: 'Open Books & CPA', tone: 'outline' as const },
          { id: 'open-statements', label: 'Statements', tone: 'quiet' as const },
        ];

  const partIxPairs = split
    ? [
        {
          label: 'Program Services',
          value: `${split.programPct}% (${compactSlotMoney(split.programAmount, 'header')})`,
        },
        {
          label: 'Management & General',
          value: `${split.managementGeneralPct}% (${compactSlotMoney(split.managementGeneralAmount, 'header')})`,
        },
        {
          label: 'Fundraising',
          value: `${split.fundraisingPct}% (${compactSlotMoney(split.fundraisingAmount, 'header')})`,
        },
      ]
    : [];

  const detail: DossierSplitModel['detail'] = isSummary
    ? {
        eyebrow: 'Form 990 summary',
        title: `${face.readyCount ?? 0} of ${face.totalCount} checks ready`,
        subtitle: 'Totals only. Schedule B and working-paper notes require finance detail access.',
        pairs: [
          { label: 'Checks ready', value: `${face.readyCount ?? 0} of ${face.totalCount}` },
          { label: 'Fiscal year end', value: fyEnd },
        ],
        actions: [],
      }
    : activeId === 'part-ix' && split && snap
      ? {
          eyebrow: clampStencilText(`Form 990 Part IX · FY${snap.fiscalYear}`, 'eyebrow'),
          title: 'Form 990 Part IX Functional Expenses',
          subtitle: snap.headerBadge,
          pairs: partIxPairs,
          actions: navActions,
        }
      : check
        ? {
            eyebrow: 'Form 990 working paper',
            title: clampStencilText(sanitizeText(check.title), 'rowTitle'),
            subtitle: sanitizeText(check.detail),
            pairs: [
              { label: 'Status', value: check.status === 'ready' ? 'Ready' : 'Needs review' },
              { label: 'Fiscal year end', value: fyEnd },
              ...(check.id === 'functional' ? partIxPairs : []),
            ],
            actions: navActions,
          }
        : null;

  return {
    headline: face.readyCount !== null ? `${face.readyCount}/${face.totalCount}` : undefined,
    statusPill: face.flag ?? 'All ready',
    listTitle: '990 checks',
    items,
    selectedId: activeId,
    detail,
    handlers: {
      onSelectItem: (id) => setSelectedId(id),
      onAction: (ev) => {
        if (ev.actionId === 'open-books') ctx.open('books-cpa');
        else if (ev.actionId === 'open-statements') ctx.open('statements');
      },
    },
    zeroLine: face.line,
  };
}

const SOURCE =
  'From recorded revenue, expenses, gifts, reported Part IX splits, and your saved Part III draft.';

export const taxCard: FinanceCardModule = {
  card: defineReportingCard('tax', '990 and filings'),
  icon: Shield,
  popup: {
    size: 'wide',
    sentence: 'Form 990 working-paper checks, functional expenses and Schedule B thresholds.',
    source: SOURCE,
  },
  useCardState: useTaxState,
  stencil: { kind: 'checklist', useModel: useTaxChecklist },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useTaxExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};
