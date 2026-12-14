/**
 * Sentence segmentation for the cite-or-strip loops.
 *
 * The cite-or-strip passes split an answer into sentences, drop the ones that do
 * not survive verification, and reassemble what is left. The reassembly is the
 * subtle part: the answer is MARKDOWN, so the whitespace BETWEEN sentences is
 * load-bearing. A newline separates list items; a blank line separates paragraphs
 * and table rows from prose. Normalizing that whitespace to a single space (the
 * previous behavior) silently flattened every table, list, heading, code fence and
 * paragraph break Phil ever wrote, on every skill, while the envelope, the status
 * and the evidence verdict all stayed green.
 *
 * So segmentation keeps the gap. `splitSentenceSegments` returns each sentence
 * alongside the exact whitespace that followed it, and `joinSentenceSegments`
 * puts the survivors back with that whitespace intact.
 */

/** A sentence plus the verbatim whitespace that separated it from the next one. */
export interface SentenceSegment {
  /** The sentence, outer whitespace trimmed. Interior whitespace is untouched. */
  text: string;
  /** The whitespace run that followed this sentence in the source. Empty at the end. */
  gap: string;
}

/**
 * The sentence boundary: a terminator followed by whitespace (or end of text).
 *
 * The trailing whitespace is REQUIRED, so an intra-token `.` never splits. That is
 * load-bearing in a finance product: a terminator-run match breaks on EVERY period,
 * so `4.2` becomes `4.` + `2` and a runway renders as "4. 2 months". Worse, when a
 * citation marker rides the second fragment and cite-or-strip drops it, the survivor
 * is a confident uncited "runway is 4." - the anti-fabrication guard PRODUCING a
 * fabrication. Decimals, `$1.5M`, and `v1.2` stay whole.
 */
const SENTENCE_BOUNDARY = /(?<=[.!?])(\s+)/g;

/**
 * Split into sentences, preserving the whitespace between them. Concatenating
 * `text + gap` across the result reproduces the source exactly, apart from
 * whitespace at the very start and end. Pure; never throws; `[]` for blank input.
 */
export function splitSentenceSegments(source: string): SentenceSegment[] {
  const segments: SentenceSegment[] = [];
  const push = (raw: string, gap: string): void => {
    const text = raw.trim();
    if (text.length > 0) segments.push({ text, gap });
  };

  let cursor = 0;
  SENTENCE_BOUNDARY.lastIndex = 0;
  let match: RegExpExecArray | null = SENTENCE_BOUNDARY.exec(source);
  while (match !== null) {
    push(source.slice(cursor, match.index), match[1]);
    cursor = match.index + match[1].length;
    match = SENTENCE_BOUNDARY.exec(source);
  }
  push(source.slice(cursor), '');
  return segments;
}

/**
 * Reassemble surviving segments, keeping each one's gap so markdown structure
 * survives the strip. A dropped sentence takes its own gap with it, so a drop never
 * leaves a dangling separator; the tidy pass then removes trailing spaces per line
 * and caps blank runs at one, so a drop in the middle of a paragraph cannot open a
 * ragged hole. Pure; never throws.
 */
export function joinSentenceSegments(segments: SentenceSegment[]): string {
  const raw = segments.map((segment) => segment.text + segment.gap).join('');
  return raw
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Sentences as plain strings, interior whitespace normalized. The shape callers
 * want when they are measuring or matching prose rather than rebuilding it.
 * Boundaries are identical to `splitSentenceSegments` (normalizing `\s+` to a
 * single space leaves every boundary still matching `\s+`). Pure; never throws.
 */
export function splitSentences(text: string): string[] {
  return splitSentenceSegments(text)
    .map((segment) => segment.text.replace(/\s+/g, ' ').trim())
    .filter((sentence) => sentence.length > 0);
}
