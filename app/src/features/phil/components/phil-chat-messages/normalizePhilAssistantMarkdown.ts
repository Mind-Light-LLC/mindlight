import { FENCE_RE, isTableLine } from './philMarkdownBlocks';

/**
 * Models often emit markdown headers and list markers inline after a sentence
 * ("...world. ## Section - item"), headers wrapped in bullets ("- ## Section"),
 * or hashes with no space ("##Section"). The parser only recognizes canonical
 * line-start patterns, so normalize before rendering.
 *
 * Table rows and fenced code are left byte for byte: the "--" cleanup used to
 * turn a cell holding "--" (a common "none") into ", ", and the inline-header
 * split could break a code sample apart. Horizontal rules are no longer deleted
 * here; the parser drops a standalone rule and never sees one inside a table.
 */
function normalizeProse(text: string): string {
  return (
    text
      // Clean any stray ASCII double-hyphen a model emitted as an em-dash stand-in
      // (belt-and-suspenders for already-persisted rows; the edge normalizer is primary).
      .replace(/([.!?])\s*--(?=\s|$)/g, '$1')
      .replace(/\s+--\s+/g, ', ')
      .replace(/[ \t]*--[ \t]*$/gm, '')
      // A header wrapped in a list marker ("- ## Title") is a header, not a bullet.
      .replace(/(^|\n)[ \t]*[-*][ \t]+(#{1,6})[ \t]*/g, '$1$2 ')
      // "##Title" (no space) is a header; single "#" is left alone so a #hashtag
      // in prose never gets promoted.
      .replace(/(^|\n)(#{2,6})(?=[^#\s])/g, '$1$2 ')
      .replace(/([.!?])[ \t]+(#{1,6}\s)/g, '$1\n\n$2')
      .replace(/([^\n])[ \t]+(#{2,6}\s)/g, '$1\n\n$2')
      .replace(/(#{1,6}[^\n]+?)[ \t]+-[ \t]+/g, '$1\n\n- ')
      .replace(/([.:!?])[ \t]+-[ \t]+/g, '$1\n\n- ')
      .replace(/([.:!?])[ \t]+\*[ \t]+/g, '$1\n\n* ')
  );
}

export function normalizePhilAssistantMarkdown(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let prose: string[] = [];
  let fence = '';
  const flushProse = () => {
    if (prose.length) out.push(normalizeProse(prose.join('\n')));
    prose = [];
  };
  for (const line of lines) {
    const opener = FENCE_RE.exec(line);
    if (fence) {
      out.push(line);
      if (line.trim().startsWith(fence)) fence = '';
    } else if (opener) {
      flushProse();
      fence = opener[1];
      out.push(line);
    } else if (isTableLine(line)) {
      flushProse();
      out.push(line);
    } else {
      prose.push(line);
    }
  }
  flushProse();
  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
