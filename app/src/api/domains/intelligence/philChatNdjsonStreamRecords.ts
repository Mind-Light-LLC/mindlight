/**
 * NDJSON record handling for the Phil chat stream reader: parse one line, then
 * route one record to the caller's sinks. Split out of
 * `philChatNdjsonStream.ts` so the reader stays small.
 */
import {
  isPhilBlockDeltaFrame,
  isPhilBlockEndFrame,
  isPhilBlockStartFrame,
  isPhilKeepaliveFrame,
  isPhilModelDeltaFrame,
  isPhilModelProvisionalFrame,
  isPhilProgressFrame,
  isPhilStatusFrame,
  type PhilBlockDeltaFrame,
  type PhilBlockEndFrame,
  type PhilBlockStartFrame,
  type PhilNdjsonProgressFrame,
  type PhilStatusFrame,
} from './philNdjsonFrames';

/** A progressive block frame the reader routes to the reveal layer via `onBlockFrame`. */
export type PhilBlockFrame = PhilBlockStartFrame | PhilBlockDeltaFrame | PhilBlockEndFrame;

/** The sinks one record may reach. Every one is optional. */
export interface PhilRecordSinks {
  onProgressFrame?: (frame: PhilNdjsonProgressFrame) => void;
  onModelDelta?: (delta: string) => void;
  onBlockFrame?: (frame: PhilBlockFrame) => void;
  onProvisionalDelta?: (delta: string, reset: boolean) => void;
  onStatusFrame?: (frame: PhilStatusFrame) => void;
}

export function parseNdjsonLine(line: string): Record<string, unknown> | null {
  const trimmed = line.replace(/\r$/, '').trim();
  if (!trimmed) return null;
  try {
    const rec = JSON.parse(trimmed) as unknown;
    if (rec && typeof rec === 'object' && !Array.isArray(rec))
      return rec as Record<string, unknown>;
  } catch {
    return null;
  }
  return null;
}

export function processRecord(
  rec: Record<string, unknown>,
  sinks: PhilRecordSinks = {},
): 'result' | 'error' | 'continue' | 'noop' {
  const t = rec.type;
  if (t === 'result') return 'result';
  if (t === 'error') return 'error';
  // Keep-alive: the Edge sends one after each 15 s with no other frame. Its bytes
  // already reset the per-chunk idle timer when they arrive; the frame itself has
  // no content, so it is dropped here and never reaches a sink or the transcript.
  // A client built before this frame existed returns 'noop' for it, same outcome.
  if (isPhilKeepaliveFrame(rec)) return 'continue';
  // Status: why the turn is still waiting. Old clients ignore it (no handler).
  if (isPhilStatusFrame(rec)) {
    sinks.onStatusFrame?.(rec);
    return 'continue';
  }
  // Additive token-streaming frame. Old clients ignore it (no handler).
  if (isPhilModelDeltaFrame(rec)) {
    sinks.onModelDelta?.(rec.payload.delta);
    return 'continue';
  }
  // Additive provisional-answer frame (unverified prose, replaced by `result`).
  // Old clients ignore it; a caller without the sink drops it.
  if (isPhilModelProvisionalFrame(rec)) {
    sinks.onProvisionalDelta?.(rec.payload.delta, rec.payload.reset);
    return 'continue';
  }
  // Additive progressive-block frames. Routed to the reveal layer via the
  // guard-narrowed `onBlockFrame` sink; a caller that omits the sink drops them
  // exactly as before (the terminal `result` envelope stays authoritative).
  if (isPhilBlockStartFrame(rec) || isPhilBlockDeltaFrame(rec) || isPhilBlockEndFrame(rec)) {
    sinks.onBlockFrame?.(rec);
    return 'continue';
  }
  if (isPhilProgressFrame(rec)) {
    const payload =
      rec.payload && typeof rec.payload === 'object' && !Array.isArray(rec.payload)
        ? (rec.payload as Record<string, unknown>)
        : {};
    sinks.onProgressFrame?.({
      type: rec.type as PhilNdjsonProgressFrame['type'],
      correlationId: typeof rec.correlationId === 'string' ? rec.correlationId : undefined,
      payload,
    });
    return 'continue';
  }
  return 'noop';
}
