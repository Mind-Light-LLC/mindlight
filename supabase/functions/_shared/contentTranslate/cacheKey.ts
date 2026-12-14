/**
 * Deterministic cache-key builder for content translation (Edge / Deno runtime).
 *
 * The cache is keyed by (content hash, target locale). When the caller does not
 * supply a content hash, the server derives a stable SHA-256 over the normalized
 * source text (trim plus whitespace collapse) so an identical body always maps to
 * the same key and a repeat request is a cache hit. Pure, Deno-safe (Web Crypto),
 * no `any`, no em dashes.
 */

/** Normalize source text for hashing: trim and collapse internal whitespace. */
export function normalizeSourceText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

/** Lowercase hex SHA-256 of a string, via Web Crypto (available in Deno). */
export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface TranslationCacheKey {
  contentHash: string;
  targetLocale: string;
}

/**
 * Build the (content hash, target locale) cache key, always from the text itself.
 *
 * The cache is global and shared across orgs, so the key must be bound to the
 * text it stores. A caller-supplied hash let any signed-in user write their own
 * text under another org's description hash and serve it to that org's readers
 * (SEC-SWEEP-1004). The server derives the hash; the caller never names it.
 */
export async function buildTranslationCacheKey(input: {
  text: string;
  targetLocale: string;
}): Promise<TranslationCacheKey> {
  const targetLocale = input.targetLocale.trim();
  const contentHash = await sha256Hex(normalizeSourceText(input.text));
  return { contentHash, targetLocale };
}
