/**
 * Gemma 4 31B Multi-LoRA (vLLM OpenAI-compatible) adapter for PhilLlmClient.
 *
 * Routes non-chat Edge LLM side-doors (conversation title generation, per-turn
 * memory capture, nightly consolidation, grant-api JSON extraction, semantic-search
 * intent decomposition) through the shared vLLM OpenAI-compatible provider seam
 * (`./philV3/providers/openaiCompat.ts`) without any Anthropic dependency.
 *
 * No cross-runtime imports. No `any`. Never throws.
 */

import type {
  GeminiWorkflowContent,
  LlmCompletionRequest,
  LlmCompletionResult,
  LlmMessage,
  PhilLlmClient,
} from './philLlmTypes.ts';
import { createOpenAiCompatProvider, type EnvGetter } from './philV3/providers/openaiCompat.ts';
import type { ProviderMessage } from './philV3/providers/types.ts';

/** Standard-tier default LoRA adapter for structured/ops side-doors. */
export const DEFAULT_PHIL_VLLM_MODEL_ID = 'phil-31b-lam-ops';

/** Economy-tier default LoRA adapter for lightweight classification, titles, and memory capture. */
export const DEFAULT_PHIL_VLLM_ECONOMY_MODEL_ID = 'phil-31b-router';

const JSON_ONLY_DIRECTIVE =
  'Respond with valid JSON only. No markdown fences, no preamble, no commentary.';

const GEMMA_CLOSED_THOUGHT_CHANNEL_RE =
  /<\|channel>thought\s*([\s\S]*?)<channel\|>|<thought>\s*([\s\S]*?)<\/thought>/gi;
const GEMMA_CONTINUATION_THOUGHT_CHANNEL_RE = /^[\s\S]*?<channel\|>/i;
const GEMMA_UNCLOSED_THOUGHT_CHANNEL_RE = /<\|channel>thought[\s\S]*$|<thought>[\s\S]*$/i;

export interface CreateVllmPhilLlmClientOptions {
  defaultModelId?: string;
  env?: EnvGetter;
}

export function stripGemmaThoughtChannel(text: string): string {
  const withoutClosed = text.replace(GEMMA_CLOSED_THOUGHT_CHANNEL_RE, '');
  const withoutCont = withoutClosed.includes('<channel|>')
    ? withoutClosed.replace(GEMMA_CONTINUATION_THOUGHT_CHANNEL_RE, '')
    : withoutClosed;
  const withoutUnclosed = withoutCont.replace(GEMMA_UNCLOSED_THOUGHT_CHANNEL_RE, '');
  return withoutUnclosed === text ? text : withoutUnclosed.trim();
}

function splitMessagesForVllm(
  messages: readonly LlmMessage[],
  jsonMode: boolean | undefined,
): { system: string; chat: ProviderMessage[] } {
  const systemParts: string[] = [];
  const chat: ProviderMessage[] = [];
  for (const msg of messages) {
    if (msg.role === 'system') {
      const trimmed = msg.content.trim();
      if (trimmed.length > 0) systemParts.push(trimmed);
      continue;
    }
    chat.push({
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      content: msg.content,
    });
  }

  let system = systemParts.join('\n\n');
  if (jsonMode && !/valid json/i.test(system)) {
    system = system ? `${system}\n\n${JSON_ONLY_DIRECTIVE}` : JSON_ONLY_DIRECTIVE;
  }
  return { system, chat };
}

function geminiContentsToMessages(contents: readonly GeminiWorkflowContent[]): LlmMessage[] {
  const out: LlmMessage[] = [];
  for (const entry of contents) {
    const role: LlmMessage['role'] =
      entry.role === 'model' || entry.role === 'assistant'
        ? 'assistant'
        : entry.role === 'system'
          ? 'system'
          : 'user';
    const text = (entry.parts ?? []).map((part) => part.text ?? '').join('');
    if (text.length > 0) {
      out.push({ role, content: text });
    }
  }
  return out;
}

export function createVllmPhilLlmClient(
  defaultModelIdOrOptions: string | CreateVllmPhilLlmClientOptions = DEFAULT_PHIL_VLLM_MODEL_ID,
  maybeEnv?: EnvGetter,
): PhilLlmClient {
  const defaultModelId =
    typeof defaultModelIdOrOptions === 'string'
      ? defaultModelIdOrOptions.trim() || DEFAULT_PHIL_VLLM_MODEL_ID
      : (defaultModelIdOrOptions.defaultModelId ?? '').trim() || DEFAULT_PHIL_VLLM_MODEL_ID;
  const env =
    typeof defaultModelIdOrOptions === 'string'
      ? maybeEnv
      : (defaultModelIdOrOptions.env ?? maybeEnv);

  const provider = createOpenAiCompatProvider({ defaultModelId, env });

  const completeChat = async (request: LlmCompletionRequest): Promise<LlmCompletionResult> => {
    const modelId = (request.modelId ?? '').trim() || defaultModelId;
    const { system, chat } = splitMessagesForVllm(request.messages ?? [], request.jsonMode);

    const response = await provider.generate({
      model: modelId,
      system,
      messages: chat,
      maxTokens: request.maxOutputTokens ?? 2048,
      temperature: request.temperature,
      jsonMode: request.jsonMode,
      endUserId: request.endUserId,
    });

    if (response.errorCode) {
      return {
        text: '',
        provider: 'gemma',
        modelId: response.modelId || modelId,
        rawErrorCode: response.errorCode,
      };
    }

    const usage = response.usage
      ? {
          promptTokens: response.usage.promptTokens,
          completionTokens: response.usage.completionTokens,
          totalTokens: response.usage.totalTokens,
        }
      : undefined;

    return {
      text: stripGemmaThoughtChannel(response.text),
      provider: 'gemma',
      modelId: response.modelId || modelId,
      ...(usage ? { usage } : {}),
    };
  };

  const completeGeminiContents = async (params: {
    contents: GeminiWorkflowContent[];
    generationConfig: { temperature?: number; maxOutputTokens?: number };
    modelId?: string;
    endUserId?: string;
  }): Promise<LlmCompletionResult> => {
    const modelId = (params.modelId ?? '').trim() || defaultModelId;
    const messages = geminiContentsToMessages(params.contents ?? []);
    if (messages.filter((m) => m.role !== 'system').length === 0) {
      return {
        text: '',
        provider: 'gemma',
        modelId,
        rawErrorCode: 'EMPTY_CONTENTS',
      };
    }
    return completeChat({
      messages,
      modelId,
      temperature: params.generationConfig?.temperature,
      maxOutputTokens: params.generationConfig?.maxOutputTokens,
      endUserId: params.endUserId,
    });
  };

  return { completeChat, completeGeminiContents };
}
