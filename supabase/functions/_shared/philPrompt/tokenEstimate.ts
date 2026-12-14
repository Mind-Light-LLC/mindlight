/**
 * Dependency-free token estimate for context budgeting.
 *
 * This is a deliberate heuristic, not an exact tokenizer. Budgeting only needs a
 * stable, monotonic proxy to rank and fit sections. The signature is the contract:
 * swap the body for a real tokenizer (or a provider count endpoint) later without
 * touching any caller.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  // ~4 chars per token is the standard rough proxy for English plus JSON payloads.
  const byChars = Math.ceil(text.length / 4);
  // Never undercount short, word-dense strings.
  const trimmed = text.trim();
  const byWords = trimmed ? trimmed.split(/\s+/).length : 0;
  return Math.max(byChars, byWords);
}
