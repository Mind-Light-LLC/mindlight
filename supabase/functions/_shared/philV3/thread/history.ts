/**
 * Thread messages to the loop's prior turns (pure).
 *
 * The loop already takes `SkillMessage.history` as `AwareHistoryTurn[]`, and the
 * context compiler budgets those turns as `history` sections, newest valued
 * highest. So the thread reaches the model through the seam every port already
 * uses, and the compiler, not this file, decides how much of it fits.
 *
 * RATIONS. `THREAD_HISTORY_MESSAGES` and `THREAD_HISTORY_MESSAGE_MAX_CHARS` are
 * sized to today's context cost and match the web ingress bounds
 * (`HISTORY_MAX_TURNS`, `HISTORY_TURN_MAX_CHARS`), so moving web onto the thread
 * changes no prompt size. They are a `ration` in model-dependence terms; the
 * shim registry entry is owed (that file is under the context compiler cell's
 * claim on 2026-10-19).
 *
 * No `any`, no em dashes.
 */

import type { AwareHistoryTurn } from '../agent/types.ts';
import type { ThreadMessage } from './types.ts';

/** Newest messages a turn carries from its thread. Ration; see header. */
export const THREAD_HISTORY_MESSAGES = 12;

/** Per-message cap on carried text. Ration; see header. */
export const THREAD_HISTORY_MESSAGE_MAX_CHARS = 2000;

/**
 * Oldest-first messages to oldest-first history. Only `user` and `assistant`
 * pass: a `system` row is bookkeeping, never something a person or Phil said.
 * Blank rows drop, text is clipped, and the newest `limit` survive.
 */
export function threadToHistory(
  messages: readonly ThreadMessage[],
  limit: number = THREAD_HISTORY_MESSAGES,
): AwareHistoryTurn[] {
  const turns: AwareHistoryTurn[] = [];
  for (const message of [...messages].sort((a, b) => a.seq - b.seq)) {
    if (message.role !== 'user' && message.role !== 'assistant') continue;
    const text = message.content.trim().slice(0, THREAD_HISTORY_MESSAGE_MAX_CHARS);
    if (!text) continue;
    turns.push({ role: message.role, text });
  }
  return limit > 0 ? turns.slice(-limit) : [];
}

/**
 * The idempotency key for one side of one turn. Keyed by the turn's correlation
 * id, so a retried request writes nothing twice; distinct from the backfill's
 * `phil_turns:<id>:<role>` keys.
 */
export function turnMessageKey(correlationId: string, role: 'user' | 'assistant'): string {
  return `turn:${correlationId.slice(0, 120)}:${role}`;
}
