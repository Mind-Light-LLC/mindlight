/**
 * Financial statements (`statements`), a gallery card fixed at 1x1 in Money totals
 * (pages.md; access.md). Leads with the reported financial statement or board-approved
 * budget figure and opens a `media-gallery` expanded stencil.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Scale } from 'lucide-react';
import { financialsApi } from '@api';
import {
  clampStencilText,
  compactSlotMoney,
  type CardState,
  type ExpandedStencilContext,
  type FigureModel,
  type MediaGalleryModel,
  type StencilView,
} from '@features/widgets';
import type { StatementsAvailability } from '../../../tabs/reporting/useStatementsAvailable';
import type {
  FunctionalExpenseSplit,
  ReportedFinancialSnapshot,
} from '../../../utils/reportedFinancialSnapshotModel';
import { useFinanceCardData, type FaceState, type FinanceCardModule } from '../../financeCardData';
import { financeDoor, financeViewOnly, usd } from '../page/runwayCard';
import { defineReportingCard, faceCardState } from './boardPacketCard';

export interface StatementsFace {
  state: FaceState;
  figure: number | null;
  unit: string | null;
  headline: string | null;
  line: string;
  functionalSplit: FunctionalExpenseSplit | null;
}

const f = (state: FaceState, line: string, headline: string | null = null): StatementsFace => ({
  state,
  figure: null,
  unit: null,
  headline,
  line,
  functionalSplit: null,
});

const FACES: Record<StatementsAvailability, StatementsFace> = {
  'read-failed': f('error', 'Accounting periods or trial balances could not be loaded.'),
  checking: f('loading', 'Checking accounting periods and trial balances.'),
  'no-data': f('empty', 'No trial balance is recorded yet. Import accounting periods first.'),
  available: f(
    'ready',
    'Statement of financial position and activities are available by period.',
    'Trial balance on record',
  ),
};

export function buildStatementsFace(
  availability?: StatementsAvailability,
  reportedSnapshots?: readonly ReportedFinancialSnapshot[],
): StatementsFace {
  const status = availability ?? 'checking';
  if (status === 'read-failed') return FACES['read-failed'];

  const snap = reportedSnapshots?.[0];
  if (snap) {
    const split = snap.functionalSplit;
    const unit =
      snap.sourceKind === 'board_budget'
        ? `FY${snap.fiscalYear} budget`
        : `FY${snap.fiscalYear} revenue`;
    const line = split
      ? `${split.programPct}% Program · ${split.managementGeneralPct}% M&G · ${split.fundraisingPct}% Fundraising`
      : snap.headerBadge;
    return {
      state: 'ready',
      figure: snap.totalRevenue,
      unit,
      headline: status === 'available' ? 'Trial balance on record' : snap.sourceKindLabel,
      line,
      functionalSplit: split,
    };
  }

  return FACES[status];
}

async function checkTrialBalance(nonprofitId: string): Promise<StatementsAvailability> {
  const periods = await financialsApi.listFiscalPeriods(nonprofitId);
  if (periods.error) throw periods.error;
  for (const period of (periods.data ?? []) as Array<{ id?: string }>) {
    if (!period?.id) continue;
    const lines = await financialsApi.listTrialBalanceLines(period.id);
    if (lines.error) throw lines.error;
    if (((lines.data ?? []) as unknown[]).length > 0) return 'available';
  }
  return 'no-data';
}

function useResolvedStatements(): { availability: StatementsAvailability; retry: () => void } {
  const data = useFinanceCardData();
  const [attempt, setAttempt] = useState(0);
  const orgId = data.nonprofitId ?? null;
  const q = useQuery({
    queryKey: ['financials', 'card-grid', 'statements-retry', orgId, attempt],
    queryFn: () => checkTrialBalance(orgId as string),
    enabled: attempt > 0 && orgId !== null,
    retry: false,
  });
  const rechecked: StatementsAvailability = q.isError
    ? 'read-failed'
    : q.isPending
      ? 'checking'
      : (q.data ?? 'no-data');
  const availability = attempt > 0 && orgId !== null ? rechecked : (data.statements ?? 'checking');
  const retry = () => {
    setAttempt((n) => n + 1);
    void data.readiness?.retry();
  };
  return { availability, retry };
}

function useStatementsFigure(view: StencilView): FigureModel {
  const data = useFinanceCardData();
  const face = buildStatementsFace(useResolvedStatements().availability, data.reportedSnapshots);
  if (face.state !== 'ready') {
    return { value: { display: '$0', zero: true, unit: 'revenue' }, line: face.line };
  }
  if (face.figure !== null) {
    const line =
      view.visibility === 'summary'
        ? (face.headline ?? 'Reported statement on record.')
        : face.line;
    return {
      value: {
        display: usd(face.figure),
        zero: face.figure === 0,
        unit: face.unit ?? 'revenue',
      },
      status: { label: face.headline ?? 'On record', tone: 'ok' },
      line,
    };
  }
  return {
    value: { display: 'Ready', unit: 'trial balance' },
    status: { label: face.headline ?? 'Trial balance on record', tone: 'ok' },
    line: face.line,
  };
}

function useStatementsState(): CardState {
  const data = useFinanceCardData();
  const { availability, retry } = useResolvedStatements();
  const face = buildStatementsFace(availability, data.reportedSnapshots);
  return faceCardState(
    face,
    retry,
    financeDoor('No statements yet', face.line, 'Open reporting', 'financials'),
  );
}

function useStatementsExpanded(ctx: ExpandedStencilContext): MediaGalleryModel {
  const data = useFinanceCardData();
  const { availability, retry } = useResolvedStatements();
  const snapshots = data.reportedSnapshots ?? [];
  const face = buildStatementsFace(availability, snapshots);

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

  const isSummary = ctx.visibility === 'summary';
  const items: Array<MediaGalleryModel['items'][number]> = [];

  for (const snap of snapshots) {
    const split = snap.functionalSplit;
    const detailMeta = isSummary
      ? `As of ${snap.asOfLabel}`
      : split
        ? `${split.programPct}% Program · ${split.managementGeneralPct}% M&G · ${split.fundraisingPct}% Fundraising`
        : snap.headerBadge;
    items.push({
      id: snap.assertionId,
      eyebrow: clampStencilText(snap.sourceKindLabel, 'eyebrow'),
      title: clampStencilText(
        snap.sourceKind === 'board_budget'
          ? `FY${snap.fiscalYear} Board-Approved Budget`
          : `FY${snap.fiscalYear} Financial Statement`,
        'rowTitle',
      ),
      meta: clampStencilText(detailMeta, 'calloutNote'),
      metric: compactSlotMoney(snap.totalRevenue, 'pill'),
      action: { id: 'open-tax', label: 'View 990 split', tone: 'outline' },
    });
    if (!isSummary && snap.totalNetAssets !== null) {
      items.push({
        id: `${snap.assertionId}-net-assets`,
        eyebrow: clampStencilText(`FY${snap.fiscalYear} Balance Sheet`, 'eyebrow'),
        title: 'Total Net Assets',
        meta: clampStencilText(
          snap.sourceLocation
            ? `${snap.asOfLabel} · ${snap.sourceLocation}`
            : `As of ${snap.asOfLabel}`,
          'calloutNote',
        ),
        metric: compactSlotMoney(snap.totalNetAssets, 'pill'),
        action: { id: 'open-books', label: 'Check books', tone: 'outline' },
      });
    }
  }

  if (availability === 'available') {
    items.push(
      {
        id: 'stmt-position',
        eyebrow: 'Trial balance',
        title: 'Statement of Financial Position',
        meta: 'Assets, liabilities, and net assets by accounting period.',
        metric: 'Ready',
        action: { id: 'open-books', label: 'Inspect books', tone: 'outline' },
      },
      {
        id: 'stmt-activities',
        eyebrow: 'Trial balance',
        title: 'Statement of Activities',
        meta: 'Revenue, expenses, and net asset changes by accounting period.',
        metric: 'Ready',
        action: { id: 'open-books', label: 'Inspect books', tone: 'outline' },
      },
    );
  }

  return {
    headline: face.figure !== null ? compactSlotMoney(face.figure, 'header') : 'Ready',
    statusPill: face.headline ?? 'On record',
    items,
    headerActions: ctx.readOnlyActor
      ? undefined
      : [{ id: 'recheck', label: 'Recheck', tone: 'quiet' }],
    handlers: {
      onAction: (ev) => {
        if (ev.actionId === 'open-tax') ctx.open('tax');
        else if (ev.actionId === 'open-books') ctx.open('books-cpa');
        else if (ev.actionId === 'recheck') retry();
      },
    },
    zeroLine: face.line,
  };
}

export const statementsCard: FinanceCardModule = {
  card: defineReportingCard('statements', 'Statements'),
  icon: Scale,
  popup: {
    size: 'wide',
    sentence: 'Formal financial statements derived from verified accounting periods and filings.',
    source: 'From recorded fiscal periods, trial balance lines, and approved statement snapshots.',
  },
  useCardState: useStatementsState,
  stencil: { kind: 'figure', useModel: useStatementsFigure },
  expanded: { kind: 'media-gallery', useModel: useStatementsExpanded },
  viewOnly: financeViewOnly,
  reads: ['statements'],
};
