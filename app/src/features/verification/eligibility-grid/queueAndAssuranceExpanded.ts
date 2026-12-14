/**
 * Expanded stencil models for Eligibility Grid cards 1 through 4:
 * `verification-queue` (action-queue, ledger), `waiting-for-approval` (action-queue, compact),
 * `assurance-tiers` (graph-explorer bars, wide), `program-rule-packs` (dossier-split, ledger).
 */
import { useState } from 'react';
import type {
  ActionQueueModel,
  DossierSplitModel,
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedStencilContext,
  GraphExplorerModel,
} from '@features/widgets';
import { useEligibilityGrid } from './eligibilityGridContext';
import {
  WAITING_FOR_APPROVAL_COPY,
  buildVerificationQueueRows,
  sanitizeVerificationText,
  type VerificationQueueRow,
} from './eligibilityGridModel';

function queueRowAction(
  row: VerificationQueueRow,
  busy: boolean,
  canAct: boolean,
  summaryOnly: boolean,
): readonly ExpandedAction[] {
  if (summaryOnly) return [];
  if (row.action === 'Approve') {
    return [
      {
        id: 'approve',
        label: busy ? 'Saving...' : 'Approve',
        tone: 'primary',
        disabled: busy || !canAct,
        confirm: {
          prompt: `Approve eligibility receipt for ${row.name} (${row.sourceAndBand})?`,
          confirmLabel: 'Approve receipt',
        },
      },
    ];
  }
  if (row.action === 'Resend') {
    return [
      {
        id: 'resend',
        label: 'Resend link',
        tone: 'outline',
        disabled: !canAct,
        confirm: {
          prompt: `Send a new verification link to ${row.name}?`,
          confirmLabel: 'Send link',
        },
      },
    ];
  }
  return [
    {
      id: 'review',
      label: 'Request follow-up',
      tone: 'outline',
      disabled: !canAct,
      confirm: {
        prompt: `Send a follow-up verification link to ${row.name}?`,
        confirmLabel: 'Send link',
      },
    },
  ];
}

export function useVerificationQueueExpandedModel(ctx: ExpandedStencilContext): ActionQueueModel {
  const grid = useEligibilityGrid();
  const summaryOnly = ctx.visibility === 'summary';
  const [lensId, setLensId] = useState<string>('all');

  if (grid.state === 'loading') {
    return { loading: true, kpis: [], rows: [], zeroLine: 'Loading verification queue.' };
  }
  if (grid.state === 'error') {
    return {
      error: grid.error ?? 'Could not load verification records right now.',
      kpis: [],
      rows: [],
      zeroLine: 'Verification queue unavailable.',
    };
  }
  if (!grid.overview) {
    return { kpis: [], rows: [], zeroLine: 'No verification records loaded yet.' };
  }

  const { allRows } = buildVerificationQueueRows(grid.overview);
  const focusId = ctx.initialFilter?.item?.trim() || null;
  const filtered =
    lensId === 'receipt'
      ? allRows.filter((r) => r.kind === 'receipt')
      : lensId === 'request'
        ? allRows.filter((r) => r.kind === 'request')
        : allRows;
  const focused = focusId ? (filtered.find((r) => r.id === focusId) ?? null) : null;
  const ordered = focused ? [focused, ...filtered.filter((r) => r.id !== focused.id)] : filtered;

  const onAction = async (event: ExpandedActionEvent) => {
    if (event.actionId === 'send-link') {
      grid.openSendLink();
      return;
    }
    const target = event.itemId ? allRows.find((r) => r.id === event.itemId) : undefined;
    if (!target) return;
    if (event.actionId === 'approve') {
      await grid.approveReceipt(target.id);
      ctx.onDataMutated?.(['verification-queue', 'waiting-for-approval', 'assurance-tiers']);
      return;
    }
    if (event.actionId === 'resend' || event.actionId === 'review') {
      grid.openSendLink({
        householdId: target.householdId,
        personId: target.personId,
        label:
          event.actionId === 'review'
            ? 'Follow-up income verification'
            : 'Income and household size verification',
      });
    }
  };

  return {
    headline: `${allRows.length} in queue`,
    statusPill: `${grid.overview.queue.readyToApproveCount} ready to approve`,
    error: grid.actionError ?? undefined,
    lens: {
      chips: [
        { id: 'all', label: 'All' },
        { id: 'receipt', label: 'Ready to approve' },
        { id: 'request', label: 'Document requests' },
      ],
      activeId: lensId,
    },
    kpis: [
      { label: 'Ready to approve', value: String(grid.overview.queue.readyToApproveCount) },
      { label: 'Waiting on resident', value: String(grid.overview.queue.inProgressCount) },
      { label: 'Total in queue', value: String(allRows.length) },
    ],
    rows: ordered.map((row, idx) => ({
      id: row.id,
      primary: summaryOnly ? `Household #${idx + 1}` : row.name,
      secondary: summaryOnly ? `${row.tierLabel} check` : row.sourceAndBand,
      chip: row.tierLabel,
      amount: row.action,
      handoffNote: !summaryOnly && grid.actionNotice ? grid.actionNotice : undefined,
      actions: queueRowAction(row, grid.approvingReceiptId === row.id, grid.canAct, summaryOnly),
    })),
    headerActions: summaryOnly
      ? []
      : [
          {
            id: 'send-link',
            label: 'Send verification link',
            tone: 'outline',
            disabled: !grid.canAct,
            confirm: {
              prompt: 'Open the verification link composer to send a resident link?',
              confirmLabel: 'Send link',
            },
          },
        ],
    handlers: {
      onSelectChip: (ev) => {
        if (ev.groupId === 'lens') setLensId(ev.chipId);
      },
      onAction,
    },
    zeroLine: 'Every submitted income band has been decided.',
  };
}

export function useWaitingForApprovalExpandedModel(ctx: ExpandedStencilContext): ActionQueueModel {
  const grid = useEligibilityGrid();
  const summaryOnly = ctx.visibility === 'summary';

  if (grid.state === 'loading') {
    return { loading: true, kpis: [], rows: [], zeroLine: 'Loading pending receipts.' };
  }
  if (grid.state === 'error') {
    return {
      error: grid.error ?? 'Could not load pending receipts right now.',
      kpis: [],
      rows: [],
      zeroLine: 'Pending receipts unavailable.',
    };
  }
  if (!grid.overview) {
    return { kpis: [], rows: [], zeroLine: 'No verification records loaded yet.' };
  }

  const pendingReceipts = buildVerificationQueueRows(grid.overview).allRows.filter(
    (r) => r.kind === 'receipt',
  );

  const onAction = async (event: ExpandedActionEvent) => {
    if (event.actionId !== 'approve' || !event.itemId) return;
    await grid.approveReceipt(event.itemId);
    ctx.onDataMutated?.(['waiting-for-approval', 'verification-queue', 'assurance-tiers']);
  };

  return {
    headline: `${pendingReceipts.length} waiting`,
    statusPill: pendingReceipts.length > 0 ? 'Needs human approval' : 'Clear',
    error: grid.actionError ?? undefined,
    kpis: [
      { label: 'Pending receipts', value: String(pendingReceipts.length) },
      {
        label: 'Verified households',
        value: String(grid.overview.assuranceTiers.verifiedHouseholds),
      },
    ],
    rows: pendingReceipts.map((row, idx) => ({
      id: row.id,
      primary: summaryOnly ? `Pending receipt #${idx + 1}` : row.name,
      secondary: summaryOnly
        ? `${row.tierLabel} · ${WAITING_FOR_APPROVAL_COPY}`
        : row.sourceAndBand,
      chip: row.tierLabel,
      amount: 'Approve',
      actions: queueRowAction(row, grid.approvingReceiptId === row.id, grid.canAct, summaryOnly),
    })),
    handlers: { onAction },
    zeroLine: 'No eligibility receipts are waiting for approval right now.',
  };
}

export function useAssuranceTiersExpandedModel(_ctx: ExpandedStencilContext): GraphExplorerModel {
  const grid = useEligibilityGrid();

  if (grid.state === 'loading') {
    return {
      loading: true,
      graph: null,
      callout: { eyebrow: 'Assurance tiers', value: 'Loading', note: 'Reading approved receipts.' },
      metrics: [],
      zeroLine: 'Loading assurance tiers.',
    };
  }
  if (grid.state === 'error') {
    return {
      error: grid.error ?? 'Could not load assurance tiers right now.',
      graph: null,
      callout: { eyebrow: 'Assurance tiers', value: 'Unavailable', note: 'Try again shortly.' },
      metrics: [],
      zeroLine: 'Assurance tiers unavailable.',
    };
  }
  if (!grid.overview) {
    return {
      graph: null,
      callout: {
        eyebrow: 'Assurance tiers',
        value: '0 verified',
        note: 'No verification records loaded yet.',
      },
      metrics: [],
      zeroLine: 'No approved eligibility receipts yet.',
    };
  }

  const tiers = grid.overview.assuranceTiers;
  const hasAny = tiers.verifiedHouseholds > 0;
  return {
    headline: `${tiers.verifiedHouseholds} verified`,
    statusPill: `${tiers.tier1Source}% Tier 1`,
    graph: hasAny
      ? {
          kind: 'bars',
          data: {
            cols: [
              [tiers.tier1SourceCount],
              [tiers.tier2DocumentsCount],
              [tiers.tier3SelfAttestedCount],
            ],
            slots: 3,
            ax: ['Tier 1 (source)', 'Tier 2 (documents)', 'Tier 3 (self-attested)'],
            totals: true,
          },
          channels: ['Verified households'],
        }
      : null,
    callout: {
      eyebrow: 'Verified households',
      value: `${tiers.verifiedHouseholds} total`,
      note: `${tiers.tier1Source}% source-verified, ${tiers.tier2Documents}% documents, ${tiers.tier3SelfAttested}% self-attested.`,
    },
    metrics: [
      {
        label: 'Tier 1 (source)',
        value: `${tiers.tier1Source}%`,
        delta: `${tiers.tier1SourceCount}`,
      },
      {
        label: 'Tier 2 (documents)',
        value: `${tiers.tier2Documents}%`,
        delta: `${tiers.tier2DocumentsCount}`,
      },
      {
        label: 'Tier 3 (self-attested)',
        value: `${tiers.tier3SelfAttested}%`,
        delta: `${tiers.tier3SelfAttestedCount}`,
      },
    ],
    zeroLine: 'No approved eligibility receipts yet.',
  };
}

export function useProgramRulePacksExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const grid = useEligibilityGrid();
  const summaryOnly = ctx.visibility === 'summary';
  const [selectedId, setSelectedId] = useState<string>(ctx.initialFilter?.item?.trim() || '');

  if (grid.state === 'loading') {
    return {
      loading: true,
      listTitle: 'Program rule packs',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Loading program rule packs.',
    };
  }
  if (grid.state === 'error') {
    return {
      error: grid.error ?? 'Could not load program income rule packs right now.',
      listTitle: 'Program rule packs',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Program rule packs unavailable.',
    };
  }
  if (!grid.overview || grid.overview.incomeLimits.length === 0) {
    return {
      listTitle: 'Program rule packs',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Configure program income thresholds to evaluate household eligibility.',
    };
  }

  const limits = grid.overview.incomeLimits;
  const items = limits.map((limit, idx) => {
    const threshold = `<=${Math.round(limit.maxPercent)}% ${limit.incomeBasis === 'fpl' ? 'FPL' : 'AMI'}`;
    return {
      id: limit.id,
      title: summaryOnly
        ? `Program rule #${idx + 1}`
        : sanitizeVerificationText(limit.programName, 'Program rule'),
      sub: `${threshold} · ${limit.proofValidDays} days`,
      badge: threshold,
    };
  });
  const activeId = items.some((i) => i.id === selectedId) ? selectedId : (items[0]?.id ?? null);
  const activeLimit = limits.find((l) => l.id === activeId) ?? null;

  return {
    headline: `${limits.length} ${limits.length === 1 ? 'rule pack' : 'rule packs'}`,
    statusPill: 'Active thresholds',
    listTitle: 'Program rule packs',
    items,
    selectedId: activeId,
    detail: activeLimit
      ? {
          eyebrow:
            activeLimit.incomeBasis === 'fpl' ? 'Federal Poverty Level' : 'Area Median Income',
          title: summaryOnly
            ? 'Program income rule'
            : sanitizeVerificationText(activeLimit.programName, 'Program rule'),
          subtitle: `Proof valid for ${activeLimit.proofValidDays} days.`,
          pairs: [
            {
              label: 'Income threshold',
              value: `<=${Math.round(activeLimit.maxPercent)}% ${activeLimit.incomeBasis === 'fpl' ? 'FPL' : 'AMI'}`,
            },
            { label: 'Proof validity', value: `${activeLimit.proofValidDays} days` },
          ],
          actions: [],
        }
      : null,
    handlers: { onSelectItem: setSelectedId },
    zeroLine: 'Configure program income thresholds to evaluate household eligibility.',
  };
}
