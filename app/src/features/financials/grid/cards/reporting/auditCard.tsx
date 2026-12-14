/**
 * Audit trail (`audit`), a gallery card fixed at 1x1 in `accounts-and-payroll` (questions.md #5).
 * Reads database-trigger receipts via `financeAuditApi.list` and opens a `dossier-split`
 * expanded stencil.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { financeAuditApi, type FinanceAuditReceipt } from '@api';
import {
  clampStencilText,
  type CardState,
  type DossierSplitModel,
  type ExpandedStencilContext,
  type FeedModel,
  type StencilView,
} from '@features/widgets';
import { actionOf } from '../../../tabs/reporting/financeAuditModel';
import { useFinanceCardData, type FaceState, type FinanceCardModule } from '../../financeCardData';
import { financeDoor, financeViewOnly } from '../page/runwayCard';
import { defineReportingCard, faceCardState } from './boardPacketCard';

export const AUDIT_PREVIEW_LIMIT = 100;
export interface AuditRead {
  status: 'loading' | 'error' | 'ready';
  receipts: readonly FinanceAuditReceipt[];
  retry: () => void;
}
export interface AuditFace {
  state: FaceState;
  count: number | null;
  unit: string;
  line: string;
}

const NONE = { count: null, unit: 'receipts' };
const VERB: Record<ReturnType<typeof actionOf>, string> = {
  insert: 'Created',
  update: 'Changed',
  delete: 'Deleted',
  moved_in: 'Moved in',
  moved_out: 'Moved out',
  other: 'Recorded',
};

const AUDIT_ENTITY_LABELS: Record<string, string> = {
  vendor_invoices: 'Vendor invoice',
  expense_requests: 'Expense request',
  payroll_allocations: 'Payroll allocation',
  nonprofit_funds: 'Fund',
  financial_transactions: 'Transaction',
  budgets: 'Budget',
  budget_line_items: 'Budget line',
  recurring_expenses: 'Recurring expense',
  cost_allocation_bases: 'Allocation basis',
  report_artifacts: 'Report package',
};

const AUDIT_LENS_CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'insert', label: 'Created' },
  { id: 'update', label: 'Changed' },
  { id: 'delete', label: 'Deleted' },
] as const;

export function auditEntityLabel(entityType: string | null | undefined): string {
  const key = String(entityType ?? '').trim();
  return AUDIT_ENTITY_LABELS[key] ?? 'Finance record';
}

function shortDay(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  return new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function fullTimestamp(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return 'Recorded';
  return new Date(t).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  });
}

export function buildAuditFace(read: Pick<AuditRead, 'status' | 'receipts'>): AuditFace {
  if (read.status === 'error')
    return { ...NONE, state: 'error', line: 'Audit receipts could not be loaded.' };
  if (read.status !== 'ready')
    return { ...NONE, state: 'loading', line: 'Loading audit receipts.' };
  if (read.receipts.length === 0) {
    const line = 'No finance changes are recorded yet, or your role cannot read receipts.';
    return { ...NONE, state: 'empty', line };
  }
  const count = read.receipts.length;
  const unit =
    count >= AUDIT_PREVIEW_LIMIT ? 'recent receipts' : count === 1 ? 'receipt' : 'receipts';
  const top = read.receipts[0];
  const label = auditEntityLabel(top.metadata?.entity_type).toLowerCase();
  const when = shortDay(top.created_at);
  const line = `Latest: ${VERB[actionOf(top)]} ${label}${when ? ` on ${when}` : ''}.`;
  return { state: 'ready', count, unit, line };
}

export function useAuditReceiptsRead(nonprofitId?: string | null): AuditRead {
  const orgId = typeof nonprofitId === 'string' && nonprofitId.trim() ? nonprofitId : null;
  const q = useQuery({
    queryKey: ['financials', 'card-grid', 'audit', orgId],
    queryFn: async () => {
      const { data, error } = await financeAuditApi.list({
        nonprofitId: orgId as string,
        limit: AUDIT_PREVIEW_LIMIT,
      });
      if (error || !data) throw error ?? new Error('The audit trail could not be read.');
      return data;
    },
    enabled: orgId !== null,
    staleTime: 60 * 1000,
    retry: false,
  });
  if (orgId === null) return { status: 'ready', receipts: [], retry: () => {} };
  const status = q.isError ? 'error' : q.isPending ? 'loading' : 'ready';
  return { status, receipts: q.data ?? [], retry: () => void q.refetch() };
}

function useAuditFeed(view: StencilView): FeedModel {
  const read = useAuditReceiptsRead(useFinanceCardData().nonprofitId);
  const face = buildAuditFace(read);
  if (face.state !== 'ready') {
    return { entries: [], span: 'on record', zeroLine: face.line };
  }
  const summary = view.visibility === 'summary';
  return {
    entries: read.receipts.map((receipt) => {
      const verb = VERB[actionOf(receipt)];
      const entity = auditEntityLabel(receipt.metadata?.entity_type).toLowerCase();
      return {
        id: receipt.id,
        title: summary ? 'Finance change' : `${verb} ${entity}`,
        at: receipt.created_at,
        when: shortDay(receipt.created_at) || 'Recorded',
      };
    }),
    span: 'on record',
    zeroLine: face.line,
  };
}

function useAuditState(): CardState {
  const read = useAuditReceiptsRead(useFinanceCardData().nonprofitId);
  const face = buildAuditFace(read);
  return faceCardState(
    face,
    read.retry,
    financeDoor('No audit events yet', face.line, 'Open reporting', 'financials'),
  );
}

function useAuditExpanded(ctx: ExpandedStencilContext): DossierSplitModel {
  const read = useAuditReceiptsRead(useFinanceCardData().nonprofitId);
  const face = buildAuditFace(read);
  const [lensId, setLensId] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(ctx.initialFilter?.item ?? null);

  if (face.state === 'loading') {
    return {
      loading: true,
      listTitle: 'Audit receipts',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: face.line,
    };
  }
  if (face.state === 'error' || face.state === 'empty') {
    return {
      error: face.state === 'error' ? face.line : undefined,
      listTitle: 'Audit receipts',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: face.line,
    };
  }

  const isSummary = ctx.visibility === 'summary';
  const filtered =
    isSummary || lensId === 'all'
      ? read.receipts
      : read.receipts.filter((r) => actionOf(r) === lensId);

  const items: DossierSplitModel['items'] = isSummary
    ? [
        {
          id: 'summary-audit',
          title: 'Finance audit receipts',
          sub: `${read.receipts.length} database receipts on record`,
          badge: 'Totals only',
        },
      ]
    : filtered.map((receipt) => {
        const verb = VERB[actionOf(receipt)];
        const entity = auditEntityLabel(receipt.metadata?.entity_type);
        return {
          id: receipt.id,
          title: clampStencilText(`${verb} ${entity.toLowerCase()}`, 'rowTitle'),
          sub: shortDay(receipt.created_at) || 'Recorded',
          badge: clampStencilText(entity, 'chip'),
        };
      });

  const activeId =
    selectedId && items.some((item) => item.id === selectedId)
      ? selectedId
      : (items[0]?.id ?? null);
  const selected = !isSummary ? filtered.find((r) => r.id === activeId) : undefined;

  const detail: DossierSplitModel['detail'] = isSummary
    ? {
        eyebrow: 'Audit summary',
        title: `${read.receipts.length} ${face.unit} on record`,
        subtitle: 'Totals only. Individual change receipts require finance detail access.',
        pairs: [
          { label: 'Recorded receipts', value: String(read.receipts.length) },
          { label: 'Source', value: 'Database audit triggers' },
        ],
        actions: [],
      }
    : selected
      ? {
          eyebrow: 'Immutable database receipt',
          title: clampStencilText(
            `${VERB[actionOf(selected)]} ${auditEntityLabel(selected.metadata?.entity_type).toLowerCase()}`,
            'rowTitle',
          ),
          subtitle: `Recorded ${fullTimestamp(selected.created_at)} UTC.`,
          pairs: [
            { label: 'Action', value: VERB[actionOf(selected)] },
            { label: 'Record type', value: auditEntityLabel(selected.metadata?.entity_type) },
            { label: 'Recorded', value: `${fullTimestamp(selected.created_at)} UTC` },
            {
              label: 'Actor',
              value: selected.actor_kind === 'ai' ? 'Phil' : 'Team member',
            },
            { label: 'Status', value: selected.status || 'recorded' },
          ],
          actions: ctx.readOnlyActor
            ? []
            : [{ id: 'refresh', label: 'Refresh trail', tone: 'quiet' }],
        }
      : null;

  return {
    headline: face.count !== null ? String(face.count) : undefined,
    statusPill: face.unit,
    lens: isSummary ? undefined : { chips: AUDIT_LENS_CHIPS, activeId: lensId },
    listTitle: 'Audit receipts',
    items,
    selectedId: activeId,
    detail,
    handlers: {
      onSelectChip: (ev) => {
        if (ev.groupId === 'lens') setLensId(ev.chipId);
      },
      onSelectItem: (id) => setSelectedId(id),
      onAction: (ev) => {
        if (ev.actionId === 'refresh') read.retry();
      },
    },
    zeroLine: lensId === 'all' ? face.line : 'No audit receipts match this filter.',
  };
}

export const auditCard: FinanceCardModule = {
  card: defineReportingCard('audit', 'Audit trail', 'accounts-and-payroll'),
  icon: History,
  popup: {
    size: 'wide',
    sentence: 'Immutable database receipts for every change across the seven finance tables.',
    source: 'Written by database triggers into audit_logs as each change happens.',
  },
  useCardState: useAuditState,
  stencil: { kind: 'feed', useModel: useAuditFeed },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useAuditExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};
