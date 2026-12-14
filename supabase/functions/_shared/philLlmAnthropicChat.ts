/**
 * Anthropic chat-with-tools wrapper for Phil v2.
 *
 * Single-turn entry point that mirrors the surface of the legacy
 * `callGeminiWithTools` helper:
 *   - Caller passes the current conversation (Phil-internal Gemini-shape
 *     contents) plus the tool registry and a system prompt.
 *   - We POST to /v1/messages with `tools` enabled when requested.
 *   - We return a normalized result: either final text OR a single
 *     `toolCall` (Anthropic may emit several tool_use blocks per turn;
 *     for parity with the existing chatExecute loop we surface the first
 *     and let the loop iterate).
 *
 * No tool execution happens here — that stays in chatExecute.ts.
 * No conversation state lives here — the caller owns the messages array.
 *
 * Why a single shared helper instead of putting this on `PhilLlmClient`:
 *   The existing `PhilLlmClient` interface returns plain text completions.
 *   Tool calling is a different shape (turn-by-turn state) and we do not
 *   want to retrofit every adapter just to support Phil's tactical chat
 *   surface. This module is opt-in: chatExecute.ts calls it directly when
 *   `inference.provider === 'anthropic'`.
 */

import type { GeminiWorkflowContent } from './philLlmTypes.ts';
import {
  appendAnthropicToolTurn,
  buildAnthropicTools,
  extractAnthropicText,
  extractAnthropicToolUses,
  geminiContentsToAnthropicMessages,
  serializeToolResultForAnthropic,
  type AnthropicContentBlockOut,
  type AnthropicMessage,
  type AnthropicTool,
  type AnthropicToolResultBlock,
  type AnthropicToolUseBlock,
  type PhilToolDeclaration,
} from './philLlmToolFormat.ts';

import { samplingParamsFor } from './anthropicSamplingSupport.ts';
import { applyPromptCaching } from './philLlmAnthropicChat.cache.ts';
import { postAnthropicMessages } from './bedrock/anthropicTransport.ts';

/**
 * Prompt caching lives in `philLlmAnthropicChat.cache.ts` as of 2026-09-11 (the
 * measured numbers behind the two breakpoints, the 1h TTL default, the kill
 * switch, and the stable-prefix-first ordering are all in that file's header).
 * Re-exported here so existing importers and the cost-efficiency test keep
 * their entry point. The TTL and its price multipliers live in
 * `philCachePricing.ts` since 2026-09-01, for the same reason.
 */
export type { PhilCacheTtl } from './philCachePricing.ts';
export { resolveCacheTtl } from './philCachePricing.ts';
export {
  applyPromptCaching,
  describeRequestOrder,
  isMultiRoundRequest,
  isPromptCachingDisabled,
  joinSystemHalves,
  type PromptCachingOptions,
  type RequestSegment,
} from './philLlmAnthropicChat.cache.ts';

export type AnthropicToolTurnInput = {
  apiKey: string;
  modelId: string;
  /** The org-stable system prompt: identity, rules, playbook. Carries the cache marker. */
  system: string;
  /**
   * OPTIONAL system text that changes turn to turn (page context, an open program's
   * read scope). Sent as a second system block AFTER the cache marker so it never
   * invalidates the cached prefix. Omitted keeps the historical one-block shape.
   * See philLlmAnthropicChat.cache.ts.
   */
  volatileSystem?: string;
  /** Conversation history in Phil's internal Gemini-shape. First entry is the system prompt; we strip it. */
  contents: GeminiWorkflowContent[];
  /** Provider-neutral tool declarations from the Phil tool registry. Omit to force a final-text turn. */
  toolDeclarations?: PhilToolDeclaration[];
  temperature?: number;
  maxOutputTokens?: number;
  /**
   * Tool-choice override. Omit for the default `auto`. `'none'` forbids a tool call;
   * `{ type: 'tool', name }` forces the named tool. Only applied when tools are offered.
   */
  toolChoice?: 'auto' | 'none' | { type: 'tool'; name: string };
  /** Allow MULTIPLE tool_use blocks per turn. Default false (one at a time, paired). */
  allowParallel?: boolean;
  /**
   * OPTIONAL opaque end-user pseudonym, sent as the request body's
   * `metadata.user_id` so Anthropic's abuse detection can correlate on the
   * workspace member rather than on one API key covering every customer.
   *
   * Produce it ONLY with `deriveEndUserPseudonym` (`philEndUserPseudonym.ts`). It
   * is a SHA-256 digest of a domain-separated (nonprofit id, user id) pair and it
   * carries no email, no name, and no raw identifier. Omitted when the caller has
   * no resolved identity; the field is then absent from the body entirely rather
   * than present and undefined.
   */
  endUserId?: string;
};

export type AnthropicToolTurnResult = {
  httpStatus: number;
  errorText: string | null;
  /** Final assistant text when stop_reason indicates end_turn and no tool_use. */
  text: string;
  /**
   * First tool the model requested this turn. Anthropic can emit multiple
   * tool_use blocks per turn but the existing chat loop processes one at a
   * time; later tool_use blocks (if any) are surfaced in `additionalToolCalls`
   * for callers that want to fan out.
   */
  toolCall: { id: string; name: string; args: Record<string, unknown> } | null;
  additionalToolCalls: Array<{ id: string; name: string; args: Record<string, unknown> }>;
  /** The full assistant content blocks, needed to feed the next turn's `tool_result`. */
  assistantBlocks: AnthropicContentBlockOut[];
  /** Free-text reasoning the model wrote before any tool_use block; equivalent to Gemini `reasoning`. */
  reasoning: string;
  stopReason: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    /** Prompt tokens served from the cache this call (billed ~0.1x input rate). */
    cacheReadTokens?: number;
    /** Prompt tokens written to the cache this call (billed ~1.25x input rate). */
    cacheWriteTokens?: number;
  };
};

/**
 * Build the /v1/messages request body. Exported for the request-shape tests
 * (production callers go through the run functions), so the assertions that a key
 * is ABSENT rather than present-and-undefined can be made against the real
 * builder instead of a copy of it.
 */
export const buildBody = (
  input: AnthropicToolTurnInput,
  toolsForTurn: AnthropicTool[] | null,
  messagesForTurn: AnthropicMessage[],
): Record<string, unknown> => {
  const body: Record<string, unknown> = {
    model: input.modelId,
    max_tokens: input.maxOutputTokens ?? 2048,
    // Sampling params are SPREAD, never assigned: Opus 4.7+ rejects a present
    // `temperature` with HTTP 400. See anthropicSamplingSupport.ts.
    ...samplingParamsFor(input.modelId, input.temperature ?? 0.35),
    messages: messagesForTurn,
  };
  if (input.system) body.system = input.system;
  // The opaque end-user pseudonym, assigned ONLY inside this guard. Writing it as
  // `metadata: input.endUserId ? { ... } : undefined` would leave a present key on
  // the paths that serialize undefined, and a test comparing it to undefined would
  // pass while the wrong thing shipped. See tests/anthropic-sampling-params.test.ts,
  // whose header records the outage that taught this repo the difference.
  if (input.endUserId) body.metadata = { user_id: input.endUserId };
  if (toolsForTurn && toolsForTurn.length > 0) {
    body.tools = toolsForTurn;
    // By default the loop processes one tool_use per turn and feeds the full assistant
    // turn back with a single tool_result, so we disable parallel tool use to keep the
    // tool_use / tool_result pairing valid. A caller may opt into parallel tool use (the
    // loop then pairs EACH call) and/or force a specific tool for an explicit action
    // intent. The default (no override) is byte-identical to the prior posture.
    const disableParallel = input.allowParallel !== true;
    const choice = input.toolChoice;
    if (choice && typeof choice === 'object' && choice.type === 'tool') {
      body.tool_choice = {
        type: 'tool',
        name: choice.name,
        disable_parallel_tool_use: disableParallel,
      };
    } else if (choice === 'none') {
      body.tool_choice = { type: 'none' };
    } else {
      body.tool_choice = { type: 'auto', disable_parallel_tool_use: disableParallel };
    }
  }
  return applyPromptCaching(body, { volatileSystem: input.volatileSystem });
};

type AnthropicChatResponse = {
  id?: string;
  type?: string;
  role?: string;
  content?: AnthropicContentBlockOut[];
  model?: string;
  stop_reason?: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
  };
};

const extractUsage = (raw: AnthropicChatResponse) => {
  // Anthropic's input_tokens EXCLUDES cached tokens; promptTokens here is the
  // TOTAL prompt volume (uncached + cache writes + cache reads) so quota
  // accounting keeps its pre-caching meaning. The cache split rides alongside
  // for cost pricing (writes bill 1.25x, reads 0.1x).
  const uncached = Number(raw.usage?.input_tokens ?? 0) || 0;
  const cacheWriteTokens = Number(raw.usage?.cache_creation_input_tokens ?? 0) || 0;
  const cacheReadTokens = Number(raw.usage?.cache_read_input_tokens ?? 0) || 0;
  const promptTokens = uncached + cacheWriteTokens + cacheReadTokens;
  const completionTokens = Number(raw.usage?.output_tokens ?? 0) || 0;
  if (promptTokens <= 0 && completionTokens <= 0) return undefined;
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    ...(cacheReadTokens > 0 ? { cacheReadTokens } : {}),
    ...(cacheWriteTokens > 0 ? { cacheWriteTokens } : {}),
  };
};

/**
 * Run a single Anthropic chat turn with optional tool declarations.
 * Caller is responsible for the outer loop (execute tool, append result,
 * call again).
 */
export async function runAnthropicChatTurn(
  input: AnthropicToolTurnInput,
): Promise<AnthropicToolTurnResult> {
  const toolsForTurn =
    input.toolDeclarations && input.toolDeclarations.length > 0
      ? buildAnthropicTools(input.toolDeclarations)
      : null;

  const messagesForTurn = geminiContentsToAnthropicMessages(input.contents, {
    dropFirstSystem: true,
  });

  const body = buildBody(input, toolsForTurn, messagesForTurn);

  let response: Response;
  try {
    response = await postAnthropicMessages({ apiKey: input.apiKey, body });
  } catch (err) {
    return {
      httpStatus: 0,
      errorText: err instanceof Error ? err.message : 'network error reaching Anthropic',
      text: '',
      toolCall: null,
      additionalToolCalls: [],
      assistantBlocks: [],
      reasoning: '',
      stopReason: 'network_error',
    };
  }

  if (!response.ok) {
    let errorText: string | null = null;
    try {
      errorText = await response.text();
    } catch {
      errorText = null;
    }
    return {
      httpStatus: response.status,
      errorText: errorText ? errorText.slice(0, 480) : null,
      text: '',
      toolCall: null,
      additionalToolCalls: [],
      assistantBlocks: [],
      reasoning: '',
      stopReason: `http_${response.status}`,
    };
  }

  let raw: AnthropicChatResponse;
  try {
    raw = (await response.json()) as AnthropicChatResponse;
  } catch (err) {
    return {
      httpStatus: response.status,
      errorText: err instanceof Error ? err.message : 'invalid JSON from Anthropic',
      text: '',
      toolCall: null,
      additionalToolCalls: [],
      assistantBlocks: [],
      reasoning: '',
      stopReason: 'parse_error',
    };
  }

  const blocks = raw.content ?? [];
  const text = extractAnthropicText(blocks);
  const toolUses = extractAnthropicToolUses(blocks);
  const [firstToolUse, ...rest] = toolUses;

  const reasoning = text;
  const stopReason = typeof raw.stop_reason === 'string' ? raw.stop_reason : '';

  return {
    httpStatus: response.status,
    errorText: null,
    text: toolUses.length === 0 ? text : '',
    toolCall: firstToolUse
      ? { id: firstToolUse.id, name: firstToolUse.name, args: firstToolUse.input }
      : null,
    additionalToolCalls: rest.map((tu) => ({ id: tu.id, name: tu.name, args: tu.input })),
    assistantBlocks: blocks,
    reasoning,
    stopReason,
    usage: extractUsage(raw),
  };
}

/**
 * Append the assistant turn that produced `toolCall.id` plus the executed
 * tool result back into Phil's internal Gemini-shape contents.
 *
 * Anthropic's protocol requires the `tool_result` block to live in a
 * user-role message immediately after the `tool_use` assistant message.
 * To preserve Phil's existing `GeminiWorkflowContent[]` shape across the
 * tool loop we encode the tool_result as a single `text` part whose value
 * is a JSON-serialized {tool_use_id, content} envelope. The next call to
 * `runAnthropicChatTurn` ignores this shape because it rebuilds the
 * Anthropic message list from the running history — see below for the
 * proper handoff.
 *
 * For the Anthropic-native loop in chatExecute.ts we instead maintain a
 * parallel `anthropicMessages` array alongside `contents` and use
 * `appendAnthropicToolTurn` directly. This helper is only for callers
 * that want to round-trip through the Gemini-shape representation
 * (e.g. logging / debug).
 */
export type AnthropicHistoryItem =
  | {
      kind: 'user';
      text: string;
      /**
       * Optional pre-built multimodal content (text + image/document blocks) for a
       * user turn that carried attachments. When present it wins over `text`; absent
       * keeps the plain-string content so every text-only turn is byte-identical.
       */
      content?: string | AnthropicContentBlockOut[];
    }
  | { kind: 'assistant'; blocks: AnthropicContentBlockOut[] }
  | { kind: 'tool_result'; toolUseId: string; content: string; isError?: boolean };

/** Build an Anthropic messages array from a running Phil-side history list. */
export function buildAnthropicMessagesFromHistory(
  history: AnthropicHistoryItem[],
): AnthropicMessage[] {
  const out: AnthropicMessage[] = [];
  let pendingToolResults: AnthropicToolResultBlock[] = [];

  const flushPendingToolResults = () => {
    if (pendingToolResults.length === 0) return;
    out.push({ role: 'user', content: pendingToolResults });
    pendingToolResults = [];
  };

  for (const item of history) {
    if (item.kind === 'tool_result') {
      pendingToolResults.push({
        type: 'tool_result',
        tool_use_id: item.toolUseId,
        content: item.content,
        ...(item.isError ? { is_error: true } : {}),
      });
      continue;
    }
    flushPendingToolResults();
    if (item.kind === 'user') {
      out.push({ role: 'user', content: item.content ?? item.text });
    } else if (item.kind === 'assistant') {
      out.push({ role: 'assistant', content: item.blocks });
    }
  }
  flushPendingToolResults();
  return out;
}

/**
 * Variant of runAnthropicChatTurn that takes an explicit Anthropic history
 * (assistant blocks + tool results) instead of Phil's Gemini-shape contents.
 * Use this from the chatExecute Anthropic loop where we maintain history
 * natively.
 */
export async function runAnthropicChatTurnFromHistory(input: {
  apiKey: string;
  modelId: string;
  system: string;
  /** Volatile per-turn system text, rendered after the cache marker. See `AnthropicToolTurnInput`. */
  volatileSystem?: string;
  history: AnthropicHistoryItem[];
  toolDeclarations?: PhilToolDeclaration[];
  temperature?: number;
  maxOutputTokens?: number;
  toolChoice?: 'auto' | 'none' | { type: 'tool'; name: string };
  allowParallel?: boolean;
  /** Opaque end-user pseudonym for `metadata.user_id`. See `AnthropicToolTurnInput`. */
  endUserId?: string;
}): Promise<AnthropicToolTurnResult> {
  const messages = buildAnthropicMessagesFromHistory(input.history);
  const toolsForTurn =
    input.toolDeclarations && input.toolDeclarations.length > 0
      ? buildAnthropicTools(input.toolDeclarations)
      : null;
  const body = buildBody(
    {
      apiKey: input.apiKey,
      modelId: input.modelId,
      system: input.system,
      volatileSystem: input.volatileSystem,
      contents: [],
      temperature: input.temperature,
      maxOutputTokens: input.maxOutputTokens,
      toolChoice: input.toolChoice,
      allowParallel: input.allowParallel,
      endUserId: input.endUserId,
    },
    toolsForTurn,
    messages,
  );

  let response: Response;
  try {
    response = await postAnthropicMessages({ apiKey: input.apiKey, body });
  } catch (err) {
    return {
      httpStatus: 0,
      errorText: err instanceof Error ? err.message : 'network error reaching Anthropic',
      text: '',
      toolCall: null,
      additionalToolCalls: [],
      assistantBlocks: [],
      reasoning: '',
      stopReason: 'network_error',
    };
  }

  if (!response.ok) {
    let errorText: string | null = null;
    try {
      errorText = await response.text();
    } catch {
      errorText = null;
    }
    return {
      httpStatus: response.status,
      errorText: errorText ? errorText.slice(0, 480) : null,
      text: '',
      toolCall: null,
      additionalToolCalls: [],
      assistantBlocks: [],
      reasoning: '',
      stopReason: `http_${response.status}`,
    };
  }

  let raw: AnthropicChatResponse;
  try {
    raw = (await response.json()) as AnthropicChatResponse;
  } catch (err) {
    return {
      httpStatus: response.status,
      errorText: err instanceof Error ? err.message : 'invalid JSON from Anthropic',
      text: '',
      toolCall: null,
      additionalToolCalls: [],
      assistantBlocks: [],
      reasoning: '',
      stopReason: 'parse_error',
    };
  }

  const blocks = raw.content ?? [];
  const text = extractAnthropicText(blocks);
  const toolUses = extractAnthropicToolUses(blocks);
  const [firstToolUse, ...rest] = toolUses;

  return {
    httpStatus: response.status,
    errorText: null,
    text: toolUses.length === 0 ? text : '',
    toolCall: firstToolUse
      ? { id: firstToolUse.id, name: firstToolUse.name, args: firstToolUse.input }
      : null,
    additionalToolCalls: rest.map((tu) => ({ id: tu.id, name: tu.name, args: tu.input })),
    assistantBlocks: blocks,
    reasoning: text,
    stopReason: typeof raw.stop_reason === 'string' ? raw.stop_reason : '',
    usage: extractUsage(raw),
  };
}

// Re-export helpers callers commonly need.
export { appendAnthropicToolTurn, serializeToolResultForAnthropic };
