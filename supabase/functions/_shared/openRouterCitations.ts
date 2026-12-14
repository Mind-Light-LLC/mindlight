/**
 * Read web-search citations out of an OpenRouter chat completion
 * (Edge / Deno runtime).
 *
 * Why this is its own module. The grant live scan enforces cite-or-strip: a
 * candidate opportunity only reaches a user when its host appears among the
 * returned citations. That makes the citation parse load-bearing for
 * correctness, not a nicety. If it reads the wrong field, the honest machinery
 * downstream does exactly what it should and refuses to show anything, so the
 * whole feature reports "nothing verified" while the search worked fine. That
 * failure was observed live on 2026-07-30: a 141 second scan, zero citations,
 * and a correct abstention over real results.
 *
 * The fix is to stop betting on ONE shape. OpenRouter has carried citations in
 * two different places:
 *
 *   1. `choices[].message.annotations[]`            (what the previous code read)
 *   2. `choices[].message.content[].annotations[]`  (what the docs now specify,
 *                                                    where content is an array
 *                                                    of parts rather than a string)
 *
 * Which one arrives depends on the search engine actually used: the `web` plugin
 * defaults to a provider-native search when the model supports one, and falls back
 * to Exa otherwise. Those paths do not agree on annotation placement. Rather than
 * pin a guess, this reads both, dedupes by URL, and preserves order.
 *
 * Also extracts text from either content shape, because a content array does not
 * stringify usefully: `String(['a','b'])` is not the model's answer, and a JSON
 * parse of it fails, which would look like a bad model reply rather than a
 * mis-read response.
 *
 * Pure module: no Deno, no fetch, no DB. No `any`. No em dashes.
 */

/** A web-search citation, normalized. */
export interface OpenRouterWebCitation {
  url: string;
  title: string | null;
  content: string | null;
}

interface AnnotationLike {
  type?: unknown;
  url_citation?: {
    url?: unknown;
    title?: unknown;
    content?: unknown;
  };
}

/** Narrow an unknown to a record without asserting `any`. */
function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function trimmedOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

/** The first message object on the response, or null. */
function firstMessage(response: unknown): Record<string, unknown> | null {
  const root = asRecord(response);
  if (!root) return null;
  const choice = asRecord(asArray(root.choices)[0]);
  if (!choice) return null;
  return asRecord(choice.message);
}

/**
 * Every annotation on the message, from BOTH known locations.
 *
 * Order is top-level first, then content parts in order, because when both are
 * present the top-level list has historically been the complete one.
 */
function collectAnnotations(message: Record<string, unknown>): AnnotationLike[] {
  const found: AnnotationLike[] = [];

  for (const entry of asArray(message.annotations)) {
    const record = asRecord(entry);
    if (record) found.push(record as AnnotationLike);
  }

  // `content` is a string in the common case and an array of parts when the
  // provider returns structured content. Only the array form carries annotations.
  for (const part of asArray(message.content)) {
    const record = asRecord(part);
    if (!record) continue;
    for (const entry of asArray(record.annotations)) {
      const annotation = asRecord(entry);
      if (annotation) found.push(annotation as AnnotationLike);
    }
  }

  return found;
}

/**
 * Normalized citations from an OpenRouter response, deduped by URL.
 *
 * Never throws: a response shape nobody anticipated yields an empty list, which
 * the caller already treats as "nothing verifiable".
 */
export function extractOpenRouterCitations(response: unknown): OpenRouterWebCitation[] {
  const message = firstMessage(response);
  if (!message) return [];

  const citations: OpenRouterWebCitation[] = [];
  const seen = new Set<string>();

  for (const annotation of collectAnnotations(message)) {
    if (annotation.type !== 'url_citation') continue;
    const cite = asRecord(annotation.url_citation);
    if (!cite) continue;
    const url = trimmedOrNull(cite.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    citations.push({
      url,
      title: trimmedOrNull(cite.title),
      content: trimmedOrNull(cite.content),
    });
  }

  return citations;
}

/**
 * The assistant's text, from either content shape.
 *
 * A string content is returned as-is. An array of parts is joined from the parts
 * that carry text, which is what the model actually said; stringifying the array
 * itself would produce something that only looks like a malformed reply.
 */
export function extractOpenRouterText(response: unknown): string {
  const message = firstMessage(response);
  if (!message) return '';

  if (typeof message.content === 'string') return message.content;

  const pieces: string[] = [];
  for (const part of asArray(message.content)) {
    const record = asRecord(part);
    if (!record) continue;
    const text = record.text ?? record.content;
    if (typeof text === 'string' && text.length > 0) pieces.push(text);
  }
  return pieces.join('');
}
