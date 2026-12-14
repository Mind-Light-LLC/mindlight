/**
 * What counts as "already text", in one place.
 *
 * This predicate used to live in `phil-knowledge-indexer/sources.workspaceFiles.ts`
 * as the sole gate on whether a file's contents could be folded into Phil's
 * corpus. The `file-ingest` function now needs the same answer to pick its
 * cheapest extraction tier, and two copies of a mime allow-list drift the moment
 * one of them learns about a new type. It lives here so there is exactly one
 * definition; the indexer re-exports it so its existing tests and callers are
 * unaffected.
 *
 * Deliberately narrow: these are types readable as UTF-8 with no parser at all.
 * A .docx is text to a human and a ZIP to a decoder, so it does NOT belong here.
 *
 * No `any`. Strict Deno. Pure.
 */

/** MIME types readable as UTF-8 text directly, with no parsing step. */
export function isTextExtractable(mimeType: string): boolean {
  const m = mimeType.trim().toLowerCase();
  if (!m) return false;
  if (
    m === 'application/json' ||
    m === 'application/csv' ||
    m === 'application/xml' ||
    m === 'application/x-ndjson'
  ) {
    return true;
  }
  // text/plain, text/markdown, text/csv, text/html, ...
  return m.startsWith('text/');
}
