/**
 * Phil NDJSON streaming-frame contract (Edge / Deno runtime, canonical).
 *
 * The CANONICAL side of the Phil streaming-frame wire shape: the progressive
 * `model_delta` + `block_start` / `block_delta` / `block_end` frames the Edge
 * stream relay (`phil/lib/stream.ts`) emits during a turn, plus the never-throw
 * structural guards a consumer narrows with. The frame TYPES + guards are mirrored
 * BYTE-FOR-BYTE into the client at `src/api/domains/intelligence/philNdjsonFrames.ts`
 * inside the matching `PHIL-NDJSON-MIRROR-START(frames)` ... `-END(frames)`
 * sentinel region; the drift guard reads both files via `--allow-read` (NOT a
 * cross-runtime import) and fails CI on any one-sided edit. This is a mirror
 * region distinct from the `PhilEnvelope` byte-mirror, scoped to the wire frames.
 *
 * The frames are an ADDITIVE, backwards-compatible projection of the turn: a client
 * that ignores them finalizes from the terminal `result` envelope exactly as today,
 * and unknown frame `type` values are ignored. The terminal envelope's `message.text`
 * + `message.blocks[]` stay the single source of truth (cite-or-strip already applied);
 * progressive frames are a render hint, never a governance bypass.
 *
 * The `StreamedTextSink` / `StreamedBlockEvent` / `StreamedBlockSink` types stream.ts
 * consumes are Edge-ONLY (no client counterpart, like `AwareToolEvent`) and live
 * OUTSIDE the byte-mirror region. `PhilBlockKind` is imported (no re-declaration)
 * from the envelope mirror, so the kind union stays single-sourced per runtime.
 *
 * Side-effect-free per the `<x>.io.ts` pattern: NO I/O, NO provider, NO DB, NO `any`.
 * No cross-runtime import. No em dashes.
 */

import type { PhilBlockKind, PhilV3BlockKind } from './blocks.io.ts';

// WAVE4-COMPAT: remove in W4-C1 (byte-identical mirror for philv3-ndjson-frames-mirror.test.ts)
// PHILV3-NDJSON-MIRROR-START(frames)
/**
 * Additive token-streaming frame. `payload.delta` is a contiguous answer chunk;
 * the concatenation of every `model_delta.payload.delta` in a turn, in arrival
 * order, equals the terminal envelope's `message.text`.
 */
export type PhilV3ModelDeltaFrame = {
  v: 1;
  type: 'model_delta';
  correlationId?: string;
  payload: { delta: string };
};

/**
 * Progressive block-open frame. `index` is the 0-based ordinal of the block in the
 * final `message.blocks[]`; `kind` is a `PhilV3BlockKind` so a client can pick the
 * in-progress renderer (e.g. a doc-generating spinner) before content completes.
 * The COMPLETE block is authoritative on the terminal envelope, so a client may
 * render progressively or wait for `result` (backwards-compatible).
 */
export type PhilV3BlockStartFrame = {
  v: 1;
  type: 'block_start';
  correlationId?: string;
  payload: { index: number; kind: PhilV3BlockKind };
};

/**
 * Progressive block-content frame. `payload.delta` is an opaque per-kind text chunk
 * (prose markdown / a card field), correlated to its block by `index`. The terminal
 * envelope's `message.blocks[index]` is authoritative; this is a render hint only.
 */
export type PhilV3BlockDeltaFrame = {
  v: 1;
  type: 'block_delta';
  correlationId?: string;
  payload: { index: number; delta: string };
};

/** Progressive block-close frame: the block at `index` is complete on the wire. */
export type PhilV3BlockEndFrame = {
  v: 1;
  type: 'block_end';
  correlationId?: string;
  payload: { index: number };
};

/** True for a non-null, non-array object. The shared shape every guard opens with. */
function isFrameRecord(rec: unknown): rec is Record<string, unknown> {
  return !!rec && typeof rec === 'object' && !Array.isArray(rec);
}

/** True for a non-null, non-array object `payload` on a frame record. */
function framePayload(rec: Record<string, unknown>): Record<string, unknown> | null {
  const payload = rec.payload;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  return payload as Record<string, unknown>;
}

/** Narrow an arbitrary NDJSON record to a `model_delta` frame. Never throws. */
export function isPhilV3ModelDeltaFrame(rec: unknown): rec is PhilV3ModelDeltaFrame {
  if (!isFrameRecord(rec) || rec.type !== 'model_delta') return false;
  const payload = framePayload(rec);
  return payload !== null && typeof payload.delta === 'string';
}

/**
 * Additive PROVISIONAL answer frame: unverified prose streamed while the model is
 * still writing. It is a render hint only and is NEVER part of `message.text`: the
 * terminal `result` envelope replaces it, after cite-or-strip, so a stripped claim
 * does not survive. `reset: true` means "replace the provisional text with this
 * delta" (a new model round began, or the stream withdrew what it showed); otherwise
 * append. A client must not keep provisional text as a floor under the final answer.
 */
export type PhilV3ModelProvisionalFrame = {
  v: 1;
  type: 'model_provisional';
  correlationId?: string;
  payload: { delta: string; reset: boolean };
};

/** Narrow an arbitrary NDJSON record to a `model_provisional` frame. Never throws. */
export function isPhilV3ModelProvisionalFrame(rec: unknown): rec is PhilV3ModelProvisionalFrame {
  if (!isFrameRecord(rec) || rec.type !== 'model_provisional') return false;
  const payload = framePayload(rec);
  return (
    payload !== null && typeof payload.delta === 'string' && typeof payload.reset === 'boolean'
  );
}

/** Narrow an arbitrary NDJSON record to a `block_start` frame. Never throws. */
export function isPhilV3BlockStartFrame(rec: unknown): rec is PhilV3BlockStartFrame {
  if (!isFrameRecord(rec) || rec.type !== 'block_start') return false;
  const payload = framePayload(rec);
  return payload !== null && typeof payload.index === 'number' && typeof payload.kind === 'string';
}

/** Narrow an arbitrary NDJSON record to a `block_delta` frame. Never throws. */
export function isPhilV3BlockDeltaFrame(rec: unknown): rec is PhilV3BlockDeltaFrame {
  if (!isFrameRecord(rec) || rec.type !== 'block_delta') return false;
  const payload = framePayload(rec);
  return payload !== null && typeof payload.index === 'number' && typeof payload.delta === 'string';
}

/** Narrow an arbitrary NDJSON record to a `block_end` frame. Never throws. */
export function isPhilV3BlockEndFrame(rec: unknown): rec is PhilV3BlockEndFrame {
  if (!isFrameRecord(rec) || rec.type !== 'block_end') return false;
  const payload = framePayload(rec);
  return payload !== null && typeof payload.index === 'number';
}
/**
 * The live lifecycle a turn passes through, derived from real runtime events
 * and never from the user's prompt: routing before the skill is chosen,
 * reading when a read tool consults a workspace surface, acting when an action
 * tool stages something, writing on the first streamed text or block, checking
 * while the high-risk artifact gate runs, then one of the three terminal states
 * (awaiting review, blocked, complete) read off the terminal envelope.
 */
export type PhilV3ActivityPhase =
  | 'routing'
  | 'reading'
  | 'acting'
  | 'writing'
  | 'checking'
  | 'awaiting_review'
  | 'blocked'
  | 'complete';

/**
 * Additive lifecycle frame. `seq` is monotonic within a turn so a client can
 * drop a stale or out-of-order frame; `label` is bounded, server-derived copy
 * from a closed mapping (never chain-of-thought, never the prompt); `surface`
 * names the workspace tab a read consulted when the tool is in the closed map.
 */
export type PhilV3PhaseFrame = {
  v: 1;
  type: 'phase_v1';
  correlationId?: string;
  payload: { seq: number; phase: PhilV3ActivityPhase; label: string; surface?: string };
};

/** What the high-risk artifact gate reported: checking, then exactly one outcome. */
export type PhilV3EvalStatus = 'checking' | 'ready_for_review' | 'held_back' | 'check_failed';

/**
 * Additive artifact-gate frame. `action` is the gated action (`grant_draft`,
 * `loi_draft`, `appeal_draft`, `outbound_letter`); `summary` is bounded,
 * user-safe copy; `reasons` are the gate's stable codes. A `ready_for_review`
 * frame means a person may now review the draft, never that it was approved or
 * sent.
 */
export type PhilV3EvalFrame = {
  v: 1;
  type: 'eval_v1';
  correlationId?: string;
  payload: {
    seq: number;
    action: string;
    status: PhilV3EvalStatus;
    summary: string;
    reasons: string[];
  };
};

const ACTIVITY_PHASES: ReadonlySet<string> = new Set([
  'routing',
  'reading',
  'acting',
  'writing',
  'checking',
  'awaiting_review',
  'blocked',
  'complete',
]);

const EVAL_STATUSES: ReadonlySet<string> = new Set([
  'checking',
  'ready_for_review',
  'held_back',
  'check_failed',
]);

/** Narrow an arbitrary NDJSON record to a `phase_v1` frame. Never throws. */
export function isPhilV3PhaseFrame(rec: unknown): rec is PhilV3PhaseFrame {
  if (!isFrameRecord(rec) || rec.type !== 'phase_v1') return false;
  const payload = framePayload(rec);
  return (
    payload !== null &&
    typeof payload.seq === 'number' &&
    typeof payload.phase === 'string' &&
    ACTIVITY_PHASES.has(payload.phase) &&
    typeof payload.label === 'string'
  );
}

/** Narrow an arbitrary NDJSON record to an `eval_v1` frame. Never throws. */
export function isPhilV3EvalFrame(rec: unknown): rec is PhilV3EvalFrame {
  if (!isFrameRecord(rec) || rec.type !== 'eval_v1') return false;
  const payload = framePayload(rec);
  return (
    payload !== null &&
    typeof payload.seq === 'number' &&
    typeof payload.action === 'string' &&
    typeof payload.status === 'string' &&
    EVAL_STATUSES.has(payload.status) &&
    typeof payload.summary === 'string' &&
    Array.isArray(payload.reasons)
  );
}
/**
 * Additive keep-alive frame. The Edge sends one after each 15 s with no other
 * frame while a turn waits on a slow step (usually the model), so the client's
 * idle timer and any proxy in between see activity. It carries no content: a
 * consumer counts it as activity and drops it, and a client that does not know
 * the type ignores it like any other unknown frame.
 */
export type PhilV3KeepaliveFrame = {
  v: 1;
  type: 'keepalive';
  correlationId?: string;
};

/** Narrow an arbitrary NDJSON record to a `keepalive` frame. Never throws. */
export function isPhilV3KeepaliveFrame(rec: unknown): rec is PhilV3KeepaliveFrame {
  return isFrameRecord(rec) && rec.type === 'keepalive';
}
/**
 * Additive status frame: a short, closed reason for a long wait. Separate from
 * `keepalive` (which only proves the pipe is open): a status names WHY nothing
 * has been said yet, so the UI can show a sign of life with honest words.
 *   - `starting_up`: the model host reported it is not ready (it is waking).
 *   - `still_working`: no answer text or step for a while; the turn is running.
 *   - `retrying`: a model call failed transiently and a retry has started.
 * `elapsedMs` is the time since the turn started. A client that does not know
 * the type ignores it like any other unknown frame.
 */
export type PhilV3TurnStatusReason = 'starting_up' | 'still_working' | 'retrying';

export type PhilV3StatusFrame = {
  v: 1;
  type: 'status';
  correlationId?: string;
  payload: { reason: PhilV3TurnStatusReason; elapsedMs: number };
};

const TURN_STATUS_REASONS: ReadonlySet<string> = new Set([
  'starting_up',
  'still_working',
  'retrying',
]);

/** Narrow an arbitrary NDJSON record to a well-formed `status` frame. Never throws. */
export function isPhilV3StatusFrame(rec: unknown): rec is PhilV3StatusFrame {
  if (!isFrameRecord(rec) || rec.type !== 'status') return false;
  const payload = rec.payload;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const p = payload as Record<string, unknown>;
  return (
    typeof p.reason === 'string' &&
    TURN_STATUS_REASONS.has(p.reason) &&
    typeof p.elapsedMs === 'number' &&
    Number.isFinite(p.elapsedMs)
  );
}

/**
 * Additive rare emote reaction frame. Emitted near turn start only on clear
 * human beats (explicit wins, warm gratitude, short operational sign-offs).
 */
export type PhilV3ReactionFrame = {
  v: 1;
  type: 'reaction';
  correlationId?: string;
  payload: { emoji: string };
};

/**
 * Additive Beat-1 immediate acknowledgment frame on deep web turns, emitted
 * before deep model/tool execution so the client shows a conversational bubble
 * and typing state immediately.
 */
export type PhilV3AckFrame = {
  v: 1;
  type: 'ack';
  correlationId?: string;
  payload: { text: string };
};

/** Narrow an arbitrary NDJSON record to a well-formed `reaction` frame. Never throws. */
export function isPhilV3ReactionFrame(rec: unknown): rec is PhilV3ReactionFrame {
  if (!isFrameRecord(rec) || rec.type !== 'reaction') return false;
  const payload = framePayload(rec);
  return payload !== null && typeof payload.emoji === 'string' && payload.emoji.trim().length > 0;
}

/** Narrow an arbitrary NDJSON record to a well-formed `ack` frame. Never throws. */
export function isPhilV3AckFrame(rec: unknown): rec is PhilV3AckFrame {
  if (!isFrameRecord(rec) || rec.type !== 'ack') return false;
  const payload = framePayload(rec);
  return payload !== null && typeof payload.text === 'string' && payload.text.trim().length > 0;
}
// PHILV3-NDJSON-MIRROR-END(frames)

/** Canonical Phil NDJSON frame types and guards (aliased from the Wave 4 mirrored declarations). */
export type PhilModelDeltaFrame = PhilV3ModelDeltaFrame;
export type PhilModelProvisionalFrame = PhilV3ModelProvisionalFrame;
export type PhilBlockStartFrame = PhilV3BlockStartFrame;
export type PhilBlockDeltaFrame = PhilV3BlockDeltaFrame;
export type PhilBlockEndFrame = PhilV3BlockEndFrame;
export type PhilActivityPhase = PhilV3ActivityPhase;
export type PhilPhaseFrame = PhilV3PhaseFrame;
export type PhilEvalStatus = PhilV3EvalStatus;
export type PhilEvalFrame = PhilV3EvalFrame;
export type PhilKeepaliveFrame = PhilV3KeepaliveFrame;
export type PhilTurnStatusReason = PhilV3TurnStatusReason;
export type PhilStatusFrame = PhilV3StatusFrame;
export type PhilReactionFrame = PhilV3ReactionFrame;
export type PhilAckFrame = PhilV3AckFrame;

export const isPhilModelDeltaFrame = isPhilV3ModelDeltaFrame;
export const isPhilModelProvisionalFrame = isPhilV3ModelProvisionalFrame;
export const isPhilBlockStartFrame = isPhilV3BlockStartFrame;
export const isPhilBlockDeltaFrame = isPhilV3BlockDeltaFrame;
export const isPhilBlockEndFrame = isPhilV3BlockEndFrame;
export const isPhilPhaseFrame = isPhilV3PhaseFrame;
export const isPhilEvalFrame = isPhilV3EvalFrame;
export const isPhilKeepaliveFrame = isPhilV3KeepaliveFrame;
export const isPhilStatusFrame = isPhilV3StatusFrame;
export const isPhilReactionFrame = isPhilV3ReactionFrame;
export const isPhilAckFrame = isPhilV3AckFrame;

// ─── Edge-only sink types (NO client counterpart, like AwareToolEvent) ───────

/** A synchronous per-delta text sink the stream relay maps onto `model_delta` frames. */
export type StreamedTextSink = (delta: string) => void;

/**
 * A progressive block event the loop reports to the stream relay, which maps it onto
 * a `block_start` / `block_delta` / `block_end` frame. `kind` is present on `start`;
 * `delta` is present on `delta`. The relay is a RELAY, not a validator: it emits
 * exactly what the sink reports (content-correctness is the block classifier's job),
 * and the terminal envelope's `message.blocks[]` stays authoritative.
 */
export interface StreamedBlockEvent {
  phase: 'start' | 'delta' | 'end';
  index: number;
  /** Present on `phase: 'start'`. */
  kind?: PhilBlockKind;
  /** Present on `phase: 'delta'`. */
  delta?: string;
}

/** A synchronous block-progress sink the stream relay maps onto `block_*` frames. */
export type StreamedBlockSink = (event: StreamedBlockEvent) => void;

/**
 * A synchronous PROVISIONAL text sink the stream relay maps onto `model_provisional`
 * frames: unverified prose shown while the model writes, replaced by the terminal
 * envelope. `reset` replaces what was shown instead of appending.
 */
export type StreamedProvisionalSink = (delta: string, reset: boolean) => void;

// ─── Pure frame builders (the relay's sink-to-frame mapping) ─────────────────

/** Build a `model_delta` frame from a streamed text chunk. Pure. */
export function modelDeltaFrame(correlationId: string, delta: string): PhilModelDeltaFrame {
  return { v: 1, type: 'model_delta', correlationId, payload: { delta } };
}

/** Build a `model_provisional` frame from a provisional chunk. Pure. */
export function modelProvisionalFrame(
  correlationId: string,
  delta: string,
  reset: boolean,
): PhilModelProvisionalFrame {
  return { v: 1, type: 'model_provisional', correlationId, payload: { delta, reset } };
}

/**
 * Build the `block_start` / `block_delta` / `block_end` frame for a reported block
 * event. The phase determines the frame `type` and which payload fields ride along
 * (`kind` on start, `delta` on delta). Pure; never throws. A `start` without `kind`
 * defaults to `prose` (the relay never invents content, only a renderer hint).
 */
export function blockEventFrame(
  correlationId: string,
  event: StreamedBlockEvent,
): PhilBlockStartFrame | PhilBlockDeltaFrame | PhilBlockEndFrame {
  if (event.phase === 'start') {
    return {
      v: 1,
      type: 'block_start',
      correlationId,
      payload: { index: event.index, kind: event.kind ?? 'prose' },
    };
  }
  if (event.phase === 'delta') {
    return {
      v: 1,
      type: 'block_delta',
      correlationId,
      payload: { index: event.index, delta: event.delta ?? '' },
    };
  }
  return { v: 1, type: 'block_end', correlationId, payload: { index: event.index } };
}

/** Build one `phase_v1` frame. `surface` is omitted (never null) when unknown. */
export function phaseFrame(
  correlationId: string,
  payload: { seq: number; phase: PhilActivityPhase; label: string; surface?: string | null },
): PhilPhaseFrame {
  const { surface, ...rest } = payload;
  return {
    v: 1,
    type: 'phase_v1',
    correlationId,
    payload: { ...rest, ...(surface ? { surface } : {}) },
  };
}

/** Build one `eval_v1` frame. */
export function evalFrame(correlationId: string, payload: PhilEvalFrame['payload']): PhilEvalFrame {
  return { v: 1, type: 'eval_v1', correlationId, payload };
}

/** Build one `keepalive` frame. Pure. */
export function keepaliveFrame(correlationId: string): PhilKeepaliveFrame {
  return { v: 1, type: 'keepalive', correlationId };
}

/** Build one `status` frame. Pure. `elapsedMs` is floored at 0 and rounded. */
export function statusFrame(
  correlationId: string,
  reason: PhilTurnStatusReason,
  elapsedMs: number,
): PhilStatusFrame {
  const ms = Number.isFinite(elapsedMs) ? Math.max(0, Math.round(elapsedMs)) : 0;
  return { v: 1, type: 'status', correlationId, payload: { reason, elapsedMs: ms } };
}

/** Build one `reaction` frame. Pure. */
export function reactionFrame(correlationId: string, emoji: string): PhilReactionFrame {
  return { v: 1, type: 'reaction', correlationId, payload: { emoji } };
}

/** Build one `ack` frame. Pure. */
export function ackFrame(correlationId: string, text: string): PhilAckFrame {
  return { v: 1, type: 'ack', correlationId, payload: { text } };
}
