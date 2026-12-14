/**
 * Real data queries and closed/expanded stencil model hooks for the three cross-domain
 * cards (`finances.runway`, `grants.deadlines`, `donors.today`) mounted in custom
 * workspaces on `ProgramsCardPage`.
 */
import { useQuery } from '@tanstack/react-query';
import { financialsApi, grantsApi } from '@api';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import {
  clampStencilText,
  compactSlotMoney,
  emptyCardState,
  tabDoor,
  type ActionQueueModel,
  type ActionsModel,
  type CardState,
  type ExpandedStencilContext,
  type FigureModel,
  type GraphExplorerModel,
  type StencilView,
} from '@features/widgets';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { countOf } from '../cards/expandedModelState';

const STALE_MS = 60_000;

function useNonprofitId(): string {
  const { nonprofit } = useWorkspaceData();
  const r: unknown = nonprofit;
  const id = typeof r === 'object' && r !== null ? (r as { id?: unknown }).id : null;
  return typeof id === 'string' ? id.trim() : '';
}

function asNum(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function asStr(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

interface CashSummary {
  readonly totalCash: number;
  readonly accountCount: number;
}

function useRunwayQuery() {
  const nonprofitId = useNonprofitId();
  return useQuery<CashSummary>({
    queryKey: ['programs', 'cross-domain', 'runway', nonprofitId],
    enabled: nonprofitId.length > 0,
    staleTime: STALE_MS,
    retry: 1,
    queryFn: async () => {
      const plaid = await financialsApi.listPlaidAccounts(nonprofitId);
      const plaidRows = Array.isArray(plaid?.data) ? (plaid.data as Record<string, unknown>[]) : [];
      const plaidTotal = plaidRows.reduce(
        (sum, row) => sum + asNum(row.current_balance ?? row.available_balance),
        0,
      );
      return { totalCash: plaidTotal, accountCount: plaidRows.length };
    },
  });
}

export function useRunwayState(): CardState {
  const nonprofitId = useNonprofitId();
  const q = useRunwayQuery();
  if (!nonprofitId) {
    return emptyCardState({
      title: 'No organization open',
      message: 'Cash on hand shows once an organization is open.',
      action: tabDoor('financials:overview', 'Open Finances'),
    });
  }
  if (q.isPending) return { status: 'loading' };
  if (q.isError) return { status: 'error', retry: () => void q.refetch() };
  if ((q.data?.accountCount ?? 0) === 0) {
    return emptyCardState({
      title: 'No accounts connected',
      message: 'Connect a bank account or add a cash balance in Finances.',
      action: tabDoor('financials:overview', 'Open Finances'),
    });
  }
  return { status: 'ready' };
}

export function useRunwayFigure(): FigureModel {
  const q = useRunwayQuery();
  const total = q.data?.totalCash ?? 0;
  const count = q.data?.accountCount ?? 0;
  return {
    value: { display: compactSlotMoney(total, 'header'), zero: total === 0, unit: 'cash on hand' },
    line: count > 0 ? `Across ${countOf(count, 'account')}.` : 'Connect an account in Finances.',
  };
}

export function useRunwayExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const q = useRunwayQuery();
  const total = q.data?.totalCash ?? 0;
  const count = q.data?.accountCount ?? 0;
  return {
    loading: q.isPending,
    error: q.isError ? 'Cash balances could not load. Nothing was changed.' : undefined,
    headline: compactSlotMoney(total, 'header'),
    statusPill: countOf(count, 'account'),
    headerActions: [{ id: 'open-finances', label: 'Open Finances', tone: 'outline' }],
    graph:
      count > 0
        ? {
            kind: 'area',
            points: [total, total, total],
            axis: ['Prior', 'Current', 'Projected'],
            runwayLabel: compactSlotMoney(total, 'pill'),
          }
        : null,
    callout: {
      eyebrow: 'Cash on hand',
      value: compactSlotMoney(total, 'header'),
      note: clampStencilText(
        count > 0
          ? `Recorded across ${countOf(count, 'account')}. Open Finances for fund restrictions and runway.`
          : 'Connect a bank account or manual balance in Finances.',
        'calloutNote',
      ),
    },
    metrics: [
      { label: 'Cash balance', value: compactSlotMoney(total, 'pill') },
      { label: 'Accounts', value: String(count) },
    ],
    zeroLine: 'No cash accounts connected yet.',
    handlers: {
      onAction: ({ actionId }) => {
        if (actionId === 'open-finances') {
          ctx.collapse();
          dispatchDashboardTabNavigation('financials:overview', 'Open Finances');
        }
      },
    },
  };
}

interface DeadlineRow {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly dueDate: string;
  readonly amount: number;
}

function useDeadlinesQuery() {
  const nonprofitId = useNonprofitId();
  return useQuery<DeadlineRow[]>({
    queryKey: ['programs', 'cross-domain', 'deadlines', nonprofitId],
    enabled: nonprofitId.length > 0,
    staleTime: STALE_MS,
    retry: 1,
    queryFn: async () => {
      const res = await grantsApi.listApplications(nonprofitId);
      if (res.error) throw new Error('Grant deadlines could not load.');
      const rows = Array.isArray(res.data) ? (res.data as Record<string, unknown>[]) : [];
      return rows
        .filter((r) => {
          const st = asStr(r.status).toLowerCase();
          return st !== 'awarded' && st !== 'declined' && st !== 'withdrawn' && st !== 'archived';
        })
        .map((r) => ({
          id: asStr(r.id) || 'app',
          title: asStr(r.title) || asStr(r.grant_title) || 'Grant application',
          status: asStr(r.status) || 'draft',
          dueDate: asStr(r.deadline) || asStr(r.due_date) || 'No date',
          amount: asNum(r.amount_requested ?? r.amount),
        }))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    },
  });
}

export function useDeadlinesState(): CardState {
  const nonprofitId = useNonprofitId();
  const q = useDeadlinesQuery();
  if (!nonprofitId) {
    return emptyCardState({
      title: 'No organization open',
      message: 'Deadlines show once an organization is open.',
      action: tabDoor('grants', 'Open Grants'),
    });
  }
  if (q.isPending) return { status: 'loading' };
  if (q.isError) return { status: 'error', retry: () => void q.refetch() };
  if ((q.data?.length ?? 0) === 0) {
    return emptyCardState({
      title: 'No open deadlines',
      message: 'Start a grant application on the Grants page to track its due date here.',
      action: tabDoor('grants', 'Open Grants'),
    });
  }
  return { status: 'ready' };
}

export function useDeadlinesActions(view: StencilView): ActionsModel {
  const rows = useDeadlinesQuery().data ?? [];
  const cap = view.sizeClass === '1x1' ? 2 : 4;
  return {
    total: rows.length,
    unit: 'open deadlines',
    items:
      view.visibility === 'summary'
        ? []
        : rows.slice(0, cap).map((r) => ({
            id: r.id,
            title: clampStencilText(r.title, 'rowTitle'),
            detail: clampStencilText(r.dueDate, 'chip'),
          })),
    zeroLine: 'No open grant deadlines.',
  };
}

export function useDeadlinesExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const q = useDeadlinesQuery();
  const rows = q.data ?? [];
  const totalRequested = rows.reduce((sum, r) => sum + r.amount, 0);
  return {
    loading: q.isPending,
    error: q.isError ? 'Grant deadlines could not load. Nothing was changed.' : undefined,
    headline: String(rows.length),
    statusPill: countOf(rows.length, 'deadline'),
    headerActions: [{ id: 'open-grants', label: 'Open Grants', tone: 'outline' }],
    kpis: [
      { label: 'Open', value: String(rows.length) },
      { label: 'Requested', value: compactSlotMoney(totalRequested, 'pill') },
    ],
    rows:
      ctx.visibility === 'summary'
        ? []
        : rows.slice(0, 12).map((r) => ({
            id: r.id,
            primary: clampStencilText(r.title, 'rowTitle'),
            secondary: clampStencilText(`Due ${r.dueDate}`, 'rowTitle'),
            chip: clampStencilText(r.status, 'chip'),
            amount: r.amount > 0 ? compactSlotMoney(r.amount, 'pill') : 'Pending',
            actions: [{ id: 'open-grants', label: 'Open in Grants', tone: 'quiet' }],
          })),
    zeroLine:
      ctx.visibility === 'summary'
        ? `${countOf(rows.length, 'open grant deadline')} on record.`
        : 'No open grant deadlines.',
    handlers: {
      onAction: ({ actionId }) => {
        if (actionId === 'open-grants') {
          ctx.collapse();
          dispatchDashboardTabNavigation('grants', 'Open Grants');
        }
      },
    },
  };
}

interface DonorGiftRow {
  readonly id: string;
  readonly donorName: string;
  readonly amount: number;
  readonly date: string;
}

function useRecentGifts(): DonorGiftRow[] {
  const { donations } = useWorkspaceData();
  const list = Array.isArray(donations) ? (donations as Record<string, unknown>[]) : [];
  return list.slice(0, 12).map((d, idx) => ({
    id: asStr(d.id) || `gift-${idx}`,
    donorName: asStr(d.donor_name) || asStr(d.donorName) || 'Supporter',
    amount: asNum(d.amount),
    date: asStr(d.created_at).slice(0, 10) || 'Recent',
  }));
}

export function useDonorsTodayState(): CardState {
  const nonprofitId = useNonprofitId();
  const gifts = useRecentGifts();
  if (!nonprofitId) {
    return emptyCardState({
      title: 'No organization open',
      message: 'Donor activity shows once an organization is open.',
      action: tabDoor('donors', 'Open Donors'),
    });
  }
  if (gifts.length === 0) {
    return emptyCardState({
      title: 'All caught up',
      message: 'No recent gifts need a thank-you right now.',
      action: tabDoor('donors', 'Open Donors'),
    });
  }
  return { status: 'ready' };
}

export function useDonorsTodayActions(view: StencilView): ActionsModel {
  const gifts = useRecentGifts();
  return {
    total: gifts.length,
    unit: 'recent gifts',
    items:
      view.visibility === 'summary'
        ? []
        : gifts.slice(0, view.sizeClass === '1x1' ? 2 : 4).map((g) => ({
            id: g.id,
            title: clampStencilText(g.donorName, 'rowTitle'),
            detail: compactSlotMoney(g.amount, 'pill'),
          })),
    zeroLine: 'No recent gifts to review.',
  };
}

export function useDonorsTodayExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const gifts = useRecentGifts();
  const total = gifts.reduce((sum, g) => sum + g.amount, 0);
  return {
    headline: String(gifts.length),
    statusPill: countOf(gifts.length, 'gift'),
    headerActions: [{ id: 'open-donors', label: 'Open Donors', tone: 'outline' }],
    kpis: [
      { label: 'Recent gifts', value: String(gifts.length) },
      { label: 'Total', value: compactSlotMoney(total, 'pill') },
    ],
    rows:
      ctx.visibility === 'summary'
        ? []
        : gifts.map((g) => ({
            id: g.id,
            primary: clampStencilText(g.donorName, 'rowTitle'),
            secondary: clampStencilText(`Recorded ${g.date}`, 'rowTitle'),
            chip: 'To thank',
            amount: compactSlotMoney(g.amount, 'pill'),
            actions: [{ id: 'open-donors', label: 'Open in Donors', tone: 'quiet' }],
          })),
    zeroLine:
      ctx.visibility === 'summary'
        ? `${countOf(gifts.length, 'recent gift')} totaling ${compactSlotMoney(total, 'pill')}.`
        : 'No recent gifts to review.',
    handlers: {
      onAction: ({ actionId }) => {
        if (actionId === 'open-donors') {
          ctx.collapse();
          dispatchDashboardTabNavigation('donors', 'Open Donors');
        }
      },
    },
  };
}
