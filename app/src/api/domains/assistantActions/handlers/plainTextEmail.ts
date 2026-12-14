/**
 * Plain-text-to-email helpers shared by the comms handlers (stewardship,
 * mailers). A staged note is plain text; the raw `send-email` path takes HTML,
 * so the text is escaped and paragraphized here, once, the same way for every
 * governed send.
 */

/** Basic shape check; real deliverability is the mail provider's job. */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Escape a plain-text note so it is safe to embed as email HTML. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Convert plain text to simple, escaped paragraph HTML: blank lines separate
 * paragraphs, single newlines become <br>.
 */
export function bodyToHtml(body: string): string {
  return body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}
