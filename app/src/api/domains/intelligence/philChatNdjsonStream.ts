import api from '@api/client';
import { readActiveByokWirePayload } from '../philPlainModeStore';
import { PHIL_SUPABASE_FUNCTION } from './philSupabaseFunctionNames';
import type { PhilNdjsonProgressFrame, PhilStatusFrame } from './philNdjsonFrames';
import { parseNdjsonLine, processRecord, type PhilBlockFrame } from './philChatNdjsonStreamRecords';
import { PHIL_TURN_BUDGET } from './philTurnBudget';
import { resolveClientTimezone } from './philClientTimezone';

export type { PhilBlockFrame } from './philChatNdjsonStreamRecords';

/**
 * Default per-chunk idle timeout before aborting a stalled NDJSON stream. Any
 * bytes reset it, including the Edge's `keepalive` frames (every 15 s of quiet),
 * so only 45 s of true silence aborts a turn. Read from the one turn budget.
 */
export const DEFAULT_PHIL_STREAM_CHUNK_IDLE_TIMEOUT_MS: number = PHIL_TURN_BUDGET.clientIdleMs;

/**
 * Where a turn failed, which decides how the session recovers it:
 *   `http`     the server answered without starting the turn (non-2xx)
 *   `network`  the request never got an answer (offline, DNS, CORS)
 *   `frame`    the server ran the turn and sent a terminal `error` frame
 *   `idle`     the stream went silent past the idle limit
 *   `dropped`  the stream broke or ended without a terminal `result`
 */
export type PhilStreamFailureStage = 'http' | 'network' | 'frame' | 'idle' | 'dropped';

export class PhilStreamError extends Error {
  readonly code: string | null;
  readonly httpStatus: number | null;
  readonly stage: PhilStreamFailureStage;

  constructor(
    message: string,
    code: string | null = null,
    httpStatus: number | null = null,
    stage: PhilStreamFailureStage = 'http',
  ) {
    super(message);
    this.name = 'PhilV3StreamError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.stage = stage;
  }
}

const isAbortError = (err: unknown): boolean =>
  err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError');

/**
 * Body fields for the `phil-v3` Edge function (same surface as
 * {@link intelligenceApi.philV3Chat}). The function does in-function auth, so the
 * caller passes the user JWT in `Authorization` and these fields in the body.
 */
export type PhilChatNdjsonParams = {
  nonprofitId: string;
  prompt: string;
  history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  conversationId?: string | null;
  clientDebugId?: string | null;
  providerHint?: 'anthropic';
  locale?: string;
  /** Client IANA timezone (e.g. `America/Los_Angeles`); auto-resolved when omitted. */
  clientTimezone?: string;
  responseLength?: string;
  /** Phil AI tone setting; bounded at the edge before it reaches a prompt. */
  tone?: string;
  /** Phil AI proactivity setting; bounded at the edge. Never a permission. */
  proactivity?: string;
  /** Dashboard window the turn was sent from; the Edge sanitizes unknown keys. */
  pageContext?: string;
  /** Record open in that window; opaque pointer, sanitized by the Edge. */
  pageEntityId?: string;
  /**
   * The program whose workspace the turn was sent from. Lets Phil read that one
   * program's tabs (spec, spine, tools, documents, linked campaigns) instead of
   * guessing from the org-wide program list. The Edge validates the uuid shape.
   */
  programId?: string;
  /** Money row bound to this turn. Opaque pointer; the Edge re-checks the shape. */
  transactionId?: string;
  /** Uploaded attachment refs; the Edge validates + mints signed URLs. */
  attachments?: Array<{ kind: string; mediaType: string; storagePath: string }>;
  /**
   * Grant anchor for a drafting turn. Without it `grant_draft` has nothing to
   * ground against and refuses; the Edge forwards it to `ctx.extra.opportunityId`.
   */
  opportunityId?: string | null;
  /**
   * Explicit sections to draft ({ id, text, section? }), sent by the grant writing
   * surface for the section the user has open. The Edge trims, bounds, and drops
   * empties before any skill sees them.
   */
  inlineSections?: Array<{ id: string; text: string; section?: string }>;
  /**
   * A revise of one section: the draft on the sheet plus what to change. The
   * edge bounds it and grant_draft starts its first generate from the prior
   * text under the instruction; cite-or-strip still applies to the result.
   */
  revise?: { sectionId: string; priorText: string; instruction: string } | null;
  /**
   * A re-send of a turn already sent with the same `clientDebugId`. The Edge
   * replays the saved answer when one exists instead of running it twice.
   */
  resend?: boolean;
};

/**
 * POST `phil-v3` with `stream: true`, read newline-delimited JSON until terminal
 * `type: result` (payload = `PhilV3Envelope` JSON) or `type: error`. Renders
 * `model_delta` deltas live when present and relays plan/step/tool frames to the
 * step-stream UI; finalizes from `result` even when no `model_delta` arrives
 * (today's reality). This is the only live Phil chat stream reader; v3 is the
 * single live engine.
 */
export async function fetchPhilChatNdjsonStream(
  params: PhilChatNdjsonParams,
  options: {
    abortSignal?: AbortSignal;
    /** Per-chunk idle timeout in ms (defaults to 45_000). */
    chunkIdleTimeoutMs?: number;
    onProgressFrame?: (frame: PhilNdjsonProgressFrame) => void;
    /** Token streaming: invoked per `model_delta` frame with a contiguous answer chunk. */
    onModelDelta?: (delta: string) => void;
    /**
     * Progressive blocks: invoked per `block_start` / `block_delta` / `block_end` frame
     * (guard-narrowed) so the reveal layer can render blocks as they build. Optional;
     * omitting it drops the frames and finalizes from `result` exactly as before.
     */
    onBlockFrame?: (frame: PhilBlockFrame) => void;
    /**
     * Provisional answer: invoked per `model_provisional` frame. `reset` replaces the
     * provisional text instead of appending. The terminal `result` replaces it, and
     * it must never be kept as a floor under the verified answer.
     */
    onProvisionalDelta?: (delta: string, reset: boolean) => void;
    /** A `status` frame: why the turn is still waiting (waking, quiet, retrying). */
    onStatusFrame?: (frame: PhilStatusFrame) => void;
    /** The server answered 200 and started the turn; a failure after this may be recoverable. */
    onAccepted?: () => void;
    /** The turn's key, read off the first frame that carries a `correlationId`. */
    onTurnKey?: (turnKey: string) => void;
  } = {},
): Promise<Record<string, unknown>> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
  if (!supabaseUrl.trim() || !anonKey.trim()) {
    throw new Error('Supabase environment variables are missing.');
  }

  const {
    data: { session },
  } = await api.supabase.auth.getSession();
  const bearer = session?.access_token || anonKey;
  const clientTimezone = resolveClientTimezone(params.clientTimezone);
  const byok = readActiveByokWirePayload(params.nonprofitId);

  const response = await fetch(`${supabaseUrl}/functions/v1/${PHIL_SUPABASE_FUNCTION}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearer}`,
      apikey: anonKey,
      'x-client-info': 'mindlight-web',
    },
    body: JSON.stringify({
      // The deployed phil function is action-routed (createDomainRouter); the chat turn
      // is the `chat` action, which returns the NDJSON step stream when stream:true.
      action: 'chat',
      nonprofitId: params.nonprofitId,
      prompt: params.prompt,
      history: params.history,
      conversationId: params.conversationId ?? null,
      // Only forward the grant anchor when set (grant_draft reads it as ctx.extra).
      ...(params.opportunityId ? { opportunityId: params.opportunityId } : {}),
      // Only forward explicit sections when present; the edge bounds + sanitizes them.
      ...(params.inlineSections && params.inlineSections.length > 0
        ? { inlineSections: params.inlineSections }
        : {}),
      // Only forward a revise request when present; the edge drops a partial one.
      ...(params.revise ? { revise: params.revise } : {}),
      // Only forward locale when set, so a locale-less turn is byte-unchanged.
      ...(params.locale ? { locale: params.locale } : {}),
      ...(clientTimezone ? { clientTimezone } : {}),
      // Only forward responseLength when set; the edge drops unknown values.
      ...(params.responseLength ? { responseLength: params.responseLength } : {}),
      // Same posture as responseLength: only forward when set, and let the edge
      // drop anything it does not recognise. An absent field is the default.
      ...(params.tone ? { tone: params.tone } : {}),
      ...(params.proactivity ? { proactivity: params.proactivity } : {}),
      // Only forward pageContext when set; the edge sanitizes unknown keys.
      ...(params.pageContext ? { pageContext: params.pageContext } : {}),
      // Only forward attachments when present; the edge validates + signs each.
      ...(params.attachments && params.attachments.length > 0
        ? { attachments: params.attachments }
        : {}),
      // Only forward pageEntityId when set; a pointer the edge re-sanitizes.
      ...(params.pageEntityId ? { pageEntityId: params.pageEntityId } : {}),
      // Only forward programId when a program workspace is open.
      ...(params.programId ? { programId: params.programId } : {}),
      ...(params.transactionId ? { transactionId: params.transactionId } : {}),
      clientDebugId: params.clientDebugId ?? null,
      ...(params.resend ? { resend: true } : {}),
      ...(byok ? { byok } : {}),
      providerHint: params.providerHint ?? 'anthropic',
      stream: true,
    }),
    signal: options.abortSignal,
  }).catch((err: unknown) => {
    if (isAbortError(err)) throw err;
    const message = err instanceof Error && err.message ? err.message : 'Network error';
    throw new PhilStreamError(message, 'NETWORK_ERROR', null, 'network');
  });

  if (!response.ok) {
    const text = await response.text();
    let msg = text.trim().slice(0, 500) || response.statusText;
    let code: string | null = null;
    try {
      const body = JSON.parse(text) as { message?: unknown; error?: unknown; code?: unknown };
      if (typeof body.message === 'string' && body.message.trim()) msg = body.message.trim();
      else if (typeof body.error === 'string' && body.error.trim()) msg = body.error.trim();
      if (typeof body.code === 'string' && body.code.trim()) code = body.code.trim();
    } catch {
      /* plain text body */
    }
    throw new PhilStreamError(
      msg || `Phil v3 NDJSON chat failed (${response.status}).`,
      code,
      response.status,
    );
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Streaming is not supported in this environment.');
  }
  options.onAccepted?.();
  let turnKeySeen = false;

  const decoder = new TextDecoder();
  let buffer = '';
  let resultEnvelope: Record<string, unknown> | null = null;
  let streamError: PhilStreamError | null = null;

  const flushLine = (line: string) => {
    const rec = parseNdjsonLine(line);
    if (!rec) return;
    if (!turnKeySeen && typeof rec.correlationId === 'string' && rec.correlationId) {
      turnKeySeen = true;
      options.onTurnKey?.(rec.correlationId);
    }
    const outcome = processRecord(rec, options);
    if (outcome === 'result') {
      const pl = rec.payload;
      resultEnvelope =
        pl && typeof pl === 'object' && !Array.isArray(pl) ? (pl as Record<string, unknown>) : {};
    } else if (outcome === 'error') {
      const message =
        typeof rec.message === 'string' && rec.message.trim()
          ? rec.message.trim()
          : 'Phil v3 stream error';
      const code = typeof rec.code === 'string' && rec.code.trim() ? rec.code.trim() : null;
      const httpStatus =
        typeof rec.httpStatus === 'number' && Number.isFinite(rec.httpStatus)
          ? rec.httpStatus
          : null;
      streamError = new PhilStreamError(message, code, httpStatus, 'frame');
    }
  };

  const chunkIdleTimeoutMs =
    typeof options.chunkIdleTimeoutMs === 'number' &&
    Number.isFinite(options.chunkIdleTimeoutMs) &&
    options.chunkIdleTimeoutMs > 0
      ? options.chunkIdleTimeoutMs
      : DEFAULT_PHIL_STREAM_CHUNK_IDLE_TIMEOUT_MS;

  const readChunkWithIdleTimeout = async (): Promise<ReadableStreamReadResult<Uint8Array>> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    const timeoutError = new PhilStreamError(
      `Phil stream stalled after ${chunkIdleTimeoutMs}ms without data. Please retry.`,
      'STREAM_IDLE_TIMEOUT',
      null,
      'idle',
    );
    const idleLimit = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        reject(timeoutError);
        void reader.cancel('Phil v3 stream chunk idle timeout').catch(() => {});
      }, chunkIdleTimeoutMs);
    });
    try {
      const chunk = await Promise.race([reader.read(), idleLimit]);
      if (timedOut) throw timeoutError;
      return chunk;
    } catch (err) {
      if (timedOut) throw timeoutError;
      if (isAbortError(err) || options.abortSignal?.aborted) throw err;
      const message = err instanceof Error && err.message ? err.message : 'Stream dropped';
      throw new PhilStreamError(message, 'STREAM_DROPPED', null, 'dropped');
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  };

  try {
    for (;;) {
      const { done, value } = await readChunkWithIdleTimeout();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) flushLine(line);
    }
    if (buffer.trim()) flushLine(buffer);
  } finally {
    reader.releaseLock();
  }

  if (streamError) throw streamError;
  if (!resultEnvelope) {
    throw new PhilStreamError(
      'Phil v3 NDJSON stream ended without a terminal result.',
      'STREAM_ENDED',
      null,
      'dropped',
    );
  }
  return resultEnvelope;
}
