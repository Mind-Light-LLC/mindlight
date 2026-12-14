/**
 * Client orchestrator for new-thread auto-titling.
 *
 * After the first assistant turn, asks Edge (Claude Haiku, founder-locked
 * Anthropic - same wiring as chat) for a short title summarizing the exchange.
 * On ANY failure (model unavailable, network error, unusable output, empty input)
 * it falls back to the deterministic `buildFallbackConversationTitle` so a thread
 * is never left on the generic placeholder. Never throws.
 *
 * The LLM call is injected so this is unit-testable without the API barrel.
 */

import { buildFallbackConversationTitle } from '../hooks/philSendConversationState';

/** Shape of `intelligenceApi.generateConversationTitle`. */
export type GenerateConversationTitleCaller = (
  nonprofitId: string,
  firstMessage: string,
  assistantMessage?: string | null,
) => Promise<{ data: { title: string | null }; error: unknown }>;

export interface GenerateConversationTitleResult {
  /** Final title to persist + animate. Always non-empty. */
  title: string;
  /** True when the title came from the LLM (drives the typewriter reveal). */
  fromModel: boolean;
}

/**
 * Resolve a title for the first turn, preferring the AI title and falling back
 * to the deterministic one. `nonprofitId` may be null (e.g. before workspace
 * resolves) - in that case we skip the round-trip and use the fallback.
 */
export async function resolveConversationTitle(
  firstMessage: string,
  nonprofitId: string | null | undefined,
  caller: GenerateConversationTitleCaller,
  assistantMessage?: string | null,
): Promise<GenerateConversationTitleResult> {
  const fallback = buildFallbackConversationTitle(firstMessage, assistantMessage);

  const trimmed = String(firstMessage ?? '').trim();
  if (!trimmed || !nonprofitId) {
    return { title: fallback, fromModel: false };
  }

  const assistantTrimmed = String(assistantMessage ?? '').trim();

  try {
    const { data, error } = await caller(nonprofitId, trimmed, assistantTrimmed || null);
    const aiTitle = typeof data?.title === 'string' ? data.title.trim() : '';
    if (!error && aiTitle) {
      return { title: aiTitle, fromModel: true };
    }
  } catch {
    /* fall through to deterministic fallback */
  }

  return { title: fallback, fromModel: false };
}
