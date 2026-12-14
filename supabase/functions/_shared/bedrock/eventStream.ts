/**
 * Bedrock InvokeModelWithResponseStream -> Anthropic SSE.
 *
 * Bedrock streams `application/vnd.amazon.eventstream`: binary frames, each
 * carrying `{"bytes":"<base64>"}` whose decoded text is exactly one Anthropic
 * stream event (`message_start`, `content_block_delta`, ...). Re-emitting those
 * events as `event:` / `data:` lines lets anthropicSseParser.ts, and every
 * caller above it, run unchanged on either transport.
 *
 * Frame layout (AWS event stream encoding):
 *   u32 total_length | u32 headers_length | u32 prelude_crc
 *   headers          | payload            | u32 message_crc
 * CRCs are not re-verified: the frame arrives over TLS, which already
 * guarantees integrity, and a length mismatch still fails the parse.
 *
 * A Bedrock `exception` frame (throttling, validation, model error) ERRORS the
 * stream rather than being translated into an SSE `error` event. The SSE parser
 * ignores `error` events, so a translated one would end the turn as a silently
 * truncated answer; an errored stream becomes a typed `parse_error` instead.
 */

const PRELUDE = 12;
const TRAILER = 4;
/** AWS caps an event-stream message at 16 MB; anything larger is corrupt, not slow. */
const MAX_FRAME = 16 * 1024 * 1024;

/**
 * HTTP status each Bedrock stream exception would have carried as a whole
 * response, so a mid-stream throttle retries exactly like an up-front 429.
 */
const EXCEPTION_STATUS: Readonly<Record<string, number>> = {
  throttlingException: 429,
  serviceUnavailableException: 503,
  internalServerException: 500,
  modelTimeoutException: 408,
  modelStreamErrorException: 424,
  validationException: 400,
};

/** A Bedrock exception frame, carrying the HTTP status it stands for. */
export class BedrockStreamError extends Error {
  constructor(
    readonly exceptionType: string,
    readonly httpStatus: number,
    detail: string,
  ) {
    super(`bedrock ${exceptionType}: ${detail}`);
    this.name = 'BedrockStreamError';
  }
}

type HeaderValue = string | number | boolean | Uint8Array;

function u32(view: DataView, at: number): number {
  return view.getUint32(at, false);
}

/** Parse the header block. Only string values are read; the rest are skipped by size. */
export function parseHeaders(bytes: Uint8Array): Record<string, HeaderValue> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const out: Record<string, HeaderValue> = {};
  let i = 0;
  while (i < bytes.length) {
    const nameLen = bytes[i];
    const name = decoder.decode(bytes.subarray(i + 1, i + 1 + nameLen));
    i += 1 + nameLen;
    const type = bytes[i];
    i += 1;
    switch (type) {
      case 0:
        out[name] = true;
        break;
      case 1:
        out[name] = false;
        break;
      case 2:
        out[name] = view.getInt8(i);
        i += 1;
        break;
      case 3:
        out[name] = view.getInt16(i, false);
        i += 2;
        break;
      case 4:
        out[name] = view.getInt32(i, false);
        i += 4;
        break;
      case 5:
      case 8:
        i += 8;
        break;
      case 6:
      case 7: {
        const len = view.getUint16(i, false);
        const value = bytes.subarray(i + 2, i + 2 + len);
        out[name] = type === 7 ? decoder.decode(value) : value;
        i += 2 + len;
        break;
      }
      case 9:
        i += 16;
        break;
      default:
        throw new Error(`eventstream: unknown header type ${type}`);
    }
  }
  return out;
}

export interface EventFrame {
  headers: Record<string, HeaderValue>;
  payload: Uint8Array;
}

/**
 * Split as many complete frames as `buffer` holds. Returns the frames and the
 * unconsumed tail, which the caller keeps for the next read.
 */
export function splitFrames(buffer: Uint8Array): { frames: EventFrame[]; rest: Uint8Array } {
  const frames: EventFrame[] = [];
  let offset = 0;
  while (buffer.length - offset >= PRELUDE) {
    const view = new DataView(buffer.buffer, buffer.byteOffset + offset);
    const total = u32(view, 0);
    const headersLen = u32(view, 4);
    if (total < PRELUDE + TRAILER + headersLen || total > MAX_FRAME) {
      throw new Error('eventstream: malformed frame length');
    }
    if (buffer.length - offset < total) break;
    const start = offset + PRELUDE;
    frames.push({
      headers: parseHeaders(buffer.subarray(start, start + headersLen)),
      payload: buffer.subarray(start + headersLen, offset + total - TRAILER),
    });
    offset += total;
  }
  return { frames, rest: buffer.slice(offset) };
}

function base64ToText(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** One frame -> the SSE text it stands for, or an Error for an exception frame. */
export function frameToSse(frame: EventFrame): string | Error {
  const text = new TextDecoder().decode(frame.payload);
  if (frame.headers[':message-type'] === 'exception') {
    const kind = String(frame.headers[':exception-type'] ?? 'exception');
    return new BedrockStreamError(kind, EXCEPTION_STATUS[kind] ?? 502, text.slice(0, 400));
  }
  if (frame.headers[':event-type'] !== 'chunk') return '';
  const wrapper = JSON.parse(text) as { bytes?: string };
  if (!wrapper.bytes) return '';
  const eventJson = base64ToText(wrapper.bytes);
  const event = JSON.parse(eventJson) as { type?: string };
  return `event: ${event.type ?? 'message'}\ndata: ${eventJson}\n\n`;
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/** Wrap a Bedrock event-stream body as an Anthropic SSE byte stream. */
export function eventStreamToSse(body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let pending: Uint8Array = new Uint8Array(0);
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        const { frames, rest } = splitFrames(concat(pending, chunk));
        pending = rest;
        for (const frame of frames) {
          const sse = frameToSse(frame);
          if (sse instanceof Error) {
            controller.error(sse);
            return;
          }
          if (sse) controller.enqueue(encoder.encode(sse));
        }
      },
      flush(controller) {
        if (pending.length > 0) controller.error(new Error('eventstream: truncated frame'));
      },
    }),
  );
}
