import type { ProviderToolTurn } from '../../providers/types.ts';
import type { AwareHistoryTurn } from '../types.ts';

/**
 * Defensive re-bound on the client-relayed conversation history (ingress already
 * bounds; a non-web caller might not). Keeps the LAST turns (most recent context
 * wins), truncates each turn's text, and drops blank turns.
 *
 * Both caps are a fact about the MODEL, not about nonprofits: they are declared as the
 * `aware-loop-history-caps` ration in `scripts/audit/shim_registry.json`.
 */
export const HISTORY_MAX_TURNS = 12;
export const HISTORY_TURN_MAX_CHARS = 6000;

/**
 * Map prior conversation turns onto provider turns, oldest first, so the model
 * sees the running conversation instead of a cold single turn. Assistant text
 * becomes a plain text block (prior tool traces / cards never re-enter the
 * context: they were verified for the turn they belonged to). Pure; never throws.
 */
export function toPriorProviderTurns(history: AwareHistoryTurn[] | undefined): ProviderToolTurn[] {
  if (!Array.isArray(history) || history.length === 0) return [];
  const bounded = history
    .filter((turn) => typeof turn?.text === 'string' && turn.text.trim().length > 0)
    .slice(-HISTORY_MAX_TURNS);
  return bounded.map((turn): ProviderToolTurn => {
    const text = turn.text.trim().slice(0, HISTORY_TURN_MAX_CHARS);
    if (turn.role === 'assistant') {
      return { kind: 'assistant', raw: [{ type: 'text', text }] };
    }
    return { kind: 'user', text };
  });
}
