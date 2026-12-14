/**
 * SSE event parsing for the Anthropic Messages streaming API (Phil v2 A1).
 *
 * Split out of `anthropicStreamAdapter.ts` to keep both files under the
 * modularity cap. This module owns the strictly-typed SSE event shapes, the
 * per-block accumulators, and the incremental reader that tolerates `data:`
 * lines split across chunk boundaries. `anthropicStreamAdapter.ts` owns the
 * HTTP request and reassembles the final `AnthropicToolTurnResult`.
 */

import type { AnthropicContentBlockOut } from './philLlmToolFormat.ts';

export type SseUsage = {
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
};

// One permissive flat bag for every SSE event (not a discriminated union: a
// `{ type: string }` catch-all member blocks strict narrowing, and unknown
// `type` values must be tolerated). We narrow on `.type` at the use site; no `any`.
type SseContentBlock = {
  type?: string;
  text?: string;
  id?: string;
  name?: string;
  thinking?: string;
  signature?: string;
  data?: string;
};
type SseEvent = {
  type?: string;
  index?: number;
  message?: { usage?: SseUsage };
  content_block?: SseContentBlock;
  delta?: {
    type?: string;
    text?: string;
    partial_json?: string;
    stop_reason?: string;
    thinking?: string;
    signature?: string;
  };
  usage?: SseUsage;
};

/** Mutable per-block accumulator while the stream is in flight. */
type BlockAccumulator =
  | { kind: 'text'; text: string }
  | { kind: 'tool_use'; id: string; name: string; partialJson: string }
  | { kind: 'thinking'; thinking: string; signature: string }
  | { kind: 'redacted_thinking'; data: string };

/**
 * A thinking block rebuilt verbatim for the next request. Models that think
 * (Opus 5.5 always does) need the block passed back unchanged in a tool loop, so
 * the stream path must rebuild it exactly as the JSON path receives it. Before
 * 2026-10-06 any non-text, non-tool block became an EMPTY text block, which the
 * API rejects when echoed back. It is never answer text: extractAnthropicText
 * reads `text` blocks only and onTextDelta never fires for a thinking delta.
 * Typed as the wire block union because the JSON path carries it the same way.
 */
const thinkingBlock = (acc: { thinking: string; signature: string }): AnthropicContentBlockOut =>
  ({
    type: 'thinking',
    thinking: acc.thinking,
    signature: acc.signature,
  }) as unknown as AnthropicContentBlockOut;
const redactedBlock = (data: string): AnthropicContentBlockOut =>
  ({ type: 'redacted_thinking', data }) as unknown as AnthropicContentBlockOut;

export type SseStreamState = {
  blocks: Map<number, BlockAccumulator>;
  usage: SseUsage;
  stopReason: string;
};

export const newSseStreamState = (): SseStreamState => ({
  blocks: new Map(),
  usage: {},
  stopReason: '',
});

/** Parse one block's accumulated `partial_json`; a malformed fragment yields {}. */
const parseToolInput = (partialJson: string): Record<string, unknown> => {
  if (!partialJson.trim()) return {};
  try {
    const candidate = JSON.parse(partialJson) as unknown;
    return candidate && typeof candidate === 'object' && !Array.isArray(candidate)
      ? (candidate as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

/** Rebuild the final assistant content blocks from the accumulators, in index order. */
export const blocksFromAccumulators = (
  blocks: Map<number, BlockAccumulator>,
): AnthropicContentBlockOut[] =>
  [...blocks.keys()]
    .sort((a, b) => a - b)
    .map((i) => {
      const acc = blocks.get(i)!;
      if (acc.kind === 'thinking') return thinkingBlock(acc);
      if (acc.kind === 'redacted_thinking') return redactedBlock(acc.data);
      return acc.kind === 'text'
        ? { type: 'text', text: acc.text }
        : {
            type: 'tool_use',
            id: acc.id,
            name: acc.name,
            input: parseToolInput(acc.partialJson),
          };
    });

/** Apply one parsed SSE event to the running stream state. */
const applySseEvent = (
  evt: SseEvent,
  state: SseStreamState,
  onTextDelta?: (delta: string) => void,
  onThinkingDelta?: (delta: string) => void,
): void => {
  const index = typeof evt.index === 'number' ? evt.index : 0;
  if (evt.type === 'message_start') {
    const u = evt.message?.usage;
    if (typeof u?.input_tokens === 'number') {
      state.usage.input_tokens = u.input_tokens;
    }
    if (typeof u?.cache_creation_input_tokens === 'number') {
      state.usage.cache_creation_input_tokens = u.cache_creation_input_tokens;
    }
    if (typeof u?.cache_read_input_tokens === 'number') {
      state.usage.cache_read_input_tokens = u.cache_read_input_tokens;
    }
  } else if (evt.type === 'content_block_start') {
    const cb = evt.content_block;
    if (cb?.type === 'tool_use') {
      state.blocks.set(index, {
        kind: 'tool_use',
        id: typeof cb.id === 'string' ? cb.id : '',
        name: typeof cb.name === 'string' ? cb.name : '',
        partialJson: '',
      });
    } else if (cb?.type === 'thinking') {
      state.blocks.set(index, {
        kind: 'thinking',
        thinking: typeof cb.thinking === 'string' ? cb.thinking : '',
        signature: typeof cb.signature === 'string' ? cb.signature : '',
      });
    } else if (cb?.type === 'redacted_thinking') {
      state.blocks.set(index, {
        kind: 'redacted_thinking',
        data: typeof cb.data === 'string' ? cb.data : '',
      });
    } else {
      state.blocks.set(index, {
        kind: 'text',
        text: cb?.type === 'text' && typeof cb.text === 'string' ? cb.text : '',
      });
    }
  } else if (evt.type === 'content_block_delta') {
    const acc = state.blocks.get(index);
    const delta = evt.delta;
    if (!acc || !delta) return;
    if (delta.type === 'text_delta' && acc.kind === 'text' && typeof delta.text === 'string') {
      if (delta.text.length > 0) {
        acc.text += delta.text;
        onTextDelta?.(delta.text);
      }
    } else if (
      delta.type === 'input_json_delta' &&
      acc.kind === 'tool_use' &&
      typeof delta.partial_json === 'string'
    ) {
      acc.partialJson += delta.partial_json;
    } else if (acc.kind === 'thinking') {
      if (delta.type === 'thinking_delta' && typeof delta.thinking === 'string') {
        acc.thinking += delta.thinking;
        if (delta.thinking.length > 0) onThinkingDelta?.(delta.thinking);
      } else if (delta.type === 'signature_delta' && typeof delta.signature === 'string') {
        acc.signature += delta.signature;
      }
    }
  } else if (evt.type === 'message_delta') {
    if (typeof evt.delta?.stop_reason === 'string') {
      state.stopReason = evt.delta.stop_reason;
    }
    if (typeof evt.usage?.output_tokens === 'number') {
      state.usage.output_tokens = evt.usage.output_tokens;
    }
  }
};

export const usageFromState = (
  usage: SseUsage,
):
  | {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      cacheReadTokens?: number;
      cacheWriteTokens?: number;
    }
  | undefined => {
  // input_tokens EXCLUDES cached tokens; promptTokens is TOTAL prompt volume
  // (uncached + cache writes + cache reads), matching the non-streaming path.
  const uncached = Number(usage.input_tokens ?? 0) || 0;
  const cacheWriteTokens = Number(usage.cache_creation_input_tokens ?? 0) || 0;
  const cacheReadTokens = Number(usage.cache_read_input_tokens ?? 0) || 0;
  const promptTokens = uncached + cacheWriteTokens + cacheReadTokens;
  const completionTokens = Number(usage.output_tokens ?? 0) || 0;
  if (promptTokens <= 0 && completionTokens <= 0) return undefined;
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    ...(cacheReadTokens > 0 ? { cacheReadTokens } : {}),
    ...(cacheWriteTokens > 0 ? { cacheWriteTokens } : {}),
  };
};

/** Read the SSE body into `state`, tolerating `data:` lines split across chunk reads. */
export const drainSseStream = async (
  reader: ReadableStreamDefaultReader<Uint8Array>,
  state: SseStreamState,
  onTextDelta?: (delta: string) => void,
  onThinkingDelta?: (delta: string) => void,
): Promise<void> => {
  const decoder = new TextDecoder();
  let buffer = '';
  const flush = (final: boolean) => {
    const lines = buffer.split('\n');
    buffer = final ? '' : (lines.pop() ?? '');
    for (const raw of lines) {
      const line = raw.replace(/\r$/, '');
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        applySseEvent(JSON.parse(payload) as SseEvent, state, onTextDelta, onThinkingDelta);
      } catch {
        // tolerate a fragment that is not yet valid JSON; re-buffered next read
      }
    }
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      flush(false);
    }
    buffer += decoder.decode();
    flush(true);
  } finally {
    reader.releaseLock();
  }
};
