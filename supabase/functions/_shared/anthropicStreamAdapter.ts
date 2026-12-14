/**
 * Anthropic Messages API streaming reader for Phil v2 (A1, token streaming).
 *
 * Sibling of `philLlmAnthropicChat.ts`: POSTs the SAME `/v1/messages` request
 * `runAnthropicChatTurnFromHistory` does but with `stream: true`, reads the SSE
 * body incrementally (via `anthropicSseParser.ts`), and reassembles the EXACT
 * `AnthropicToolTurnResult` shape the non-streaming call returns. It reuses
 * `extractAnthropicText` / `extractAnthropicToolUses` on the rebuilt blocks so
 * the loop's downstream behavior and the terminal envelope are byte-identical to
 * the JSON path (the load-bearing deep-equal invariant). Lives in `_shared/`
 * (not the loop) because the loop is over the modularity cap.
 *
 * `onTextDelta` fires once per `text_delta` with the raw chunk. Tool JSON is
 * never streamed; it is accumulated and parsed once at `content_block_stop`.
 */

import {
  type AnthropicTool,
  buildAnthropicTools,
  extractAnthropicText,
  extractAnthropicToolUses,
  type PhilToolDeclaration,
} from './philLlmToolFormat.ts';
import {
  type AnthropicHistoryItem,
  type AnthropicToolTurnResult,
  applyPromptCaching,
  buildAnthropicMessagesFromHistory,
} from './philLlmAnthropicChat.ts';
import {
  blocksFromAccumulators,
  drainSseStream,
  newSseStreamState,
  usageFromState,
} from './anthropicSseParser.ts';

import { samplingParamsFor } from './anthropicSamplingSupport.ts';
import { postAnthropicMessages } from './bedrock/anthropicTransport.ts';
import { BedrockStreamError } from './bedrock/eventStream.ts';

export type AnthropicStreamTurnInput = {
  apiKey: string;
  modelId: string;
  system: string;
  /**
   * System text that changes turn to turn (the page the person is on, an open
   * record). Sent as a second system block AFTER the cache marker, so a page
   * change no longer rewrites the cached prefix. Same seam the non-streaming
   * builder has (`philLlmAnthropicChat.cache.ts`); empty keeps the old shape.
   */
  volatileSystem?: string;
  history: AnthropicHistoryItem[];
  toolDeclarations?: PhilToolDeclaration[];
  temperature?: number;
  maxOutputTokens?: number;
  /** Invoked once per assistant `text_delta` with the raw chunk. Never called for tool JSON. */
  onTextDelta?: (delta: string) => void;
  /** Invoked once per assistant `thinking_delta` with the non-empty chunk. */
  onThinkingDelta?: (delta: string) => void;
  /** Forwarded to the upstream fetch so a closed client connection cancels the Anthropic stream. */
  abortSignal?: AbortSignal;
  /**
   * Allow MULTIPLE tool_use blocks per response. The SSE parser already
   * accumulates blocks per index and the v3 loop pairs EACH surfaced call with
   * its own tool_result, so parallel reads collapse round trips (every round
   * re-sends the whole prompt; fewer rounds = fewer input-token re-spends).
   * Default false is byte-identical to the prior one-call posture.
   */
  allowParallel?: boolean;
  /**
   * OPTIONAL opaque end-user pseudonym, sent as the request body's
   * `metadata.user_id` so Anthropic's abuse detection can correlate on the
   * workspace member rather than on one API key covering every customer. Produce
   * it ONLY with `deriveEndUserPseudonym` (`philEndUserPseudonym.ts`); it carries
   * no email, no name, and no raw identifier. Omitted when the caller has no
   * resolved identity, and the field is then ABSENT from the body rather than
   * present and undefined. The non-streaming sibling `buildBody` does the same
   * thing in the same place, and the tests assert both with `in`.
   */
  endUserId?: string;
};

/** Exported for the request-shape tests; production callers use the run fn. */
export const buildStreamBody = (
  input: AnthropicStreamTurnInput,
  toolsForTurn: AnthropicTool[] | null,
): Record<string, unknown> => {
  const body: Record<string, unknown> = {
    model: input.modelId,
    max_tokens: input.maxOutputTokens ?? 2048,
    // Spread, never assigned: Opus 4.7+ rejects a present `temperature` with
    // HTTP 400. See anthropicSamplingSupport.ts.
    ...samplingParamsFor(input.modelId, input.temperature ?? 0.35),
    messages: buildAnthropicMessagesFromHistory(input.history),
    stream: true,
  };
  if (input.system) body.system = input.system;
  // Assigned ONLY inside this guard, never as a ternary yielding undefined: a
  // present-but-undefined key still serializes on some paths, and a test written
  // against undefined would pass while the bug was live. Same rule, same reason as
  // `temperature`; see tests/anthropic-sampling-params.test.ts.
  if (input.endUserId) body.metadata = { user_id: input.endUserId };
  if (toolsForTurn && toolsForTurn.length > 0) {
    body.tools = toolsForTurn;
    // One tool_use per response unless the caller opts into parallel; the loop
    // pairs each surfaced call with its own tool_result in both postures, so
    // the tool_use / tool_result pairing stays valid either way.
    body.tool_choice = {
      type: 'auto',
      disable_parallel_tool_use: input.allowParallel !== true,
    };
  }
  return applyPromptCaching(body, { volatileSystem: input.volatileSystem });
};

const errorResult = (
  httpStatus: number,
  errorText: string | null,
  stopReason: string,
): AnthropicToolTurnResult => ({
  httpStatus,
  errorText,
  text: '',
  toolCall: null,
  additionalToolCalls: [],
  assistantBlocks: [],
  reasoning: '',
  stopReason,
});

/**
 * Run a single Anthropic chat turn over the streaming SSE API. Returns the SAME
 * `AnthropicToolTurnResult` shape as `runAnthropicChatTurnFromHistory`.
 */
export async function runAnthropicChatTurnStreaming(
  input: AnthropicStreamTurnInput,
): Promise<AnthropicToolTurnResult> {
  const toolsForTurn =
    input.toolDeclarations && input.toolDeclarations.length > 0
      ? buildAnthropicTools(input.toolDeclarations)
      : null;

  let response: Response;
  try {
    response = await postAnthropicMessages({
      apiKey: input.apiKey,
      body: buildStreamBody(input, toolsForTurn),
      signal: input.abortSignal,
    });
  } catch (err) {
    return errorResult(
      0,
      err instanceof Error ? err.message : 'network error reaching Anthropic',
      'network_error',
    );
  }

  if (!response.ok) {
    let errorText: string | null = null;
    try {
      errorText = await response.text();
    } catch {
      errorText = null;
    }
    return errorResult(
      response.status,
      errorText ? errorText.slice(0, 480) : null,
      `http_${response.status}`,
    );
  }

  const reader = response.body?.getReader();
  if (!reader) {
    return errorResult(response.status, 'streaming body unavailable', 'parse_error');
  }

  const state = newSseStreamState();
  try {
    await drainSseStream(reader, state, input.onTextDelta, input.onThinkingDelta);
  } catch (err) {
    // A Bedrock exception frame mid-stream (throttling, unavailable) carries the
    // status it stands for, so the retry driver treats it like an up-front 429/503.
    if (err instanceof BedrockStreamError) {
      return errorResult(err.httpStatus, err.message, `http_${err.httpStatus}`);
    }
    return errorResult(
      response.status,
      err instanceof Error ? err.message : 'stream read error',
      'parse_error',
    );
  }

  const assistantBlocks = blocksFromAccumulators(state.blocks);
  const text = extractAnthropicText(assistantBlocks);
  const toolUses = extractAnthropicToolUses(assistantBlocks);
  const [firstToolUse, ...rest] = toolUses;

  return {
    httpStatus: response.status,
    errorText: null,
    text: toolUses.length === 0 ? text : '',
    toolCall: firstToolUse
      ? {
          id: firstToolUse.id,
          name: firstToolUse.name,
          args: firstToolUse.input,
        }
      : null,
    additionalToolCalls: rest.map((tu) => ({
      id: tu.id,
      name: tu.name,
      args: tu.input,
    })),
    assistantBlocks,
    reasoning: text,
    stopReason: state.stopReason,
    usage: usageFromState(state.usage),
  };
}
