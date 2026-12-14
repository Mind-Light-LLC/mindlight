/**
 * Shared module builder, span presets, view-only rules, and 6-state frame hook
 * for the 10 Financials Disbursements stencil cards.
 */
import type { LucideIcon } from 'lucide-react';
import {
  cardSize as s,
  defineCard,
  emptyCardState,
  settingsDoor,
  tabDoor,
  type CardModule,
  type CardPopupSpec,
  type CardSize,
  type CardState,
  type CardStencil,
  type CardViewer,
  type ExpandedActionConfirm,
  type ExpandedCardStencil,
} from '@features/widgets';
import type { DisbursementRequestRowView } from '../disbursementsGuards';
import { useDisbursementsData } from '../DisbursementsDataContext';

/** Dual-control approval threshold in cents ($5,000). */
export const DUAL_CONTROL_THRESHOLD_CENTS = 500_000;

export function buildApprovalConfirm(row: DisbursementRequestRowView): ExpandedActionConfirm {
  const dualControlNote =
    row.amountCents >= DUAL_CONTROL_THRESHOLD_CENTS
      ? ' (dual-control approval required at or above $5,000)'
      : '';
  return {
    prompt: `Approve ${row.amountFormatted} to ${row.payeeName} for ${row.residentLabel}${dualControlNote}?`,
    confirmLabel: 'Approve payment',
  };
}

export const S1X1 = s(1, 1);
export const S2X1 = s(2, 1);
export const S2X2 = s(2, 2);
export const S4X1 = s(4, 1);
export const S4X2 = s(4, 2);

export type DisbursementCardKind =
  | 'client-disbursement-requests'
  | 'proof-backed-funds'
  | 'at-clawback-risk'
  | 'fund-burn'
  | 'waiting-on-you'
  | 'payees'
  | 'bank-and-books'
  | 'disbursement-runway'
  | 'approval-trail'
  | 'next-drawdown';

export function disbursementViewOnly(viewer: CardViewer): string | null {
  if (viewer.role === 'auditor') return 'Finance Approvers';
  return viewer.tier >= 5 ? 'Finance staff and caseworkers' : null;
}

export const DISBURSEMENT_POPUP_SPEC: CardPopupSpec = {
  size: 'wide',
  sentence: 'Proof-locked client assistance record grounded in approved receipts.',
  source: 'Assistance requests, approved eligibility receipts, checklists, and org fund ledger.',
};

function emptyStateForKind(kind: DisbursementCardKind | undefined): CardState {
  switch (kind) {
    case 'proof-backed-funds':
    case 'fund-burn':
      return emptyCardState({
        title: 'No restricted funds',
        message: 'No restricted assistance funds are on record yet.',
        action: tabDoor('financials:funds', 'Open funds'),
      });
    case 'payees':
      return emptyCardState({
        title: 'No payees on record',
        message: 'Landlords and utility providers appear once added.',
        action: tabDoor('financials', 'Open payees'),
      });
    case 'bank-and-books':
      return emptyCardState({
        title: 'No connections listed',
        message: 'Bank and accounting connections appear here.',
        action: settingsDoor('integrations', 'Open integrations'),
      });
    case 'approval-trail':
      return emptyCardState({
        title: 'No approvals yet',
        message: 'Dual-approved disbursements appear here once released.',
        action: tabDoor('financials', 'Open approvals'),
      });
    case 'next-drawdown':
      return emptyCardState({
        title: 'No drawdown packet yet',
        message: 'Receipt-backed funder drawdowns appear once payments are approved.',
        action: tabDoor('financials', 'Open drawdowns'),
      });
    default:
      return emptyCardState({
        title: 'No requests yet',
        message: 'No staged client assistance requests have been submitted yet.',
        action: tabDoor('financials', 'Open disbursements'),
      });
  }
}

export function useDisbursementCardStateFor(kind?: DisbursementCardKind): CardState {
  const { state, model, retry, plaidConnected, quickbooksConnected, stale } =
    useDisbursementsData();
  const hasError = state === 'error';
  if (state === 'loading') return { status: 'loading' };
  if (hasError || !model) return { status: 'error', retry: () => void retry() };

  const bankConnected =
    plaidConnected ?? model.bankAndBooksRows.some((r) => r.key === 'bank' && r.connected);
  const booksConnected =
    quickbooksConnected ?? model.bankAndBooksRows.some((r) => r.key === 'books' && r.connected);
  const anyConnected =
    plaidConnected === undefined && quickbooksConnected === undefined
      ? model.bankAndBooksRows.length === 0 || bankConnected || booksConnected
      : bankConnected || booksConnected;

  const hasRequests =
    model.hasAnyRequests ??
    (model.stagedCount > 0 ||
      model.requestRows.length > 0 ||
      model.allStagedRequestRows.length > 0 ||
      model.approvalTrailRows.length > 0 ||
      model.waitingCount > 0 ||
      model.clawbackPaymentCount > 0);
  const hasRestrictedFunds = model.totalRestrictedFunds > 0 || model.proofBackedFunds.length > 0;
  const hasAnyActivity =
    hasRequests ||
    hasRestrictedFunds ||
    model.landlordAndUtilityCount > 0 ||
    model.runwayMonths !== null ||
    model.runwayUnrestrictedDollars !== null;

  if (!anyConnected && (kind === 'bank-and-books' || !hasAnyActivity)) {
    return {
      status: 'not-connected',
      source: 'your bank and books',
      action: settingsDoor('integrations', 'Connect bank and books'),
    };
  }

  const readyState: CardState = stale ? { status: 'ready', stale } : { status: 'ready' };

  switch (kind) {
    case 'client-disbursement-requests':
      return !hasRequests && model.stagedCount === 0 ? emptyStateForKind(kind) : readyState;
    case 'proof-backed-funds':
      return !hasRequests && !hasRestrictedFunds ? emptyStateForKind(kind) : readyState;
    case 'at-clawback-risk':
      return !hasRequests && !hasRestrictedFunds ? emptyStateForKind(kind) : readyState;
    case 'fund-burn':
      return !hasRestrictedFunds ? emptyStateForKind(kind) : readyState;
    case 'waiting-on-you':
      return !hasRequests && model.waitingCount === 0 ? emptyStateForKind(kind) : readyState;
    case 'payees':
      return !hasRequests && model.landlordAndUtilityCount === 0
        ? emptyStateForKind(kind)
        : readyState;
    case 'bank-and-books':
      return model.bankAndBooksRows.length === 0 ? emptyStateForKind(kind) : readyState;
    case 'disbursement-runway':
      return readyState;
    case 'approval-trail':
      return !hasRequests && model.approvalTrailRows.length === 0
        ? emptyStateForKind(kind)
        : readyState;
    case 'next-drawdown':
      return !hasRequests && !hasRestrictedFunds && model.nextDrawdownDollars === 0
        ? emptyStateForKind(kind)
        : readyState;
    default:
      return readyState;
  }
}

export function useDisbursementCardState(): CardState {
  return useDisbursementCardStateFor();
}

type DisbursementGroup = Parameters<typeof defineCard>[0]['group'];

export function buildDisbursementModule(spec: {
  key: DisbursementCardKind;
  title: string;
  group: DisbursementGroup;
  presets: readonly CardSize[];
  defaultSize: CardSize;
  icon: LucideIcon;
  stencil: CardStencil;
  expanded: ExpandedCardStencil;
  useCardState?: () => CardState;
}): CardModule {
  return {
    card: defineCard({
      key: spec.key,
      title: spec.title,
      page: 'finances',
      group: spec.group,
      size: {
        min: spec.presets[0],
        max: spec.presets[spec.presets.length - 1],
        presets: spec.presets,
        defaultSize: spec.defaultSize,
      },
    }),
    icon: spec.icon,
    popup: DISBURSEMENT_POPUP_SPEC,
    useCardState: spec.useCardState ?? (() => useDisbursementCardStateFor(spec.key)),
    stencil: spec.stencil,
    expanded: spec.expanded,
    viewOnly: disbursementViewOnly,
  };
}
