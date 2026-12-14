/**
 * Deliver one Phil chat turn without a blank screen and without sending twice.
 *
 * The rule: once the server has accepted a turn (HTTP 200 on the stream), the
 * browser NEVER posts it again. If the stream then drops, idles out or ends
 * without a result, the answer may still be finishing on the server and is
 * saved to `phil_turns` under the turn key, so the browser polls for it
 * (`fetchSavedTurn`) until the turn budget runs out. Only then does it show an
 * honest failure.
 *
 * Before acceptance:
 *   - a 502 / 503 / 504 means the function did not answer at all; the turn is
 *     re-sent ONCE with the same key and `resend: true`, and the server replays
 *     a saved answer instead of running it again if one exists.
 *   - a network failure is ambiguous (the request may have arrived), so it is
 *     never re-sent automatically; one saved-turn lookup, then the error.
 *   - any other HTTP refusal (401, 403, 429, 400) is final.
 * A terminal `error` frame means the turn ran and failed: one lookup, no poll.
 *
 * Every number comes from `PHIL_TURN_BUDGET`. No `any`.
 */
import {
  philTranscriptsApi,
  type PhilTranscriptsResult,
  type SavedPhilTurnLookup,
} from '../philTranscripts';
import { PHIL_TURN_BUDGET } from './philTurnBudget';
import { PhilStreamError } from './philChatNdjsonStream';

/** What to do after a failed attempt. */
export type PhilTurnRecoveryPlan = 'none' | 'resend_once' | 'poll_saved' | 'lookup_once';

/** HTTP statuses that mean the function never answered, so nothing ran. */
const GATEWAY_STATUSES: ReadonlySet<number> = new Set([502, 503, 504]);

/** Pause before the single re-send, so a cold function has a moment to boot. */
export const PHIL_TURN_RESEND_DELAY_MS = 1_000;

/** Decide how to recover from one failed attempt. Pure. */
export function planPhilTurnRecovery(
  err: unknown,
  ctx: { accepted: boolean; aborted: boolean },
): PhilTurnRecoveryPlan {
  if (ctx.aborted) return 'none';
  if (!(err instanceof PhilStreamError)) return ctx.accepted ? 'poll_saved' : 'none';
  switch (err.stage) {
    case 'http':
      return err.httpStatus !== null && GATEWAY_STATUSES.has(err.httpStatus)
        ? 'resend_once'
        : 'none';
    case 'network':
    case 'frame':
      return 'lookup_once';
    case 'idle':
    case 'dropped':
      return 'poll_saved';
    default:
      return 'none';
  }
}

/** A fresh turn key when the caller did not bring one (36 chars, the Edge limit). */
export function createPhilTurnKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `phil-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export type FetchSavedTurn = (input: {
  nonprofitId: string;
  turnKey: string;
}) => Promise<PhilTranscriptsResult<SavedPhilTurnLookup>>;

export interface RecoveryClock {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

const realClock: RecoveryClock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/**
 * Ask for the saved answer until it appears or `deadlineAt` passes. A failed
 * lookup counts as "not yet" and the poll continues. `once` asks exactly once.
 */
export async function waitForSavedPhilTurn(args: {
  nonprofitId: string;
  turnKey: string;
  deadlineAt: number;
  once?: boolean;
  pollMs?: number;
  abortSignal?: AbortSignal;
  fetchSaved?: FetchSavedTurn;
  clock?: RecoveryClock;
}): Promise<Record<string, unknown> | null> {
  const fetchSaved = args.fetchSaved ?? ((input) => philTranscriptsApi.fetchSavedTurn(input));
  const clock = args.clock ?? realClock;
  const pollMs = args.pollMs ?? PHIL_TURN_BUDGET.recoveryPollMs;
  for (;;) {
    if (args.abortSignal?.aborted) return null;
    const { data } = await fetchSaved({ nonprofitId: args.nonprofitId, turnKey: args.turnKey });
    if (data?.found) return data.envelope;
    if (args.once || clock.now() + pollMs > args.deadlineAt) return null;
    await clock.sleep(pollMs);
  }
}

/** Callbacks one attempt reports through, so recovery knows how far it got. */
export interface PhilTurnAttemptHooks {
  onAccepted: () => void;
  onTurnKey: (serverKey: string) => void;
}

/** One POST of the turn. `resend` is true only on the single gateway re-send. */
export type PhilTurnAttempt = (
  resend: boolean,
  hooks: PhilTurnAttemptHooks,
) => Promise<Record<string, unknown>>;

export interface PhilTurnDeliveryResult {
  body: Record<string, unknown>;
  /** The answer came from `phil_turns` after the stream failed. */
  recovered: boolean;
  /** The turn was re-sent once (same key) after a gateway failure. */
  resent: boolean;
  /** The key the server used (read off the stream), or the one we sent. */
  turnKey: string;
}

/**
 * Run the turn, recover a saved answer when the stream fails after the server
 * accepted it, and re-send at most once, with the same key, when the function
 * never answered. Throws the original error when no saved answer exists.
 */
export async function deliverPhilTurn(args: {
  nonprofitId: string;
  turnKey: string;
  attempt: PhilTurnAttempt;
  abortSignal?: AbortSignal;
  onRecovering?: (elapsedMs: number) => void;
  fetchSaved?: FetchSavedTurn;
  clock?: RecoveryClock;
}): Promise<PhilTurnDeliveryResult> {
  const clock = args.clock ?? realClock;
  const startedAt = clock.now();
  const deadlineAt = startedAt + PHIL_TURN_BUDGET.clientTotalMs;
  let turnKey = args.turnKey;
  let resent = false;

  for (;;) {
    let accepted = false;
    const hooks: PhilTurnAttemptHooks = {
      onAccepted: () => {
        accepted = true;
      },
      onTurnKey: (serverKey) => {
        turnKey = serverKey;
      },
    };
    try {
      const body = await args.attempt(resent, hooks);
      return { body, recovered: false, resent, turnKey };
    } catch (err) {
      const plan = planPhilTurnRecovery(err, {
        accepted,
        aborted: args.abortSignal?.aborted ?? false,
      });
      if (plan === 'resend_once' && !resent) {
        resent = true;
        await clock.sleep(PHIL_TURN_RESEND_DELAY_MS);
        continue;
      }
      if (plan === 'poll_saved' || plan === 'lookup_once') {
        args.onRecovering?.(clock.now() - startedAt);
        const saved = await waitForSavedPhilTurn({
          nonprofitId: args.nonprofitId,
          turnKey,
          deadlineAt,
          once: plan === 'lookup_once',
          abortSignal: args.abortSignal,
          fetchSaved: args.fetchSaved,
          clock,
        });
        if (saved) return { body: saved, recovered: true, resent, turnKey };
      }
      throw err;
    }
  }
}
