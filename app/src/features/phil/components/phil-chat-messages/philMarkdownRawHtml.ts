import { FENCE_RE } from './philMarkdownBlocks';

/**
 * Drop raw HTML a model typed into its markdown, keeping the words.
 *
 * Not a security boundary (the renderer never injects HTML); printing a model's
 * stray `<span onmouseover=...>span body</span>` is just wrong for the reader,
 * who should see "span body". So, outside code:
 *
 * - `<script>` and `<style>` lose their contents along with their tags;
 * - `<br>` becomes a line break;
 * - every other tag is removed and its inner text kept (what DOMPurify's
 *   KEEP_CONTENT did for the old renderer).
 *
 * Fenced code blocks and inline code spans are left alone, because a code sample
 * about HTML is exactly where angle brackets are the content. A `<` not followed
 * by a tag name ("a < b", "<3") is never touched.
 */
const SCRIPT_RE = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const BREAK_RE = /<br\s*\/?>/gi;
const TAG_RE = /<\/?[a-z][\w-]*(?:\s(?:[^<>"']|"[^"]*"|'[^']*')*)?\/?>/gi;

const cleanProse = (text: string): string =>
  text
    .split(/(`[^`\n]+`)/)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part.replace(SCRIPT_RE, '').replace(BREAK_RE, '\n').replace(TAG_RE, ''),
    )
    .join('');

export function dropRawHtml(text: string): string {
  if (!text.includes('<')) return text;
  const out: string[] = [];
  let prose: string[] = [];
  let fence = '';
  const flush = () => {
    if (prose.length) out.push(cleanProse(prose.join('\n')));
    prose = [];
  };
  for (const line of text.split('\n')) {
    const opener = FENCE_RE.exec(line);
    if (fence) {
      out.push(line);
      if (line.trim().startsWith(fence)) fence = '';
    } else if (opener) {
      flush();
      fence = opener[1];
      out.push(line);
    } else {
      prose.push(line);
    }
  }
  flush();
  return out.join('\n');
}
