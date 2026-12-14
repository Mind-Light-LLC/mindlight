/**
 * Claude adapter for the provider-neutral PhilLlmClient interface.
 *
 * Claude runs only on Amazon Bedrock in Mind Light's AWS account, through the
 * one transport (bedrock/anthropicTransport.ts): AWS runs the model and
 * Anthropic never sees prompts or outputs. Nothing here holds or sends an
 * Anthropic API key. Callers check `isBedrockConfigured()` first; a call made
 * without Bedrock configured comes back as a typed `401` error, never a request.
 */

import type {
  GeminiWorkflowContent,
  LlmCompletionRequest,
  LlmCompletionResult,
  LlmMessage,
  PhilLlmClient,
} from './philLlmTypes.ts';
import { samplingParamsFor } from './anthropicSamplingSupport.ts';
import { postAnthropicMessages } from './bedrock/anthropicTransport.ts';

type AnthropicMessage = {
  role: 'user' | 'assistant';
  content: string;
};

type AnthropicContentBlock = { type: string; text?: string };

type AnthropicResponse = {
  id?: string;
  type?: string;
  role?: string;
  content?: AnthropicContentBlock[];
  model?: string;
  stop_reason?: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
  };
};

const extractText = (data: AnthropicResponse): string => {
  const blocks = data.content || [];
  const textBlock = blocks.find((b) => b.type === 'text');
  return textBlock?.text || '';
};

const extractUsage = (data: AnthropicResponse) => {
  const promptTokens = Number(data.usage?.input_tokens ?? 0) || 0;
  const completionTokens = Number(data.usage?.output_tokens ?? 0) || 0;
  const totalTokens = promptTokens + completionTokens;
  if (promptTokens <= 0 && completionTokens <= 0) return undefined;
  return { promptTokens, completionTokens, totalTokens };
};

/** Translate Gemini-shaped multi-turn `contents` to Anthropic `messages`. */
const geminiContentsToAnthropic = (contents: GeminiWorkflowContent[]): AnthropicMessage[] => {
  return contents
    .map((c) => {
      const role: 'user' | 'assistant' = c.role === 'model' ? 'assistant' : 'user';
      const text = (c.parts || []).map((p) => p.text || '').join('');
      return { role, content: text };
    })
    .filter((m) => m.content.length > 0);
};

/** Pull system messages out of a chat request; Anthropic uses a top-level system param. */
const splitSystemFromChat = (
  messages: LlmMessage[],
): { system: string; chat: AnthropicMessage[] } => {
  let system = '';
  const chat: AnthropicMessage[] = [];
  for (const m of messages) {
    if (m.role === 'system') {
      system = system ? `${system}\n\n${m.content}` : m.content;
      continue;
    }
    chat.push({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    });
  }
  return { system, chat };
};

/**
 * `_credential` is ignored: it is the marker from `anthropicCallCredential` or
 * `BEDROCK_CREDENTIAL_MARKER`, kept so the Phil provider's call compiles unchanged.
 */
export function createAnthropicPhilLlmClient(
  _credential: string,
  defaultModelId: string,
): PhilLlmClient {
  const callAnthropic = async (
    body: Record<string, unknown>,
    model: string,
  ): Promise<LlmCompletionResult> => {
    const response = await postAnthropicMessages({ body });

    if (!response.ok) {
      // Drain body for telemetry; don't leak to caller.
      await response.text();
      return {
        text: '',
        provider: 'anthropic',
        modelId: model,
        rawErrorCode: String(response.status),
      };
    }

    const result = (await response.json()) as AnthropicResponse;
    return {
      text: extractText(result),
      provider: 'anthropic',
      modelId: model,
      usage: extractUsage(result),
    };
  };

  const completeChat = async (request: LlmCompletionRequest): Promise<LlmCompletionResult> => {
    const model = request.modelId || defaultModelId;
    const { system, chat } = splitSystemFromChat(request.messages);

    // Anthropic has no native JSON mode like Gemini's responseMimeType.
    // Best practice: instruct via system prompt.
    const jsonDirective =
      'Respond with valid JSON only. No markdown fences, no preamble, no commentary.';
    const systemWithJson = request.jsonMode
      ? system
        ? `${system}\n\n${jsonDirective}`
        : jsonDirective
      : system;

    const body: Record<string, unknown> = {
      model,
      max_tokens: request.maxOutputTokens ?? 2048,
      // Spread, never assigned: Opus 4.7+ rejects a present `temperature` with
      // HTTP 400. See anthropicSamplingSupport.ts.
      ...samplingParamsFor(model, request.temperature ?? 0.3),
      messages: chat,
    };
    if (systemWithJson) body.system = systemWithJson;
    // Opaque end-user pseudonym, assigned ONLY inside this guard so an absent
    // identity leaves the key ABSENT rather than present and undefined. See
    // philEndUserPseudonym.ts for what may and may not go in it.
    if (request.endUserId) body.metadata = { user_id: request.endUserId };

    return callAnthropic(body, model);
  };

  const completeGeminiContents = async ({
    contents,
    generationConfig,
    modelId,
    endUserId,
  }: {
    contents: GeminiWorkflowContent[];
    generationConfig: { temperature?: number; maxOutputTokens?: number };
    modelId?: string;
    endUserId?: string;
  }): Promise<LlmCompletionResult> => {
    const model = modelId || defaultModelId;
    const messages = geminiContentsToAnthropic(contents);

    if (messages.length === 0) {
      return {
        text: '',
        provider: 'anthropic',
        modelId: model,
        rawErrorCode: 'EMPTY_CONTENTS',
      };
    }

    const body: Record<string, unknown> = {
      model,
      max_tokens: generationConfig.maxOutputTokens ?? 2048,
      // Spread, never assigned: Opus 4.7+ rejects a present `temperature` with
      // HTTP 400. See anthropicSamplingSupport.ts.
      ...samplingParamsFor(model, generationConfig.temperature ?? 0.45),
      messages,
    };
    // Guarded assignment, same rule as above: absent identity means an absent key.
    if (endUserId) body.metadata = { user_id: endUserId };

    const result = await callAnthropic(body, model);
    if (!result.text && !result.rawErrorCode) {
      return {
        ...result,
        text: 'I could not complete that response from the verified workflow context.',
      };
    }
    return result;
  };

  return { completeChat, completeGeminiContents };
}
