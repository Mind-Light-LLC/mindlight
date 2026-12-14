/**
 * Every time limit on a Phil turn agrees across layers.
 *
 * Reads the Edge source of truth, the gateway infra and the SMS deferral as
 * text (the browser cannot import Deno or CDK code) and checks the client copy
 * against them, then checks the chain itself: the client never gives up before
 * a cold wake plus a full turn, the idle limit outlasts the keep-alive, and the
 * SMS deferral outlasts the turn it waits on.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PHIL_TURN_BUDGET } from './philTurnBudget';
import { DEFAULT_PHIL_STREAM_CHUNK_IDLE_TIMEOUT_MS } from './philChatNdjsonStream';

const repo = resolve(__dirname, '../../../..');
const read = (path: string): string => readFileSync(resolve(repo, path), 'utf8');

/** Parse the `PHIL_TURN_BUDGET = Object.freeze({ ... })` literal in a source file. */
function parseBudget(source: string): Record<string, number> {
  const match = /PHIL_TURN_BUDGET = Object\.freeze\(\{([\s\S]*?)\}\);/.exec(source);
  if (!match) throw new Error('PHIL_TURN_BUDGET literal not found');
  const out: Record<string, number> = {};
  for (const line of match[1].split('\n')) {
    const kv = /^\s*(\w+):\s*([\d_]+),?\s*$/.exec(line);
    if (kv) out[kv[1]] = Number(kv[2].replace(/_/g, ''));
  }
  return out;
}

const edgeBudget = parseBudget(read('supabase/functions/_shared/philV3/agent/budget.ts'));

describe('Phil turn budget agreement', () => {
  it('the client copy matches the Edge source of truth exactly', () => {
    expect(Object.keys(edgeBudget).length).toBeGreaterThan(5);
    expect({ ...PHIL_TURN_BUDGET }).toEqual(edgeBudget);
  });

  it('uses the approved defaults: 90 s full, 30 s quick, 180 s cold wake', () => {
    expect(PHIL_TURN_BUDGET.fullTurnMs).toBe(90_000);
    expect(PHIL_TURN_BUDGET.quickTurnMs).toBe(30_000);
    expect(PHIL_TURN_BUDGET.coldWakeMs).toBe(180_000);
  });

  it('the Edge layers read the budget instead of their own numbers', () => {
    expect(read('supabase/functions/_shared/philV3/agent/budget.ts')).toContain(
      'TURN_WALL_CLOCK_MS: number = PHIL_TURN_BUDGET.fullTurnMs',
    );
    expect(read('supabase/functions/_shared/philV3/agent/budgetClass.ts')).toContain(
      'wallClockMs: PHIL_TURN_BUDGET.quickTurnMs',
    );
    expect(read('supabase/functions/phil/lib/streamKeepalive.ts')).toContain(
      'PHIL_TURN_BUDGET.keepaliveIntervalMs',
    );
    expect(read('supabase/functions/sms-gateway/lib/deferredReply.ts')).toContain(
      'DEFERRED_BUDGET_MS: number = PHIL_TURN_BUDGET.smsDeferredMs',
    );
    expect(read('supabase/functions/phil/lib/streamStatus.ts')).toContain(
      'PHIL_TURN_BUDGET.stillWorkingAfterMs',
    );
  });

  it('the client reader idles out on the budget number', () => {
    expect(DEFAULT_PHIL_STREAM_CHUNK_IDLE_TIMEOUT_MS).toBe(PHIL_TURN_BUDGET.clientIdleMs);
  });

  it('the GPU wake timeout in infra equals the cold-wake budget, under the gateway Lambda timeout', () => {
    const stack = read('infra/aws/lib/philInferenceStack.ts');
    const wake = /export const WAKE_TIMEOUT_SEC = (\d+);/.exec(stack);
    expect(wake).not.toBeNull();
    expect(Number(wake?.[1]) * 1000).toBe(PHIL_TURN_BUDGET.coldWakeMs);
    const lambdaTimeouts = [...stack.matchAll(/timeout: Duration\.seconds\((\d+)\)/g)].map((m) =>
      Number(m[1]),
    );
    expect(lambdaTimeouts.length).toBeGreaterThan(0);
    expect(Math.max(...lambdaTimeouts) * 1000).toBeGreaterThan(PHIL_TURN_BUDGET.coldWakeMs);
  });

  it('the chain holds: each layer waits longer than the layer it waits on', () => {
    const b = PHIL_TURN_BUDGET;
    expect(b.quickTurnMs).toBeLessThan(b.fullTurnMs);
    expect(b.stillWorkingAfterMs).toBeLessThan(b.keepaliveIntervalMs);
    // Two keep-alives fit inside one idle window, so one lost frame never aborts a turn.
    expect(b.clientIdleMs).toBeGreaterThanOrEqual(2 * b.keepaliveIntervalMs);
    // The browser outlasts a cold wake plus a full turn before it gives up.
    expect(b.clientTotalMs).toBeGreaterThanOrEqual(b.coldWakeMs + b.fullTurnMs);
    // ...and stays inside the Edge function's 400 s wall clock.
    expect(b.clientTotalMs).toBeLessThan(400_000);
    expect(b.smsDeferredMs).toBeGreaterThan(b.fullTurnMs);
    expect(b.recoveryPollMs).toBeLessThan(b.stillWorkingAfterMs);
  });
});
