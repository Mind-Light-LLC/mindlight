/**
 * Cold-lane STREAMING for the OpenAI-compatible provider (Edge / Deno runtime).
 *
 * WHY. When Phil's GPU host is cold, the gateway answers from its Bedrock
 * fallback, but the gateway is a Python Lambda and cannot stream, so the person
 * waits for the whole answer before seeing a word (`firstTextMs == wallMs`). The
 * cold-wake fallback now also runs as a streaming sibling function
 * (`infra/aws/lambda/philStreamGateway`), and this module reads it as OpenAI SSE
 * so the provider's `generateWithToolsStream` can surface text deltas live.
 *
 * LANE CHOICE (`coldStreamChatUrl`), all of which must hold, else today's path:
 *   1. the kill switch `PHIL_COLD_STREAM` is not off;
 *   2. the operator pinned `PHIL_OPENAI_STREAM_BASE_URL` (the BAA fence admits
 *      only pinned hosts, see `baaSubprocessorFence.ts`);
 *   3. the gateway's `/warmup` answer (cached per turn, `gatewayWarmth.ts`) says
 *      `ready: false` AND advertises a `stream_url` on that same pinned host.
 * A warm GPU keeps the buffered Gemma path unchanged: its thought channels are
 * stripped from the whole answer, which a live stream could not do safely.
 *
 * FAIL SAFE. Any error before the first delta reaches the person returns a
 * failure the provider turns into today's buffered call; after a delta it
 * degrades (a retry would show the person the same words twice).
 *
 * No `any`. No em dashes.
 */

import { configuredSovereignStreamHost } from '../../baaSubprocessorFence.ts';
import { isWarmStreamEnabled, PHIL_WARM_STREAM_FLAG } from '../flag.ts';
import { gatewayWarmthWithin } from './gatewayWarmth.ts';
import {
  asRecord,
  readToolCalls,
  readUsage,
  stripThoughtChannels,
  toAssistantRaw,
  toStopReason,
  type WireObject,
} from './openaiCompat.wire.ts';
import type { GenerateToolResponse } from './types.ts';

export { isWarmStreamEnabled, PHIL_WARM_STREAM_FLAG };

type EnvGetter = (key: string) => string | undefined;

/** Kill switch for the cold stream lane. Default on; `0`, `false`, `off` or `no` disables it. */
export const PHIL_COLD_STREAM_FLAG = 'PHIL_COLD_STREAM' as const;
/** Longest the lane choice waits for a `/warmup` answer when none is cached yet. */
export const COLD_STREAM_PROBE_WAIT_MS = 400;
/** No byte from the stream gateway in this long: give up before anything streamed. */
export const COLD_STREAM_FIRST_BYTE_TIMEOUT_MS = 10_000;

export function isColdStreamEnabled(env: EnvGetter): boolean {
  const raw = (env(PHIL_COLD_STREAM_FLAG) ?? '').trim().toLowerCase();
  return !(raw === '0' || raw === 'false' || raw === 'off' || raw === 'no');
}

const THOUGHT_OPEN_TAG = '<|channel>thought';
const THOUGHT_CLOSE_TAG = '<channel|>';

function partialTagSuffixLength(text: string, tag: string): number {
  const max = Math.min(text.length, tag.length - 1);
  for (let len = max; len >= 1; len -= 1) {
    if (text.endsWith(tag.slice(0, len))) return len;
  }
  return 0;
}

export interface ThoughtChannelFilter {
  push(chunk: string): string;
  flush(): string;
}

/**
 * Incremental SSE filter that suppresses Gemma 4 `<|channel>thought...<channel|>`
 * blocks across arbitrary chunk boundaries so warm vLLM turns stream visible
 * answer tokens live without leaking internal thoughts. Pure; never throws.
 */
export function createThoughtChannelFilter(opts?: {
  onThought?: (delta: string) => void;
}): ThoughtChannelFilter {
  let held = '';
  let inThought = false;
  let emittedVisible = false;
  let trimPostThoughtLeading = false;

  function emitVisible(raw: string, out: string[]): void {
    let text = raw;
    if (trimPostThoughtLeading && !emittedVisible) {
      text = text.replace(/^\s+/, '');
      if (text.length === 0) return;
      trimPostThoughtLeading = false;
    }
    if (text.length > 0) {
      emittedVisible = true;
      out.push(text);
    }
  }

  return {
    push(chunk: string): string {
      if (!chunk) return '';
      let buf = held + chunk;
      held = '';
      const out: string[] = [];

      while (buf.length > 0) {
        if (inThought) {
          const closeIdx = buf.indexOf(THOUGHT_CLOSE_TAG);
          if (closeIdx !== -1) {
            const thoughtPart = buf.slice(0, closeIdx);
            if (thoughtPart.length > 0) opts?.onThought?.(thoughtPart);
            buf = buf.slice(closeIdx + THOUGHT_CLOSE_TAG.length);
            inThought = false;
            trimPostThoughtLeading = !emittedVisible;
            continue;
          }
          const keep = partialTagSuffixLength(buf, THOUGHT_CLOSE_TAG);
          const safe = buf.slice(0, buf.length - keep);
          if (safe.length > 0) opts?.onThought?.(safe);
          held = buf.slice(buf.length - keep);
          break;
        }

        const openIdx = buf.indexOf(THOUGHT_OPEN_TAG);
        if (openIdx !== -1) {
          emitVisible(buf.slice(0, openIdx), out);
          buf = buf.slice(openIdx + THOUGHT_OPEN_TAG.length);
          inThought = true;
          continue;
        }
        const keep = partialTagSuffixLength(buf, THOUGHT_OPEN_TAG);
        emitVisible(buf.slice(0, buf.length - keep), out);
        held = buf.slice(buf.length - keep);
        break;
      }

      return out.join('');
    },
    flush(): string {
      const tail = held;
      held = '';
      if (!tail) return '';
      if (inThought) {
        opts?.onThought?.(tail);
        return '';
      }
      const out: string[] = [];
      emitVisible(tail, out);
      return out.join('');
    },
  };
}

function httpsHost(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * The chat URL to stream this turn from, or null for today's buffered path.
 * Never throws and never waits longer than `waitMs` for the warmth answer.
 */
export async function coldStreamChatUrl(
  env: EnvGetter,
  opts: { waitMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<string | null> {
  try {
    if (!isColdStreamEnabled(env)) return null;
    const pinnedHost = configuredSovereignStreamHost(env);
    if (!pinnedHost) return null;
    const warmth = await gatewayWarmthWithin({
      env,
      waitMs: opts.waitMs ?? COLD_STREAM_PROBE_WAIT_MS,
      fetchImpl: opts.fetchImpl,
    });
    if (!warmth || warmth.ready !== false || !warmth.streamUrl) return null;
    if (httpsHost(warmth.streamUrl) !== pinnedHost) return null;
    return `https://${pinnedHost}/v1/chat/completions`;
  } catch {
    return null;
  }
}

/**
 * The provider's tool-turn response for one assistant message. Shared by the
 * buffered and streamed paths so both return the same shape by construction.
 */
export function toolResponseFromMessage(
  message: WireObject,
  finishReason: unknown,
  usageSource: WireObject,
  modelId: string,
): GenerateToolResponse {
  const toolCalls = readToolCalls(message);
  const rawContent = typeof message.content === 'string' ? message.content : '';
  const stripped = stripThoughtChannels(rawContent);
  return {
    text: stripped.cleanedText,
    toolCalls,
    assistantRaw: toAssistantRaw(rawContent, toolCalls),
    stopReason: toStopReason(
      stripped.hadUnclosedThought ? 'length' : finishReason,
      toolCalls.length > 0,
    ),
    provider: 'openai',
    modelId,
    usage: readUsage(usageSource),
    errorCode: null,
  };
}

export type StreamOutcome =
  { ok: true; response: GenerateToolResponse } | { ok: false; code: string; emitted: number };

interface ToolCallAccumulator {
  id: string;
  name: string;
  args: string;
}

interface StreamState {
  content: string;
  calls: Map<number, ToolCallAccumulator>;
  finishReason: unknown;
  usage: WireObject | null;
}

/** Fold one `chat.completion.chunk` into the running state. Returns an error code, if any. */
function foldChunk(
  chunk: WireObject,
  state: StreamState,
  emit: (delta: string) => void,
): string | null {
  const inner = asRecord(chunk.error);
  if (inner) return String(inner.code ?? inner.type ?? 'provider_error');
  const usage = asRecord(chunk.usage);
  if (usage) state.usage = usage;
  const choices = Array.isArray(chunk.choices) ? chunk.choices : [];
  const choice = asRecord(choices[0]);
  if (!choice) return null;
  if (choice.finish_reason !== null && choice.finish_reason !== undefined) {
    state.finishReason = choice.finish_reason;
  }
  const delta = asRecord(choice.delta);
  if (!delta) return null;
  if (typeof delta.content === 'string' && delta.content.length > 0) {
    state.content += delta.content;
    emit(delta.content);
  }
  for (const entry of Array.isArray(delta.tool_calls) ? delta.tool_calls : []) {
    const call = asRecord(entry);
    if (!call) continue;
    const index = typeof call.index === 'number' ? call.index : 0;
    const acc = state.calls.get(index) ?? { id: '', name: '', args: '' };
    if (typeof call.id === 'string' && call.id) acc.id = call.id;
    const fn = asRecord(call.function);
    if (fn && typeof fn.name === 'string' && fn.name) acc.name = fn.name;
    if (fn && typeof fn.arguments === 'string') acc.args += fn.arguments;
    state.calls.set(index, acc);
  }
  return null;
}

/** Read SSE `data:` lines until `[DONE]`, folding each chunk. Returns an error code, if any. */
async function drain(
  body: ReadableStream<Uint8Array>,
  state: StreamState,
  emit: (delta: string) => void,
  onFirstByte: () => void,
): Promise<string | null> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const next = await reader.read();
    onFirstByte();
    if (next.done) break;
    buffer += decoder.decode(next.value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const raw of lines) {
      const line = raw.replace(/\r$/, '');
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      const chunk = asRecord(JSON.parse(payload) as unknown);
      const code = chunk ? foldChunk(chunk, state, emit) : null;
      if (code) {
        await reader.cancel().catch(() => undefined);
        return code;
      }
    }
  }
  // Ended without `[DONE]`: complete only if the model said why it stopped.
  return state.finishReason === null || state.finishReason === undefined
    ? 'stream_incomplete'
    : null;
}

/**
 * POST one streamed chat completion and fold its SSE into the provider's
 * response. `onTextDelta` fires once per content chunk as it arrives. Never
 * throws: every failure comes back with the count of deltas already shown.
 */
export async function streamToolCompletion(args: {
  url: string;
  apiKey: string;
  body: WireObject;
  modelId: string;
  onTextDelta?: (delta: string) => void;
  onThinkingDelta?: (delta: string) => void;
  sessionId?: string;
  abortSignal?: AbortSignal;
  fetchImpl?: typeof fetch;
  firstByteTimeoutMs?: number;
}): Promise<StreamOutcome> {
  let emitted = 0;
  const thoughtFilter = createThoughtChannelFilter({ onThought: args.onThinkingDelta });
  const emit = (delta: string): void => {
    const visible = thoughtFilter.push(delta);
    if (visible.length > 0) {
      emitted += 1;
      args.onTextDelta?.(visible);
    }
  };
  const controller = new AbortController();
  const onAbort = (): void => controller.abort();
  args.abortSignal?.addEventListener('abort', onAbort, { once: true });
  const firstByte = setTimeout(
    () => controller.abort(),
    args.firstByteTimeoutMs ?? COLD_STREAM_FIRST_BYTE_TIMEOUT_MS,
  );
  const state: StreamState = { content: '', calls: new Map(), finishReason: null, usage: null };
  const headers: Record<string, string> = {
    Authorization: `Bearer ${args.apiKey}`,
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  const stickySession = (args.sessionId ?? '').trim();
  if (stickySession.length > 0) headers['x-phil-session-id'] = stickySession;
  try {
    const res = await (args.fetchImpl ?? fetch)(args.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...args.body, stream: true, stream_options: { include_usage: true } }),
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      await res.body?.cancel().catch(() => undefined);
      return { ok: false, code: `http_${res.status}`, emitted };
    }
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    if (contentType.includes('application/json')) {
      clearTimeout(firstByte);
      const parsed = asRecord(await res.json().catch(() => null));
      const choices = Array.isArray(parsed?.choices) ? parsed.choices : [];
      const firstChoice = asRecord(choices[0]);
      const msg = firstChoice ? asRecord(firstChoice.message) : null;
      if (!parsed || !msg) return { ok: false, code: 'unparseable_body', emitted };
      const response = toolResponseFromMessage(
        msg,
        firstChoice?.finish_reason,
        parsed,
        args.modelId,
      );
      if (response.text.length > 0) {
        emitted += 1;
        args.onTextDelta?.(response.text);
      }
      return { ok: true, response };
    }
    const code = await drain(res.body, state, emit, () => clearTimeout(firstByte));
    const tail = thoughtFilter.flush();
    if (tail.length > 0) {
      emitted += 1;
      args.onTextDelta?.(tail);
    }
    if (code) return { ok: false, code, emitted };
  } catch {
    return { ok: false, code: 'network_error', emitted };
  } finally {
    clearTimeout(firstByte);
    args.abortSignal?.removeEventListener('abort', onAbort);
  }

  const toolCalls = [...state.calls.entries()]
    .sort(([a], [b]) => a - b)
    .map(([index, acc]) => ({
      id: acc.id || `call_${index}`,
      type: 'function',
      function: { name: acc.name, arguments: acc.args || '{}' },
    }));
  const message: WireObject = { role: 'assistant', content: state.content };
  if (toolCalls.length > 0) message.tool_calls = toolCalls;
  return {
    ok: true,
    response: toolResponseFromMessage(
      message,
      state.finishReason,
      state.usage ? { usage: state.usage } : {},
      args.modelId,
    ),
  };
}
