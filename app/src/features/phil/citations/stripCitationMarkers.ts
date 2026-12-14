/**
 * Hide citation id markers from streaming assistant text.
 *
 * Phil is instructed to append a record's id marker after a factual sentence, in
 * square brackets: `[program:<id>]`, `[donation:<id>]`, `[financial:<id>]`,
 * `[event:<id>]`, `[campaign:<id>]`, `[team:<id>]`. The Edge strips them when the
 * turn FINALIZES (cite-or-strip in `agent/verifyTurn.ts`) and re-presents the
 * evidence as citation pills.
 *
 * The streaming path had no such step, so for the whole stream the reader was
 * shown raw database UUIDs mid-sentence:
 *
 *   **Urban Canopy & Forestry Initiative** [program:5de0fd37-8632-4446-ba59-e8bce4fd629d]
 *
 * The grammar is deliberately identical to the Edge's `MARKER_STRIP_RE`. It cannot
 * be imported across runtimes (that module is Deno and is not in the client
 * bundle), so it is restated here once and pinned by a test that spells out the
 * shared shape. If the marker grammar ever changes, both move together.
 */

/** Complete marker plus any whitespace in front of it. Mirrors Edge MARKER_STRIP_RE. */
const MARKER_STRIP_RE = /\s*\[[a-z]+:[^\]]+\]/gi;

/**
 * A marker the stream has only partially delivered, e.g. text ending in
 * `"... [program:5de0f"`. Anchored to the end so it only ever hides a trailing
 * fragment, never a legitimate bracket earlier in the sentence.
 */
const PARTIAL_MARKER_TAIL_RE = /\s*\[(?:[a-z]*(?::[^\]]*)?)?$/i;

/**
 * Remove citation markers from text that is still streaming.
 *
 * Strips every complete marker, then hides a trailing partial one so a
 * half-delivered marker never flashes on screen before it completes. Text with no
 * markers is returned unchanged apart from the trailing-fragment guard, so the
 * common case is untouched.
 */
export function stripCitationMarkers(text: string): string {
  if (typeof text !== 'string' || text.length === 0) return '';
  return text.replace(MARKER_STRIP_RE, '').replace(PARTIAL_MARKER_TAIL_RE, '');
}
