// Prior grant application -> voice signal.
//
// The org uploads a past application; we learn how they WRITE from it. Nothing
// here calls a model. It mirrors `extractVoiceDoExamples` (the homepage
// heuristic in extractors.ts): deterministic, testable, and incapable of
// inventing a phrase the org never wrote.
//
// ── The hazard this module exists to avoid ──────────────────────────────────
// Voice reaches the draft prompt through the NON-citable guidance block, which
// deliberately bypasses cite-or-strip: the model is told to PREFER these
// phrasings. A homepage is mostly prose, but a grant application is dense with
// claims ("we served 1,247 families in FY2019"). Carry one of those in as a
// "preferred phrasing" and a 2027 draft can echo a 2019 figure as style, with
// no citation to strip and no source to check. So a phrase that carries a FACT
// is not a voice example, and this module refuses it.
//
// What we take: how they sound. What we never take: what they claimed.

/** Longest input we will scan. A long application is fine; an unbounded one is not. */
const MAX_INPUT_CHARS = 400_000;
/** Voice examples to keep. Matches the homepage extractor's ceiling. */
const MAX_DO_EXAMPLES = 5;
/** A style-bearing sentence is a sentence, not a fragment and not a paragraph. */
const MIN_EXAMPLE_WORDS = 6;
const MAX_EXAMPLE_WORDS = 18;
/** Below this, prose statistics are noise rather than a house style. */
const MIN_SENTENCES_FOR_STYLE = 8;

/**
 * Boilerplate and legalese that is the SECTOR's voice, not the org's. Extends
 * the homepage skip list with the phrases specific to applications.
 */
const BOILERPLATE =
  /501\s*\(c\)\s*\(3\)|tax[- ]deductible|guidestar|charity\s+navigator|donate now|uniform guidance|2\s*cfr|federal award|dun\s*&?\s*bradstreet|\buei\b|\bsam\.gov\b|indirect cost rate|equal opportunity employer/i;

export interface ProseMeasurements {
  sentenceCount: number;
  /** Median rather than mean: one 90-word run-on should not redefine the house style. */
  medianSentenceWords: number;
  /** True when the org writes as "we/our" rather than naming itself in the third person. */
  firstPersonPlural: boolean;
  /** Median words per paragraph, or null when the text carries no paragraph breaks. */
  medianParagraphWords: number | null;
}

export interface PriorApplicationVoice {
  /** Verbatim, style-bearing sentences the org actually wrote. Never fact-bearing. */
  doExamples: string[];
  /** Measured house style, phrased for the prompt. Null when the text is too short to measure. */
  styleNotes: string | null;
  /** The evidence behind styleNotes, so a human can check the claim. */
  measured: ProseMeasurements;
  /** Style-bearing sentences dropped for carrying a figure. Surfaced, not hidden. */
  rejectedForFacts: number;
}

/** Collapse whitespace, bound the length. */
function normalize(text: string): string {
  return text.slice(0, MAX_INPUT_CHARS).replace(/\r/g, '');
}

/**
 * A sentence carries a FACT when it carries a figure: a count, a year, a dollar
 * amount, a percentage. Spelled-out numbers ("we served twelve families") are
 * not caught, and that is a deliberate limit rather than an oversight: the goal
 * is to stop the common, dangerous case, not to prove the absence of all claims.
 */
export function carriesFact(sentence: string): boolean {
  return /\d/.test(sentence);
}

function words(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

/** Split into sentences. Deliberately does NOT split on a decimal point. */
export function splitSentencesForVoice(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]+/g) ?? [])
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter((s) => s.length > 0);
}

/** Measure the prose. Pure arithmetic over the text; no judgement, no model. */
export function measureProse(text: string): ProseMeasurements {
  const normalized = normalize(text);
  const sentences = splitSentencesForVoice(normalized);
  const sentenceWords = sentences.map(words).filter((w) => w > 0);

  const paragraphs = normalized
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => words(p) >= MIN_EXAMPLE_WORDS);

  // "we"/"our" as whole words, against the org naming itself in the third person.
  const firstPerson = (normalized.match(/\b(we|our|us)\b/gi) ?? []).length;
  const thirdPerson = (normalized.match(/\b(the organization|the agency|the applicant)\b/gi) ?? [])
    .length;

  return {
    sentenceCount: sentences.length,
    medianSentenceWords: median(sentenceWords),
    firstPersonPlural: firstPerson > thirdPerson,
    medianParagraphWords: paragraphs.length >= 2 ? median(paragraphs.map(words)) : null,
  };
}

/**
 * Phrase the measurements as house style for the prompt. Returns null when the
 * sample is too small to describe honestly: a style claim from three sentences
 * is a guess wearing a measurement's clothes.
 */
export function composeStyleNotes(m: ProseMeasurements): string | null {
  if (m.sentenceCount < MIN_SENTENCES_FOR_STYLE) return null;
  const parts: string[] = [];
  parts.push(`Sentences run about ${m.medianSentenceWords} words in their own writing.`);
  parts.push(
    m.firstPersonPlural
      ? 'They write as "we" and "our", not about themselves in the third person.'
      : 'They refer to the organization in the third person rather than as "we".',
  );
  if (m.medianParagraphWords !== null) {
    parts.push(`Paragraphs run about ${m.medianParagraphWords} words.`);
  }
  return parts.join(' ');
}

/**
 * Extract voice signal from a prior application's plain text.
 *
 * `doExamples` are VERBATIM sentences the org wrote, filtered to those that
 * carry style and not claims. `styleNotes` is measured. Neither is generated.
 */
export function extractPriorApplicationVoice(text: string): PriorApplicationVoice {
  const normalized = normalize(text);
  const measured = measureProse(normalized);

  const doExamples: string[] = [];
  const seen = new Set<string>();
  let rejectedForFacts = 0;

  // Same shape as the homepage heuristic: org-voice sentences, sentence-sized.
  for (const raw of normalized.match(/\bWe\s+[a-z][^.!?\n]{20,140}[.!?]/g) ?? []) {
    const clean = raw.trim().replace(/\s+/g, ' ');
    if (BOILERPLATE.test(clean)) continue;
    const w = words(clean);
    if (w < MIN_EXAMPLE_WORDS || w > MAX_EXAMPLE_WORDS) continue;
    if (carriesFact(clean)) {
      // Style-bearing but claim-carrying. Dropped, and counted so the drop is visible.
      rejectedForFacts += 1;
      continue;
    }
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    doExamples.push(clean);
    if (doExamples.length >= MAX_DO_EXAMPLES) break;
  }

  return {
    doExamples,
    styleNotes: composeStyleNotes(measured),
    measured,
    rejectedForFacts,
  };
}
