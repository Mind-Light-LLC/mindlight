import type { PhilMessage } from '../../types';

/**
 * Quiet chrome for end users. Internal planning cards ("This turn" / `plan`)
 * and unsolicited uiActions pill walls stay out of the thread unless an
 * operator flag is on. Pure: no I/O, no mutation of the input message.
 */

export interface PhilQuietChromeOptions {
  /** Explicit operator/debug opt-in. Defaults to `VITE_PHIL_SHOW_OPERATOR_CHROME === 'true'`. */
  readonly operatorChrome?: boolean;
}

export function isOperatorChromeEnabled(): boolean {
  return import.meta.env?.VITE_PHIL_SHOW_OPERATOR_CHROME === 'true';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** True for the internal turn-plan card emitted by `turnPlan.card.ts`. */
export function isInternalPlanCard(card: unknown): boolean {
  const record = asRecord(card);
  if (!record) return false;
  if (asRecord(record.data)?.kind === 'turn_plan') return true;
  return record.kind === 'plan' && record.title === 'This turn';
}

function isInternalPlanBlock(block: unknown): boolean {
  const record = asRecord(block);
  return record?.kind === 'card' && isInternalPlanCard(record.card);
}

/**
 * Generic bottom uiActions pill walls (`Upload receipts...`, `Connect Google
 * Drive...`, `Connect Outlook...`) are suppressed on normal assistant replies
 * and only appear when the explicit operator/debug chrome flag is enabled.
 * Explicit clarify choices (`PhilClarifyQuestionChips`) and inline cards
 * (`PhilAnswerActions`) are unaffected.
 */
export function shouldShowUiActionPills(
  _msg: PhilMessage,
  opts: PhilQuietChromeOptions = {},
): boolean {
  return Boolean(opts.operatorChrome ?? isOperatorChromeEnabled());
}

const EXPLICIT_SOURCE_REQUEST_RE =
  /\b(?:where\s+(?:did|does)\s+(?:that|this|those|it)\s+come\s+from|where(?:'s|\s+is)\s+(?:that|this|it)\s+from|sources?|cit(?:e|ations?)|which\s+records?|show\s+(?:me\s+)?proof)\b/i;

/**
 * True only when the user explicitly asked where an answer came from (sources,
 * citations, proof, or which record). Default turns keep citation pills hidden
 * while preserving all citations in the message envelope.
 */
export function userRequestedSources(precedingUserText?: string | null): boolean {
  if (typeof precedingUserText !== 'string') return false;
  const trimmed = precedingUserText.trim();
  if (!trimmed) return false;
  return EXPLICIT_SOURCE_REQUEST_RE.test(trimmed);
}

function isFollowUpSeedPill(action: unknown): boolean {
  const rec = asRecord(action);
  return rec?.type === 'seed_followup';
}

/** Returns the message without internal plan cards, and without unearned or follow-up seed pills. */
export function applyQuietChrome<T extends PhilMessage>(
  msg: T,
  opts: PhilQuietChromeOptions = {},
): T {
  if (msg.role !== 'assistant') return msg;
  if (opts.operatorChrome ?? isOperatorChromeEnabled()) return msg;
  const row = msg as T & { blocks?: unknown; cards?: unknown; uiActions?: unknown };
  const next: Record<string, unknown> = { ...msg };
  if (Array.isArray(row.cards)) next.cards = row.cards.filter((c) => !isInternalPlanCard(c));
  if (Array.isArray(row.blocks)) next.blocks = row.blocks.filter((b) => !isInternalPlanBlock(b));
  if (!shouldShowUiActionPills(next as PhilMessage, opts)) {
    next.uiActions = [];
  } else if (Array.isArray(row.uiActions)) {
    next.uiActions = row.uiActions.filter((action) => !isFollowUpSeedPill(action));
  }
  return next as T;
}
