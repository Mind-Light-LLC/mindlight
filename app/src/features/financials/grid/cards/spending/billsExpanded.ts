/**
 * Expanded action-queue model for `bills` (vendor invoices).
 * Routes bill approvals through `financialsApi.approveInvoice` and payment marking through
 * `financialsApi.markInvoicePaid`, honoring the organization's dual-control approval policy
 * (default >= $5,000 requires 2 approvers).
 */
import { useMemo, useState } from 'react';
import { financialsApi } from '@api';
import { statusAfterDecision } from '@api/domains/approvals';
import {
  clampStencilText,
  compactSlotMoney,
  type ActionQueueModel,
  type ExpandedAction,
  type ExpandedStencilContext,
} from '@features/widgets';
import type { InvoiceRecord } from '../../../tabs/spending/VendorsInvoicesSection/types';
import { useFinanceCardData } from '../../financeCardData';
import { dueLabel } from './billsFace';
import { orgDisplayName, useDualControlPolicy } from './spendingQueueExpanded';
import {
  buildVendorPaymentEmailDraft,
  fmtMinorCents,
  openFinanceSidePortalDraft,
} from './spendingWorkbenchesModel';

const OWED_BILL_STATUSES = new Set(['draft', 'pending', 'approved', 'scheduled']);

type BillLens = 'owed' | 'pending' | 'approved' | 'all';

export function useBillsExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const data = useFinanceCardData();
  const policy = useDualControlPolicy(data.nonprofitId, 'invoice');
  const [lens, setLens] = useState<BillLens>('owed');
  const [statusOverrides, setStatusOverrides] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const bills = useMemo<InvoiceRecord[]>(
    () =>
      (data.invoices.rows ?? []).map((bill) => ({
        ...bill,
        status: (statusOverrides[bill.id] ?? bill.status) as InvoiceRecord['status'],
      })),
    [data.invoices.rows, statusOverrides],
  );

  if (data.invoices.status === 'loading') {
    return { loading: true, kpis: [], rows: [], zeroLine: 'Loading vendor bills.' };
  }
  if (data.invoices.status === 'error') {
    return {
      error: 'Vendor bills could not be loaded.',
      kpis: [],
      rows: [],
      zeroLine: 'Vendor bills could not be loaded.',
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  const owed = bills.filter((bill) => OWED_BILL_STATUSES.has(bill.status));
  const pending = bills.filter((bill) => bill.status === 'pending' || bill.status === 'draft');
  const overdue = owed.filter((bill) =>
    Boolean(bill.due_date && bill.due_date.slice(0, 10) < today),
  );
  const owedCents = owed.reduce((sum, bill) => sum + (Number(bill.amount) || 0), 0);

  const filtered =
    lens === 'pending'
      ? pending
      : lens === 'approved'
        ? bills.filter((bill) => bill.status === 'approved' || bill.status === 'scheduled')
        : lens === 'owed'
          ? owed
          : bills;

  const summary = ctx.visibility === 'summary';
  const kpis = [
    { label: 'Total owed', value: compactSlotMoney(owedCents / 100, 'header') },
    { label: 'Needs approval', value: String(pending.length) },
    { label: 'Past due', value: String(overdue.length) },
  ];

  const rows: ActionQueueModel['rows'] = summary
    ? owed.length > 0
      ? [
          {
            id: 'summary-bills',
            primary: 'Open vendor bills',
            secondary: `${owed.length} owed · ${pending.length} waiting for approval`,
            chip: overdue.length > 0 ? `${overdue.length} past due` : 'On schedule',
            amount: compactSlotMoney(owedCents / 100, 'pill'),
            actions: [],
          },
        ]
      : []
    : filtered.slice(0, 20).map((bill) => {
        const vendor =
          bill.vendors?.name?.trim() ||
          bill.description?.trim() ||
          bill.invoice_number?.trim() ||
          'Vendor bill';
        const cents = Number(bill.amount) || 0;
        const amtText = fmtMinorCents(cents, bill.currency ?? 'USD');
        const needsDual = cents >= policy.thresholdCents;
        const dueStr = bill.due_date
          ? dueLabel(bill.due_date.slice(0, 10), 'short')
          : 'No due date';
        const isPastDue = Boolean(
          bill.due_date &&
          bill.due_date.slice(0, 10) < today &&
          OWED_BILL_STATUSES.has(bill.status),
        );
        const chip =
          bill.status === 'paid'
            ? 'Paid'
            : isPastDue
              ? 'Past due'
              : bill.status === 'pending' || bill.status === 'draft'
                ? needsDual
                  ? 'Dual control'
                  : 'Needs approval'
                : 'Approved';
        const rowActions: ExpandedAction[] = [];
        if (bill.status === 'pending' || bill.status === 'draft') {
          const dualNote = needsDual
            ? ` Requires ${policy.requiredApprovals} approvers (at or above ${fmtMinorCents(policy.thresholdCents, 'USD')}).`
            : '';
          rowActions.push({
            id: 'approve',
            label: 'Approve',
            tone: 'primary',
            disabled: busyId === bill.id,
            confirm: {
              prompt: `Approve bill of ${amtText} to ${vendor}?${dualNote}`,
              confirmLabel: 'Approve bill',
            },
          });
        } else if (bill.status === 'approved' || bill.status === 'scheduled') {
          rowActions.push({
            id: 'mark-paid',
            label: 'Mark paid',
            tone: 'primary',
            disabled: busyId === bill.id,
            confirm: {
              prompt: `Mark bill of ${amtText} to ${vendor} as paid?`,
              confirmLabel: 'Mark paid',
            },
          });
        } else {
          rowActions.push({ id: 'paid', label: 'Paid', tone: 'done', disabled: true });
        }
        rowActions.push({ id: 'email', label: 'Vendor note', tone: 'quiet' });
        return {
          id: bill.id,
          primary: clampStencilText(vendor, 'rowTitle'),
          secondary: clampStencilText(
            [bill.invoice_number || null, `Due ${dueStr}`].filter(Boolean).join(' · '),
            'rowTitle',
          ),
          chip: clampStencilText(chip, 'chip'),
          amount: compactSlotMoney(cents / 100, 'pill'),
          handoffNote:
            needsDual && (bill.status === 'pending' || bill.status === 'draft')
              ? `${policy.requiredApprovals} approvers >= ${compactSlotMoney(policy.thresholdCents / 100, 'pill')}`
              : undefined,
          actions: rowActions,
        };
      });

  const onAction = async (event: { actionId: string; itemId?: string }) => {
    if (ctx.readOnlyActor || !event.itemId) return;
    const bill = bills.find((item) => item.id === event.itemId);
    if (!bill) return;
    setActionError(null);
    if (event.actionId === 'email') {
      openFinanceSidePortalDraft(
        buildVendorPaymentEmailDraft(bill, '', orgDisplayName(data)),
        ctx.collapse,
      );
      return;
    }
    setBusyId(bill.id);
    try {
      if (event.actionId === 'approve') {
        if (!data.nonprofitId) {
          setActionError('Could not approve bill: no organization is loaded.');
          return;
        }
        const res = await financialsApi.approveInvoice(data.nonprofitId, bill.id);
        if (res.error || !res.data) {
          setActionError(res.error?.message || 'Could not approve bill.');
          return;
        }
        const state = res.data;
        setStatusOverrides((prev) => ({
          ...prev,
          [bill.id]: statusAfterDecision(state, 'pending'),
        }));
        setStatusNote(
          state.approved
            ? 'Bill approved'
            : `${state.approval_count} of ${state.required_approvals} approvals`,
        );
        data.invoices.retry();
        ctx.onDataMutated?.(['bills', 'runway', 'waiting']);
      } else if (event.actionId === 'mark-paid') {
        if (typeof financialsApi.markInvoicePaid === 'function') {
          const res = await financialsApi.markInvoicePaid(bill.id);
          if (res?.error) {
            setActionError(
              (res.error as { message?: string }).message || 'Could not mark bill paid.',
            );
            return;
          }
        }
        setStatusOverrides((prev) => ({ ...prev, [bill.id]: 'paid' }));
        setStatusNote('Marked paid');
        data.invoices.retry();
        ctx.onDataMutated?.(['bills', 'runway', 'spending']);
      }
    } catch (err) {
      setActionError((err as Error)?.message || 'Bill action failed.');
    } finally {
      setBusyId(null);
    }
  };

  return {
    headline: compactSlotMoney(owedCents / 100, 'header'),
    statusPill: clampStencilText(
      statusNote ?? (owed.length > 0 ? `${owed.length} owed` : 'All paid'),
      'chip',
    ),
    error: actionError ?? undefined,
    lens: {
      activeId: lens,
      chips: [
        { id: 'owed', label: 'Owed' },
        { id: 'pending', label: 'Needs approval' },
        { id: 'approved', label: 'Ready to pay' },
        { id: 'all', label: 'All bills' },
      ],
    },
    kpis,
    rows,
    zeroLine: 'No vendor bills are owed right now.',
    handlers: {
      onSelectChip: (ev) => {
        if (ev.groupId === 'lens') setLens(ev.chipId as BillLens);
      },
      onAction,
    },
  };
}
