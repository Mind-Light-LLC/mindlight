/**
 * usePhilUndoWrite: the undo half of an action receipt (thread 3, dark behind
 * `phil.action_receipts`).
 *
 * - `secondsLeft` counts down to the server's `undoUntil`. It is DISPLAY ONLY:
 *   the server owns the window and re-checks it on every undo, so a fast or slow
 *   client clock can only hide the button early or show it late, never undo
 *   outside the window.
 * - `undo()` calls `undo-write` once at a time. A refusal keeps the server's
 *   own message; only a failed check or a lost call may be retried.
 *
 * No `any`. No em dashes.
 */

import { intelligenceApi } from '@api';
import {
  PHIL_UNDO_RETRYABLE_REASONS,
  isPhilWriteRefusal,
} from '@api/domains/intelligence/philApprovedWriteActions';
import { useCallback, useEffect, useRef, useState } from 'react';

export type PhilUndoState =
  | { status: 'idle' }
  | { status: 'undoing' }
  | { status: 'undone'; message: string }
  | { status: 'refused'; reason: string; message: string; retryable: boolean };

export interface UsePhilUndoWriteArgs {
  nonprofitId: string | null | undefined;
  auditRecordId: string;
  /** Server clock deadline, ISO. */
  undoUntil: string;
  /** Test seam for the clock. */
  now?: () => number;
}

export interface UsePhilUndoWrite {
  state: PhilUndoState;
  /** Whole seconds until the displayed window closes; 0 once it has. */
  secondsLeft: number;
  undo: () => Promise<void>;
}

function secondsUntil(deadlineMs: number, nowMs: number): number {
  if (!Number.isFinite(deadlineMs)) return 0;
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}

/** "1:58" for the countdown label. */
export function formatUndoCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function usePhilUndoWrite({
  nonprofitId,
  auditRecordId,
  undoUntil,
  now = Date.now,
}: UsePhilUndoWriteArgs): UsePhilUndoWrite {
  const deadlineMs = Date.parse(undoUntil);
  const nowRef = useRef(now);
  nowRef.current = now;
  const [secondsLeft, setSecondsLeft] = useState(() => secondsUntil(deadlineMs, now()));
  const [state, setState] = useState<PhilUndoState>({ status: 'idle' });
  const inFlight = useRef(false);
  const settled = state.status === 'undone';

  useEffect(() => {
    const tick = () => setSecondsLeft(secondsUntil(deadlineMs, nowRef.current()));
    tick();
    if (settled || secondsUntil(deadlineMs, nowRef.current()) === 0) return undefined;
    const timer = setInterval(() => {
      tick();
      if (secondsUntil(deadlineMs, nowRef.current()) === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [deadlineMs, settled]);

  const undo = useCallback(async () => {
    if (inFlight.current) return;
    const orgId = nonprofitId?.trim() ?? '';
    if (!orgId) {
      setState({
        status: 'refused',
        reason: 'invalid_request',
        message: 'Open your workspace to undo this.',
        retryable: false,
      });
      return;
    }
    inFlight.current = true;
    setState({ status: 'undoing' });
    try {
      const outcome = await intelligenceApi.philUndoWrite({ nonprofitId: orgId, auditRecordId });
      setState(
        isPhilWriteRefusal(outcome)
          ? {
              status: 'refused',
              reason: outcome.reason,
              message: outcome.message,
              retryable: PHIL_UNDO_RETRYABLE_REASONS.has(outcome.reason),
            }
          : { status: 'undone', message: outcome.message },
      );
    } catch (error) {
      setState({
        status: 'refused',
        reason: 'transport_error',
        message:
          error instanceof Error && error.message ? error.message : 'Could not undo. Try again.',
        retryable: true,
      });
    } finally {
      inFlight.current = false;
    }
  }, [auditRecordId, nonprofitId]);

  return { state, secondsLeft, undo };
}
