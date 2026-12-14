/**
 * Phil client adapter.
 *
 * Goal: call the `phil` Edge function but return the SAME shape that the v2
 * adapter (`requestPhilV2TacticalShapedForClient`) returns, so the existing UI
 * hooks (`philSendHandler`, the tools-and-handoffs block, the card surface) keep
 * working unchanged. ADDITIVE and reached only when `VITE_PHIL` is on; with
 * the flag off the live v2 path is byte-unchanged.
 *
 * Streaming: the consumer reads NDJSON, rendering `model_delta` deltas live when
 * present (the Edge does not emit them yet) and relaying plan/step/tool frames to
 * the step-stream UI, and finalizes from the terminal `result` envelope. The
 * client is forward-compatible: it completes correctly whether or not the Edge
 * streams tokens.
 *
 * See: `docs/engineering/PHIL_HARNESS.md`.
 */

import { intelligenceApi } from '../../../api';
import { isPhilEnvelope, type PhilEnvelope } from '@/types/philEnvelope';
import {
  fetchPhilChatNdjsonStream,
  type PhilChatNdjsonParams,
} from '../../../api/domains/intelligence/philChatNdjsonStream';
import type {
  PhilNdjsonProgressFrame,
  PhilTurnStatusReason,
} from '../../../api/domains/intelligence/philNdjsonFrames';
import {
  createPhilTurnKey,
  deliverPhilTurn,
} from '../../../api/domains/intelligence/philTurnRecovery';
import { mapPhilEnvelopeToTacticalShape } from './assistant-session/mapEnvelopeToTacticalShape';
import { asChatHistory } from './assistant-session-shared/chatHistory';
import type { PhilRequestArgs } from './assistant-session/types';

export type { PhilRequestArgs } from './assistant-session/types';
export { mapPhilEnvelopeToTacticalShape } from './assistant-session/mapEnvelopeToTacticalShape';

/** Coerce an arbitrary Edge body into a `PhilEnvelope` (null when not one). */
function coercePhilEnvelope(value: unknown): PhilEnvelope | null {
  return isPhilEnvelope(value) ? value : null;
}

/**
 * Synchronous v3 turn: call `philChat` (no stream) and shape the envelope.
 * Throws on error so the existing catch in `philSendHandler` maps it to
 * user-visible bucket copy (parity with the v2 sync path).
 */
export async function requestPhilResponse(args: PhilRequestArgs) {
  const { nonprofitId, prompt, history = [], conversationId = null, clientDebugId = null } = args;

  const { data, error } = await intelligenceApi.philChat({
    nonprofitId,
    prompt,
    history: asChatHistory(history),
    conversationId,
    clientDebugId,
    providerHint: 'anthropic',
    stream: false,
    locale: args.locale ?? undefined,
    responseLength: args.responseLength ?? undefined,
    tone: args.tone ?? undefined,
    proactivity: args.proactivity ?? undefined,
    pageContext: args.pageContext ?? undefined,
    pageEntityId: args.pageEntityId ?? undefined,
    programId: args.programId ?? undefined,
    transactionId: args.transactionId ?? undefined,
    attachments: args.attachments && args.attachments.length > 0 ? args.attachments : undefined,
    opportunityId: args.opportunityId ?? undefined,
    inlineSections:
      args.inlineSections && args.inlineSections.length > 0 ? args.inlineSections : undefined,
  });

  if (error) throw error;

  return mapPhilEnvelopeToTacticalShape(coercePhilEnvelope(data), args);
}

export type PhilShapedResponse = Awaited<ReturnType<typeof requestPhilResponse>>;

/** The streamed turn's shape: the usual response plus how the answer was delivered. */
export type PhilStreamShapedResponse = PhilShapedResponse & { turnDelivery: PhilTurnDelivery };

/**
 * Why the live turn is still waiting, for the progress UI. The first three come
 * from the Edge `status` frame; `recovering` is the client's own: the stream
 * failed after the server accepted the turn and the saved answer is being
 * fetched from `phil_turns`. `elapsedMs` counts from the start of the turn.
 */
export type PhilTurnLiveStatusReason = PhilTurnStatusReason | 'recovering';

export interface PhilTurnLiveStatus {
  reason: PhilTurnLiveStatusReason;
  elapsedMs: number;
}

/** How the answer reached the screen, carried on the shaped response as `turnDelivery`. */
export interface PhilTurnDelivery {
  /** The turn's key (`clientDebugId`); a retry must reuse it. */
  turnKey: string;
  /** The answer came from `phil_turns` after the stream failed. */
  recovered: boolean;
  /** The turn was re-sent once, same key, after the function did not answer. */
  resent: boolean;
  /** The model that answered, when the server reports it. */
  servedModel: string | null;
  /** The server reports a backup model answered (the cold-wake fallback). */
  answeredByBackup: boolean;
}

/**
 * Read which model answered off the envelope meta. `servedModel` and `backend`
 * are read when the server sends them; until it does, the requested `modelId`
 * stands in and `answeredByBackup` stays false (never guessed).
 */
export function readServedModel(envelope: PhilEnvelope | null): {
  servedModel: string | null;
  answeredByBackup: boolean;
} {
  const meta = (envelope?.meta ?? null) as unknown as Record<string, unknown> | null;
  if (!meta) return { servedModel: null, answeredByBackup: false };
  const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
  const servedModel = str(meta.servedModel) ?? str(meta.modelId);
  const answeredByBackup =
    meta.answeredByBackup === true ||
    meta.fallback === true ||
    meta.backend === 'cold_wake_fallback';
  return { servedModel, answeredByBackup };
}

/** Stream relay handlers for a v3 turn (step-stream UI + live token deltas). */
export type PhilStreamHandlers = {
  /** Relay plan / step / tool frames to the existing step-stream UI. */
  onProgressFrame?: (frame: PhilNdjsonProgressFrame) => void;
  /** Append a contiguous answer chunk to the provisional row as it streams. */
  onModelDelta?: (delta: string) => void;
  /** Unverified answer text shown while Phil writes; `reset` replaces instead of appending. */
  onProvisionalDelta?: (delta: string, reset: boolean) => void;
  /** The latest wait reason (waking, quiet, retrying, recovering) for the progress UI. */
  onTurnStatus?: (status: PhilTurnLiveStatus) => void;
};

/**
 * Streaming v3 turn: consume the NDJSON stream and shape the terminal envelope.
 * Renders `model_delta` deltas live when present, relays progress frames, and
 * finalizes from the `result` envelope even when no `model_delta` arrives.
 *
 * Every turn carries a key (`clientDebugId`, generated when absent). When the
 * stream fails after the server accepted the turn, the saved answer is fetched
 * by that key instead of showing a failure (`philTurnRecovery.ts`); a turn is
 * never posted twice once accepted, and a re-send reuses the same key. Pass
 * `resend: true` with the original key to retry a turn the user already sent.
 */
export async function requestPhilStreamShapedForClient(
  args: PhilRequestArgs & {
    abortSignal?: AbortSignal;
    streamHandlers?: PhilStreamHandlers | null;
    /** Retry of a turn already sent with this `clientDebugId`; the server replays a saved answer. */
    resend?: boolean;
  },
): Promise<PhilStreamShapedResponse> {
  const {
    nonprofitId,
    prompt,
    history = [],
    conversationId = null,
    clientDebugId = null,
    abortSignal,
    streamHandlers = null,
  } = args;

  const turnKey = clientDebugId || createPhilTurnKey();
  const params: PhilChatNdjsonParams = {
    nonprofitId,
    prompt,
    history: asChatHistory(history),
    conversationId,
    clientDebugId: turnKey,
    providerHint: 'anthropic',
    locale: args.locale ?? undefined,
    responseLength: args.responseLength ?? undefined,
    tone: args.tone ?? undefined,
    proactivity: args.proactivity ?? undefined,
    pageContext: args.pageContext ?? undefined,
    pageEntityId: args.pageEntityId ?? undefined,
    programId: args.programId ?? undefined,
    transactionId: args.transactionId ?? undefined,
    attachments: args.attachments && args.attachments.length > 0 ? args.attachments : undefined,
    opportunityId: args.opportunityId ?? undefined,
    inlineSections:
      args.inlineSections && args.inlineSections.length > 0 ? args.inlineSections : undefined,
    revise: args.revise ?? undefined,
  };

  const onTurnStatus = streamHandlers?.onTurnStatus;
  const delivery = await deliverPhilTurn({
    nonprofitId,
    turnKey,
    abortSignal,
    onRecovering: (elapsedMs) => onTurnStatus?.({ reason: 'recovering', elapsedMs }),
    attempt: (resend, hooks) =>
      fetchPhilChatNdjsonStream(resend || args.resend ? { ...params, resend: true } : params, {
        abortSignal,
        onProgressFrame: streamHandlers?.onProgressFrame,
        onModelDelta: streamHandlers?.onModelDelta,
        onProvisionalDelta: streamHandlers?.onProvisionalDelta,
        onStatusFrame: onTurnStatus
          ? (frame) =>
              onTurnStatus({ reason: frame.payload.reason, elapsedMs: frame.payload.elapsedMs })
          : undefined,
        onAccepted: hooks.onAccepted,
        onTurnKey: hooks.onTurnKey,
      }),
  });

  const envelope = coercePhilEnvelope(delivery.body);
  const turnDelivery: PhilTurnDelivery = {
    turnKey: delivery.turnKey,
    recovered: delivery.recovered,
    resent: delivery.resent,
    ...readServedModel(envelope),
  };
  return { ...mapPhilEnvelopeToTacticalShape(envelope, args), turnDelivery };
}

/**
 * Entry point the dashboard dispatch calls for the `'v3'` runtime path. Prefers
 * the streaming consumer (forward-compatible with token deltas); the sync method
 * remains available via `requestPhilResponse`.
 */
export async function requestPhilTacticalShapedForClient(
  args: PhilRequestArgs & {
    abortSignal?: AbortSignal;
    streamHandlers?: PhilStreamHandlers | null;
    resend?: boolean;
  },
): Promise<PhilStreamShapedResponse> {
  return requestPhilStreamShapedForClient(args);
}
