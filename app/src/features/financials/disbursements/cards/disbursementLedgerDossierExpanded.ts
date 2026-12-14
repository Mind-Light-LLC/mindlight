/**
 * Expanded dossier-split model hooks for Proof-Lock disbursement ledger cards:
 * - payees -> dossier-split
 * - bank-and-books -> dossier-split
 * - approval-trail -> dossier-split
 */
import { useState } from 'react';
import {
  clampStencilText,
  compactSlotMoney,
  type DossierSplitModel,
  type ExpandedStencilContext,
} from '@features/widgets';
import { useDisbursementsData } from '../DisbursementsDataContext';
import { MISSING_W9_BLOCKED_NOTE } from '../disbursementsGuards';

interface PayeeGroup {
  id: string;
  name: string;
  missingW9: boolean;
  stagedCents: number;
  requestCount: number;
  approvedCount: number;
}

export function usePayeesExpanded(ctx: ExpandedStencilContext): DossierSplitModel {
  const { state, errorMessage, model, openReviewModal } = useDisbursementsData();
  const [selectedId, setSelectedId] = useState<string | null>(ctx.initialFilter?.item ?? null);
  const summary = ctx.visibility === 'summary';
  const loading = state === 'loading';
  const error = state === 'error' ? (errorMessage ?? 'Payees could not be loaded.') : undefined;

  if (!model || (model.landlordAndUtilityCount === 0 && model.allStagedRequestRows.length === 0)) {
    return {
      loading,
      error,
      listTitle: 'Payees',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Landlords and utility providers appear once added.',
    };
  }

  const count = model.landlordAndUtilityCount;
  const countLabel = `${count} landlord and utility ${count === 1 ? 'payee' : 'payees'}`;

  if (summary) {
    return {
      loading,
      error,
      headline: String(count),
      statusPill:
        model.missingW9Count > 0 ? `${model.missingW9Count} missing W-9` : 'W-9s verified',
      listTitle: 'Payee summary',
      items: [
        {
          id: 'payees-summary',
          title: countLabel,
          sub: `${model.missingW9Count} missing a W-9`,
          badge: model.missingW9Count > 0 ? 'Missing W-9' : 'Verified',
        },
      ],
      selectedId: 'payees-summary',
      detail: {
        eyebrow: 'W-9 compliance',
        title: countLabel,
        subtitle: MISSING_W9_BLOCKED_NOTE,
        pairs: [
          { label: 'Total payees', value: String(count) },
          { label: 'Missing W-9', value: String(model.missingW9Count) },
        ],
        actions: [],
      },
      zeroLine: 'Landlords and utility providers appear once added.',
    };
  }

  const byName = new Map<string, PayeeGroup>();
  for (const row of model.allStagedRequestRows) {
    const key = row.payeeName.toLowerCase();
    const cur = byName.get(key) ?? {
      id: `payee-${byName.size + 1}`,
      name: row.payeeName,
      missingW9: false,
      stagedCents: 0,
      requestCount: 0,
      approvedCount: 0,
    };
    cur.missingW9 = cur.missingW9 || row.blockingReasons.includes('missing_payee_w9');
    cur.stagedCents += row.amountCents;
    cur.requestCount += 1;
    byName.set(key, cur);
  }
  for (const row of model.approvalTrailRows) {
    const key = row.payeeName.toLowerCase();
    const cur = byName.get(key) ?? {
      id: `payee-${byName.size + 1}`,
      name: row.payeeName,
      missingW9: false,
      stagedCents: 0,
      requestCount: 0,
      approvedCount: 0,
    };
    cur.approvedCount += 1;
    byName.set(key, cur);
  }

  const groups = [...byName.values()];
  const items: DossierSplitModel['items'] =
    groups.length > 0
      ? groups.map((g) => ({
          id: g.id,
          title: g.name,
          sub: `${g.requestCount} staged · ${g.approvedCount} approved`,
          badge: g.missingW9 ? 'Missing W-9' : 'W-9 verified',
        }))
      : [
          {
            id: 'payees-directory',
            title: countLabel,
            sub: `${model.missingW9Count} missing a W-9`,
            badge: model.missingW9Count > 0 ? 'Missing W-9' : 'Verified',
          },
        ];

  const activeId = items.some((i) => i.id === selectedId) ? selectedId : (items[0]?.id ?? null);
  const activeGroup = groups.find((g) => g.id === activeId);

  return {
    loading,
    error,
    headline: String(count),
    statusPill: model.missingW9Count > 0 ? `${model.missingW9Count} missing W-9` : 'W-9s verified',
    listTitle: 'Payees',
    items,
    selectedId: activeId,
    detail: activeGroup
      ? {
          eyebrow: activeGroup.missingW9 ? 'Blocked until W-9 filed' : 'Verified payee',
          title: activeGroup.name,
          subtitle: MISSING_W9_BLOCKED_NOTE,
          pairs: [
            { label: 'Directory', value: countLabel },
            { label: 'W-9 status', value: activeGroup.missingW9 ? 'Missing W-9' : 'Verified' },
            {
              label: 'Staged total',
              value: compactSlotMoney(activeGroup.stagedCents / 100, 'pill'),
            },
            { label: 'Staged requests', value: String(activeGroup.requestCount) },
            { label: 'Approved payments', value: String(activeGroup.approvedCount) },
          ],
          actions: [{ id: 'review', label: 'Review payments', tone: 'outline' }],
        }
      : {
          eyebrow: 'Payee directory',
          title: countLabel,
          subtitle: `${model.missingW9Count} missing a W-9. ${MISSING_W9_BLOCKED_NOTE}`,
          pairs: [
            { label: 'Total payees', value: String(count) },
            { label: 'Missing W-9', value: String(model.missingW9Count) },
          ],
          actions: [{ id: 'review', label: 'Review payments', tone: 'outline' }],
        },
    zeroLine: 'Landlords and utility providers appear once added.',
    handlers: {
      onSelectItem: (id) => setSelectedId(id),
      onAction: ({ actionId }) => {
        if (ctx.readOnlyActor) return;
        if (actionId === 'review') {
          ctx.collapse();
          openReviewModal();
        }
      },
    },
  };
}

export function useBankAndBooksExpanded(ctx: ExpandedStencilContext): DossierSplitModel {
  const { state, errorMessage, model } = useDisbursementsData();
  const [selectedId, setSelectedId] = useState<string | null>(ctx.initialFilter?.item ?? null);
  const summary = ctx.visibility === 'summary';
  const loading = state === 'loading';
  const error =
    state === 'error' ? (errorMessage ?? 'Connections could not be loaded.') : undefined;

  const rows = model?.bankAndBooksRows ?? [];
  if (!model || rows.length === 0) {
    return {
      loading,
      error,
      listTitle: 'Connections',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'No bank or books connections configured.',
    };
  }

  const connected = rows.filter((r) => r.connected).length;
  const disconnected = rows.length - connected;

  if (summary) {
    return {
      loading,
      error,
      headline: `${connected} / ${rows.length}`,
      statusPill: disconnected === 0 ? 'Connected' : `${disconnected} pending`,
      listTitle: 'Connection summary',
      items: [
        {
          id: 'connections-summary',
          title: `${connected} of ${rows.length} connected`,
          sub: disconnected === 0 ? 'All feeds active' : `${disconnected} not connected`,
          badge: disconnected === 0 ? 'Connected' : 'Pending',
        },
      ],
      selectedId: 'connections-summary',
      detail: {
        eyebrow: 'Bank and books',
        title: `${connected} of ${rows.length} connected`,
        subtitle: 'Account details are hidden in summary view.',
        pairs: [
          { label: 'Connected', value: String(connected) },
          { label: 'Not connected', value: String(disconnected) },
        ],
        actions: [],
      },
      zeroLine: 'No bank or books connections configured.',
    };
  }

  const activeId = rows.some((r) => r.key === selectedId) ? selectedId : rows[0].key;
  const active = rows.find((r) => r.key === activeId) ?? rows[0];

  return {
    loading,
    error,
    headline: `${connected} / ${rows.length}`,
    statusPill: disconnected === 0 ? 'All connected' : `${disconnected} not connected`,
    listTitle: 'Bank and books',
    items: rows.map((row) => ({
      id: row.key,
      title: row.label,
      sub: row.syncLabel,
      badge: row.connected ? 'Connected' : 'Not connected',
    })),
    selectedId: active.key,
    detail: {
      eyebrow: active.key === 'bank' ? 'Bank feed' : 'Accounting ledger',
      title: active.label,
      subtitle: active.syncLabel,
      pairs: [
        { label: 'Status', value: active.connected ? 'Connected' : 'Not connected' },
        { label: 'Sync state', value: clampStencilText(active.syncLabel, 'rowTitle') },
      ],
      actions: [],
    },
    zeroLine: 'No bank or books connections configured.',
    handlers: {
      onSelectItem: (id) => setSelectedId(id),
    },
  };
}

export function useApprovalTrailExpanded(ctx: ExpandedStencilContext): DossierSplitModel {
  const { state, errorMessage, model } = useDisbursementsData();
  const [selectedId, setSelectedId] = useState<string | null>(ctx.initialFilter?.item ?? null);
  const summary = ctx.visibility === 'summary';
  const loading = state === 'loading';
  const error =
    state === 'error' ? (errorMessage ?? 'Approval trail could not be loaded.') : undefined;

  if (!model || (model.approvalTrailRows.length === 0 && model.totalApprovalTrailCount === 0)) {
    return {
      loading,
      error,
      listTitle: 'Dual-approved disbursements',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'No dual-approved disbursements recorded yet.',
    };
  }

  const count = model.totalApprovalTrailCount;

  if (summary) {
    return {
      loading,
      error,
      headline: String(count),
      statusPill: 'Dual-approved',
      listTitle: 'Approval summary',
      items: [
        {
          id: 'approvals-summary',
          title: `${count} dual-approved ${count === 1 ? 'disbursement' : 'disbursements'}`,
          sub: 'Separate requester and Finance approver on record',
          badge: 'Verified',
        },
      ],
      selectedId: 'approvals-summary',
      detail: {
        eyebrow: 'Approval trail',
        title: `${count} dual-approved ${count === 1 ? 'disbursement' : 'disbursements'}`,
        subtitle: 'Payee and actor details are hidden in summary view.',
        pairs: [{ label: 'Approved count', value: String(count) }],
        actions: [],
      },
      zeroLine: 'No dual-approved disbursements recorded yet.',
    };
  }

  const rows = model.approvalTrailRows;
  const activeId = rows.some((r) => r.id === selectedId) ? selectedId : (rows[0]?.id ?? null);
  const active = rows.find((r) => r.id === activeId) ?? rows[0];
  const actors =
    active && active.requesterName && active.approverName
      ? `${active.requesterName} -> ${active.approverName}`
      : (active?.initialsChain ?? '');

  return {
    loading,
    error,
    headline: String(count),
    statusPill: 'Dual-approved',
    listTitle: 'Dual-approved disbursements',
    items: rows.map((row) => ({
      id: row.id,
      title: `${row.amountFormatted} · ${row.payeeName}`,
      sub: row.residentLabel,
      badge: row.dateLabel,
    })),
    selectedId: active?.id ?? null,
    detail: active
      ? {
          eyebrow: 'Dual-approved record',
          title: `${active.amountFormatted} · ${active.payeeName}`,
          subtitle: `${active.residentLabel} · ${actors}`,
          pairs: [
            { label: 'Amount', value: active.amountFormatted },
            { label: 'Payee', value: clampStencilText(active.payeeName, 'rowTitle') },
            { label: 'Household', value: clampStencilText(active.residentLabel, 'rowTitle') },
            { label: 'Approval chain', value: clampStencilText(actors, 'rowTitle') },
            { label: 'Approved date', value: active.dateLabel },
          ],
          actions: [],
        }
      : null,
    zeroLine: 'No dual-approved disbursements recorded yet.',
    handlers: {
      onSelectItem: (id) => setSelectedId(id),
    },
  };
}
