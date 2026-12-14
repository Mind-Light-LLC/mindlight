/**
 * Sovereign Text Embeddings Helper (`_shared/sovereignTextEmbedding.ts`).
 *
 * Routes 100% of document and query vector embeddings to Mind Light's self-hosted
 * open-source `BAAI/bge-m3` (1024-dim) endpoint in AWS via `sovereignEmbedTexts`.
 * Zero documents or queries leave AWS.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

import {
  DEFAULT_SOVEREIGN_EMBED_DIM,
  DEFAULT_SOVEREIGN_EMBED_MODEL,
  sovereignEmbedTexts,
} from './sovereignAiTransport.ts';

export { DEFAULT_SOVEREIGN_EMBED_MODEL };

export type SovereignEmbedInputType = 'document' | 'query';

export const DEFAULT_SOVEREIGN_EMBED_DIMENSION = DEFAULT_SOVEREIGN_EMBED_DIM;
const MAX_INPUT_CHARS = 32000;

export type SovereignEmbedOpts = {
  model?: string;
  inputType?: SovereignEmbedInputType;
  outputDimension?: 256 | 512 | 768 | 1024 | 2048;
};

export function resolveSovereignEmbedModel(opts?: SovereignEmbedOpts): string {
  return (
    opts?.model?.trim() || Deno.env.get('PHIL_EMBED_MODEL')?.trim() || DEFAULT_SOVEREIGN_EMBED_MODEL
  );
}

function clip(text: string): string {
  if (typeof text !== 'string') return '';
  if (text.length <= MAX_INPUT_CHARS) return text;
  return text.slice(0, MAX_INPUT_CHARS);
}

export async function embedTextSovereign(
  text: string,
  opts?: SovereignEmbedOpts,
): Promise<number[]> {
  const clipped = clip(text);
  if (!clipped) {
    throw new Error('embedTextSovereign: input text is empty after clipping');
  }
  const { vectors } = await sovereignEmbedTexts({
    inputs: [clipped],
    model: resolveSovereignEmbedModel(opts),
    inputType: opts?.inputType ?? 'document',
    outputDimension: opts?.outputDimension,
    hipaaOrConfidentialMode: true,
  });
  const vec = vectors[0];
  if (!Array.isArray(vec) || vec.length === 0) {
    throw new Error('embedTextSovereign: no embedding returned');
  }
  return vec;
}

export async function embedTextSovereignBatch(
  texts: string[],
  opts?: SovereignEmbedOpts,
): Promise<number[][]> {
  const clipped = texts.map(clip).filter((t) => t.length > 0);
  if (clipped.length === 0) return [];
  const { vectors } = await sovereignEmbedTexts({
    inputs: clipped,
    model: resolveSovereignEmbedModel(opts),
    inputType: opts?.inputType ?? 'document',
    outputDimension: opts?.outputDimension,
    hipaaOrConfidentialMode: true,
  });
  return vectors;
}

export async function embedQuerySovereign(
  query: string,
  opts?: Omit<SovereignEmbedOpts, 'inputType'>,
): Promise<number[]> {
  return embedTextSovereign(query, { ...opts, inputType: 'query' });
}
