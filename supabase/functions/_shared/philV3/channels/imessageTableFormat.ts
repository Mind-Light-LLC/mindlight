/**
 * Pure Markdown pipe-table flattener for Apple iMessage projections (Edge / Deno runtime).
 *
 * Converts raw `| Col | Col |` and `|---|---|` pipe tables into mobile-clean
 * single-line `- ` bullets so raw table syntax never leaks onto an iPhone screen.
 * Pure: zero I/O, zero `any`, zero em dashes.
 */

const PIPE_TABLE_SEP_LINE_RE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?\s*$/;
const AMBIGUOUS_SHORT_CELL_RE = /^(?:yes|no|true|false|n\/a|none|-|\d+)$/i;

function splitPipeRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

/**
 * Flatten Markdown pipe tables into mobile-clean single-line `- ` bullets so raw
 * `| Col | Col |` and `|---|---|` syntax never leaks onto an iPhone screen.
 */
export function flattenMarkdownTablesForImessage(text: string): string {
  const lines = text.split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const next = i + 1 < lines.length ? lines[i + 1] : '';
    if (line.includes('|') && PIPE_TABLE_SEP_LINE_RE.test(next)) {
      const headers = splitPipeRow(line);
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim().length > 0) {
        if (!PIPE_TABLE_SEP_LINE_RE.test(lines[i])) {
          const cells = splitPipeRow(lines[i]);
          const primary = cells[0] ?? '';
          const details: string[] = [];
          for (let c = 1; c < cells.length; c += 1) {
            const val = cells[c] ?? '';
            if (!val) continue;
            const hdr = headers[c] ?? '';
            details.push(hdr && AMBIGUOUS_SHORT_CELL_RE.test(val) ? `${hdr}: ${val}` : val);
          }
          if (primary && details.length > 0) {
            out.push(`- ${primary}: ${details.join(', ')}`);
          } else if (primary) {
            out.push(`- ${primary}`);
          } else if (details.length > 0) {
            out.push(`- ${details.join(', ')}`);
          }
        }
        i += 1;
      }
      continue;
    }
    if (!PIPE_TABLE_SEP_LINE_RE.test(line)) {
      out.push(line);
    }
    i += 1;
  }
  return out.join('\n');
}
