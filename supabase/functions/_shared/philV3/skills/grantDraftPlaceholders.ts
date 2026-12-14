/** Placeholder hygiene and cite-or-strip answer builder for grant_draft (pure, no `any`). */
import type { PhilV3Citation } from '../citation.ts';
import type { PackEntry } from './grantDraft.types.ts';
// prettier-ignore
import { joinSentenceSegments, type SentenceSegment, splitSentenceSegments } from './sentenceSegments.io.ts';

export const SECTION_CONTENT_MAX = 4000;
export const EM_DASH = String.fromCharCode(0x2014);
export const MISSING_FACT_TAG_PREFIX = 'MISSING FACT:';

const PLACEHOLDER_GLOBAL_RE = /\[\s*MISSING FACT\s*:\s*([^\]]+?)\s*\]/gi;
const INLINE_CITE_MARKER_RE = /\s*\[[a-z_]+:[^\]]+\]/gi;
const INLINE_MARKER_RE = /\[([a-z_]+:[^\]]+)\]/gi;

/** Strip every em dash a model may emit, plus its ASCII double-hyphen stand-in. */
export function stripEmDash(text: string): string {
  let out = text.includes(EM_DASH) ? text.split(EM_DASH).join(', ').replace(/\s+,/g, ',') : text;
  if (out.includes('--')) {
    out = out
      .replace(/([.!?])\s*--(?=\s|$)/g, '$1')
      .replace(/\s+--\s+/g, ', ')
      .replace(/(?<!-)[ \t]*--[ \t]*$/gm, '')
      .replace(/\s+,/g, ',');
  }
  return out;
}

/** Count words in an answer (whitespace-delimited). */
export function countWords(text: string): number {
  const t = text.trim();
  return t.length === 0 ? 0 : t.split(/\s+/).length;
}

/** Map a `[kind:...]` marker back to a citation key matching `citationKey`. */
export function markerToKey(marker: string): string | null {
  const first = marker.indexOf(':');
  if (first <= 0) return null;
  const kind = marker.slice(0, first).toLowerCase();
  const rest = marker.slice(first + 1);
  if (!rest) return null;
  if (kind === 'ledger') {
    const sep = rest.indexOf(':');
    return sep >= 0 && rest.slice(sep + 1) ? `ledger:${rest.slice(sep + 1)}` : null;
  }
  // Atlas rows are `nonprofit` citations. The read tool still shows
  // `[nonprofit_atlas:<id>]` in the snippet, so that marker must resolve to the
  // same fetched row. The alias adds no reach beyond that row.
  if (kind === 'nonprofit_atlas') return `nonprofit:${rest}`;
  if (kind === 'opportunity') {
    const sep = rest.indexOf(':');
    return sep >= 0
      ? `opportunity:${rest.slice(0, sep)}:${rest.slice(sep + 1)}`
      : `opportunity:${rest}:`;
  }
  return `${kind}:${rest}`;
}

/** Render a normalized `[MISSING FACT: <description>]` placeholder token. */
export function formatMissingFactPlaceholder(description: string): string {
  const clean = description
    .replace(/[\[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `[${MISSING_FACT_TAG_PREFIX} ${clean || 'verified organization record'}]`;
}

/** Extract concise descriptions from every `[MISSING FACT: ...]` tag in `text`, in order. */
export function extractMissingFactPlaceholders(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(PLACEHOLDER_GLOBAL_RE)) {
    const label = m[1].replace(/\s+/g, ' ').trim();
    if (label && !out.includes(label)) out.push(label);
  }
  return out;
}

/** Remove all `[MISSING FACT: ...]` tags so surrounding prose can be checked for raw numbers. */
export function stripMissingFactTags(text: string): string {
  return text.replace(PLACEHOLDER_GLOBAL_RE, ' ').replace(/\s+/g, ' ').trim();
}

/** Valid only when segment has `[MISSING FACT: ...]` AND zero digits outside `[MISSING FACT: ...]`. */
export function isValidMissingFactSegment(segment: string): boolean {
  if (extractMissingFactPlaceholders(segment).length === 0) return false;
  const outside = stripMissingFactTags(segment).replace(INLINE_CITE_MARKER_RE, ' ');
  return !/(?:\d|\$\s*[kmb]?)/i.test(outside);
}

/** Safe fallback emitted when no grounded sentences survive after cite-or-strip. */
export function buildMissingFactFallback(questionText: string): string {
  const clean = questionText
    .replace(/[\[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  const tag = formatMissingFactPlaceholder(clean || 'requested section details');
  return `Provide verified organization records to answer: ${tag}.`;
}

/** Convert extracted placeholder labels into actionable human review gap messages. */
export function summarizeMissingFactGaps(placeholders: readonly string[]): string[] {
  return placeholders.map((p) => `Missing org fact: ${p}`);
}

/** Cite-or-strip for ONE attempt's text, preserving valid `[MISSING FACT: ...]` tags. */
export async function buildCitedAnswer(args: {
  rawContent: string;
  declaredKeys: Set<string>;
  packIndex: Map<string, PackEntry>;
  surviving: Map<string, PackEntry>;
  resolveCitation: (citation: PhilV3Citation) => Promise<boolean>;
  questionText?: string;
}) {
  const kept: SentenceSegment[] = [];
  const placeholders: string[] = [];
  let droppedFactual = false;
  for (const seg of splitSentenceSegments(stripEmDash(args.rawContent))) {
    let resolvedCount = 0;
    for (const m of seg.text.matchAll(INLINE_MARKER_RE)) {
      const key = markerToKey(m[1]);
      const found = key ? args.packIndex.get(key) : undefined;
      if (
        found &&
        key &&
        args.declaredKeys.has(key) &&
        (await args.resolveCitation(found.citation))
      ) {
        args.surviving.set(key, found);
        resolvedCount += 1;
      }
    }
    const cleaned = seg.text.replace(INLINE_CITE_MARKER_RE, '').trim();
    const tags = extractMissingFactPlaceholders(cleaned);
    const validTag = tags.length > 0 && isValidMissingFactSegment(cleaned);
    const keep = resolvedCount > 0 ? Boolean(cleaned) && (tags.length === 0 || validTag) : validTag;
    if (keep) {
      for (const label of tags) if (!placeholders.includes(label)) placeholders.push(label);
      kept.push({ text: cleaned, gap: seg.gap });
    } else {
      droppedFactual = true;
    }
  }
  if (kept.length === 0 && args.questionText?.trim()) {
    const content = buildMissingFactFallback(args.questionText);
    return {
      content,
      uncited: true,
      missingFactPlaceholders: extractMissingFactPlaceholders(content),
      usedFallback: true,
    };
  }
  const content = joinSentenceSegments(kept).slice(0, SECTION_CONTENT_MAX);
  return {
    content,
    uncited: droppedFactual && content.length === 0,
    missingFactPlaceholders: placeholders,
    usedFallback: false,
  };
}
