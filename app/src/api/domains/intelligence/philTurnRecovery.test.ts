/**
 * Recovery after a dropped stream, and a retry that never sends a turn twice.
 * A virtual clock stands in for time; `attempt` stands in for one POST and
 * records every send, so "sent once" is counted, not assumed.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../philTranscripts', () => ({ philTranscriptsApi: { fetchSavedTurn: vi.fn() } }));

import type { SavedPhilTurnLookup } from '../philTranscripts';
import { PHIL_TURN_BUDGET } from './philTurnBudget';
import {
  deliverPhilTurn,
  planPhilTurnRecovery,
  type FetchSavedTurn,
  type PhilTurnAttempt,
  type RecoveryClock,
} from './philTurnRecovery';
import { PhilStreamError } from './philChatNdjsonStream';

const SAVED_ENVELOPE = {
  version: 'PhilV3Envelope',
  status: 'completed',
  message: { text: 'The gala is on April 12.' },
};

function virtualClock(): RecoveryClock & { t: () => number } {
  let t = 0;
  return {
    now: () => t,
    sleep: (ms) => {
      t += ms;
      return Promise.resolve();
    },
    t: () => t,
  };
}

/** Saved-turn lookups that say "not yet" `misses` times, then return the answer (or never). */
function savedAfter(misses: number | 'never') {
  const calls: Array<{ nonprofitId: string; turnKey: string }> = [];
  const fetchSaved: FetchSavedTurn = (input) => {
    calls.push(input);
    const found = misses !== 'never' && calls.length > misses;
    const data: SavedPhilTurnLookup = found
      ? { found: true, turnId: 't1', savedAt: '2026-11-29T18:00:00Z', envelope: SAVED_ENVELOPE }
      : { found: false };
    return Promise.resolve({ data, error: null });
  };
  return { fetchSaved, calls };
}

/** Attempts that each fail with the given error (after accepting when told to), or succeed. */
function attempts(
  script: Array<{ accept: boolean; error?: Error; body?: Record<string, unknown> }>,
) {
  const sends: boolean[] = [];
  const attempt: PhilTurnAttempt = (resend, hooks) => {
    sends.push(resend);
    const step = script[Math.min(sends.length - 1, script.length - 1)];
    if (step.accept) {
      hooks.onAccepted();
      hooks.onTurnKey('server-key');
    }
    return step.error ? Promise.reject(step.error) : Promise.resolve(step.body ?? {});
  };
  return { attempt, sends };
}

const dropped = () => new PhilStreamError('lost', 'STREAM_DROPPED', null, 'dropped');
const idle = () => new PhilStreamError('stalled', 'STREAM_IDLE_TIMEOUT', null, 'idle');
const gateway = (status: number) => new PhilStreamError('gw', null, status, 'http');

describe('planPhilTurnRecovery', () => {
  it('maps each failure stage to one recovery', () => {
    const at = { accepted: true, aborted: false };
    expect(planPhilTurnRecovery(dropped(), at)).toBe('poll_saved');
    expect(planPhilTurnRecovery(idle(), at)).toBe('poll_saved');
    expect(planPhilTurnRecovery(new PhilStreamError('x', 'E', 500, 'frame'), at)).toBe(
      'lookup_once',
    );
    expect(planPhilTurnRecovery(new PhilStreamError('x', 'N', null, 'network'), at)).toBe(
      'lookup_once',
    );
    expect(planPhilTurnRecovery(gateway(503), at)).toBe('resend_once');
    expect(planPhilTurnRecovery(gateway(504), at)).toBe('resend_once');
    expect(planPhilTurnRecovery(gateway(401), at)).toBe('none');
    expect(planPhilTurnRecovery(gateway(429), at)).toBe('none');
    expect(planPhilTurnRecovery(dropped(), { accepted: true, aborted: true })).toBe('none');
    expect(planPhilTurnRecovery(new Error('odd'), { accepted: false, aborted: false })).toBe(
      'none',
    );
    expect(planPhilTurnRecovery(new Error('odd'), { accepted: true, aborted: false })).toBe(
      'poll_saved',
    );
  });
});

describe('deliverPhilTurn: recovery after a mid-stream drop', () => {
  it('shows the saved answer when the stream drops after the server accepted the turn', async () => {
    const clock = virtualClock();
    const saved = savedAfter(2); // still running for two polls, then saved
    const { attempt, sends } = attempts([{ accept: true, error: dropped() }]);
    const onRecovering = vi.fn();
    const out = await deliverPhilTurn({
      nonprofitId: 'np',
      turnKey: 'client-key',
      attempt,
      onRecovering,
      fetchSaved: saved.fetchSaved,
      clock,
    });
    expect(out.recovered).toBe(true);
    expect(out.body).toEqual(SAVED_ENVELOPE);
    expect(sends).toEqual([false]); // posted exactly once, never re-sent
    expect(saved.calls).toHaveLength(3);
    // Looked up by the key the server used, read off the stream.
    expect(saved.calls.every((c) => c.turnKey === 'server-key' && c.nonprofitId === 'np')).toBe(
      true,
    );
    expect(clock.t()).toBe(2 * PHIL_TURN_BUDGET.recoveryPollMs);
    expect(onRecovering).toHaveBeenCalledTimes(1);
  });

  it('an idle timeout recovers the same way', async () => {
    const saved = savedAfter(0);
    const { attempt, sends } = attempts([{ accept: true, error: idle() }]);
    const out = await deliverPhilTurn({
      nonprofitId: 'np',
      turnKey: 'k',
      attempt,
      fetchSaved: saved.fetchSaved,
      clock: virtualClock(),
    });
    expect(out.recovered).toBe(true);
    expect(sends).toEqual([false]);
  });

  it('with no saved answer it polls only within the budget, then fails honestly', async () => {
    const clock = virtualClock();
    const saved = savedAfter('never');
    const err = dropped();
    const { attempt, sends } = attempts([{ accept: true, error: err }]);
    await expect(
      deliverPhilTurn({
        nonprofitId: 'np',
        turnKey: 'k',
        attempt,
        fetchSaved: saved.fetchSaved,
        clock,
      }),
    ).rejects.toBe(err);
    expect(sends).toEqual([false]);
    expect(clock.t()).toBeLessThanOrEqual(PHIL_TURN_BUDGET.clientTotalMs);
    expect(saved.calls.length).toBe(
      // One lookup at 0 s and one per poll interval up to the deadline, inclusive.
      Math.floor(PHIL_TURN_BUDGET.clientTotalMs / PHIL_TURN_BUDGET.recoveryPollMs) + 1,
    );
  });

  it('a lookup that errors counts as not yet, and polling continues', async () => {
    let n = 0;
    const fetchSaved: FetchSavedTurn = () => {
      n += 1;
      if (n === 1) return Promise.resolve({ data: null, error: new Error('timeout') });
      return Promise.resolve({
        data: { found: true, turnId: 't', savedAt: '', envelope: SAVED_ENVELOPE },
        error: null,
      });
    };
    const { attempt } = attempts([{ accept: true, error: dropped() }]);
    const out = await deliverPhilTurn({
      nonprofitId: 'np',
      turnKey: 'k',
      attempt,
      fetchSaved,
      clock: virtualClock(),
    });
    expect(out.recovered).toBe(true);
    expect(n).toBe(2);
  });

  it('a terminal error frame looks once and does not poll', async () => {
    const saved = savedAfter('never');
    const err = new PhilStreamError('boom', 'X', 500, 'frame');
    const { attempt } = attempts([{ accept: true, error: err }]);
    await expect(
      deliverPhilTurn({
        nonprofitId: 'np',
        turnKey: 'k',
        attempt,
        fetchSaved: saved.fetchSaved,
        clock: virtualClock(),
      }),
    ).rejects.toBe(err);
    expect(saved.calls).toHaveLength(1);
  });
});

describe('deliverPhilTurn: a retry never duplicates the send', () => {
  it('a gateway 503 before acceptance re-sends once, with the same key and resend: true', async () => {
    const { attempt, sends } = attempts([
      { accept: false, error: gateway(503) },
      { accept: true, body: { status: 'completed' } },
    ]);
    const saved = savedAfter('never');
    const out = await deliverPhilTurn({
      nonprofitId: 'np',
      turnKey: 'k',
      attempt,
      fetchSaved: saved.fetchSaved,
      clock: virtualClock(),
    });
    expect(sends).toEqual([false, true]);
    expect(out.resent).toBe(true);
    expect(out.recovered).toBe(false);
    expect(saved.calls).toHaveLength(0);
  });

  it('never sends a third time, even when the re-send fails too', async () => {
    const err = gateway(504);
    const { attempt, sends } = attempts([{ accept: false, error: err }]);
    await expect(
      deliverPhilTurn({ nonprofitId: 'np', turnKey: 'k', attempt, clock: virtualClock() }),
    ).rejects.toBe(err);
    expect(sends).toEqual([false, true]);
  });

  it('a network failure is never re-sent automatically: one lookup, then the error', async () => {
    const err = new PhilStreamError('Failed to fetch', 'NETWORK_ERROR', null, 'network');
    const { attempt, sends } = attempts([{ accept: false, error: err }]);
    const saved = savedAfter('never');
    await expect(
      deliverPhilTurn({
        nonprofitId: 'np',
        turnKey: 'k',
        attempt,
        fetchSaved: saved.fetchSaved,
        clock: virtualClock(),
      }),
    ).rejects.toBe(err);
    expect(sends).toEqual([false]);
    expect(saved.calls).toEqual([{ nonprofitId: 'np', turnKey: 'k' }]);
  });

  it('a refusal (401, 429) is final: no re-send, no lookup', async () => {
    for (const status of [401, 429]) {
      const err = gateway(status);
      const { attempt, sends } = attempts([{ accept: false, error: err }]);
      const saved = savedAfter(0);
      await expect(
        deliverPhilTurn({
          nonprofitId: 'np',
          turnKey: 'k',
          attempt,
          fetchSaved: saved.fetchSaved,
          clock: virtualClock(),
        }),
      ).rejects.toBe(err);
      expect(sends).toEqual([false]);
      expect(saved.calls).toHaveLength(0);
    }
  });

  it('a drop after acceptance is never re-sent, even with no saved answer', async () => {
    const { attempt, sends } = attempts([{ accept: true, error: dropped() }]);
    await expect(
      deliverPhilTurn({
        nonprofitId: 'np',
        turnKey: 'k',
        attempt,
        fetchSaved: savedAfter('never').fetchSaved,
        clock: virtualClock(),
      }),
    ).rejects.toBeInstanceOf(PhilStreamError);
    expect(sends).toEqual([false]);
  });

  it('a user stop (abort) does not recover or re-send', async () => {
    const controller = new AbortController();
    controller.abort();
    const { attempt, sends } = attempts([{ accept: true, error: dropped() }]);
    const saved = savedAfter(0);
    await expect(
      deliverPhilTurn({
        nonprofitId: 'np',
        turnKey: 'k',
        attempt,
        abortSignal: controller.signal,
        fetchSaved: saved.fetchSaved,
        clock: virtualClock(),
      }),
    ).rejects.toBeInstanceOf(PhilStreamError);
    expect(sends).toEqual([false]);
    expect(saved.calls).toHaveLength(0);
  });
});
