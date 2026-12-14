/**
 * Editable-letter model + detection (pure, no React, no I/O).
 *
 * Any recipe-skill answer (thank-you, appeal, impact story, progress report,
 * board agenda, org-built document skills) arrives as an assistant message whose
 * `content` is the full letter prose and whose `draftAction.kind === 'recipe_output'`
 * (staged by the Edge recipe skill; see `PhilRecipeTraceLine.parseRecipeTrace`).
 * This module turns such a message into a `PhilLetterModel` the "Open & edit"
 * affordance and the TipTap editor consume. It never runs for non-recipe turns.
 *
 * No `any`. No dependency on React or the component tree, so it is unit-testable
 * and cannot drift the envelope contract.
 */

/** A letter/document Phil drafted, in a shape the editor can open. */
export interface PhilLetterModel {
  /** Stable id for the row (message id, else slug). */
  id: string;
  /** The recipe slug, e.g. `thank-you-letter`. */
  slug: string;
  /** Human title, e.g. "Thank-you letter". */
  title: string;
  /** The raw letter body as delivered (markdown-ish prose). */
  bodyMarkdown: string;
  /** The body converted to safe HTML for seeding the editor. */
  bodyHtml: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Turn `thank-you-letter` into "Thank-you letter". */
export function titleFromSlug(slug: string): string {
  const words = slug.replace(/[-_]+/g, ' ').trim();
  if (words.length === 0) return 'Letter';
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Detect + build the letter model from a Phil chat message. Returns `null` for
 * anything that is not a completed recipe letter, so the caller can render it
 * unconditionally and it stays inert on every other row.
 */
export function letterModelFromMessage(msg: unknown): PhilLetterModel | null {
  const m = asRecord(msg);
  if (!m) return null;
  if (m.role !== 'assistant') return null;
  // Never offer edit while the row is still streaming.
  if (readString(m.streamingJobId).length > 0) return null;

  const body = readString(m.content);
  if (body.trim().length === 0) return null;

  const draft = asRecord(m.draftAction);
  if (!draft || draft.kind !== 'recipe_output') return null;

  const slug = readString(draft.slug).length > 0 ? readString(draft.slug) : 'letter';
  const explicitTitle = readString(draft.title).trim();
  const title = explicitTitle.length > 0 ? explicitTitle : titleFromSlug(slug);
  const id = readString(m.messageId) || readString(m.id) || slug;

  return { id, slug, title, bodyMarkdown: body, bodyHtml: letterMarkdownToHtml(body) };
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Apply the safe inline marks we support (bold only; letters rarely need more). */
function inlineMarks(escaped: string): string {
  return escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

/**
 * Minimal, SAFE markdown -> HTML for letters. Escapes first, then adds a small,
 * closed set of tags (h2/h3, ul/li, p with <br> for single newlines, bold).
 * No raw HTML from the source can survive, so seeding the editor cannot inject
 * markup. Good enough for prose letters; the editor takes over from there.
 */
export function letterMarkdownToHtml(markdown: string): string {
  const blocks = markdown.replace(/\r\n/g, '\n').split(/\n{2,}/);
  const html = blocks
    .map((block) => {
      const trimmed = block.trim();
      if (trimmed.length === 0) return '';

      const heading = trimmed.match(/^(#{1,3})\s+(.*)$/);
      if (heading) {
        const level = Math.min(3, heading[1].length) + 1; // # -> h2, so letters read as body-first
        return `<h${level}>${inlineMarks(escapeHtml(heading[2]))}</h${level}>`;
      }

      if (/^\s*[-*]\s+/.test(trimmed)) {
        const items = trimmed
          .split('\n')
          .map((line) => line.replace(/^\s*[-*]\s+/, ''))
          .filter((line) => line.trim().length > 0)
          .map((line) => `<li>${inlineMarks(escapeHtml(line))}</li>`)
          .join('');
        return `<ul>${items}</ul>`;
      }

      if (/^\s*\d+\.\s+/.test(trimmed)) {
        const items = trimmed
          .split('\n')
          .map((line) => line.replace(/^\s*\d+\.\s+/, ''))
          .filter((line) => line.trim().length > 0)
          .map((line) => `<li>${inlineMarks(escapeHtml(line))}</li>`)
          .join('');
        return `<ol>${items}</ol>`;
      }

      return `<p>${inlineMarks(escapeHtml(trimmed)).replace(/\n/g, '<br>')}</p>`;
    })
    .join('');

  return html.length > 0 ? html : '<p></p>';
}
