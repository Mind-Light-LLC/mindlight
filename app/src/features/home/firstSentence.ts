/**
 * Trim a blurb down to one sentence for a card subtitle.
 *
 * Phil-drafted descriptions can run several sentences; a Home card only has
 * room for one line. We take the first sentence (up to the first `.`, `!`, or
 * `?` followed by whitespace or end-of-string), and if there is no such break
 * within `maxLength`, fall back to a clean character clamp with an ellipsis so
 * the line never wraps unboundedly.
 *
 * Pure + dependency-free so it can be unit tested and shared by both Home
 * inbox cards.
 */

const DEFAULT_MAX_LENGTH = 140;

export function firstSentence(
  text: string | null | undefined,
  maxLength: number = DEFAULT_MAX_LENGTH,
): string {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return '';

  // First sentence: stop at the first terminator that ends a sentence
  // (followed by whitespace or the end of the string), keeping the terminator.
  const match = trimmed.match(/^.*?[.!?](?=\s|$)/s);
  const sentence = match ? match[0].trim() : trimmed;

  if (sentence.length <= maxLength) return sentence;

  // No sentence break within budget: clamp on a word boundary where possible.
  const clipped = sentence.slice(0, maxLength).trimEnd();
  const lastSpace = clipped.lastIndexOf(' ');
  const base = lastSpace > maxLength * 0.6 ? clipped.slice(0, lastSpace) : clipped;
  return `${base.replace(/[.!?,;:]+$/, '').trimEnd()}…`;
}
