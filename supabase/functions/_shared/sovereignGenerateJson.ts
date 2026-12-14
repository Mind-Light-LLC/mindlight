/**
 * Sovereign structured-JSON generation helper (`_shared/sovereignGenerateJson.ts`).
 *
 * Routes 100% of structured JSON generation through Mind Light's self-hosted
 * AWS Gemma-4 31B Multi-LoRA stack (`sovereignChatCompletion`). Zero calls leave AWS.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

import {
  DEFAULT_SOVEREIGN_BALANCED_MODEL,
  normalizeSovereignModelId,
  sovereignChatCompletion,
} from './sovereignAiTransport.ts';

export const DEFAULT_CONTENT_AI_MODEL = DEFAULT_SOVEREIGN_BALANCED_MODEL;

export function resolveContentAiModel(override?: string): string {
  const raw = override?.trim() || Deno.env.get('CONTENT_AI_MODEL')?.trim();
  return normalizeSovereignModelId(raw, DEFAULT_CONTENT_AI_MODEL);
}

export interface SovereignGenerateJsonArgs {
  systemInstruction: string;
  userText: string;
  modelId?: string;
  temperature?: number;
  maxOutputTokens?: number;
}

export async function sovereignGenerateJson(
  args: SovereignGenerateJsonArgs,
): Promise<{ text: string; raw: unknown }> {
  const model = resolveContentAiModel(args.modelId);
  const result = await sovereignChatCompletion({
    messages: [
      { role: 'system', content: args.systemInstruction },
      { role: 'user', content: args.userText },
    ],
    modelId: model,
    temperature: args.temperature ?? 0.2,
    maxOutputTokens: args.maxOutputTokens ?? 8192,
    jsonMode: true,
    hipaaOrConfidentialMode: true,
  });
  return { text: result.text, raw: result.raw };
}
