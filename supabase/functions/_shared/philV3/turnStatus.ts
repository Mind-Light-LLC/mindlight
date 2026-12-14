/**
 * Turn-scoped status reporter (Edge / Deno runtime).
 *
 * A web chat turn shows a `status` frame when it waits a long time (see
 * `phil/lib/streamStatus.ts`). Some of those waits are only visible deep in the
 * stack: the provider resilience decorator knows when a model call is being
 * retried, but it has no handle on the stream. Threading a sink through the
 * turn runner, the core and every provider would touch a dozen files for one
 * word, so the stream binds a reporter to the turn's async context instead and
 * any code running inside that turn may call `reportTurnStatus`.
 *
 * Outside a bound turn (the sync JSON path, SMS, iMessage, evals, tests) the
 * call is a no-op. A reporter that throws is swallowed: a status line is never
 * worth failing a turn over. No `any`. No em dashes.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import type { PhilTurnStatusReason } from './ndjsonFrames.io.ts';

/** Receives one status reason from code running inside the bound turn. */
export type TurnStatusReporter = (reason: PhilTurnStatusReason) => void;

const storage = new AsyncLocalStorage<TurnStatusReporter>();

/** Run `fn` with `reporter` bound as the current turn's status reporter. */
export function runWithTurnStatus<T>(
  reporter: TurnStatusReporter,
  fn: () => Promise<T>,
): Promise<T> {
  return storage.run(reporter, fn);
}

/** Report a status reason to the current turn, if one is bound. Never throws. */
export function reportTurnStatus(reason: PhilTurnStatusReason): void {
  const reporter = storage.getStore();
  if (!reporter) return;
  try {
    reporter(reason);
  } catch {
    /* a status line never fails a turn */
  }
}
