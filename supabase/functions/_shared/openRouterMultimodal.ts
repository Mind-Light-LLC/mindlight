/**
 * Sovereign Multimodal helper (`_shared/openRouterMultimodal.ts`).
 *
 * Preserves the `{ systemPrompt, parts, modelId, temperature, maxOutputTokens }` contract
 * across `nofo-parser`, `grant-kb-capture`, and `phil-knowledge-indexer`, while routing
 * 100% of image and PDF document understanding to Mind Light's self-hosted open-source
 * `google/gemma-4-31B-it` endpoint in AWS (`sovereignChatCompletion`).
 *
 * Inline PDF `{ type: 'file' }` parts have their embedded text extracted deterministically
 * inside the Edge isolate and sent to Gemma-4 31B without ever leaving Mind Light's AWS boundary.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

import {
  DEFAULT_SOVEREIGN_BASE_MODEL,
  extractInlinePdfText,
  normalizeSovereignModelId,
  sovereignChatCompletion,
  type SovereignMessagePart,
} from './sovereignAiTransport.ts';

export const DEFAULT_MULTIMODAL_MODEL = DEFAULT_SOVEREIGN_BASE_MODEL;

export function resolveMultimodalModel(override?: string): string {
  const raw = override?.trim() || Deno.env.get('MULTIMODAL_MODEL')?.trim();
  return normalizeSovereignModelId(raw, DEFAULT_MULTIMODAL_MODEL);
}

export type MultimodalTextPart = { type: 'text'; text: string };
export type MultimodalImagePart = { type: 'image_url'; image_url: { url: string } };
export type MultimodalFilePart = {
  type: 'file';
  file: { filename: string; file_data: string };
};
export type MultimodalContentPart = MultimodalTextPart | MultimodalImagePart | MultimodalFilePart;

export interface OpenRouterMultimodalArgs {
  systemPrompt: string;
  parts: MultimodalContentPart[];
  modelId?: string;
  temperature?: number;
  maxOutputTokens?: number;
  hipaaOrConfidentialMode?: boolean;
}

export interface OpenRouterMultimodalResult {
  text: string;
  raw: unknown;
}

function toSovereignParts(parts: MultimodalContentPart[]): SovereignMessagePart[] {
  const out: SovereignMessagePart[] = [];
  for (const part of parts) {
    if (part.type === 'text') {
      out.push({ type: 'text', text: part.text });
    } else if (part.type === 'image_url') {
      out.push({ type: 'image_url', image_url: { url: part.image_url.url } });
    } else if (part.type === 'file') {
      const extracted = extractInlinePdfText(part.file.file_data);
      const label = part.file.filename || 'document.pdf';
      out.push({
        type: 'text',
        text: extracted
          ? `DOCUMENT (${label}):\n${extracted}`
          : `DOCUMENT (${label}): [No embedded selectable text layer found in binary PDF stream]`,
      });
    }
  }
  return out;
}

export async function openRouterMultimodal(
  args: OpenRouterMultimodalArgs,
): Promise<OpenRouterMultimodalResult> {
  const model = resolveMultimodalModel(args.modelId);
  const result = await sovereignChatCompletion({
    messages: [
      { role: 'system', content: args.systemPrompt },
      { role: 'user', content: toSovereignParts(args.parts) },
    ],
    modelId: model,
    temperature: args.temperature ?? 0.2,
    maxOutputTokens: args.maxOutputTokens ?? 4096,
    hipaaOrConfidentialMode: args.hipaaOrConfidentialMode,
  });
  if (!result.text) {
    throw new Error('Sovereign multimodal model returned empty content');
  }
  return { text: result.text, raw: result.raw };
}
