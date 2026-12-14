/**
 * Expanded action-queue model hooks for Proof-Lock disbursement request cards:
 * - client-disbursement-requests -> action-queue (ledger)
 * - at-clawback-risk -> action-queue (ledger)
 * - waiting-on-you -> action-queue (compact)
 */
import { useState } from 'react';
import {
  clampStencilText,
  compactSlotMoney,
  type ActionQueueModel,
  type ExpandedAction,
  type ExpandedStencilContext,
} from '@features/widgets';
import { useDisbursementsData } from '../DisbursementsDataContext';
import type { DisbursementRequestRowView } from '../disbursementsGuards';
import { buildApprovalConfirm } from './disbursementCardShared';

const MUTATED_REQUEST_KEYS = [
  'client-disbursement-requests',
  'waiting-on-you',
  'at-clawback-risk',
  'approval-trail',
] as const;

function buildRequestRowActions(
  row: DisbursementRequestRowView,
  approvingId: string | null,
): readonly ExpandedAction[] {
  if (!row.canRelease || row.selfApprovalBlocked) {
    return [{ id: 'locked', label: 'Locked', tone: 'quiet', disabled: true }];
  }
  const busy = approvingId === row.id;
  return [
    {
      id: 'approve',
      label: busy ? 'Approving...' : 'Approve payment',
      tone: 'primary',
      disabled: busy,
      confirm: buildApprovalConfirm(row),
    },
  ];
}

export function useClientRequestsExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const { state, errorMessage, model, approvingId, actionError, openReviewModal, approveRequest } =
    useDisbursementsData();
  const [lensId, setLensId] = useState<'all' | 'ready' | 'blocked'>('all');
  const summary = ctx.visibility === 'summary';
  const loading = state === 'loading';
  const error =
    state === 'error'
      ? (errorMessage ?? 'Disbursements could not be loaded.')
      : (actionError ?? undefined);

  if (!model) {
    return {
      loading,
      error,
      kpis: [],
      rows: [],
      zeroLine: 'No staged client assistance requests right now.',
    };
  }

  const allRows = model.allStagedRequestRows;
  const filtered =
    lensId === 'ready'
      ? allRows.filter((r) => r.lockState === 'ready')
      : lensId === 'blocked'
        ? allRows.filter((r) => r.lockState === 'blocked')
        : allRows;

  const rows: ActionQueueModel['rows'] = summary
    ? model.stagedCount > 0
      ? [
          {
            id: 'summary-ready',
            primary: 'Ready for second Finance approver',
            secondary: `${model.readyCount} ${model.readyCount === 1 ? 'request' : 'requests'} cleared Proof-Lock`,
            chip: 'Ready',
            amount: compactSlotMoney(model.stagedDollars, 'pill'),
            actions: [],
          },
          ...(model.blockedCount > 0
            ? [
                {
                  id: 'summary-blocked',
                  primary: 'Blocked by Proof-Lock',
                  secondary: `${model.blockedCount} ${model.blockedCount === 1 ? 'request' : 'requests'} missing proof, checklist, or W-9`,
                  chip: 'Blocked',
                  amount: String(model.blockedCount),
                  actions: [],
                },
              ]
            : []),
        ]
      : []
    : filtered.map((row) => ({
        id: row.id,
        primary: row.payeeForResident,
        secondary: `${row.fundName} · Requested by ${row.requesterName ?? row.requesterInitials} · ${row.proofOrBlockText}`,
        chip: row.lockChipLabel,
        amount: row.amountFormatted,
        handoffNote: row.selfApprovalBlocked
          ? '2nd approver required'
          : row.releaseBlockedReason
            ? clampStencilText(row.releaseBlockedReason, 'eyebrow')
            : undefined,
        actions: buildRequestRowActions(row, approvingId),
      }));

  return {
    loading,
    error,
    headline: compactSlotMoney(model.stagedDollars, 'header'),
    statusPill: `${model.stagedCount} staged`,
    lens: summary
      ? undefined
      : {
          chips: [
            { id: 'all', label: 'All' },
            { id: 'ready', label: 'Ready' },
            { id: 'blocked', label: 'Blocked' },
          ],
          activeId: lensId,
        },
    headerActions: summary
      ? undefined
      : [{ id: 'review', label: 'Review payments', tone: 'outline' }],
    kpis: [
      { label: 'Staged total', value: compactSlotMoney(model.stagedDollars, 'pill') },
      { label: 'Ready', value: String(model.readyCount) },
      { label: 'Blocked', value: String(model.blockedCount) },
    ],
    rows,
    zeroLine: 'No staged client assistance requests right now.',
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'ready' || chipId === 'blocked')
        ) {
          setLensId(chipId);
        }
      },
      onAction: async ({ actionId, itemId }) => {
        if (ctx.readOnlyActor) return;
        if (actionId === 'review') {
          ctx.collapse();
          openReviewModal(itemId ?? ctx.initialFilter?.item);
          return;
        }
        if (actionId === 'approve' && itemId) {
          const ok = await approveRequest(itemId);
          if (ok) ctx.onDataMutated?.(MUTATED_REQUEST_KEYS);
        }
      },
    },
  };
}

export function useAtClawbackRiskExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const { state, errorMessage, model, openReviewModal } = useDisbursementsData();
  const summary = ctx.visibility === 'summary';
  const loading = state === 'loading';
  const error =
    state === 'error' ? (errorMessage ?? 'Clawback risk could not be loaded.') : undefined;

  if (!model) {
    return {
      loading,
      error,
      kpis: [],
      rows: [],
      zeroLine: 'No payments face proof-expiry clawback.',
    };
  }

  const expiringRows = model.allStagedRequestRows.filter(
    (r) => r.blockingReasons.includes('expired_or_missing_proof') || r.lockState === 'blocked',
  );

  const rows: ActionQueueModel['rows'] = summary
    ? model.clawbackPaymentCount > 0
      ? [
          {
            id: 'clawback-summary',
            primary: 'Payments with expiring proof',
            secondary: `${model.clawbackPaymentCount} ${model.clawbackPaymentCount === 1 ? 'payment' : 'payments'} need refreshed proof before grant close`,
            chip: 'Proof expiring',
            amount: compactSlotMoney(model.clawbackDollars, 'pill'),
            actions: [],
          },
        ]
      : []
    : expiringRows.length > 0
      ? expiringRows.map((row) => ({
          id: row.id,
          primary: row.payeeForResident,
          secondary: `${row.fundName} · ${row.proofOrBlockText}`,
          chip: 'Proof expiring',
          amount: row.amountFormatted,
          actions: [{ id: 'review', label: 'Review', tone: 'outline' }],
        }))
      : model.clawbackPaymentCount > 0
        ? [
            {
              id: 'clawback-aggregate',
              primary: 'Payments facing proof expiry',
              secondary: `${model.clawbackPaymentCount} ${model.clawbackPaymentCount === 1 ? 'payment' : 'payments'} expire before grant period end`,
              chip: 'Proof expiring',
              amount: compactSlotMoney(model.clawbackDollars, 'pill'),
              actions: [{ id: 'review', label: 'Review payments', tone: 'outline' }],
            },
          ]
        : [];

  return {
    loading,
    error,
    headline: compactSlotMoney(model.clawbackDollars, 'header'),
    statusPill: model.clawbackPaymentCount > 0 ? 'Proof expiring' : 'Protected',
    headerActions: summary
      ? undefined
      : [{ id: 'review', label: 'Review payments', tone: 'outline' }],
    kpis: [
      { label: 'At risk', value: compactSlotMoney(model.clawbackDollars, 'pill') },
      { label: 'Payments', value: String(model.clawbackPaymentCount) },
    ],
    rows,
    zeroLine: 'All staged and recent payments have valid proof through the grant window.',
    handlers: {
      onAction: ({ actionId, itemId }) => {
        if (ctx.readOnlyActor) return;
        if (actionId === 'review') {
          ctx.collapse();
          openReviewModal(itemId && itemId !== 'clawback-aggregate' ? itemId : undefined);
        }
      },
    },
  };
}

export function useWaitingOnYouExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const { state, errorMessage, model, approvingId, actionError, openReviewModal, approveRequest } =
    useDisbursementsData();
  const [lensId, setLensId] = useState<'all' | 'ready' | 'self'>('all');
  const summary = ctx.visibility === 'summary';
  const loading = state === 'loading';
  const error =
    state === 'error'
      ? (errorMessage ?? 'Waiting queue could not be loaded.')
      : (actionError ?? undefined);

  if (!model) {
    return {
      loading,
      error,
      kpis: [],
      rows: [],
      zeroLine: 'Nothing is waiting on a second Finance approver.',
    };
  }

  const waitingRows = model.allStagedRequestRows.filter(
    (r) => r.status === 'submitted' || r.status === 'draft',
  );
  const filtered =
    lensId === 'ready'
      ? waitingRows.filter((r) => r.canRelease && !r.selfApprovalBlocked)
      : lensId === 'self'
        ? waitingRows.filter((r) => r.selfApprovalBlocked)
        : waitingRows;

  const rows: ActionQueueModel['rows'] = summary
    ? model.waitingCount > 0
      ? [
          {
            id: 'waiting-summary',
            primary: 'Payments waiting for Finance approval',
            secondary: `${model.waitingReadyCount} ready for release`,
            chip: 'Second approver',
            amount: compactSlotMoney(model.waitingDollars, 'pill'),
            actions: [],
          },
        ]
      : []
    : filtered.map((row) => ({
        id: row.id,
        primary: row.payeeForResident,
        secondary: `${row.fundName} · ${row.proofOrBlockText}`,
        chip: row.selfApprovalBlocked ? 'Self-requested' : row.lockChipLabel,
        amount: row.amountFormatted,
        handoffNote: row.selfApprovalBlocked ? 'Needs 2nd approver' : undefined,
        actions: buildRequestRowActions(row, approvingId),
      }));

  return {
    loading,
    error,
    headline: `${model.waitingCount} waiting`,
    statusPill: compactSlotMoney(model.waitingDollars, 'pill'),
    lens: summary
      ? undefined
      : {
          chips: [
            { id: 'all', label: 'All waiting' },
            { id: 'ready', label: 'Ready' },
            { id: 'self', label: 'Requested by you' },
          ],
          activeId: lensId,
        },
    headerActions: summary
      ? undefined
      : [{ id: 'review', label: 'Review payments', tone: 'outline' }],
    kpis: [
      { label: 'Waiting total', value: compactSlotMoney(model.waitingDollars, 'pill') },
      { label: 'Ready for release', value: String(model.waitingReadyCount) },
      ...(summary
        ? []
        : [{ label: 'Need 2nd approver', value: String(model.waitingSelfBlockedCount) }]),
    ],
    rows,
    zeroLine: 'Nothing is waiting on a second Finance approver.',
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens' && (chipId === 'all' || chipId === 'ready' || chipId === 'self')) {
          setLensId(chipId);
        }
      },
      onAction: async ({ actionId, itemId }) => {
        if (ctx.readOnlyActor) return;
        if (actionId === 'review') {
          ctx.collapse();
          openReviewModal(itemId);
          return;
        }
        if (actionId === 'approve' && itemId) {
          const ok = await approveRequest(itemId);
          if (ok) ctx.onDataMutated?.(MUTATED_REQUEST_KEYS);
        }
      },
    },
  };
}
