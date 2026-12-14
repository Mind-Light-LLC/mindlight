/**
 * sanitizeProgramDescription — strip internal bootstrap markers out of program
 * copy before it reaches a user.
 *
 * `nonprofit_programs.description` carries a `[Synthetic Profile]` prefix on
 * rows seeded for the RAG corpus. `useProgramsData` already drops the records
 * whose NAME starts with that marker (the narrative-corpus row, which is not a
 * program at all), but five real programs on the test org carry the marker only
 * in their description, so the card rendered the label as if it were the first
 * five words of the program summary.
 *
 * The marker is a provenance tag, not content, so it is removed wherever it
 * appears rather than only at the front. Everything else about the description
 * is left exactly as written.
 */
const INTERNAL_MARKERS = /\[\s*synthetic\s+profile\s*\]/gi;

export function sanitizeProgramDescription(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(INTERNAL_MARKERS, ' ').replace(/\s+/g, ' ').trim();
}
