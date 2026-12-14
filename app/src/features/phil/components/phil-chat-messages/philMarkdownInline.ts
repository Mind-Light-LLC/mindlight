/**
 * Inline half of Phil's markdown parser: one line of model text -> a typed tree.
 *
 * The tree is plain data, never HTML; `philMarkdownRender` turns it into React
 * elements, so every model character reaches the page as a text node.
 *
 * Emphasis follows the CommonMark flanking idea, simplified: an opening `*` or
 * `_` must be followed by a non-space and a closing one preceded by a non-space,
 * and `_` never opens or closes inside a word. So "2 * 3 * 4" stays arithmetic
 * and `snake_case_name` stays a name, both of which the old `\*(.*?)\*` turned
 * into italics.
 */

export type PhilInline =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; children: PhilInline[] }
  | { kind: 'em'; children: PhilInline[] }
  | { kind: 'del'; children: PhilInline[] }
  | { kind: 'code'; text: string }
  | { kind: 'link'; href: string; children: PhilInline[] }
  | { kind: 'break' };

const ESCAPABLE = new Set('\\`*_{}[]()#+-.!|~>'.split(''));
const AUTOLINK_RE = /^https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/;

const isSpace = (ch: string | undefined): boolean => ch === undefined || /\s/.test(ch);
const isWordChar = (ch: string | undefined): boolean =>
  ch !== undefined && /[\p{L}\p{N}]/u.test(ch);

/** Index of the closing delimiter for an emphasis run opened before `from`, or -1. */
function findClose(src: string, delim: string, from: number): number {
  let i = from;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '`') {
      const end = src.indexOf('`', i + 1);
      if (end === -1) return -1;
      i = end + 1;
      continue;
    }
    if (src.startsWith(delim, i) && i > from && !isSpace(src[i - 1])) {
      // A single `*` must not close on half of a `**` run ("*a **b** c*").
      if (delim.length === 1 && src[i + 1] === delim) {
        i += 2;
        continue;
      }
      const intraword = delim[0] === '_' && isWordChar(src[i + delim.length]);
      if (!intraword) return i;
    }
    i += 1;
  }
  return -1;
}

/** `[label](href)` starting at `start`, or null when it is not a whole link. */
function readLink(src: string, start: number): { label: string; href: string; end: number } | null {
  let depth = 0;
  let i = start;
  for (; i < src.length; i += 1) {
    if (src[i] === '\\') {
      i += 1;
      continue;
    }
    if (src[i] === '[') depth += 1;
    if (src[i] === ']') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  if (i >= src.length || src[i + 1] !== '(') return null;
  const close = src.indexOf(')', i + 2);
  if (close === -1) return null;
  const href = src.slice(i + 2, close).trim();
  if (!href || /\s/.test(href)) return null;
  return { label: src.slice(start + 1, i), href, end: close + 1 };
}

/** Emphasis-like run (`**`, `__`, `*`, `_`, `~~`) opening at `i`, or null. */
function readEmphasis(src: string, i: number): { node: PhilInline; end: number } | null {
  const ch = src[i];
  const double = src[i + 1] === ch;
  if (ch === '~') {
    if (!double || isSpace(src[i + 2])) return null;
    const end = findClose(src, '~~', i + 2);
    return end === -1
      ? null
      : { node: { kind: 'del', children: parseInline(src.slice(i + 2, end)) }, end: end + 2 };
  }
  if (ch !== '*' && ch !== '_') return null;
  if (ch === '_' && isWordChar(src[i - 1])) return null;
  const width = double ? 2 : 1;
  if (isSpace(src[i + width])) return null;
  const end = findClose(src, ch.repeat(width), i + width);
  if (end === -1) return null;
  const children = parseInline(src.slice(i + width, end));
  return { node: { kind: double ? 'strong' : 'em', children }, end: end + width };
}

/** Parse one paragraph's (or cell's) inline content. Soft newlines become breaks. */
export function parseInline(src: string): PhilInline[] {
  const out: PhilInline[] = [];
  let buf = '';
  const flush = () => {
    if (buf) out.push({ kind: 'text', text: buf });
    buf = '';
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    const next = src[i + 1];

    if (ch === '\\' && next !== undefined && ESCAPABLE.has(next)) {
      buf += next;
      i += 2;
      continue;
    }
    if (ch === '\n') {
      flush();
      out.push({ kind: 'break' });
      i += 1;
      continue;
    }
    if (ch === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        out.push({ kind: 'code', text: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (ch === '[') {
      const link = readLink(src, i);
      if (link) {
        flush();
        out.push({ kind: 'link', href: link.href, children: parseInline(link.label) });
        i = link.end;
        continue;
      }
    }
    if ((ch === 'h' || ch === 'H') && !isWordChar(src[i - 1])) {
      const auto = AUTOLINK_RE.exec(src.slice(i));
      if (auto) {
        flush();
        out.push({ kind: 'link', href: auto[0], children: [{ kind: 'text', text: auto[0] }] });
        i += auto[0].length;
        continue;
      }
    }
    const emphasis = readEmphasis(src, i);
    if (emphasis) {
      flush();
      out.push(emphasis.node);
      i = emphasis.end;
      continue;
    }
    buf += ch;
    i += 1;
  }
  flush();
  return out;
}
