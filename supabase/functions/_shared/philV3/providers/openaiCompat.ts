/**
 * OpenAI-compatible provider for the Phil seam (Edge / Deno runtime).
 * Routes exclusively to Mind Light's AWS Sovereign Gemma-4 31B / SageMaker / vLLM
 * endpoints (`PHIL_OPENAI_BASE_URL`, defaulting to
 * `DEFAULT_SOVEREIGN_BASE_URL`). Fails closed with `BaaSubprocessorBlockedError`
 * before opening any socket if a non-AWS host is configured.
 * Zero `any`. No em dashes.
 */

import {
  assertSovereignUrlAllowed,
  classifyOpenAiCompatSubprocessor,
  configuredSovereignStreamHost,
  isBaaEligibleSubprocessor,
} from '../../baaSubprocessorFence.ts';
import { classifyPhilError } from '../../philLlmErrorBuckets.ts';
import { DEFAULT_SOVEREIGN_BASE_URL } from '../../sovereignAiTransport.ts';
import {
  clampVllmMaxCompletionTokens,
  compactMessagesToFitBudget,
  DEFAULT_TOOL_TURN_OUTPUT_RESERVE_TOKENS,
  resolveVllmMaxModelLen,
  trimToolsToFitBudget,
} from '../../phil/vllmBudgetClamp.ts';
import {
  coldStreamChatUrl,
  isWarmStreamEnabled,
  streamToolCompletion,
  toolResponseFromMessage,
} from './openaiCompat.stream.ts';
import {
  asRecord,
  buildTextMessages,
  buildToolMessages,
  readUsage,
  stripThoughtChannels,
  toOpenAiTool,
  toToolChoice,
  type WireObject,
} from './openaiCompat.wire.ts';
import type {
  GenerateRequest,
  GenerateResponse,
  GenerateToolRequest,
  GenerateToolResponse,
  GenerateToolStreamRequest,
  Provider,
} from './types.ts';

/** Env reader seam (tests inject a fake). Defaults to Deno.env.get. */
export type EnvGetter = (key: string) => string | undefined;

export const PHIL_OPENAI_BASE_URL_ENV = 'PHIL_OPENAI_BASE_URL' as const;
// WAVE4-COMPAT: remove in W4-C1 (live env fallback)
export const OPENAI_BASE_URL_ENV = 'PHIL_V3_OPENAI_BASE_URL' as const;
export const DEFAULT_OPENAI_BASE_URL = DEFAULT_SOVEREIGN_BASE_URL;
export const PHIL_OPENAI_API_KEY_ENV = 'PHIL_OPENAI_API_KEY' as const;
// WAVE4-COMPAT: remove in W4-C1 (live env fallback)
export const PHIL_V3_OPENAI_API_KEY_ENV = 'PHIL_V3_OPENAI_API_KEY' as const;
export const OPENAI_API_KEY_ENV = 'OPENAI_API_KEY' as const;
export const PHIL_OPENAI_STRICT_PASSTHROUGH_ENV = 'PHIL_OPENAI_STRICT_PASSTHROUGH' as const;
// WAVE4-COMPAT: remove in W4-C1 (live env fallback)
export const PHIL_V3_OPENAI_STRICT_PASSTHROUGH_ENV = 'PHIL_V3_OPENAI_STRICT_PASSTHROUGH' as const;
export const MIN_UNCLAMPED_TOOL_TOKENS = 2048 as const;
export const PHIL_VLLM_GUIDED_JSON_ENV = 'PHIL_VLLM_GUIDED_JSON' as const;

const MISSING_KEY_CODE = 'api_key';
const EMPTY_MESSAGES_CODE = 'EMPTY_MESSAGES';
const EMPTY_SYSTEM_PROMPT_CODE = 'EMPTY_SYSTEM_PROMPT';
const SPLIT_BRAIN_GATEWAY_BLOCKED_CODE = 'SPLIT_BRAIN_GATEWAY_BLOCKED';
const TRANSPORT_ERROR_CODE = 'network_error';
const UNPARSEABLE_CODE = 'unparseable_body';

const LEGACY_LAMBDA_GATEWAY_RE = /philgemma|phil-v4-openai-gateway/i;
const LAMBDA_FUNCTION_URL_RE = /\.lambda-url\.[a-z0-9-]+\.on\.aws\b/i;
const LEGACY_V4_MODEL_RE = /phil-v4|gemma4-e[24]b/i;
const VLLM_31B_MODEL_RE = /^(?:phil-31b-|google\/gemma-4-31b)/i;
const VLLM_GATEWAY_URL_ALLOWLIST_RE = /phil-vllm-openai-gateway|phil-vllm/i;
const GEMMA_PROVIDER_RE = /^(?:gemma|gemma_vllm|gemma-31b)$/i;

function isBlockedSplitBrainGateway(
  targetUrl: string,
  requestedModelId: string,
  defaultModelId: string,
  env: EnvGetter,
): boolean {
  if (LEGACY_LAMBDA_GATEWAY_RE.test(targetUrl)) return true;
  if (!LAMBDA_FUNCTION_URL_RE.test(targetUrl)) return false;
  if (LEGACY_V4_MODEL_RE.test(requestedModelId) || LEGACY_V4_MODEL_RE.test(defaultModelId)) {
    return true;
  }
  const providerRaw = (env('PHIL_PROVIDER') ?? env('PHIL_V3_PROVIDER') ?? '').trim();
  if (
    VLLM_GATEWAY_URL_ALLOWLIST_RE.test(targetUrl) ||
    VLLM_31B_MODEL_RE.test(requestedModelId) ||
    GEMMA_PROVIDER_RE.test(providerRaw)
  ) {
    return false;
  }
  return true;
}

export function isStrictOpenAiPassthroughEnabled(env: EnvGetter): boolean {
  const raw = (
    env(PHIL_OPENAI_STRICT_PASSTHROUGH_ENV) ??
    env(PHIL_V3_OPENAI_STRICT_PASSTHROUGH_ENV) ??
    ''
  )
    .trim()
    .toLowerCase();
  if (!raw) return true;
  return raw !== '0' && raw !== 'false' && raw !== 'off' && raw !== 'no';
}

export interface CreateOpenAiCompatProviderOptions {
  defaultModelId: string;
  defaultTemperature?: number;
  effort?: string | null;
  env?: EnvGetter;
  hipaaOrConfidentialMode?: boolean;
}

export type OpenAiCompatGenerateRequest = GenerateRequest & { hipaaOrConfidentialMode?: boolean };
export type OpenAiCompatGenerateToolRequest = GenerateToolRequest & {
  hipaaOrConfidentialMode?: boolean;
};
export interface OpenAiCompatProvider extends Provider {
  generate(req: OpenAiCompatGenerateRequest): Promise<GenerateResponse>;
  generateWithTools?(req: OpenAiCompatGenerateToolRequest): Promise<GenerateToolResponse>;
  generateWithToolsStream?(
    req: OpenAiCompatGenerateToolRequest & GenerateToolStreamRequest,
  ): Promise<GenerateToolResponse>;
}

/** True when `generate({ responseSchema })` should attach vLLM's `guided_json` constraint. */
export function shouldAttachVllmGuidedJson(env: EnvGetter): boolean {
  const explicit = (env(PHIL_VLLM_GUIDED_JSON_ENV) ?? '').trim().toLowerCase();
  if (explicit === '0' || explicit === 'false' || explicit === 'off') return false;
  if (explicit === '1' || explicit === 'true' || explicit === 'on') return true;
  const providerRaw = (env('PHIL_PROVIDER') ?? env('PHIL_V3_PROVIDER') ?? '').trim();
  if (GEMMA_PROVIDER_RE.test(providerRaw)) return true;
  const configuredBase =
    (env(PHIL_OPENAI_BASE_URL_ENV) ?? '').trim() || (env(OPENAI_BASE_URL_ENV) ?? '').trim();
  if (!configuredBase) return false;
  return isBaaEligibleSubprocessor(
    classifyOpenAiCompatSubprocessor(`${configuredBase.replace(/\/+$/, '')}/chat/completions`, env),
  );
}

/** Resolve the chat-completions endpoint from the configured AWS sovereign base. */
export function chatCompletionsUrl(env: EnvGetter): string {
  const base =
    (env(PHIL_OPENAI_BASE_URL_ENV) ?? '').trim() ||
    (env(OPENAI_BASE_URL_ENV) ?? '').trim() ||
    DEFAULT_OPENAI_BASE_URL;
  return `${base.replace(/\/+$/, '')}/chat/completions`;
}

/**
 * Resolve the bearer API key for Mind Light's AWS Sovereign gateway.
 * Prefers `PHIL_OPENAI_API_KEY`, and accepts `OPENAI_API_KEY`
 * ONLY as a bearer-token fallback when `targetUrl` passes the AWS sovereign boundary check.
 */
export function resolvePhilOpenAiCompatApiKey(env: EnvGetter, targetUrl?: string): string {
  const primary =
    (env(PHIL_OPENAI_API_KEY_ENV) ?? '').trim() || (env(PHIL_V3_OPENAI_API_KEY_ENV) ?? '').trim();
  if (primary) return primary;
  const url = (targetUrl ?? chatCompletionsUrl(env)).trim();
  if (!isBaaEligibleSubprocessor(classifyOpenAiCompatSubprocessor(url, env))) {
    return '';
  }
  return (env(OPENAI_API_KEY_ENV) ?? '').trim();
}

function degradedTool(modelId: string, errorCode: string): GenerateToolResponse {
  return {
    text: '',
    toolCalls: [],
    assistantRaw: [],
    stopReason: errorCode,
    provider: 'openai',
    modelId,
    errorCode,
  };
}
const degradedText = (modelId: string, errorCode: string): GenerateResponse => ({
  text: '',
  provider: 'openai',
  modelId,
  errorCode,
});
function applySampling(
  body: WireObject,
  effort: string | null,
  temperature?: number,
  defaultTemperature?: number,
): void {
  if (effort) {
    body.reasoning = { effort };
    return;
  }
  const resolved = typeof temperature === 'number' ? temperature : defaultTemperature;
  if (typeof resolved === 'number') body.temperature = resolved;
}

export function createOpenAiCompatProvider(
  opts: CreateOpenAiCompatProviderOptions,
): OpenAiCompatProvider {
  const env: EnvGetter = opts.env ?? ((key: string) => Deno.env.get(key));
  const effort = (opts.effort ?? '').trim() || null;

  function checkDestination(targetUrl: string, modelId: string): string | null {
    if (
      isStrictOpenAiPassthroughEnabled(env) &&
      isBlockedSplitBrainGateway(targetUrl, modelId, opts.defaultModelId, env)
    ) {
      console.warn('[openai-compat] blocked legacy split-brain Lambda gateway destination');
      return SPLIT_BRAIN_GATEWAY_BLOCKED_CODE;
    }
    assertSovereignUrlAllowed({ url: targetUrl, hipaaOrConfidentialMode: true, env });
    return null;
  }

  async function post(
    body: WireObject,
    modelId: string,
    sessionId?: string,
  ): Promise<WireObject | string> {
    const targetUrl = chatCompletionsUrl(env);
    const blockedCode = checkDestination(targetUrl, modelId);
    if (blockedCode) return blockedCode;
    const apiKey = resolvePhilOpenAiCompatApiKey(env, targetUrl);
    if (!apiKey) return MISSING_KEY_CODE;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
    const stickySession = (sessionId ?? '').trim();
    if (stickySession.length > 0) headers['x-phil-session-id'] = stickySession;

    let response: Response;
    try {
      response = await fetch(targetUrl, { method: 'POST', headers, body: JSON.stringify(body) });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[openai-compat] transport failed: ${classifyPhilError(message)}`);
      return TRANSPORT_ERROR_CODE;
    }

    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 220);
      console.warn(`[openai-compat] http_${response.status} ${detail}`);
      return `http_${response.status}`;
    }

    const parsed = asRecord(await response.json().catch(() => null));
    if (!parsed) return UNPARSEABLE_CODE;
    const inner = asRecord(parsed.error);
    if (inner) {
      const code = inner.code ?? inner.type ?? 'provider_error';
      console.warn(`[openai-compat] inner error: ${String(code)}`);
      return String(code);
    }
    return parsed;
  }

  const firstChoice = (body: WireObject): WireObject | null =>
    asRecord(Array.isArray(body.choices) ? body.choices[0] : null);

  /** The tool-turn wire body both seams send, or the degrade response that refuses it. */
  function prepareToolRequest(
    req: OpenAiCompatGenerateToolRequest,
  ):
    { ok: true; body: WireObject; modelId: string } | { ok: false; refused: GenerateToolResponse } {
    const modelId = req.model || opts.defaultModelId;
    const refuse = (code: string) => ({ ok: false as const, refused: degradedTool(modelId, code) });
    const blockedCode = checkDestination(chatCompletionsUrl(env), modelId);
    if (blockedCode) return refuse(blockedCode);
    if (!Array.isArray(req.history) || req.history.length === 0) return refuse(EMPTY_MESSAGES_CODE);
    const strictPassthrough = isStrictOpenAiPassthroughEnabled(env);
    const systemPrompt = req.system ?? '';
    if (strictPassthrough && !systemPrompt.trim()) return refuse(EMPTY_SYSTEM_PROMPT_CODE);
    const wireTools = (req.tools ?? []).map(toOpenAiTool);
    const requestedMaxTokens = req.maxTokens ?? MIN_UNCLAMPED_TOOL_TOKENS;
    const baseMaxTokens =
      strictPassthrough && wireTools.length > 0
        ? Math.max(MIN_UNCLAMPED_TOOL_TOKENS, requestedMaxTokens)
        : requestedMaxTokens;
    const rawMessages = buildToolMessages(systemPrompt, req.history, req.volatileSystem);
    const maxModelLen = resolveVllmMaxModelLen(env);
    const budget = {
      maxModelLen,
      minOutputTokens: Math.min(DEFAULT_TOOL_TURN_OUTPUT_RESERVE_TOKENS, baseMaxTokens),
    };
    // Compact older tool results and tail history BEFORE dropping tool schemas
    // so `tools + messages[0]` remain an unbroken KV-cache prefix.
    const compacted = compactMessagesToFitBudget({
      messages: rawMessages,
      tools: wireTools,
      ...budget,
    });
    const trimmed = trimToolsToFitBudget({
      messages: compacted.messages,
      tools: wireTools,
      ...budget,
    });
    const clampedMaxTokens = clampVllmMaxCompletionTokens({
      requestedMaxTokens: baseMaxTokens,
      estimatedInputTokens: trimmed.estimatedInputTokens,
      maxModelLen,
    });
    const effectiveMaxTokens =
      wireTools.length === 0
        ? Math.max(1, Math.min(Math.ceil(baseMaxTokens), clampedMaxTokens))
        : clampedMaxTokens;
    const body: WireObject = {
      model: modelId,
      messages: compacted.messages,
      ...(trimmed.tools.length > 0 ? { tools: trimmed.tools } : {}),
      max_completion_tokens: effectiveMaxTokens,
    };
    applySampling(body, effort, req.temperature, opts.defaultTemperature);
    if (trimmed.tools.length > 0) {
      const choice = toToolChoice(req.toolChoice);
      if (choice !== undefined) body.tool_choice = choice;
      if (!req.allowParallel) body.parallel_tool_calls = false;
    }
    return { ok: true, body, modelId };
  }

  /** Today's buffered tool turn (one POST, whole answer). */
  async function buffered(req: OpenAiCompatGenerateToolRequest): Promise<GenerateToolResponse> {
    const prepared = prepareToolRequest(req);
    if (!prepared.ok) return prepared.refused;
    const result = await post(prepared.body, prepared.modelId, req.endUserId);
    if (typeof result === 'string') return degradedTool(prepared.modelId, result);
    const choice = firstChoice(result);
    const message = choice ? asRecord(choice.message) : null;
    if (!message) return degradedTool(prepared.modelId, UNPARSEABLE_CODE);
    return toolResponseFromMessage(message, choice?.finish_reason, result, prepared.modelId);
  }

  /**
   * The streaming seam the aware loop prefers when it has a delta sink. A cold
   * GPU (per `/warmup`) streams from the pinned cold-lane stream gateway; a warm
   * GPU, an unknown answer, or any failure before the first delta takes
   * today's buffered call. See `openaiCompat.stream.ts`.
   */
  async function streamed(
    req: OpenAiCompatGenerateToolRequest & GenerateToolStreamRequest,
  ): Promise<GenerateToolResponse> {
    const coldUrl = await coldStreamChatUrl(env);
    const targetStreamUrl = coldUrl ?? (isWarmStreamEnabled(env) ? chatCompletionsUrl(env) : null);
    if (!targetStreamUrl) return buffered(req);
    const prepared = prepareToolRequest(req);
    if (!prepared.ok) return prepared.refused;
    try {
      // The BAA fence admits the stream host only when the operator pinned it.
      if (checkDestination(targetStreamUrl, prepared.modelId)) return buffered(req);
    } catch {
      return buffered(req);
    }
    const apiKey = resolvePhilOpenAiCompatApiKey(env, chatCompletionsUrl(env));
    if (!apiKey) return buffered(req);
    const outcome = await streamToolCompletion({
      url: targetStreamUrl,
      apiKey,
      body: prepared.body,
      modelId: prepared.modelId,
      onTextDelta: req.onTextDelta,
      onThinkingDelta: req.onThinkingDelta,
      sessionId: req.endUserId,
      abortSignal: req.abortSignal,
    });
    if (outcome.ok) return outcome.response;
    console.warn(
      `[openai-compat] ${coldUrl ? 'cold' : 'warm'} stream failed: ${outcome.code} after ${outcome.emitted} deltas`,
    );
    // Nothing reached the person yet: the buffered call is today's path, and the
    // failed stream carried no usage, so the meter counts only the call that answered.
    if (outcome.emitted === 0) return buffered(req);
    return degradedTool(prepared.modelId, outcome.code);
  }

  const provider: OpenAiCompatProvider = {
    id: 'openai',

    async generate(req: OpenAiCompatGenerateRequest): Promise<GenerateResponse> {
      const modelId = req.model || opts.defaultModelId;
      const targetUrl = chatCompletionsUrl(env);
      const blockedCode = checkDestination(targetUrl, modelId);
      if (blockedCode) return degradedText(modelId, blockedCode);

      const messages = buildTextMessages(req.system ?? '', req.messages ?? []);
      if (messages.filter((m) => m.role !== 'system').length === 0) {
        return degradedText(modelId, EMPTY_MESSAGES_CODE);
      }

      const body: WireObject = {
        model: modelId,
        messages,
        max_completion_tokens: req.maxTokens ?? 2048,
      };
      applySampling(body, effort, req.temperature, opts.defaultTemperature);
      if (req.responseSchema) {
        body.response_format = {
          type: 'json_schema',
          json_schema: { name: 'response', strict: true, schema: req.responseSchema },
        };
        if (shouldAttachVllmGuidedJson(env)) {
          body.guided_json = req.responseSchema;
        }
      } else if (req.jsonMode) {
        body.response_format = { type: 'json_object' };
      }

      const result = await post(body, modelId);
      if (typeof result === 'string') return degradedText(modelId, result);
      const message = asRecord(firstChoice(result)?.message);
      if (!message) return degradedText(modelId, UNPARSEABLE_CODE);

      const rawContent = typeof message.content === 'string' ? message.content : '';
      return {
        text: stripThoughtChannels(rawContent).cleanedText,
        provider: 'openai',
        modelId,
        usage: readUsage(result),
        errorCode: null,
      };
    },

    generateWithTools: buffered,
  };
  // Present only when the operator pinned the stream gateway. Absent, the aware
  // loop feature-detects onto the buffered seam exactly as before this lane existed.
  if (configuredSovereignStreamHost(env)) provider.generateWithToolsStream = streamed;
  return provider;
}
