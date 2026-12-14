/**
 * Assist answer -> typed block list (Edge / Deno runtime). Pure: NO I/O, NO
 * provider, NO DB, NO `any`.
 *
 * Assist previously returned its whole grounded answer as ONE `prose` block, so a
 * pipe table the model wrote arrived as raw markdown inside that blob and rendered
 * through the prose sanitizer instead of the real `table` block component. The
 * typed-block vocabulary (`metric` / `table` / `callout` / `card`) already exists
 * on both runtimes; the catch-all skill just had no way to reach it.
 *
 * This module is the reach. It scans the VERIFIED answer text (post cite-or-strip,
 * so nothing here can reintroduce an unsupported claim) and splits it into an
 * ordered block list:
 *
 *   - a GFM pipe table (header row + `|---|` delimiter + body rows) -> `table`
 *   - a blockquote, optionally tagged `> [!warning]` / `[!tip]` / `[!info]`   -> `callout`
 *   - a bolded bare quantity the answer OPENS with, plus its lead sentence    -> `metric`
 *   - a run of 3+ bullets that are uniformly `**lead** <sep> fields`          -> `table`
 *   - everything else, accumulated and flushed in order                       -> `prose`
 *
 * The last two are SHAPE promotions rather than lexical ones and live in
 * `assistBlockShape.io.ts`; read the narrowness rules there before loosening either.
 *
 * The concatenation of the emitted prose is the original text minus the segments
 * promoted to their own kind, so the answer's WORDS are never rewritten, only
 * regrouped. A text with no structure yields exactly one prose block, byte-identical
 * to the previous behaviour.
 *
 * Citations ride on the LAST emitted block, which is where the single provenance row
 * sat when the answer was one block. Per-segment attribution needs evidence the
 * verifier does not currently carry, so it is deliberately not guessed here.
 */

import type { PhilV3Citation } from '../citation.ts';
import type {
  PhilV3Block,
  PhilV3BlockAccent,
  PhilV3CalloutBlock,
  PhilV3ProseBlock,
  PhilV3RecordConsulted,
  PhilV3TableBlock,
} from '../envelope.ts';
import { readHeadlineMetric, readRecordList } from './assistBlockShape.io.ts';

/** Deterministic tie-break order when multiple pillars have equal evidence counts. */
const ACCENT_PRIORITY: readonly PhilV3BlockAccent[] = [
  'financials',
  'grants',
  'donors',
  'programs',
] as const;

/** Map a tool or aggregate read name to its pillar accent, or undefined when non-pillar. */
export function accentFromToolName(toolName: string): PhilV3BlockAccent | undefined {
  const name = toolName.trim().toLowerCase();
  if (name.length === 0) return undefined;
  if (/(?:fund|financ|transaction|budget|invoice|payroll|burn|expense|cost_snapshot)/.test(name)) {
    return 'financials';
  }
  if (/(?:grant|application|opportunit|obligation|foundation)/.test(name)) {
    return 'grants';
  }
  if (/(?:donor|gift|donation|giving|campaign)/.test(name)) {
    return 'donors';
  }
  if (/(?:program|outcome|event|volunteer|coordination)/.test(name)) {
    return 'programs';
  }
  return undefined;
}

/** Map a single citation to its pillar accent, or undefined when non-pillar. */
function accentFromCitation(citation: PhilV3Citation): PhilV3BlockAccent | undefined {
  switch (citation.kind) {
    case 'financial':
    case 'transaction':
    case 'fund':
    case 'budget':
      return 'financials';
    case 'donation':
    case 'campaign':
      return 'donors';
    case 'grant':
    case 'grant_application':
    case 'grant_allocation':
    case 'opportunity':
    case 'foundation':
    case 'past_answer':
      return 'grants';
    case 'program':
    case 'outcome':
    case 'event':
      return 'programs';
    case 'aggregate':
      return accentFromToolName(citation.read);
    default:
      return undefined;
  }
}

function pickWinningAccent(
  counts: Readonly<Record<PhilV3BlockAccent, number>>,
): PhilV3BlockAccent | undefined {
  let best: PhilV3BlockAccent | undefined;
  let bestCount = 0;
  for (const accent of ACCENT_PRIORITY) {
    const count = counts[accent];
    if (count > bestCount) {
      best = accent;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Derive a deterministic pillar accent for structured `metric` / `table` blocks
 * from the turn's surviving citations, falling back to `recordsConsulted` when
 * citations carry no pillar signal. Returns undefined when no pillar matches.
 */
export function inferBlockAccent(
  citations: readonly PhilV3Citation[] = [],
  recordsConsulted?: readonly PhilV3RecordConsulted[] | null,
): PhilV3BlockAccent | undefined {
  const citationCounts: Record<PhilV3BlockAccent, number> = {
    financials: 0,
    donors: 0,
    grants: 0,
    programs: 0,
  };
  for (const citation of citations) {
    const accent = accentFromCitation(citation);
    if (accent) citationCounts[accent] += 1;
  }
  const fromCitations = pickWinningAccent(citationCounts);
  if (fromCitations) return fromCitations;

  if (!recordsConsulted || recordsConsulted.length === 0) return undefined;
  const positiveCounts: Record<PhilV3BlockAccent, number> = {
    financials: 0,
    donors: 0,
    grants: 0,
    programs: 0,
  };
  const zeroCounts: Record<PhilV3BlockAccent, number> = {
    financials: 0,
    donors: 0,
    grants: 0,
    programs: 0,
  };
  for (const entry of recordsConsulted) {
    const accent = accentFromToolName(entry.tool);
    if (!accent) continue;
    if (entry.records > 0) positiveCounts[accent] += 1 + Math.min(entry.records, 3);
    else zeroCounts[accent] += 1;
  }
  return pickWinningAccent(positiveCounts) ?? pickWinningAccent(zeroCounts);
}

/** Callout tones the envelope allows, and the `[!tag]` spellings that map to them. */
const CALLOUT_TAGS: ReadonlyArray<readonly [string, PhilV3CalloutBlock['tone']]> = [
  ['warning', 'warning'],
  ['caution', 'warning'],
  ['tip', 'tip'],
  ['note', 'info'],
  ['info', 'info'],
];

/** A `|---|`, `|:--|`, `| --- | :-: |` style GFM delimiter row. */
function isTableDelimiter(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  return splitRow(trimmed).every((cell) => /^:?-{1,}:?$/.test(cell.trim()));
}

/** A candidate table row: contains a pipe and is not a bullet or heading. */
function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  if (trimmed.startsWith('#') || trimmed.startsWith('>')) return false;
  return true;
}

/** Split a pipe row into cells, dropping the empty edges from leading/trailing pipes. */
function splitRow(line: string): string[] {
  let body = line.trim();
  if (body.startsWith('|')) body = body.slice(1);
  if (body.endsWith('|')) body = body.slice(0, -1);
  return body.split('|').map((cell) => cell.trim());
}

function proseBlock(markdown: string): PhilV3ProseBlock {
  return { kind: 'prose', markdown };
}

const TOTALS_HEADING_RE =
  /^(?:#{1,3}\s+|\*\*)?(?:totals?|subtotals?|summary(?:\s+totals?)?)(?:\*\*)?:?\s*$/i;
const TOTALS_BULLET_RE =
  /^[-*+]\s+.*\b(?:total|subtotal|combined|unrestricted|restricted|net\s+assets?|cash\s+on\s+hand)\b.*(?:\$|usd\b|\d)/i;

/**
 * True when a post-table prose chunk is purely a redundant Totals / Summary
 * bullet recap restating figures already broken down in the preceding table.
 */
export function isPostTableTotalsRecap(markdown: string): boolean {
  const nonEmpty = markdown
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (nonEmpty.length === 0) return false;
  const start = TOTALS_HEADING_RE.test(nonEmpty[0]) ? 1 : 0;
  const bullets = nonEmpty.slice(start);
  if (bullets.length < 1 || bullets.length > 5) return false;
  return bullets.every((line) => TOTALS_BULLET_RE.test(line));
}

/**
 * Strip a trailing redundant Totals bullet recap when a GFM pipe table already
 * precedes it, keeping `message.text` aligned with `blocksFromAnswer`.
 */
export function stripPostTableTotalsMarkdown(markdown: string): string {
  const lines = markdown.split('\n');
  let lastTableEnd = -1;
  let idx = 0;
  while (idx < lines.length) {
    const tbl = readTable(lines, idx);
    if (tbl) {
      lastTableEnd = tbl.next;
      idx = tbl.next;
      continue;
    }
    idx += 1;
  }
  if (lastTableEnd < 0 || lastTableEnd >= lines.length) return markdown;
  const tail = lines.slice(lastTableEnd).join('\n').trim();
  if (!isPostTableTotalsRecap(tail)) return markdown;
  return lines.slice(0, lastTableEnd).join('\n').trimEnd();
}

/**
 * Read a GFM table starting at `start`. Returns the block and the index AFTER the
 * table, or null when the lines do not form one (the caller then treats them as prose).
 */
function readTable(
  lines: readonly string[],
  start: number,
): { block: PhilV3TableBlock; next: number } | null {
  if (start + 1 >= lines.length) return null;
  if (!isTableRow(lines[start]) || !isTableDelimiter(lines[start + 1])) return null;

  const columns = splitRow(lines[start]);
  if (columns.length < 2) return null;

  const rows: string[][] = [];
  let i = start + 2;
  for (; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim().length === 0 || !isTableRow(line)) break;
    rows.push(splitRow(line));
  }
  // A header with no body is not a table worth promoting; leave it as prose.
  if (rows.length === 0) return null;

  return { block: { kind: 'table', columns, rows }, next: i };
}

/**
 * Read a blockquote run starting at `start` into a callout. A leading `[!tag]`
 * selects the tone and is consumed; an untagged quote is `info`.
 */
function readCallout(
  lines: readonly string[],
  start: number,
): { block: PhilV3CalloutBlock; next: number } | null {
  if (!lines[start].trim().startsWith('>')) return null;

  const body: string[] = [];
  let i = start;
  for (; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed.startsWith('>')) break;
    body.push(trimmed.replace(/^>\s?/, ''));
  }

  let tone: PhilV3CalloutBlock['tone'] = 'info';
  let title: string | undefined;
  const first = body[0] ?? '';
  const tagged = first.match(/^\[!([a-zA-Z]+)\]\s*(.*)$/);
  if (tagged) {
    const found = CALLOUT_TAGS.find(([tag]) => tag === tagged[1].toLowerCase());
    if (found) tone = found[1];
    const rest = tagged[2].trim();
    if (rest.length > 0) title = rest;
    body.shift();
  }

  const text = body.join('\n').trim();
  if (text.length === 0 && !title) return null;

  const block: PhilV3CalloutBlock = { kind: 'callout', tone, body: text };
  if (title) block.title = title;
  return { block, next: i };
}

/**
 * Split a verified assist answer into an ordered typed-block list.
 *
 * Never returns an empty list for non-empty text: with no structure to promote the
 * result is a single prose block carrying the whole answer, which is what assist
 * returned before this module existed.
 */
export function blocksFromAnswer(
  markdown: string,
  citations: readonly PhilV3Citation[] = [],
  recordsConsulted?: readonly PhilV3RecordConsulted[] | null,
): PhilV3Block[] {
  const text = typeof markdown === 'string' ? markdown : '';
  if (text.trim().length === 0) return [];

  const accent = inferBlockAccent(citations, recordsConsulted);
  const blocks: PhilV3Block[] = [];
  let pending: string[] = [];

  // A headline metric can only sit at the FRONT of the answer, and it consumes part
  // of a line rather than whole lines, so it is resolved before the line walk. The
  // tail of its lead sentence comes back in `rest` and flows on as ordinary prose.
  let lines = text.split('\n');
  const headline = readHeadlineMetric(lines);
  if (headline) {
    blocks.push(accent ? { ...headline.block, accent } : headline.block);
    lines = headline.rest;
  }

  const flushProse = () => {
    const joined = pending.join('\n').trim();
    pending = [];
    if (joined.length === 0) return;
    if (blocks[blocks.length - 1]?.kind === 'table' && isPostTableTotalsRecap(joined)) return;
    blocks.push(proseBlock(joined));
  };

  let i = 0;
  while (i < lines.length) {
    const table = readTable(lines, i);
    if (table) {
      flushProse();
      blocks.push(accent ? { ...table.block, accent } : table.block);
      i = table.next;
      continue;
    }

    const callout = readCallout(lines, i);
    if (callout) {
      flushProse();
      blocks.push(callout.block);
      i = callout.next;
      continue;
    }

    // Last, because it is the only promotion inferred from shape rather than read
    // off unambiguous syntax: everything markdown spells out gets first refusal.
    const records = readRecordList(lines, i);
    if (records) {
      flushProse();
      blocks.push(accent ? { ...records.block, accent } : records.block);
      i = records.next;
      continue;
    }

    pending.push(lines[i]);
    i += 1;
  }
  flushProse();

  if (blocks.length === 0) return [];

  // Provenance sits once, under the last block, exactly where the single-block
  // answer put it. Attributing citations per segment would be a guess.
  if (citations.length > 0) {
    const last = blocks[blocks.length - 1];
    blocks[blocks.length - 1] = { ...last, citations: [...citations] } as PhilV3Block;
  }
  return blocks;
}
