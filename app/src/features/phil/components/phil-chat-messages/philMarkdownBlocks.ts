import { parseInline, type PhilInline } from './philMarkdownInline';

/**
 * Block half of Phil's markdown parser: model text -> paragraphs, headings,
 * lists, tables, quotes and code, as plain data (`philMarkdownRender` draws it).
 *
 * It covers the markdown Phil actually writes, not all of CommonMark. Raw HTML
 * is never a block kind: a `<script>` line is a paragraph whose text happens to
 * contain angle brackets, and React prints it as text.
 *
 * Horizontal rules are dropped, as before ("---" carries no meaning between two
 * paragraphs of a chat answer), but only where they stand alone on a line, so a
 * table's `| --- |` separator row is never touched.
 */

export type PhilAlign = 'left' | 'right' | 'center' | null;

/** A claim-status prefix the Edge verifier writes at the start of a sentence. */
export type PhilVerifierLabel = 'Proposal' | 'General guidance' | 'Evidence gap';

export interface PhilListItem {
  content: PhilInline[];
  children: PhilBlock[];
  label?: PhilVerifierLabel;
}

export type PhilBlock =
  | { kind: 'paragraph'; content: PhilInline[]; command?: string; label?: PhilVerifierLabel }
  | { kind: 'heading'; level: 3 | 4; content: PhilInline[] }
  | { kind: 'list'; ordered: boolean; start: number; items: PhilListItem[] }
  | { kind: 'table'; header: PhilInline[][]; align: PhilAlign[]; rows: PhilInline[][][] }
  | { kind: 'quote'; children: PhilBlock[] }
  | { kind: 'code'; lang: string; text: string };

export const FENCE_RE = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)\s*$/;
const HEADING_RE = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE_RE = /^ {0,3}(?:-{3,}|_{3,}|\*{3,})\s*$/;
const QUOTE_RE = /^ {0,3}>\s?(.*)$/;
const LIST_RE = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const COMMAND_RE = /^([\\/][a-z][a-z0-9_]*)(?=\s|$)/i;
/**
 * The Edge verifier (cite-or-strip) prefixes a sentence it could not back with
 * a record: "Evidence gap:", "Proposal:", "General guidance:". Drawn as a chip
 * rather than literal text, at the start of a paragraph or list item only.
 */
const VERIFIER_LABEL_RE = /^(Proposal|General guidance|Evidence gap):\s+/;

function splitVerifierLabel(text: string): { label?: PhilVerifierLabel; rest: string } {
  const match = VERIFIER_LABEL_RE.exec(text);
  if (!match) return { rest: text };
  return { label: match[1] as PhilVerifierLabel, rest: text.slice(match[0].length) };
}
/** A cell that reads as a number: money, counts, percents, (negatives). */
const NUMERIC_CELL_RE = /^[-+(]?[$€£]?\s?-?\d[\d,]*(?:\.\d+)?\s?(?:%|[kKmMbB])?\)?$/;

export const isTableLine = (line: string): boolean => line.trimStart().startsWith('|');

function splitRow(line: string): string[] {
  let row = line.trim();
  if (row.startsWith('|')) row = row.slice(1);
  if (row.endsWith('|') && !row.endsWith('\\|')) row = row.slice(0, -1);
  return row.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

function isSeparatorLine(line: string): boolean {
  if (!isTableLine(line)) return false;
  const cells = splitRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

/**
 * A column with no declared alignment right-aligns when every non-empty body
 * cell is a number, so a column of amounts lines up on its digits. Shared by
 * pipe tables and the structured table block, so both tables align alike.
 */
export function inferColumnAlign(values: readonly string[]): PhilAlign {
  const filled = values.map((v) => v.replace(/\*\*/g, '').trim()).filter(Boolean);
  return filled.length > 0 && filled.every((v) => NUMERIC_CELL_RE.test(v)) ? 'right' : null;
}

const alignOf = (cell: string): PhilAlign => {
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  if (left && right) return 'center';
  if (right) return 'right';
  if (left) return 'left';
  return null;
};

const startsBlock = (line: string, nextLine: string | undefined): boolean =>
  FENCE_RE.test(line) ||
  HEADING_RE.test(line) ||
  RULE_RE.test(line) ||
  QUOTE_RE.test(line) ||
  LIST_RE.test(line) ||
  (isTableLine(line) && nextLine !== undefined && isSeparatorLine(nextLine));

function parseTable(lines: string[], at: number): { block: PhilBlock; next: number } {
  const headerCells = splitRow(lines[at]);
  const width = headerCells.length;
  const declared = splitRow(lines[at + 1]).map(alignOf);
  const fit = (cells: string[]): string[] =>
    Array.from({ length: width }, (_, i) => cells[i] ?? '');
  let i = at + 2;
  const rawRows: string[][] = [];
  while (i < lines.length && isTableLine(lines[i]) && !isSeparatorLine(lines[i])) {
    rawRows.push(fit(splitRow(lines[i])));
    i += 1;
  }
  const align = Array.from(
    { length: width },
    (_, col): PhilAlign => declared[col] ?? inferColumnAlign(rawRows.map((row) => row[col])),
  );
  return {
    block: {
      kind: 'table',
      header: fit(headerCells).map(parseInline),
      align,
      rows: rawRows.map((row) => row.map(parseInline)),
    },
    next: i,
  };
}

const indentWidth = (s: string): number => s.replace(/\t/g, '    ').length;
const leadingIndent = (line: string): number => indentWidth(/^\s*/.exec(line)?.[0] ?? '');

function parseList(lines: string[], at: number): { block: PhilBlock; next: number } {
  const first = LIST_RE.exec(lines[at]);
  const baseIndent = first ? indentWidth(first[1]) : 0;
  const ordered = first ? /\d/.test(first[2]) : false;
  const start = ordered && first ? parseInt(first[2], 10) : 1;
  const items: PhilListItem[] = [];
  let i = at;
  while (i < lines.length) {
    const match = LIST_RE.exec(lines[i]);
    if (!match || indentWidth(match[1]) !== baseIndent) break;
    if (/\d/.test(match[2]) !== ordered) break;
    const text: string[] = [match[3]];
    const nested: string[] = [];
    i += 1;
    while (i < lines.length && lines[i].trim() !== '') {
      const sub = LIST_RE.exec(lines[i]);
      const indent = leadingIndent(lines[i]);
      if (sub && indent <= baseIndent) break;
      if (sub || nested.length > 0) nested.push(lines[i]);
      else if (indent > baseIndent) text.push(lines[i].trim());
      else if (startsBlock(lines[i], lines[i + 1])) break;
      else text.push(lines[i].trim());
      i += 1;
    }
    const dedent = nested.length ? Math.min(...nested.map(leadingIndent)) : 0;
    const itemText = splitVerifierLabel(text.join('\n'));
    items.push({
      ...(itemText.label ? { label: itemText.label } : {}),
      content: parseInline(itemText.rest),
      children: nested.length
        ? parseBlocks(nested.map((l) => l.replace(/\t/g, '    ').slice(dedent)).join('\n'))
        : [],
    });
    // One blank line between items keeps the list going; anything else ends it.
    if (i < lines.length - 1 && lines[i].trim() === '') {
      const resume = LIST_RE.exec(lines[i + 1]);
      if (resume && indentWidth(resume[1]) === baseIndent) i += 1;
    }
  }
  return { block: { kind: 'list', ordered, start, items }, next: i };
}

function parseFence(lines: string[], at: number, marker: string, lang: string) {
  const body: string[] = [];
  let i = at + 1;
  while (i < lines.length && !lines[i].trim().startsWith(marker)) {
    body.push(lines[i]);
    i += 1;
  }
  const block: PhilBlock = { kind: 'code', lang, text: body.join('\n') };
  return { block, next: i + 1 };
}

function parseParagraph(lines: string[], at: number, isFirst: boolean) {
  const para: string[] = [lines[at].trim()];
  let i = at + 1;
  while (i < lines.length && lines[i].trim() !== '' && !startsBlock(lines[i], lines[i + 1])) {
    para.push(lines[i].trim());
    i += 1;
  }
  const text = para.join('\n');
  // A leading slash command ("/grant_draft_builder ...") on the very first
  // paragraph renders as a chip, so the invoked skill stands out.
  const command = isFirst ? COMMAND_RE.exec(text)?.[1] : undefined;
  if (command) {
    const block: PhilBlock = {
      kind: 'paragraph',
      command,
      content: parseInline(text.slice(command.length)),
    };
    return { block, next: i };
  }
  const { label, rest } = splitVerifierLabel(text);
  const block: PhilBlock = {
    kind: 'paragraph',
    content: parseInline(rest),
    ...(label ? { label } : {}),
  };
  return { block, next: i };
}

/** Parse a whole markdown document into blocks. */
export function parseBlocks(src: string): PhilBlock[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const blocks: PhilBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '' || RULE_RE.test(line)) {
      i += 1;
      continue;
    }
    const fence = FENCE_RE.exec(line);
    const heading = HEADING_RE.exec(line);
    let step: { block: PhilBlock; next: number };
    if (fence) step = parseFence(lines, i, fence[1], fence[2] ?? '');
    else if (heading) {
      const level = heading[1].length <= 2 ? 3 : 4;
      step = { block: { kind: 'heading', level, content: parseInline(heading[2]) }, next: i + 1 };
    } else if (QUOTE_RE.test(line)) {
      const body: string[] = [];
      let j = i;
      while (j < lines.length && QUOTE_RE.test(lines[j])) {
        body.push(QUOTE_RE.exec(lines[j])?.[1] ?? '');
        j += 1;
      }
      step = { block: { kind: 'quote', children: parseBlocks(body.join('\n')) }, next: j };
    } else if (isTableLine(line) && i + 1 < lines.length && isSeparatorLine(lines[i + 1])) {
      step = parseTable(lines, i);
    } else if (LIST_RE.test(line)) step = parseList(lines, i);
    else step = parseParagraph(lines, i, blocks.length === 0);
    blocks.push(step.block);
    i = step.next;
  }
  return blocks;
}
