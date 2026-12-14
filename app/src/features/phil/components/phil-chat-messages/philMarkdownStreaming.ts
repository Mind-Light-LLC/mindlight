import { FENCE_RE, isTableLine } from './philMarkdownBlocks';

/**
 * The part of a still-streaming answer that is safe to draw.
 *
 * Text arrives a few characters at a time, so the tail of the stream is almost
 * always a half-written block: `**Urban Can`, a table with its header but no
 * separator row yet, a code fence with no closing fence. Drawn as-is, the reader
 * sees raw asterisks and pipes flash and then snap into formatting. This returns
 * the text up to the last point where every block is whole, plus the unfinished
 * last line with any dangling inline marker trimmed off.
 *
 * Held back:
 * - an unclosed code fence, from the fence line on;
 * - a trailing table (the run of `|` lines at the end), because a table is
 *   only a table once its rows stop arriving;
 * - in the last line, an odd `**`, `__`, `~~` or backtick from that marker on,
 *   and a `[` whose link has not reached its closing `)`.
 *
 * When the stream ends the finalized row renders the full text through
 * `renderText`, so nothing held here is lost.
 */
export function stableStreamingPrefix(text: string): string {
  const lines = text.split('\n');

  let openFence = -1;
  let fenceMarker = '';
  lines.forEach((line, index) => {
    const fence = FENCE_RE.exec(line);
    if (openFence === -1 && fence) {
      openFence = index;
      fenceMarker = fence[1];
    } else if (openFence !== -1 && line.trim().startsWith(fenceMarker)) {
      openFence = -1;
    }
  });
  let kept = openFence === -1 ? lines : lines.slice(0, openFence);

  let tableStart = kept.length;
  while (tableStart > 0 && isTableLine(kept[tableStart - 1])) tableStart -= 1;
  kept = kept.slice(0, tableStart);
  // Trim the last line that has text: once a held-back table is cut, the line
  // left last is often the blank one before it.
  while (kept.length > 0 && kept[kept.length - 1].trim() === '') kept = kept.slice(0, -1);

  if (kept.length === 0) return '';
  const last = trimDanglingInline(kept[kept.length - 1]);
  return [...kept.slice(0, -1), last].join('\n').replace(/\s+$/, '');
}

const countOf = (line: string, marker: string): number => line.split(marker).length - 1;

function trimDanglingInline(line: string): string {
  let out = line;
  if (countOf(out, '`') % 2 === 1) out = out.slice(0, out.lastIndexOf('`'));
  for (const marker of ['**', '__', '~~']) {
    if (countOf(out, marker) % 2 === 1) out = out.slice(0, out.lastIndexOf(marker));
  }
  // `[label` / `[label]` / `[label](half` are links in progress; `[note] more`
  // and a finished `[label](href)` are not.
  const open = out.lastIndexOf('[');
  if (open !== -1) {
    const rest = out.slice(open);
    if (!rest.includes(']') || rest.endsWith(']') || /\]\([^)]*$/.test(rest)) {
      out = out.slice(0, open);
    }
  }
  return out;
}
