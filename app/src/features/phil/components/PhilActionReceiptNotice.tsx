import React from 'react';
import { isPhilApprovableWriteAction } from '@api/domains/intelligence/philApprovedWriteActions';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useOrgFeatureFlag } from '@features/feature-flags';
import type { PhilCard } from '@/types/philEnvelope';
import { isPhilLamExecuteEnabled } from '../constants/philLamFlags';
import { splitCardActions } from './philCardActions';
import { PHIL_UNDO_WINDOW_MINUTES } from './philActionReceiptModel';
import styles from './philActionReceipt.module.css';

/** True when Approve on this card would commit a write the person can undo. */
export function cardHasUndoableApproval(card: PhilCard): boolean {
  return splitCardActions(card.actions).approveActions.some(
    (a) =>
      a.actionKind === 'assistant_action' &&
      a.risk === 'commits_on_approve' &&
      isPhilApprovableWriteAction(a.target),
  );
}

/**
 * The card's one-line promise before Approve (thread 3): how long undo lasts.
 * Shown only when Approve really commits through `approve-staged-write`, which
 * needs `phil.action_receipts` on for this organization and the LAM runner on.
 * Otherwise it renders nothing, so a card never promises an undo that cannot
 * happen.
 */
export function PhilActionReceiptNotice({ card }: { card: PhilCard }) {
  const ws = useWorkspace() as { nonprofitId?: string } | undefined;
  const flagOn = useOrgFeatureFlag('phil.action_receipts', ws?.nonprofitId ?? null);
  const undoable = React.useMemo(() => cardHasUndoableApproval(card), [card]);
  if (!flagOn || !undoable || !isPhilLamExecuteEnabled()) return null;
  return (
    <p className={styles.notice} data-testid="phil-action-receipt-notice">
      You can undo this for {PHIL_UNDO_WINDOW_MINUTES} minutes after you approve.
    </p>
  );
}
