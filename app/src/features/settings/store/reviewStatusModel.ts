import type { StatusPillTone } from '@components/ui/StatusPill';
import {
  STORE_REVIEW_STEPS,
  type StoreReviewStatus,
  type StoreSharingAssertions,
} from './storeSharingTypes';
import {
  STORE_SHARING_COPY,
  describeDraftBlockersHint,
  describeStatusLabel,
} from './storeSharingCopy';

export type StepProgressState = 'done' | 'current' | 'pending';

export const STATUS_PILL_TONE: Readonly<Record<StoreReviewStatus, StatusPillTone>> = {
  draft: 'neutral',
  submitted: 'neutral',
  in_review: 'warning',
  listed: 'success',
};

export function statusIndex(status: StoreReviewStatus): number {
  return STORE_REVIEW_STEPS.indexOf(status);
}

export function getStepState(
  step: StoreReviewStatus,
  currentStatus: StoreReviewStatus,
): StepProgressState {
  const stepIdx = statusIndex(step);
  const currentIdx = statusIndex(currentStatus);
  if (stepIdx < currentIdx) return 'done';
  if (stepIdx === currentIdx) return 'current';
  return 'pending';
}

export function getStepScreenReaderState(state: StepProgressState): string {
  switch (state) {
    case 'done':
      return 'completed';
    case 'current':
      return 'current step';
    case 'pending':
      return 'not reached yet';
    default: {
      const unhandled: never = state;
      void unhandled;
      return '';
    }
  }
}

export interface ReviewActionModel {
  secondaryLabel: string | null;
  secondaryKind: 'withdraw' | null;
  primaryLabel: string;
  primaryKind: 'submit' | 'notes';
  primaryDisabled: boolean;
  hint: string;
  showConfirmations: boolean;
  confirmationsLocked: boolean;
  showBlockers: boolean;
}

export function getReviewActions(params: {
  status: StoreReviewStatus;
  blockerCount: number;
  assertions: StoreSharingAssertions;
  neverListPublicly: boolean;
  canManage: boolean;
  busy: boolean;
}): ReviewActionModel {
  const { status, blockerCount, assertions, neverListPublicly, canManage, busy } = params;

  if (status === 'draft') {
    if (blockerCount > 0) {
      return {
        secondaryLabel: null,
        secondaryKind: null,
        primaryLabel: STORE_SHARING_COPY.submitButton,
        primaryKind: 'submit',
        primaryDisabled: true,
        hint: describeDraftBlockersHint(blockerCount),
        showConfirmations: false,
        confirmationsLocked: false,
        showBlockers: true,
      };
    }

    const bothConfirmed = assertions.noClientInfo && assertions.acceptedTerms;
    return {
      secondaryLabel: null,
      secondaryKind: null,
      primaryLabel: STORE_SHARING_COPY.submitButton,
      primaryKind: 'submit',
      primaryDisabled: busy || !canManage || neverListPublicly || !bothConfirmed,
      hint: neverListPublicly
        ? STORE_SHARING_COPY.privateModeBlockedReason
        : STORE_SHARING_COPY.draftHint,
      showConfirmations: true,
      confirmationsLocked: !canManage || neverListPublicly,
      showBlockers: false,
    };
  }

  return {
    secondaryLabel: STORE_SHARING_COPY.withdrawButton,
    secondaryKind: 'withdraw',
    primaryLabel: STORE_SHARING_COPY.viewReviewNotesButton,
    primaryKind: 'notes',
    primaryDisabled: false,
    hint: status === 'listed' ? STORE_SHARING_COPY.listedHint : STORE_SHARING_COPY.submittedHint,
    showConfirmations: true,
    confirmationsLocked: true,
    showBlockers: false,
  };
}

export function getStatusLabel(status: StoreReviewStatus): string {
  return describeStatusLabel(status);
}
