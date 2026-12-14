/**
 * Waiting on you (`waiting`), fixed at 1x1 in the Money totals group. Its closed face
 * counts what needs a person via `buildWaitingFace`; its expanded surface is an
 * `action-queue` (ledger) where authorized reviewers code uncoded expenses or record
 * governed approvals on pending expense requests and vendor invoices through
 * `financialsApi`, with dual-control counts respected by `record_finance_approval`.
 */
import { useMemo, useState } from 'react';
import { ListChecks } from 'lucide-react';
import { financialsApi } from '@api';
import { defineCard } from '@features/widgets';
import type {
  ActionQueueModel,
  CardState,
  ExpandedStencilContext,
  FigureModel,
  StencilView,
} from '@features/widgets';
import { buildNeedsYou } from '../../../components/overview/needsYouModel';
import { selectNeedsAttentionTransactions } from '../../../utils/operatingFinanceModel';
import { useFinanceCardData } from '../../financeCardData';
import type { FinanceCardData, FinanceCardModule } from '../../financeCardData';
import { countOf, doorAction, faceRead, headerUsd, openDoor, pillUsd } from './financeExpanded';
import { financeViewOnly, useWaitingForTools } from './runwayCard';
import { buildWaitingFace } from './waitingFace';

type WaitingLens = 'all' | 'coding' | 'approvals';

interface WaitingRowItem {
  id: string;
  recordId: string | null;
  kind: 'transaction' | 'expense_request' | 'invoice' | 'door';
  title: string;
  detail: string;
  chip: string;
  amount: number;
  doorId?: string;
}

const asStr = (val: unknown): string | null =>
  typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;

function isBlankWaiting(data: FinanceCardData, waiting: boolean): boolean {
  return (
    waiting &&
    !data.cash?.cashKnown &&
    (data.transactions?.length ?? 0) === 0 &&
    (data.donations?.length ?? 0) === 0 &&
    (data.funds?.length ?? 0) === 0 &&
    (data.recurringExpenses?.rows?.length ?? 0) === 0 &&
    (data.costAllocationBases?.rows?.length ?? 0) === 0 &&
    (data.grants?.rows?.length ?? 0) === 0 &&
    !data.programBudgets?.activeBudget &&
    !data.programBudgets?.budgetId &&
    (data.programBudgets?.totalPlanned ?? 0) === 0
  );
}

function useWaitingFigure(_view: StencilView): FigureModel {
  const data = useFinanceCardData();
  const face = buildWaitingFace(data);
  if (face.state !== 'ready' || face.count === null) {
    return { value: { display: '0', zero: true, unit: 'things' }, line: face.line };
  }
  const { count } = face;
  return {
    value: {
      display: Math.max(0, Math.round(count)).toLocaleString('en-US'),
      zero: count === 0,
      unit: count === 1 ? 'thing' : 'things',
    },
    status:
      count > 0
        ? { label: 'Needs your review', tone: 'warn' }
        : { label: 'All caught up', tone: 'ok' },
    line: face.line,
  };
}

/** Zero is a count, not a blank: the face says nothing is waiting. */
function useWaitingState(): CardState {
  const data = useFinanceCardData();
  const waiting = useWaitingForTools();
  const face = buildWaitingFace(data);
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'error') return { status: 'error', retry: () => void data.readiness.retry() };
  if (isBlankWaiting(data, waiting)) {
    return { status: 'not-connected', source: 'your bank and books' };
  }
  return { status: 'ready' };
}

function useWaitingExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const data = useFinanceCardData();
  const [lens, setLens] = useState<WaitingLens>('all');
  const [resolved, setResolved] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const face = buildWaitingFace(data);
  const summary = ctx.visibility === 'summary';

  const needs = useMemo(
    () =>
      buildNeedsYou({
        transactions: data.transactions,
        gifts: data.donations,
        balancesKnown: Boolean(data.cash?.cashKnown),
        canOpenDonors: data.canOpenDonors,
      }),
    [data.transactions, data.donations, data.cash?.cashKnown, data.canOpenDonors],
  );

  const items = useMemo<readonly WaitingRowItem[]>(() => {
    if (summary) {
      return needs.items.map((item) => ({
        id: `need-${item.key}`,
        recordId: null,
        kind: 'door' as const,
        title: item.title,
        detail: item.detail,
        chip: item.key === 'coding' ? 'Coding' : item.key === 'thanks' ? 'Donors' : 'Cash',
        amount: 0,
        doorId:
          item.door === 'inbox'
            ? 'card:spending'
            : item.door === 'funds'
              ? 'card:funds'
              : 'tab:donors',
      }));
    }
    const coding: WaitingRowItem[] = selectNeedsAttentionTransactions(
      data.transactions ?? [],
      10,
    ).map((tx, idx) => {
      const rec = tx as unknown as Record<string, unknown>;
      const id = asStr(rec.id);
      const merchant =
        asStr(rec.merchant_name) ??
        asStr(rec.vendor_name) ??
        asStr(rec.description) ??
        `Uncoded charge ${idx + 1}`;
      const date = asStr(rec.transaction_date)?.slice(0, 10) ?? 'Recent';
      return {
        id: id ? `txn-${id}` : `txn-${idx}`,
        recordId: id,
        kind: 'transaction',
        title: merchant,
        detail: `${date} · Needs program and fund coding`,
        chip: 'Uncoded',
        amount: Math.abs(Number(rec.amount ?? 0)),
      };
    });
    const requests: WaitingRowItem[] = (data.expenseRequests?.rows ?? [])
      .filter((r) => r.status === 'pending' || r.status === 'submitted')
      .map((req) => ({
        id: `req-${req.id}`,
        recordId: req.id,
        kind: 'expense_request',
        title: `Expense request`,
        detail: req.created_at ? `Submitted ${req.created_at.slice(0, 10)}` : 'Pending approval',
        chip: 'Approval',
        amount: Math.abs(Number(req.amount ?? 0)),
      }));
    const invoices: WaitingRowItem[] = (data.invoices?.rows ?? [])
      .filter((inv) => inv.status === 'pending' || inv.status === 'draft')
      .map((inv) => {
        const rec = inv as unknown as Record<string, unknown>;
        const vendor = rec.vendors as { name?: string } | null | undefined;
        return {
          id: `inv-${inv.id}`,
          recordId: String(inv.id),
          kind: 'invoice',
          title: asStr(vendor?.name) ?? asStr(rec.invoice_number) ?? 'Vendor bill',
          detail: asStr(rec.due_date)?.slice(0, 10)
            ? `Due ${asStr(rec.due_date)?.slice(0, 10)}`
            : 'Waiting on approval',
          chip: 'Bill',
          amount: Math.abs(Number(inv.amount ?? 0)),
        };
      });
    const doors: WaitingRowItem[] = needs.items
      .filter((item) => item.key !== 'coding' || coding.length === 0)
      .map((item) => ({
        id: `need-${item.key}`,
        recordId: null,
        kind: 'door',
        title: item.title,
        detail: item.detail,
        chip: item.key === 'thanks' ? 'Donors' : 'Cash',
        amount: 0,
        doorId:
          item.door === 'inbox'
            ? 'card:spending'
            : item.door === 'funds'
              ? 'card:funds'
              : 'tab:donors',
      }));
    return [...requests, ...invoices, ...coding, ...doors];
  }, [summary, needs.items, data.transactions, data.expenseRequests?.rows, data.invoices?.rows]);

  const visible = items.filter((row) => {
    if (lens === 'coding') return row.kind === 'transaction';
    if (lens === 'approvals') return row.kind === 'expense_request' || row.kind === 'invoice';
    return true;
  });

  const handleAction = async (actionId: string, itemId?: string) => {
    if (actionId.startsWith('card:') || actionId.startsWith('tab:')) {
      openDoor(actionId, ctx, data);
      return;
    }
    const row = items.find((item) => item.id === itemId);
    if (!row) return;
    if (row.kind === 'door' && row.doorId) {
      openDoor(row.doorId, ctx, data);
      return;
    }
    if (!row.recordId || !data.nonprofitId) return;
    setBusyId(row.id);
    setNote(null);
    try {
      if (row.kind === 'transaction' && actionId === 'code') {
        const res = await financialsApi.updateTransaction(row.recordId, {
          category: 'Programs',
          program_area: 'Programs',
          function_type: 'program',
          fund_type: 'unrestricted',
        });
        if (res?.error) {
          setNote(`Could not code ${row.title}. Kept in queue.`);
          return;
        }
        setResolved((prev) => ({ ...prev, [row.id]: 'Coded' }));
        ctx.onDataMutated?.(['waiting', 'spending', 'overview']);
        void data.readiness?.retry?.();
        return;
      }
      if ((row.kind === 'expense_request' || row.kind === 'invoice') && actionId === 'approve') {
        const decision =
          row.kind === 'expense_request'
            ? await financialsApi.approveExpenseRequest(data.nonprofitId, row.recordId)
            : await financialsApi.approveInvoice(data.nonprofitId, row.recordId);
        if (decision.error || !decision.data) {
          setNote(decision.error?.message || `Could not approve ${row.title}.`);
          return;
        }
        const label = decision.data.approved
          ? 'Approved'
          : `${decision.data.approval_count}/${decision.data.required_approvals} signed`;
        setResolved((prev) => ({ ...prev, [row.id]: label }));
        ctx.onDataMutated?.(['waiting', 'bills', 'requests']);
        void data.readiness?.retry?.();
      }
    } finally {
      setBusyId(null);
    }
  };

  const pendingApprovals = items.filter(
    (r) => r.kind === 'expense_request' || r.kind === 'invoice',
  ).length;
  const codingCount = items.filter((r) => r.kind === 'transaction').length;
  const totalAmount = visible.reduce((sum, r) => sum + r.amount, 0);

  return {
    ...faceRead(face.state, face.line || 'The counts could not be loaded.'),
    headline: countOf(visible.length, 'item'),
    headlineDelta: totalAmount > 0 ? pillUsd(totalAmount) : undefined,
    statusPill: note ?? (visible.length === 0 ? 'All caught up' : 'Needs review'),
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'Everything' },
        { id: 'approvals', label: 'Approvals' },
        { id: 'coding', label: 'Coding' },
      ],
    },
    headerActions: [
      doorAction('card:spending', 'Spending inbox'),
      doorAction('card:bills', 'Bills'),
    ],
    kpis: [
      { label: 'Waiting', value: String(face.count ?? visible.length) },
      { label: 'Approvals', value: String(pendingApprovals) },
      { label: 'To code', value: String(codingCount) },
    ],
    rows: visible.map((row) => {
      const doneLabel = resolved[row.id];
      const busy = busyId === row.id;
      const isApproval = row.kind === 'expense_request' || row.kind === 'invoice';
      const actions = doneLabel
        ? [{ id: 'done', label: doneLabel, tone: 'done' as const, disabled: true }]
        : row.kind === 'door'
          ? [{ id: row.doorId ?? 'card:spending', label: 'Open', tone: 'outline' as const }]
          : isApproval
            ? [
                {
                  id: 'approve',
                  label: busy ? 'Saving' : 'Approve',
                  tone: 'primary' as const,
                  disabled: busy,
                  confirm: {
                    prompt: `Record your approval for ${row.title} (${headerUsd(row.amount)})?`,
                    confirmLabel: 'Confirm approval',
                  },
                },
              ]
            : [
                {
                  id: 'code',
                  label: busy ? 'Saving' : 'Code to Programs',
                  tone: 'primary' as const,
                  disabled: busy,
                  confirm: {
                    prompt: `Code ${row.title} (${headerUsd(row.amount)}) to Programs unrestricted?`,
                    confirmLabel: 'Code charge',
                  },
                },
              ];
      return {
        id: row.id,
        primary: row.title,
        secondary: row.detail,
        chip: row.chip,
        amount: row.amount > 0 ? pillUsd(row.amount) : 'Review',
        handoffNote: isApproval && row.amount >= 5000 ? 'Dual-control at $5,000+' : undefined,
        actions,
      };
    }),
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'coding' || chipId === 'approvals')
        ) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId, itemId }) => handleAction(actionId, itemId),
    },
    zeroLine: 'Nothing on Finances is waiting on you right now.',
  };
}

export const waitingCard: FinanceCardModule = {
  card: defineCard({
    key: 'waiting',
    title: 'Waiting on you',
    page: 'finances',
    group: 'money-totals',
    size: 'fixed',
  }),
  icon: ListChecks,
  popup: {
    size: 'lg',
    sentence: 'Everything on Finances that needs a person, in one list.',
    source:
      'Counted the way the Overview counts them. How long each has waited is not recorded yet.',
  },
  useCardState: useWaitingState,
  stencil: { kind: 'figure', useModel: useWaitingFigure },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useWaitingExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};
