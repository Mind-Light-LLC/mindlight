/** Provider-neutral LLM types for Phil (edge). */

export type LlmRole = 'user' | 'assistant' | 'system';

export interface LlmMessage {
  role: LlmRole;
  content: string;
}

export interface LlmCompletionRequest {
  messages: LlmMessage[];
  modelId?: string;
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
  /**
   * OPTIONAL opaque end-user pseudonym. The Anthropic adapter puts it on the wire
   * as the request body's `metadata.user_id` so provider-side abuse detection can
   * correlate on one workspace member instead of on a single API key shared by
   * every customer. Produce it ONLY with `deriveEndUserPseudonym`
   * (`philEndUserPseudonym.ts`): a digest over (nonprofit id, user id), never an
   * email, a name, or a raw identifier.
   *
   * Optional on purpose, and honestly so: several callers of this interface (the
   * grant-api JSON helper, semantic-search intent decomposition) have no resolved
   * end-user identity in scope and pass nothing, so their requests carry no
   * `metadata` at all. Adapters for providers with no equivalent concept
   * (OpenRouter, Gemini) accept the field and ignore it rather than inventing a
   * place to put it.
   */
  endUserId?: string;
}

export interface LlmCompletionResult {
  text: string;
  provider: string;
  modelId: string;
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
  rawErrorCode?: string;
}

/** Gemini API shape used by the main Phil workflow multi-turn block. */
export type GeminiContentPart = { text: string };
export type GeminiWorkflowContent = {
  role: string;
  parts: GeminiContentPart[];
};

export interface PhilLlmClient {
  completeChat(request: LlmCompletionRequest): Promise<LlmCompletionResult>;
  /** Multi-turn completion matching Gemini generateContent `contents` shape. */
  completeGeminiContents(params: {
    contents: GeminiWorkflowContent[];
    generationConfig: { temperature?: number; maxOutputTokens?: number };
    modelId?: string;
    /** Opaque end-user pseudonym. Same contract as {@link LlmCompletionRequest.endUserId}. */
    endUserId?: string;
  }): Promise<LlmCompletionResult>;
}
