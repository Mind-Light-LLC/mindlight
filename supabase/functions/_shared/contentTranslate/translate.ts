/**
 * Cache-first content-translation orchestration (Edge / Deno runtime).
 *
 * Reads the cache by (content hash, target locale); on a hit returns it with
 * `cached: true` and no provider call. On a miss it calls the provider seam,
 * writes the cache row, and returns with `cached: false`. The cache store and the
 * provider are injected, so the Deno test drives this with fakes (no DB, no
 * network). The org name is never part of the contract; only a description body
 * reaches this function. No `any`. No em dashes.
 */

import { buildTranslationCacheKey } from './cacheKey.ts';
import { createLlmTranslateProvider, type TranslateProvider } from './provider.ts';

/** A cache row as the store returns it. */
export interface TranslationCacheRow {
  translatedText: string;
  sourceLocale: string | null;
  provider: string;
}

/** The cache store seam (a Postgres-backed implementation lives in the function). */
export interface TranslationCacheStore {
  read(contentHash: string, targetLocale: string): Promise<TranslationCacheRow | null>;
  write(args: {
    contentHash: string;
    targetLocale: string;
    sourceLocale: string | null;
    translatedText: string;
    provider: string;
  }): Promise<void>;
}

export interface TranslateContentInput {
  text: string;
  targetLocale: string;
  sourceLocale?: string;
}

export interface TranslateContentOutput {
  translatedText: string;
  sourceLocale: string;
  targetLocale: string;
  cached: boolean;
  provider: string;
}

export interface TranslateDeps {
  store: TranslationCacheStore;
  /** Defaults to the LLM provider; injectable for tests. */
  provider?: TranslateProvider;
}

export async function translateContent(
  input: TranslateContentInput,
  deps: TranslateDeps,
): Promise<TranslateContentOutput> {
  const { contentHash, targetLocale } = await buildTranslationCacheKey({
    text: input.text,
    targetLocale: input.targetLocale,
  });

  const hit = await deps.store.read(contentHash, targetLocale);
  if (hit) {
    return {
      translatedText: hit.translatedText,
      sourceLocale: hit.sourceLocale ?? input.sourceLocale ?? 'auto',
      targetLocale,
      cached: true,
      provider: hit.provider,
    };
  }

  const provider = deps.provider ?? createLlmTranslateProvider();
  const result = await provider.translateText({
    text: input.text,
    sourceLocale: input.sourceLocale,
    targetLocale,
  });

  await deps.store.write({
    contentHash,
    targetLocale,
    sourceLocale: input.sourceLocale ?? null,
    translatedText: result.translatedText,
    provider: result.provider,
  });

  return {
    translatedText: result.translatedText,
    sourceLocale: input.sourceLocale ?? 'auto',
    targetLocale,
    cached: false,
    provider: result.provider,
  };
}
