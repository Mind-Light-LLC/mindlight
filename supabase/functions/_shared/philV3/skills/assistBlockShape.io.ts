/**
 * Shape promoters for the assist block producer (Edge / Deno). Pure: NO I/O, NO
 * provider, NO DB, NO `any`.
 *
 * `assistBlocks.io.ts` promotes the two structures markdown spells out
 * unambiguously: a GFM pipe table and a blockquote. Both are LEXICAL, so they fire
 * only when the model wrote that exact syntax. Two answers a reader actually gets
 * slipped through:
 *
 *   1. a single-number answer. `PhilMetricBlock` exists in the envelope and the
 *      client renders it, but the producer had no metric path at all, so the figure
 *      the question asked for arrived buried in a sentence.
 *   2. a list of 3+ records of one kind that the model wrote as bullets instead of
 *      the pipe table the system prompt asks for. Nothing recovered the shape, so
 *      three records reached the reader as one prose blob.
 *
 * Both promoters here are deliberately NARROW. A false positive (ordinary prose
 * mangled into a bogus table, or a number lifted out of a sentence that was never a
 * headline) is a visible product failure; a miss just leaves the previous
 * behaviour. So each one demands a signal the model only emits on purpose, and
 * bails to prose on the first inconsistency:
 *
 *   - metric  : the answer must OPEN with a bolded run that is a bare quantity and
 *               nothing else, followed by a lead sentence short enough to be a
 *               label. A number inside a sentence stays prose. A bolded number that
 *               is not the first thing in the answer stays prose.
 *   - records : a WHOLE contiguous run of 3+ top-level bullets, every one of them
 *               opening with a bolded lead-in AND continuing with the same explicit
 *               field separator. One item out of step and the whole run stays prose,
 *               so a list of bolded instructions ("**Connect Stripe** so gift
 *               totals flow in") is never mistaken for a record table.
 *
 * Neither promoter rewrites words. Exactly as with the pipe table (`|`) and the
 * blockquote (`>`), the only characters dropped are the MARKUP that carried the
 * shape: the `**` around a lead-in, the bullet marker, the separator between a
 * record's fields, and the terminator of the sentence that became a metric label.
 */

import type { PhilV3MetricBlock, PhilV3TableBlock } from '../envelope.ts';

/** A run of bullets shorter than this is a pair of asides, not a record set. */
const MIN_RECORD_ITEMS = 3;

/**
 * Bounds on a metric label, so a whole paragraph can never become one. The upper
 * bound mirrors `BLOCK_CAPS.metricLabelMax` in `blocks.io.ts`: past it the bounding
 * pass would truncate mid-word, which is worse than leaving the answer as prose.
 */
const METRIC_LABEL_MIN = 3;
const METRIC_LABEL_MAX = 120;

/**
 * A bare quantity and nothing else: optional ISO currency code or currency sign,
 * digits (grouped or not), optional decimals, optional percent / scale suffix.
 * Deliberately refuses a trailing unit WORD, because "128 participants remaining"
 * reads as a phrase and a phrase is prose.
 */
const BARE_QUANTITY =
  /^(?:(?:USD|CAD|EUR|GBP)\s+|[$€£¥]\s?)?-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*(?:%|percent|[kKMB])?$/;

/** A bolded run that opens a line, with whatever follows it. */
const LEADING_BOLD = /^\*\*([^*]+)\*\*(.*)$/;

/**
 * Headline metric opener: either a bolded quantity at the very start of the
 * answer, or a narrow conversational lead-in ("You have", "Your workspace has",
 * "There are", "There is") immediately followed by a bolded quantity.
 */
const HEADLINE_METRIC_OPEN =
  /^(?:(?:You have|Your workspace has|There (?:are|is))\s+)?\*\*([^*]+)\*\*(.*)$/;

/** A top-level (unindented) bullet item and its body. */
const TOP_LEVEL_BULLET = /^([-*+])\s+(\S.*)$/;

/**
 * The separator that turns "a bolded phrase then more words" into "a record with
 * fields". An explicit delimiter is the whole signal: without one the item is a
 * sentence with an emphasized opening, which is ordinary prose.
 */
const RECORD_SEPARATOR = /^\s*([-–—:|,·])\s+(\S.*)$/;

/** First sentence terminator that is actually followed by a break (or the end). */
const SENTENCE_END = /[.!?](?:\s|$)/;

/** Columns the model never wrote. Inventing header words would be rewriting. */
const HEADERLESS_COLUMNS: readonly string[] = ['', ''];

interface RecordItem {
  /** The bolded lead-in, markup removed. */
  lead: string;
  /** The separator character that followed it, compared across the run. */
  separator: string;
  /** Everything after the separator. */
  rest: string;
}

/** Parse one line as a parallel record row, or null when it is not one. */
function parseRecordItem(line: string): { marker: string; item: RecordItem } | null {
  // A leading space means a nested or continued item; a record run is flat.
  if (/^\s/.test(line)) return null;

  const bullet = line.match(TOP_LEVEL_BULLET);
  if (!bullet) return null;

  const bold = bullet[2].match(LEADING_BOLD);
  if (!bold) return null;

  const lead = bold[1].trim();
  if (lead.length === 0) return null;

  const separated = bold[2].match(RECORD_SEPARATOR);
  if (!separated) return null;

  const rest = separated[2].trim();
  if (rest.length === 0) return null;

  return { marker: bullet[1], item: { lead, separator: separated[1], rest } };
}

/** True when the line opens a top-level bullet item of any shape. */
function isTopLevelBullet(line: string): boolean {
  return !/^\s/.test(line) && TOP_LEVEL_BULLET.test(line);
}

/**
 * Read a run of bulleted records starting at `start` into a table, or null when the
 * lines are not one (the caller then treats them as prose).
 *
 * The run is taken WHOLE first, then required to be uniform. Promoting only the
 * parallel prefix of a mixed list would split one visual list into a table plus an
 * orphan bullet, so a single non-conforming item disqualifies the entire run.
 */
export function readRecordList(
  lines: readonly string[],
  start: number,
): { block: PhilV3TableBlock; next: number } | null {
  let end = start;
  while (end < lines.length && isTopLevelBullet(lines[end])) end += 1;
  if (end - start < MIN_RECORD_ITEMS) return null;

  const items: RecordItem[] = [];
  let marker: string | null = null;
  let separator: string | null = null;

  for (let i = start; i < end; i += 1) {
    const parsed = parseRecordItem(lines[i]);
    if (!parsed) return null;
    if (marker === null) marker = parsed.marker;
    else if (parsed.marker !== marker) return null;
    if (separator === null) separator = parsed.item.separator;
    else if (parsed.item.separator !== separator) return null;
    items.push(parsed.item);
  }

  return {
    block: {
      kind: 'table',
      columns: [...HEADERLESS_COLUMNS],
      rows: items.map((item) => [item.lead, item.rest]),
    },
    next: end,
  };
}

/** Split the words after the value into a label plus whatever sentence follows. */
function splitLeadSentence(tail: string): { label: string; remainder: string } | null {
  const body = tail.trim();
  if (body.length === 0) return null;

  const boundary = body.search(SENTENCE_END);
  const label = (boundary === -1 ? body : body.slice(0, boundary)).trim();
  const remainder = boundary === -1 ? '' : body.slice(boundary + 1).trim();

  if (label.length < METRIC_LABEL_MIN || label.length > METRIC_LABEL_MAX) return null;
  return { label, remainder };
}

/**
 * Read a HEADLINE metric off the front of an answer: a bolded bare quantity that is
 * the very first thing the answer says, followed by the phrase that names it.
 *
 * Returns the block plus the remaining lines (the tail of the lead sentence, if
 * any, restored as the new first line) so the caller keeps every word. Returns null
 * for anything else, including a bolded number that appears later in the answer:
 * "the model led with the number" is the signal, and only the front of the answer
 * carries it.
 */
export function readHeadlineMetric(
  lines: readonly string[],
): { block: PhilV3MetricBlock; rest: string[] } | null {
  let index = 0;
  while (index < lines.length && lines[index].trim().length === 0) index += 1;
  if (index >= lines.length) return null;

  const bold = lines[index].trim().match(HEADLINE_METRIC_OPEN);
  if (!bold) return null;

  const value = bold[1].trim();
  if (!BARE_QUANTITY.test(value)) return null;

  const split = splitLeadSentence(bold[2]);
  if (!split) return null;

  const rest = lines.slice(index + 1);
  if (split.remainder.length > 0) rest.unshift(split.remainder);
  return { block: { kind: 'metric', label: split.label, value }, rest };
}
