/**
 * Phil LLM Provider interface (Edge / Deno runtime).
 *
 * One interface in front of every model vendor (Phil spec section 9).
 * Skills declare a TIER and call `provider.generate(...)`; they never touch a
 * vendor SDK or a model ID directly. The tier-to-model resolution and the
 * concrete provider implementations are later slices; this slice ships the
 * interface only.
 *
 * Two providers today: `'anthropic'` (native Messages API) and `'openai'` (the
 * OpenAI chat-completions format, which OpenRouter and most gateways also speak, so
 * one adapter plus a configurable base URL covers them all). The interface stays
 * pluggable with no default; `resolveProvider` picks from `PHIL_PROVIDER` at CALL
 * time, so the active vendor is a deploy-time value rather than a code change.
 *
 * Cross-turn safety, which is what makes that swap sound: `assistantRaw` below is
 * opaque state owned by the provider that produced it, and it lives only WITHIN a
 * turn. Cross-turn history is `AwareHistoryTurn` (`{ role, text }`), plain text with
 * no vendor blocks, so flipping the provider between turns cannot desync a
 * conversation mid-thread.
 *
 * No cross-runtime import. No `any`.
 */

import type { LlmRole } from '../../philLlmTypes.ts';
import type { ProviderAttachment } from './attachmentBlocks.ts';
export type { ProviderAttachment } from './attachmentBlocks.ts';

export type ProviderId = 'anthropic' | 'openai';

export type { LlmRole };

export interface ProviderMessage {
  role: LlmRole;
  content: string;
  /**
   * Optional attachments (images / documents) the user added to this turn. ADDITIVE:
   * `content` stays the plain text ask so every existing text-only consumer is
   * unaffected; only the Anthropic provider reads this, combining text + blocks via
   * `buildUserContent` (`attachmentBlocks.ts`) when emitting the wire message. Absent
   * keeps the request byte-identical.
   */
  attachments?: ProviderAttachment[];
}

/** Opaque handle to a provider-side cached context. */
export interface ContextCacheRef {
  provider: ProviderId;
  handle: string;
  expiresAt: string | null;
}

/**
 * A model call request. Mirrors Phil spec section 9. `model` is resolved by
 * the routing slice before the skill calls; `responseSchema` / `cacheRef` are
 * optional and provider-dependent (a provider that does not support a field
 * ignores it).
 */
export interface GenerateRequest {
  /** Resolved model id, supplied by the routing slice. */
  model: string;
  system: string;
  messages: ProviderMessage[];
  /** JSON-schema for structured output, when the skill wants strict JSON. */
  responseSchema?: Record<string, unknown>;
  cacheRef?: ContextCacheRef;
  maxTokens?: number;
  temperature?: number;
  /** Ask the provider for JSON-mode output (looser than a full responseSchema). */
  jsonMode?: boolean;
  /**
   * OPTIONAL absolute turn wall-clock deadline (epoch ms). Read ONLY by the
   * resilience decorator (`withProviderResilience`) to bound retries: a backoff
   * retry is scheduled only when it still fits before this deadline. Omitted keeps
   * the retry bound on the attempt count + per-delay cap alone. The base provider
   * ignores it.
   */
  deadlineMs?: number;
  /**
   * OPTIONAL opaque end-user pseudonym. The Anthropic impl forwards it to the
   * request body's `metadata.user_id` so provider-side abuse detection can
   * correlate on one workspace member instead of on a single API key covering
   * every customer. Produce it ONLY with `deriveEndUserPseudonym`
   * (`_shared/philEndUserPseudonym.ts`): it is a digest over (nonprofit id, user
   * id) and carries no email, no name, and no raw identifier. Omitted means the
   * field is ABSENT from the wire body, not present and undefined. Providers that
   * have no equivalent concept ignore it.
   */
  endUserId?: string;
}

export interface GenerateUsage {
  /** TOTAL prompt volume (uncached + cache writes + cache reads). */
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  /** Prompt tokens served from the provider cache (billed ~0.1x input rate). */
  cacheReadTokens?: number;
  /** Prompt tokens written to the provider cache (billed ~1.25x input rate). */
  cacheWriteTokens?: number;
}

export interface GenerateResponse {
  text: string;
  provider: ProviderId;
  modelId: string;
  usage?: GenerateUsage;
  /** Set when the call failed; `text` is empty. */
  errorCode?: string | null;
}

/** One streamed delta. Providers that cannot stream fall back to a single chunk. */
export interface GenerateChunk {
  delta: string;
  done: boolean;
}

// ─── Tool-use surface (slice 2.2) ───────────────────────────────────────────
//
// The text-only `generate` above stays byte-untouched; every existing skill
// (assist, strategize, grant, mission, campaign, card) calls it. Tool-use is a
// genuinely new shape (turn-by-turn state, a tool_use / tool_result pairing), so
// it is ADDED as an OPTIONAL sibling method `generateWithTools`. Callers
// feature-detect it. The Anthropic impl wraps the shipped, tested
// `runAnthropicChatTurnFromHistory` + `buildAnthropicTools` helpers under
// `_shared/philLlmAnthropicChat.ts` / `_shared/philLlmToolFormat.ts`; this seam
// does NOT reimplement the SSE / tool parser.

/**
 * A tool the model may call. `inputSchema` is JSON-Schema (the
 * `{ type: 'object', properties, required }` shape the world-model catalog
 * declares). The Anthropic impl renames `inputSchema` to `input_schema` via the
 * existing `buildAnthropicTools` helper.
 */
export interface ProviderTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

/** One tool call the model emitted this turn. */
export interface ProviderToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

/** One executed tool result fed back to the model on the next turn. */
export interface ProviderToolResult {
  toolUseId: string;
  /** JSON-serialized tool output (via `serializeToolResultForAnthropic`). */
  content: string;
  isError?: boolean;
}

/**
 * One entry in the running tool conversation. The `assistant` variant carries
 * the opaque assistant content blocks emitted on a prior turn (the
 * `assistantRaw` of an earlier `GenerateToolResponse`); the loop appends it
 * verbatim before the matching `tool_result`, exactly as Anthropic's
 * tool_use / tool_result pairing requires.
 */
export type ProviderToolTurn =
  | { kind: 'user'; text: string; attachments?: ProviderAttachment[] }
  | { kind: 'assistant'; raw: unknown }
  | { kind: 'tool_result'; result: ProviderToolResult };

/**
 * A tool-enabled completion request. `history` carries the running turn
 * (user text / assistant blocks / tool results). `toolChoice` defaults to the
 * Anthropic `{ type: 'auto', disable_parallel_tool_use: true }` posture so at
 * most one tool call is emitted per turn, keeping the pairing valid.
 */
export interface GenerateToolRequest {
  /** Resolved model id, supplied by the routing slice. */
  model: string;
  /** The org-stable system prompt. The Anthropic impl places the cache marker after it. */
  system: string;
  /**
   * OPTIONAL system text that changes turn to turn (the page the user is on, an open
   * program's read scope). The Anthropic impl renders it AFTER the cache marker so a
   * navigation never rewrites the cached prefix; the streaming seam, which has no
   * split yet, joins it back onto `system`. Omitted keeps today's one-block shape.
   */
  volatileSystem?: string;
  history: ProviderToolTurn[];
  tools: ProviderTool[];
  maxTokens?: number;
  temperature?: number;
  /**
   * Tool-choice override. Omit (the default) for the Anthropic `auto` posture. `'none'`
   * forbids a tool call this turn; `{ type: 'tool', name }` FORCES the named tool (used
   * for an explicit, high-confidence action intent). The Anthropic impl maps this onto
   * the request `tool_choice`.
   */
  toolChoice?: 'auto' | 'none' | { type: 'tool'; name: string };
  /**
   * Allow the model to emit MULTIPLE tool calls in one turn (the loop pairs each call
   * with its own tool_result). Omitted / false keeps the one-call-per-turn posture
   * (`disable_parallel_tool_use: true`) the single-call loop relies on.
   */
  allowParallel?: boolean;
  /**
   * OPTIONAL absolute turn wall-clock deadline (epoch ms). Read ONLY by the
   * resilience decorator (`withProviderResilience`) to bound retries within the
   * REMAINING turn budget; the base provider ignores it. The streaming request
   * inherits this field. Omitted keeps the retry bound on the attempt count alone.
   */
  deadlineMs?: number;
  /**
   * OPTIONAL opaque end-user pseudonym, forwarded by the Anthropic impl to the
   * request body's `metadata.user_id`. Same contract as
   * {@link GenerateRequest.endUserId}: derived ONLY by `deriveEndUserPseudonym`
   * from (nonprofit id, user id), never from an email or a name, and ABSENT from
   * the body when omitted rather than present and undefined. The streaming request
   * inherits this field, so both seams put the identical value on the wire.
   */
  endUserId?: string;
}

/**
 * The provider's tool-turn response: either final text (the model is done) OR a
 * tool call to execute (at most one, parallel disabled). `assistantRaw` is the
 * opaque assistant blocks to append (as a `ProviderToolTurn.assistant`) before
 * the next turn. On failure `errorCode` is set, `text` is empty, and
 * `toolCalls` is empty; the seam never throws.
 */
export interface GenerateToolResponse {
  text: string;
  toolCalls: ProviderToolCall[];
  assistantRaw: unknown;
  /** 'tool_use' | 'end_turn' | 'max_tokens' | http_/network sentinels. */
  stopReason: string;
  provider: ProviderId;
  modelId: string;
  usage?: GenerateUsage;
  errorCode?: string | null;
}

// ─── Streaming tool-use surface (slice 2026-06-25-phil-stream-tool-turn) ──────
//
// The non-streaming `generateWithTools` above blocks on the WHOLE model turn
// before anything reaches the caller. To let Phil narrate live, a STREAMING
// sibling `generateWithToolsStream` surfaces the round's `text_delta`s through a
// synchronous `onTextDelta` sink AS they generate, while returning the SAME final
// `GenerateToolResponse` (the loop pairs the streamed round byte-identically to
// the non-streaming round). It is OPTIONAL and feature-detected exactly like
// `generateWithTools`. The Anthropic impl wraps the shipped, tested
// `runAnthropicChatTurnStreaming` (`_shared/anthropicStreamAdapter.ts`) + the
// existing SSE parser; it does NOT reimplement the parser, and it does NOT change
// `generateWithTools`. Narrower posture this slice: the streaming adapter forces
// `tool_choice: { type: 'auto', disable_parallel_tool_use: true }`, so this seam
// does not yet thread `toolChoice` / parallel-tool-use (forced/parallel tool
// choice stays non-streaming-only until a streamed forced-tool turn is needed).

/**
 * A streaming tool-enabled completion request. Extends `GenerateToolRequest` with
 * a synchronous per-delta text sink and an optional abort signal; the response
 * stays the existing `GenerateToolResponse`, so the only added surface is the
 * side-channel `onTextDelta`.
 */
export interface GenerateToolStreamRequest extends GenerateToolRequest {
  /**
   * Invoked synchronously once per assistant `text_delta` with the raw chunk as
   * it arrives. Never called for tool_use JSON (that is accumulated and parsed
   * once at content_block_stop, identical to the non-streaming path). Optional:
   * omitting it yields a non-observed stream that still returns the same final
   * response.
   */
  onTextDelta?: (delta: string) => void;
  /** Invoked synchronously when a `thinking_delta` chunk arrives from a reasoning model. */
  onThinkingDelta?: (delta: string) => void;
  /** Forwarded to the upstream fetch so a closed client connection cancels the stream. */
  abortSignal?: AbortSignal;
}

/**
 * THE provider interface. `id` identifies the vendor; `generate` is the one
 * required method. `generateWithTools`, `generateWithToolsStream`, `stream`, and
 * `cacheContext` are optional capabilities a provider may expose; callers
 * feature-detect them.
 */
export interface Provider {
  readonly id: ProviderId;
  generate(req: GenerateRequest): Promise<GenerateResponse>;
  generateWithTools?(req: GenerateToolRequest): Promise<GenerateToolResponse>;
  generateWithToolsStream?(req: GenerateToolStreamRequest): Promise<GenerateToolResponse>;
  stream?(req: GenerateRequest): AsyncIterable<GenerateChunk>;
  cacheContext?(prefix: string, ttlSec: number): Promise<ContextCacheRef>;
}

/** Thrown by declared-but-unimplemented provider methods. */
export class ProviderNotImplementedError extends Error {
  readonly provider: ProviderId;
  constructor(provider: ProviderId, detail?: string) {
    super(`Provider '${provider}' is not implemented in this slice${detail ? `: ${detail}` : ''}`);
    this.name = 'ProviderNotImplementedError';
    this.provider = provider;
  }
}
