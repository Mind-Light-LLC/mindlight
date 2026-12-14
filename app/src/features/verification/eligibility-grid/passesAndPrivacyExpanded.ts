/**
 * Expanded stencil models for Eligibility Grid cards 5 through 9:
 * `eligibility-passes` (dossier-split, ledger), `expiring-proofs` (action-queue, ledger),
 * `emergency-exceptions` (action-queue, ledger), `sources` (media-gallery, wide),
 * `what-we-keep` (dossier-split, compact).
 */
import { useState } from 'react';
import type {
  ActionQueueModel,
  DossierSplitModel,
  ExpandedActionEvent,
  ExpandedStencilContext,
  MediaGalleryModel,
} from '@features/widgets';
import { useEligibilityGrid } from './eligibilityGridContext';
import {
  EMERGENCY_EXCEPTION_COPY,
  NO_WALLET_CONFIDENTIAL_COPY,
  WHAT_WE_KEEP_LISTS,
  buildSourceConnectorRows,
  formatIncomeBandSummary,
  formatSourceLabel,
  sanitizeVerificationText,
} from './eligibilityGridModel';
import { SOURCE_CONNECTOR_IDS } from './passesAndPrivacyFaces';

export function useEligibilityPassesExpandedModel(_ctx: ExpandedStencilContext): DossierSplitModel {
  const grid = useEligibilityGrid();
  const [selectedId, setSelectedId] = useState<string>('apple');

  if (grid.state === 'loading') {
    return {
      loading: true,
      listTitle: 'Pass channels',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Loading eligibility passes.',
    };
  }
  if (grid.state === 'error') {
    return {
      error: grid.error ?? 'Could not load eligibility passes right now.',
      listTitle: 'Pass channels',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Eligibility passes unavailable.',
    };
  }
  if (!grid.overview) {
    return {
      listTitle: 'Pass channels',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'No eligibility passes loaded yet.',
    };
  }

  const { apple, google, link, totalActive, partnerReusesThisMonth } = grid.overview.walletPasses;
  const items = [
    {
      id: 'apple',
      title: 'Apple Wallet',
      sub: 'Resident mobile wallet pass',
      badge: String(apple),
    },
    {
      id: 'google',
      title: 'Google Wallet',
      sub: 'Resident mobile wallet pass',
      badge: String(google),
    },
    { id: 'link', title: 'Shareable link', sub: 'Signed verification link', badge: String(link) },
    {
      id: 'reuses',
      title: 'Partner reuses',
      sub: 'Consented verifications this month',
      badge: String(partnerReusesThisMonth),
    },
  ];
  const activeId = items.some((i) => i.id === selectedId) ? selectedId : 'apple';
  const active = items.find((i) => i.id === activeId) ?? items[0];

  return {
    headline: `${totalActive} active`,
    statusPill: `${partnerReusesThisMonth} partner reuses`,
    listTitle: 'Pass channels',
    items,
    selectedId: activeId,
    detail: active
      ? {
          eyebrow: 'Eligibility pass channel',
          title: active.title,
          subtitle: NO_WALLET_CONFIDENTIAL_COPY,
          pairs: [
            { label: 'Channel count', value: active.badge },
            { label: 'Total active passes', value: String(totalActive) },
            { label: 'Partner reuses this month', value: String(partnerReusesThisMonth) },
          ],
          actions: [],
        }
      : null,
    handlers: { onSelectItem: setSelectedId },
    zeroLine: 'No active eligibility passes yet.',
  };
}

export function useExpiringProofsExpandedModel(ctx: ExpandedStencilContext): ActionQueueModel {
  const grid = useEligibilityGrid();
  const summaryOnly = ctx.visibility === 'summary';

  if (grid.state === 'loading') {
    return { loading: true, kpis: [], rows: [], zeroLine: 'Loading expiring proofs.' };
  }
  if (grid.state === 'error') {
    return {
      error: grid.error ?? 'Could not load expiring proofs right now.',
      kpis: [],
      rows: [],
      zeroLine: 'Expiring proofs unavailable.',
    };
  }
  if (!grid.overview) {
    return { kpis: [], rows: [], zeroLine: 'No verification records loaded yet.' };
  }

  const { expiringIn14DaysCount, renewalTextsSentCount, renewedCount, receipts } =
    grid.overview.expiringProofs;

  const onAction = (event: ExpandedActionEvent) => {
    if (event.actionId !== 'send-renewal' || !event.itemId) return;
    const receipt = receipts.find((r) => r.id === event.itemId);
    if (!receipt) return;
    grid.openSendLink({
      householdId: receipt.householdId,
      personId: receipt.applicantPersonId ?? null,
      label: 'Income verification renewal',
    });
  };

  return {
    headline: `${expiringIn14DaysCount} expiring`,
    statusPill: `${renewalTextsSentCount} renewal texts sent`,
    kpis: [
      { label: 'Expiring in 14 days', value: String(expiringIn14DaysCount) },
      { label: 'Renewal texts sent', value: String(renewalTextsSentCount) },
      { label: 'Renewed', value: String(renewedCount) },
    ],
    rows: receipts.map((r, idx) => {
      const name = sanitizeVerificationText(r.householdName, 'Household');
      return {
        id: r.id,
        primary: summaryOnly ? `Expiring proof #${idx + 1}` : name,
        secondary: summaryOnly
          ? formatSourceLabel(r.source)
          : `${formatSourceLabel(r.source)} · ${formatIncomeBandSummary(r)}`,
        chip: `Tier ${r.assuranceTier}`,
        amount: r.expiresAt ? r.expiresAt.slice(0, 10) : 'Due',
        actions: summaryOnly
          ? []
          : [
              {
                id: 'send-renewal',
                label: 'Send renewal link',
                tone: 'outline',
                disabled: !grid.canAct,
                confirm: {
                  prompt: `Send a renewal verification link to ${name}?`,
                  confirmLabel: 'Send link',
                },
              },
            ],
      };
    }),
    handlers: { onAction },
    zeroLine: 'No proofs are due for renewal in the next 14 days.',
  };
}

export function useEmergencyExceptionsExpandedModel(ctx: ExpandedStencilContext): ActionQueueModel {
  const grid = useEligibilityGrid();
  const summaryOnly = ctx.visibility === 'summary';

  if (grid.state === 'loading') {
    return { loading: true, kpis: [], rows: [], zeroLine: 'Loading emergency exceptions.' };
  }
  if (grid.state === 'error') {
    return {
      error: grid.error ?? 'Could not load emergency exceptions right now.',
      kpis: [],
      rows: [],
      zeroLine: 'Emergency exceptions unavailable.',
    };
  }
  if (!grid.overview) {
    return { kpis: [], rows: [], zeroLine: 'No verification records loaded yet.' };
  }

  const focusId = ctx.initialFilter?.item?.trim() || null;
  const items = grid.overview.emergencyExceptions.items;
  const focused = focusId ? (items.find((i) => i.receiptId === focusId) ?? null) : null;
  const ordered = focused
    ? [focused, ...items.filter((i) => i.receiptId !== focused.receiptId)]
    : items;
  const overdueCount = items.filter((i) => i.overdue).length;

  const onAction = (event: ExpandedActionEvent) => {
    if (event.actionId !== 'request-proof' || !event.itemId) return;
    const target = items.find((i) => i.receiptId === event.itemId);
    if (!target) return;
    grid.openSendLink({
      householdId: target.householdId,
      personId: null,
      label: 'Emergency exception follow-up proof',
    });
  };

  return {
    headline: `${items.length} open`,
    statusPill: overdueCount > 0 ? `${overdueCount} overdue` : 'Within 14-day window',
    kpis: [
      { label: 'Open exceptions', value: String(items.length) },
      { label: 'Overdue', value: String(overdueCount) },
      { label: 'Within window', value: String(Math.max(0, items.length - overdueCount)) },
    ],
    rows: ordered.map((item, idx) => {
      const name = sanitizeVerificationText(item.householdName, 'Household');
      return {
        id: item.receiptId,
        primary: summaryOnly ? `Exception #${idx + 1}` : name,
        secondary: summaryOnly
          ? EMERGENCY_EXCEPTION_COPY
          : item.signingSupervisorId
            ? 'Supervisor signed'
            : `Placed ${item.placedAt.slice(0, 10)}`,
        chip: item.overdue ? 'Overdue' : `${item.daysLeft}d left`,
        amount: item.overdue ? '0d left' : `${item.daysLeft}d left`,
        actions: summaryOnly
          ? []
          : [
              {
                id: 'request-proof',
                label: 'Send proof link',
                tone: 'outline',
                disabled: !grid.canAct,
                confirm: {
                  prompt: `Send a follow-up proof verification link to ${name}?`,
                  confirmLabel: 'Send link',
                },
              },
            ],
      };
    }),
    handlers: { onAction },
    zeroLine: 'No emergency self-attestation exceptions are open right now.',
  };
}

export function useSourcesExpandedModel(ctx: ExpandedStencilContext): MediaGalleryModel {
  const grid = useEligibilityGrid();
  const summaryOnly = ctx.visibility === 'summary';
  const focusId = ctx.initialFilter?.item?.trim() || null;
  const rows = buildSourceConnectorRows().map(([label, status], idx) => ({
    id: SOURCE_CONNECTOR_IDS[idx] ?? `source-${idx}`,
    label,
    status,
  }));
  const matched = focusId ? (rows.find((row) => row.id === focusId) ?? null) : null;
  const ordered = matched ? [matched, ...rows.filter((row) => row.id !== matched.id)] : rows;
  const connectedCount = rows.filter((r) => r.status === 'Connected').length;

  const onAction = (event: ExpandedActionEvent) => {
    if (event.actionId === 'send-link') {
      grid.openSendLink();
    }
  };

  return {
    headline: `${connectedCount} of ${rows.length} connected`,
    statusPill: connectedCount > 0 ? 'Source ready' : 'Setup needed',
    items: ordered.map((row) => ({
      id: row.id,
      eyebrow: 'Verification source',
      title: row.label,
      meta:
        row.status === 'Connected'
          ? 'Connected for resident-consented income band checks.'
          : 'Not connected for this workspace yet.',
      metric: row.status,
      action:
        summaryOnly || row.status !== 'Connected'
          ? { id: `status-${row.id}`, label: row.status, tone: 'quiet', disabled: true }
          : {
              id: 'send-link',
              label: 'Send verification link',
              tone: 'primary',
              disabled: !grid.canAct,
              confirm: {
                prompt: 'Open the verification link composer to send a resident link?',
                confirmLabel: 'Send link',
              },
            },
    })),
    handlers: { onAction },
    zeroLine: 'No verification source connectors configured.',
  };
}

export function useWhatWeKeepExpandedModel(_ctx: ExpandedStencilContext): DossierSplitModel {
  const [selectedId, setSelectedId] = useState<string>('kept');
  const items = [
    {
      id: 'kept',
      title: 'What we keep',
      sub: `${WHAT_WE_KEEP_LISTS.kept.length} minimal verification fields`,
      badge: 'Kept',
    },
    {
      id: 'never-kept',
      title: 'What we never keep',
      sub: `${WHAT_WE_KEEP_LISTS.neverKept.length} excluded source records`,
      badge: 'Never kept',
    },
    {
      id: 'rule',
      title: 'Income record rule',
      sub: 'Data minimization contract',
      badge: 'Policy',
    },
  ];
  const activeId = items.some((i) => i.id === selectedId) ? selectedId : 'kept';

  const detail =
    activeId === 'kept'
      ? {
          eyebrow: 'Data minimization',
          title: 'What we keep',
          subtitle: WHAT_WE_KEEP_LISTS.rule,
          pairs: WHAT_WE_KEEP_LISTS.kept.map((field, idx) => ({
            label: `Field ${idx + 1}`,
            value: field,
          })),
          actions: [],
        }
      : activeId === 'never-kept'
        ? {
            eyebrow: 'Privacy boundary',
            title: 'What we never keep',
            subtitle: 'Raw financial credentials and statements are never stored.',
            pairs: WHAT_WE_KEEP_LISTS.neverKept.map((field, idx) => ({
              label: `Excluded ${idx + 1}`,
              value: field,
            })),
            actions: [],
          }
        : {
            eyebrow: 'Verification privacy contract',
            title: 'Income record rule',
            subtitle: WHAT_WE_KEEP_LISTS.rule,
            pairs: [
              { label: 'Kept fields', value: WHAT_WE_KEEP_LISTS.kept.join(', ') },
              { label: 'Never kept', value: WHAT_WE_KEEP_LISTS.neverKept.join(', ') },
            ],
            actions: [],
          };

  return {
    headline: 'Minimal record',
    statusPill: 'Privacy contract',
    listTitle: 'Privacy contract',
    items,
    selectedId: activeId,
    detail,
    handlers: { onSelectItem: setSelectedId },
    zeroLine: 'No privacy contract rules available.',
  };
}
