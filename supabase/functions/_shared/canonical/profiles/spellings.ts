/**
 * Build a lowercase synonym map from a canonical-to-spellings table.
 *
 * Lived in `funding.ts` until 2026-08-20, where both halves of that file used
 * it. Splitting grants from marketing would have made one import the other for
 * this one function and closed a cycle, so it moves here instead. It is the
 * idiom every vendor map in this directory follows: extend the sector words,
 * never replace them.
 */
export function spellings(byCanonical: Record<string, readonly string[]>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [canonical, words] of Object.entries(byCanonical)) {
    out[canonical] = canonical;
    for (const word of words) out[word.toLowerCase()] = canonical;
  }
  return out;
}
