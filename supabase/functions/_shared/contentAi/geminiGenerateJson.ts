/**
 * Legacy Content-AI compatibility shim (`_shared/contentAi/geminiGenerateJson.ts`).
 *
 * Delegates 100% of JSON generation and text embeddings to Mind Light's
 * sovereign AWS Gemma-4 31B and `BAAI/bge-m3` endpoints (`sovereignGenerateJson`
 * and `embedTextSovereign`). Zero requests leave AWS.
 */

import { sovereignGenerateJson } from '../sovereignGenerateJson.ts';
import { embedTextSovereign } from '../sovereignTextEmbedding.ts';

export async function geminiGenerateJson(args: {
  apiKey?: string;
  systemInstruction: string;
  userText: string;
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
}): Promise<{ text: string; raw: unknown }> {
  return sovereignGenerateJson({
    systemInstruction: args.systemInstruction,
    userText: args.userText,
    modelId: args.model,
    temperature: args.temperature ?? 0.2,
    maxOutputTokens: args.maxOutputTokens ?? 4096,
  });
}

export async function geminiEmbedText(_apiKey: string, text: string): Promise<number[]> {
  return embedTextSovereign(text, { outputDimension: 768 });
}
