import React from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { GlassButton } from '@components/ui/glass';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import type { LamApprovedWriteResult } from '../lam/executor/taskActionRunnerDeps';
import { formatUndoCountdown, usePhilUndoWrite } from '../hooks/usePhilUndoWrite';
import {
  dashboardTabOf,
  readApprovedWrites,
  receiptHeadlineOf,
  workspaceLabelOf,
} from './philActionReceiptModel';
import styles from './philActionReceipt.module.css';

/**
 * The receipt under an approved Phil write (thread 3 of the chat mockup, dark
 * behind `phil.action_receipts`): what was created, an Open link, the short
 * audit id and Undo with a countdown. After an undo it says the record is
 * cancelled; a refusal shows the server's own words.
 *
 * It says only what happened. Today that is one draft event: no calendar hold,
 * no invite, nothing sent. The countdown is display only; the server owns the
 * 2-minute window and re-checks it on every undo.
 *
 * No `any`. No em dashes.
 */

type Committed = Extract<LamApprovedWriteResult, { outcome: 'committed' }>;

export interface PhilActionReceiptProps {
  result: Committed;
  nonprofitId: string | null | undefined;
  /** Test seam for the countdown clock. */
  now?: () => number;
}

function OpenLink({ link, title }: { link: string; title: string }) {
  const tab = dashboardTabOf(link);
  return (
    <a
      className={styles.open}
      href={link}
      data-testid="phil-action-receipt-open"
      aria-label={`Open ${title} in ${workspaceLabelOf(tab)}`}
      onClick={(event) => {
        if (!tab) return;
        event.preventDefault();
        dispatchDashboardTabNavigation(tab, `Open ${workspaceLabelOf(tab)}`);
      }}
    >
      Open in {workspaceLabelOf(tab)}
    </a>
  );
}

export function PhilActionReceipt({ result, nonprofitId, now }: PhilActionReceiptProps) {
  const { state, secondsLeft, undo } = usePhilUndoWrite({
    nonprofitId,
    auditRecordId: result.auditRecordId,
    undoUntil: result.undoUntil,
    now,
  });
  const undone = state.status === 'undone';
  const refused = state.status === 'refused' ? state : null;
  const windowOpen = secondsLeft > 0;
  const canUndo = !undone && windowOpen && (!refused || refused.retryable);

  return (
    <section
      className={styles.receipt}
      data-state={undone ? 'undone' : 'committed'}
      data-testid="phil-action-receipt"
      aria-label={undone ? 'Undone' : 'Done'}
    >
      <p className={styles.headline}>
        {undone ? (
          <RotateCcw size={14} strokeWidth={2.4} aria-hidden />
        ) : (
          <Check size={14} strokeWidth={2.6} aria-hidden />
        )}
        <span data-testid="phil-action-receipt-title">
          {receiptHeadlineOf(result.writeAction, result.title, undone)}
        </span>
      </p>
      {undone ? null : <p className={styles.note}>Nothing was sent to anyone.</p>}

      <div className={styles.row}>
        <OpenLink link={result.recordLink} title={result.title} />
        <span className={styles.audit} title="Audit id" data-testid="phil-action-receipt-audit">
          #{result.auditId}
        </span>
        {canUndo ? (
          <GlassButton
            type="button"
            tone="clear"
            size="sm"
            className={styles.undo}
            disabled={state.status === 'undoing'}
            onClick={() => void undo()}
            data-testid="phil-action-receipt-undo"
          >
            {state.status === 'undoing'
              ? 'Undoing...'
              : `Undo · ${formatUndoCountdown(secondsLeft)} left`}
          </GlassButton>
        ) : null}
        {!undone && !windowOpen && !refused ? (
          <span className={styles.closed} data-testid="phil-action-receipt-closed">
            Undo window closed
          </span>
        ) : null}
      </div>

      {refused ? (
        <p className={styles.refused} role="status" data-testid="phil-action-receipt-refused">
          {refused.message}
        </p>
      ) : null}
    </section>
  );
}

/** An approval the server refused: nothing was created, in the server's words. */
function PhilActionReceiptRefused({ message }: { message: string }) {
  return (
    <p className={styles.notCreated} role="status" data-testid="phil-action-receipt-not-created">
      Not created. {message}
    </p>
  );
}

/** Every approved-write receipt on a message's stored LAM receipt. */
export function PhilActionReceipts({
  lamExecution,
  nonprofitId,
}: {
  lamExecution: unknown;
  nonprofitId: string | null | undefined;
}) {
  const results = React.useMemo(() => readApprovedWrites(lamExecution), [lamExecution]);
  if (results.length === 0) return null;
  return (
    <div className={styles.stack} data-testid="phil-action-receipts">
      {results.map((result, i) =>
        result.outcome === 'committed' ? (
          <PhilActionReceipt key={result.auditRecordId} result={result} nonprofitId={nonprofitId} />
        ) : (
          <PhilActionReceiptRefused key={`refused-${i}`} message={result.message} />
        ),
      )}
    </div>
  );
}
