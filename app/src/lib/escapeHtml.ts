/**
 * Escape a value for safe interpolation into an HTML string.
 *
 * Use this for any user-, org-, or AI-derived plain-text value that is
 * concatenated into raw HTML (e.g. printed/downloaded receipt or grant
 * documents written via `document.write` / Blob). Escapes the five HTML
 * metacharacters; `&` must be replaced first so already-escaped entities
 * are not double-encoded incorrectly.
 *
 * Not for use on trusted static markup, and not a substitute for a full
 * sanitizer when the input is intentionally HTML.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
