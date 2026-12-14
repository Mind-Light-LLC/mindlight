/**
 * The envelope `meta` block, assembled in one place for the completed and the
 * terminal paths of PhilCore. Pure: takes what the turn measured, returns the
 * mirrored PhilMeta shape. Lifted out of core.ts when the turn receipt (tools
 * offered and called, records consulted, the specialist handback) pushed that
 * file past the 400-line cap; the receipt is the reason this module exists, so
 * its rules live here too.
 */

import type {
  PhilHandback,
  PhilMeta,
  PhilRecordConsulted,
  PhilSubAgent,
  PhilVerifyStats,
} from './envelope.ts';

/** Bound on the handback reason carried on the envelope (audit keeps the full text). */
export const HANDBACK_REASON_MAX = 600;

/** The specialist handback as the envelope carries it. */
export function buildHandback(skill: string, reason: string): PhilHandback {
  return { skill, reason: reason.slice(0, HANDBACK_REASON_MAX) };
}

/** The receipt fields the completed and terminal paths stamp onto `meta`. */
export interface TurnReceipt {
  toolsOffered: string[] | null;
  toolsCalled: string[];
  recordsConsulted: PhilRecordConsulted[] | null;
  handback: PhilHandback | null;
  /** The sub-agent that handled the turn; absent when none did. */
  subAgent?: PhilSubAgent | null;
}

/**
 * The four receipt fields, or nothing when no receipt was built (a reader that
 * does not know a field ignores it; a writer that has nothing says nothing).
 * `toolsOffered` stays null on a non-aware skill, which is the honest value:
 * the model was never offered a tool surface, as opposed to being offered none.
 */
export function receiptMetaFields(receipt: TurnReceipt | undefined): Partial<PhilMeta> {
  if (!receipt) return {};
  return {
    toolsOffered: receipt.toolsOffered,
    toolsCalled: receipt.toolsCalled,
    recordsConsulted: receipt.recordsConsulted,
    handback: receipt.handback,
    // Only a turn that delegated carries the key, so every other meta is unchanged.
    ...(receipt.subAgent ? { subAgent: receipt.subAgent } : {}),
  };
}

export interface BuildTurnMetaArgs {
  runId: string | null;
  sessionId: string | null;
  channel: string;
  provider: string | null;
  /**
   * The model that actually answered, as reported by the skill draft. The
   * routing slice picks it and the aware loop threads it back out, so by the
   * time a turn reaches here the id is known and this is the last place it can
   * be recorded on the envelope. Until 2026-08 the envelope threw it away, so
   * `phil_turns.model` was NULL on every row and no answer, cost or regression
   * could be attributed to a model.
   */
  modelId: string | null;
  latencyMs: number;
  tokens?: { prompt: number; completion: number; total: number } | null;
  /** The org clock the aware turn started reading at; null when unknown. */
  orgClock?: number | null;
  /** The verifier's accounting for the turn; null when it did not run. */
  verify?: PhilVerifyStats | null;
  /** The turn receipt (tools offered and called, records read, handback). */
  receipt?: TurnReceipt;
}

/** Assemble `meta` for a completed turn. */
export function buildTurnMeta(args: BuildTurnMetaArgs): PhilMeta {
  return {
    runId: args.runId,
    sessionId: args.sessionId,
    channel: args.channel,
    modelId: args.modelId,
    provider: args.provider,
    latencyMs: args.latencyMs,
    // Provider token usage the routed skill captured (null when not captured).
    // Picked to the mirrored triple explicitly: the meter's cache split rides
    // the AUDIT event for cost pricing, never the client envelope contract.
    tokens: args.tokens
      ? { prompt: args.tokens.prompt, completion: args.tokens.completion, total: args.tokens.total }
      : null,
    // The org clock (docs/engineering/ADR_ORG_CLOCK.md): the lower bound on the
    // history this answer reflects. Null when the turn had no clock.
    orgClock: args.orgClock ?? null,
    // Cite-or-strip accounting (PhilVerifyStats). Null when the turn never
    // ran the verifier; the turn sink persists it as phil_turns.verify_stats.
    verify: args.verify ?? null,
    // The turn receipt: what was offered, what ran, what was read, who stepped
    // back. Every field is additive and null-safe for older readers.
    ...receiptMetaFields(args.receipt),
  };
}
