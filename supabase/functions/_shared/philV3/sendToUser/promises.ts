/**
 * The promise check (pure). A run that told a person "I will have this by
 * Friday" opened a row in the promise ledger (`philPromises`, table
 * `phil_promises`). Before a workflow marks that run complete, it asks this
 * check which of the run's promises are still open; any open one refuses the
 * completion, so a run can never finish while quietly owing someone.
 *
 * Domain fact: a promise is a record about the org's work, whatever model
 * phrased it. Reads only the ledger's own row type; no I/O, no `any`, no em
 * dashes.
 */

import type { PhilPromise } from '../../philPromises/types.ts';

export interface PromiseCheck {
  /** True only when no promise opened in the run is still open. */
  canComplete: boolean;
  open: PhilPromise[];
  /** The open ones whose due time has already passed. */
  overdue: PhilPromise[];
  settled: PhilPromise[];
  /** One plain sentence a workflow can log or show when it refuses. */
  reason: string | null;
}

/**
 * Which of the promises opened in a run are still open. `now` marks the open
 * ones already overdue. A promise with an unreadable due time is open, never
 * overdue: a date nobody can read is not evidence of lateness.
 */
export function checkRunPromises(promises: readonly PhilPromise[], now: Date): PromiseCheck {
  const open: PhilPromise[] = [];
  const overdue: PhilPromise[] = [];
  const settled: PhilPromise[] = [];
  const seen = new Set<string>();
  for (const promise of promises) {
    if (seen.has(promise.id)) continue;
    seen.add(promise.id);
    if (promise.status !== 'open') {
      settled.push(promise);
      continue;
    }
    open.push(promise);
    const due = promise.dueAt ? Date.parse(promise.dueAt) : Number.NaN;
    if (Number.isFinite(due) && due < now.getTime()) overdue.push(promise);
  }
  const noun = open.length === 1 ? 'promise is' : 'promises are';
  return {
    canComplete: open.length === 0,
    open,
    overdue,
    settled,
    reason:
      open.length === 0
        ? null
        : `${open.length} ${noun} still open` +
          (overdue.length > 0 ? `, ${overdue.length} past due` : '') +
          '; keep, break or cancel each before the run completes.',
  };
}
