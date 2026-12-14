/**
 * Expanded action-queue model for `requests` (team expense requests).
 * Routes approvals through `financialsApi.approveExpenseRequest` and change requests through
 * `financialsApi.updateExpenseRequest`, enforcing the dual-control threshold ($5,000 default).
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
import { REVIEWABLE_STATUSES } from '../../../tabs/spending/expense-requests-section/helpers';
import { useFinanceCardData } from '../../financeCardData';
import { buildSpendDecisionNoteDraft, type WorkbenchRequestRow } from './payrollRequestsModel';
import { orgDisplayName, useDualControlPolicy } from './spendingQueueExpanded';
import { fmtMinorCents, openFinanceSidePortalDraft } from './spendingWorkbenchesModel';

type RequestLens = 'waiting' | 'all';

function formatRecordedDate(iso?: string): string {
  if (!iso) return 'Recorded recently';
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return 'Recorded recently';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function useRequestsExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const data = useFinanceCardData();
  const policy = useDualControlPolicy(data.nonprofitId, 'expense_request');
  const [lens, setLens] = useState<RequestLens>('waiting');
  const [statusUpdates, setStatusUpdates] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const requests = useMemo<WorkbenchRequestRow[]>(
    () =>
      ((data.expenseRequests.rows ?? []) as WorkbenchRequestRow[]).map((req) =>
        statusUpdates[req.id] ? { ...req, status: statusUpdates[req.id] } : req,
      ),
    [data.expenseRequests.rows, statusUpdates],
  );

  if (data.expenseRequests.status === 'loading') {
    return { loading: true, kpis: [], rows: [], zeroLine: 'Loading expense requests.' };
  }
  if (data.expenseRequests.status === 'error') {
    return {
      error: 'Expense requests could not be loaded.',
      kpis: [],
      rows: [],
      zeroLine: 'Expense requests could not be loaded.',
    };
  }

  const waiting = requests.filter((req) => REVIEWABLE_STATUSES.has(req.status));
  const waitingCents = waiting.reduce((sum, req) => sum + (Number(req.amount) || 0), 0);
  const visible = lens === 'waiting' ? waiting : requests;
  const summary = ctx.visibility === 'summary';

  const kpis = [
    { label: 'Waiting total', value: compactSlotMoney(waitingCents / 100, 'header') },
    { label: 'Needs decision', value: String(waiting.length) },
    { label: 'Dual-control at', value: compactSlotMoney(policy.thresholdCents / 100, 'header') },
  ];

  const rows: ActionQueueModel['rows'] = summary
    ? waiting.length > 0
      ? [
          {
            id: 'summary-requests',
            primary: 'Pending expense requests',
            secondary: `${waiting.length} waiting for approval`,
            chip: 'Needs approval',
            amount: compactSlotMoney(waitingCents / 100, 'pill'),
            actions: [],
          },
        ]
      : []
    : visible.slice(0, 20).map((req) => {
        const label = req.description?.trim() || 'Expense request';
        const cents = Number(req.amount) || 0;
        const amtText = fmtMinorCents(cents, 'USD');
        const reviewable = REVIEWABLE_STATUSES.has(req.status);
        const needsDual = cents >= policy.thresholdCents;
        const chip = reviewable
          ? needsDual
            ? 'Dual control'
            : 'Needs approval'
          : req.status === 'approved'
            ? 'Approved'
            : req.status;
        const rowActions: ExpandedAction[] = [];
        if (reviewable) {
          const dualNote = needsDual
            ? ` Requires ${policy.requiredApprovals} approvers (at or above ${fmtMinorCents(policy.thresholdCents, 'USD')}).`
            : '';
          rowActions.push(
            {
              id: 'approve',
              label: 'Approve',
              tone: 'primary',
              disabled: busyId === req.id,
              confirm: {
                prompt: `Approve expense request "${label}" for ${amtText}?${dualNote}`,
                confirmLabel: 'Approve request',
              },
            },
            {
              id: 'changes',
              label: 'Request changes',
              tone: 'outline',
              disabled: busyId === req.id,
              confirm: {
                prompt: `Request changes on "${label}" (${amtText})?`,
                confirmLabel: 'Request changes',
              },
            },
          );
        } else {
          rowActions.push({
            id: 'done',
            label: req.status === 'approved' ? 'Approved' : 'Reviewed',
            tone: 'done',
            disabled: true,
          });
        }
        rowActions.push({ id: 'note', label: 'Decision note', tone: 'quiet' });
        return {
          id: req.id,
          primary: clampStencilText(label, 'rowTitle'),
          secondary: clampStencilText(
            [req.category || 'Reimbursement', formatRecordedDate(req.created_at)]
              .filter(Boolean)
              .join(' · '),
            'rowTitle',
          ),
          chip: clampStencilText(chip, 'chip'),
          amount: compactSlotMoney(cents / 100, 'pill'),
          handoffNote:
            reviewable && needsDual
              ? `${policy.requiredApprovals} approvers >= ${compactSlotMoney(policy.thresholdCents / 100, 'pill')}`
              : undefined,
          actions: rowActions,
        };
      });

  const onAction = async (event: { actionId: string; itemId?: string }) => {
    if (ctx.readOnlyActor || !event.itemId) return;
    const req = requests.find((item) => item.id === event.itemId);
    if (!req) return;
    setActionError(null);
    if (event.actionId === 'note') {
      openFinanceSidePortalDraft(
        buildSpendDecisionNoteDraft(req, '', orgDisplayName(data)),
        ctx.collapse,
      );
      return;
    }
    setBusyId(req.id);
    try {
      if (event.actionId === 'approve') {
        if (!data.nonprofitId) {
          setActionError('Could not approve request: no organization is loaded.');
          return;
        }
        const res = await financialsApi.approveExpenseRequest(data.nonprofitId, req.id);
        if (res.error || !res.data) {
          setActionError(res.error?.message || 'Could not approve request.');
          return;
        }
        const state = res.data;
        setStatusUpdates((prev) => ({
          ...prev,
          [req.id]: statusAfterDecision(state, 'submitted'),
        }));
        setStatusNote(
          state.approved
            ? 'Request approved'
            : `${state.approval_count} of ${state.required_approvals} approvals`,
        );
        data.expenseRequests.retry();
        ctx.onDataMutated?.(['requests', 'waiting', 'spending']);
      } else if (event.actionId === 'changes') {
        if (typeof financialsApi.updateExpenseRequest === 'function') {
          const res = await financialsApi.updateExpenseRequest(req.id, {
            status: 'under_review',
            review_notes: 'Changes requested prior to approval',
          });
          if (res?.error) {
            setActionError(
              (res.error as { message?: string }).message || 'Could not request changes.',
            );
            return;
          }
        }
        setStatusUpdates((prev) => ({ ...prev, [req.id]: 'under_review' }));
        setStatusNote('Changes requested');
        data.expenseRequests.retry();
        ctx.onDataMutated?.(['requests', 'waiting']);
      }
    } catch (err) {
      setActionError((err as Error)?.message || 'Request action failed.');
    } finally {
      setBusyId(null);
    }
  };

  return {
    headline: compactSlotMoney(waitingCents / 100, 'header'),
    statusPill: clampStencilText(
      statusNote ?? (waiting.length > 0 ? `${waiting.length} waiting` : 'All clear'),
      'chip',
    ),
    error: actionError ?? undefined,
    lens: {
      activeId: lens,
      chips: [
        { id: 'waiting', label: 'Needs approval' },
        { id: 'all', label: 'All requests' },
      ],
    },
    kpis,
    rows,
    zeroLine: 'Nothing is waiting for an approval.',
    handlers: {
      onSelectChip: (ev) => {
        if (ev.groupId === 'lens') setLens(ev.chipId as RequestLens);
      },
      onAction,
    },
  };
}
