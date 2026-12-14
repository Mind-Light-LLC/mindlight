/**
 * The fiscal period lifecycle, as one pure module.
 *
 * draft -> closed -> locked, with a deliberate reopen path back from closed.
 * These rules are mirrored in SQL by 20260728140000_fiscal_period_close.sql
 * (the triggers and the close / reopen / lock RPCs). The database is the
 * enforcement point; this module is the same rules stated once for the sync
 * path and the UI, so all three agree on what is allowed and, more importantly,
 * on WHY something is refused.
 *
 * The load-bearing rule: a period whose trial balance does not balance cannot
 * be closed. Closing is what makes figures reproducible and lets a statement be
 * derived from them, so closing an unbalanced period would bless a set of
 * numbers that do not add up.
 */

export type PeriodStatus = 'draft' | 'closed' | 'locked';

export interface TransitionVerdict {
  allowed: boolean;
  /** Stated in the second person, because it is shown to the person blocked by it. */
  reason: string | null;
}

function deny(reason: string): TransitionVerdict {
  return { allowed: false, reason };
}

function allow(): TransitionVerdict {
  return { allowed: true, reason: null };
}

/** Only a draft period accepts new or changed trial balance lines. */
export function isMutable(status: PeriodStatus | string | null | undefined): boolean {
  return (status ?? 'draft') === 'draft';
}

export interface CloseInput {
  status: PeriodStatus;
  /** Debits equal credits, within a cent. */
  balanced: boolean;
  /** How many trial balance lines the period holds. */
  lineCount: number;
  /** Accounts on the trial balance with no chart_of_accounts match. */
  unclassifiedCount?: number;
}

/**
 * Whether a period may be closed.
 *
 * Unclassified accounts are NOT a blocker: they degrade the functional expense
 * split, which the statement engine already reports as a gap, and refusing to
 * close over them would leave an org unable to close at all. An unbalanced
 * trial balance IS a blocker, because nothing downstream can be trusted.
 */
export function canClose(input: CloseInput): TransitionVerdict {
  if (input.status === 'closed') {
    return deny('This period is already closed.');
  }
  if (input.status === 'locked') {
    return deny('This period is locked. Unlocking it is a deliberate act, not part of closing.');
  }
  if (input.lineCount === 0) {
    return deny(
      'This period holds no trial balance yet, so there is nothing to close. Sync it from your ' +
        'accounting system first.',
    );
  }
  if (!input.balanced) {
    return deny(
      'This period does not balance: its debits and credits differ. Closing it would freeze ' +
        'figures that do not add up. Fix the difference in your accounting system and sync again.',
    );
  }
  return allow();
}

/** Reopening is allowed from closed only. A locked period needs a platform admin. */
export function canReopen(status: PeriodStatus): TransitionVerdict {
  if (status === 'draft') {
    return deny('This period is already open.');
  }
  if (status === 'locked') {
    return deny(
      'This period is locked, which usually means it has been audited or filed. Reopening it ' +
        'needs a platform administrator.',
    );
  }
  return allow();
}

/** Locking is allowed from closed only: you cannot lock figures you never closed. */
export function canLock(status: PeriodStatus): TransitionVerdict {
  if (status === 'draft') {
    return deny('Close this period before locking it.');
  }
  if (status === 'locked') {
    return deny('This period is already locked.');
  }
  return allow();
}

/** Why a resync was refused, phrased for the person who triggered it. */
export function resyncRefusalReason(status: PeriodStatus): string {
  return (
    `This period is ${status}, so it was not resynced. ` +
    (status === 'locked'
      ? 'A locked period has usually been audited or filed; a platform administrator has to unlock it.'
      : 'Reopen it deliberately if the books really did change.')
  );
}
