/**
 * Advisory reviewer-readiness model (pure).
 *
 * Maps ONE NOFO question plus the current answer text to a set of advisory
 * reviewer-readiness checks and lexicon-aware chips, using the Wave A client
 * mirror of the Layer 1 baseline knowledge (`methodologyForSection`,
 * `lexiconTermsInText`, `lookupTerm`).
 *
 * Honest framing is the whole point of this module:
 *   - Every check is ADVISORY. It is a suggestion drawn from grant-writing
 *     methodology ("a strong Statement of Need names the population and cites
 *     data"), never an assertion of fact about the answer and never a blocker.
 *   - A check is "met" only in the soft sense that a relevant keyword is present;
 *     it never claims the answer is correct, complete, or fundable.
 *   - An unknown or uncovered section returns a safe, honest empty result rather
 *     than inventing checks.
 *
 * No I/O, no React, no `any`, no em dashes. Consumed by
 * `ReviewerReadinessChecklist.tsx`.
 */

// Intra-feature import (same `src/features/grants/` tree): the Wave A knowledge
// mirror lives at `src/features/grants/knowledge`. A relative path keeps this
// within the feature rather than re-entering through a cross-feature barrel.
import {
  methodologyForSection,
  lexiconTermsInText,
  type MethodologySection,
  type GrantLexiconTerm,
} from '../../../knowledge';

/** One advisory suggestion derived from the section methodology. */
export interface ReadinessCheck {
  /** Stable id for keys (the section key plus an index). */
  id: string;
  /**
   * The advisory suggestion, always phrased as guidance ("A strong ... ").
   * Never a claim that the answer does or does not satisfy it.
   */
  suggestion: string;
  /**
   * Soft signal only: true when a keyword tied to this suggestion appears in the
   * answer text. This is a hint, NOT a verdict; the UI labels it as such.
   */
  present: boolean;
}

/** A lexicon chip: a standard grant term that appears in (or is suggested for) the answer. */
export interface LexiconChip {
  key: string;
  term: string;
  definition: string;
  category: GrantLexiconTerm['category'];
  /** True when the term already appears in the answer text; false when only suggested. */
  present: boolean;
}

/** The advisory result for one question. `covered` is false for an unknown section. */
export interface ReadinessResult {
  /** The methodology section the question mapped to (the safe default when none). */
  section: MethodologySection;
  /**
   * True when the question text matched a curated section. False means we fell
   * back to the general default and the checklist should say so honestly.
   */
  covered: boolean;
  /** Advisory suggestions for this section. Empty when uncovered. */
  checks: ReadinessCheck[];
  /** Lexicon chips: standard terms present in or suggested for the answer. */
  chips: LexiconChip[];
}

/** Cap on the number of advisory checks surfaced for one question (keeps the panel bounded). */
const MAX_CHECKS = 5;

/** Cap on lexicon chips surfaced for one question. */
const MAX_CHIPS = 8;

/** Lower-cased words worth ignoring when deriving keyword hints from a suggestion line. */
const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'the',
  'with',
  'that',
  'this',
  'each',
  'every',
  'your',
  'their',
  'them',
  'they',
  'will',
  'into',
  'from',
  'than',
  'then',
  'over',
  'under',
  'before',
  'after',
  'rather',
  'strong',
  'section',
  'response',
  'answer',
  'reviewer',
  'funder',
  'project',
  'open',
  'close',
  'show',
  'state',
  'name',
  'names',
  'tie',
  'ties',
  'keep',
  'make',
  'sure',
  'one',
  'two',
  'few',
  'why',
  'who',
  'what',
  'when',
  'where',
  'how',
  'for',
  'its',
  'not',
  'set',
  'put',
]);

/** True when the answer text contains the needle (case-insensitive, non-empty needle). */
function textIncludes(haystack: string, needle: string): boolean {
  if (needle.length === 0) return false;
  return haystack.includes(needle);
}

/**
 * Derive soft keyword hints from one methodology structure line. We take the
 * content words (lower-cased, de-stopped, length >= 4) so "present" reflects a
 * loose topical overlap, never a real verdict.
 */
function keywordHints(line: string): string[] {
  const words = line
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  return Array.from(new Set(words));
}

/**
 * Turn a methodology structure line into an advisory suggestion. The structure
 * lines are already imperative guidance; we frame them explicitly as what a
 * strong section tends to do so no line reads as a factual assertion.
 */
function toSuggestion(structureLine: string): string {
  const trimmed = structureLine.trim().replace(/\s+/g, ' ');
  const lowered = trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  const withoutPeriod = lowered.endsWith('.') ? lowered.slice(0, -1) : lowered;
  return `A strong section tends to ${withoutPeriod}.`;
}

/** Build the advisory checks for a covered section from its structure guidance. */
function buildChecks(section: MethodologySection, answerLower: string): ReadinessCheck[] {
  return section.structure.slice(0, MAX_CHECKS).map((line, index) => {
    const hints = keywordHints(line);
    const present = hints.some((hint) => textIncludes(answerLower, hint));
    return {
      id: `${section.key}-${index}`,
      suggestion: toSuggestion(line),
      present,
    };
  });
}

/**
 * Build the lexicon chips. Terms already in the answer are marked present; up to
 * the cap, the section-relevant terms suggested by the question are added as
 * not-present suggestions so the writer sees the standard vocabulary.
 */
function buildChips(questionText: string, answerText: string): LexiconChip[] {
  const inAnswer = lexiconTermsInText(answerText);
  const presentKeys = new Set(inAnswer.map((t) => t.key));
  const suggested = lexiconTermsInText(questionText).filter((t) => !presentKeys.has(t.key));

  const ordered: GrantLexiconTerm[] = [...inAnswer, ...suggested];
  const chips: LexiconChip[] = [];
  const seen = new Set<string>();
  for (const term of ordered) {
    if (seen.has(term.key)) continue;
    seen.add(term.key);
    chips.push({
      key: term.key,
      term: term.term,
      definition: term.definition,
      category: term.category,
      present: presentKeys.has(term.key),
    });
    if (chips.length >= MAX_CHIPS) break;
  }
  return chips;
}

/**
 * Compute the advisory reviewer-readiness result for one NOFO question and its
 * current answer. Pure; never throws; returns a safe empty-ish result for an
 * unknown or uncovered section (`covered: false`, no checks).
 *
 * @param questionText The NOFO question / section label text.
 * @param answerText The current saved or in-progress answer (may be empty).
 */
export function buildReadinessResult(questionText: string, answerText: string): ReadinessResult {
  const safeQuestion = typeof questionText === 'string' ? questionText : '';
  const safeAnswer = typeof answerText === 'string' ? answerText : '';
  const answerLower = safeAnswer.toLowerCase();

  const section = methodologyForSection(safeQuestion);
  // `methodologyForSection` returns the default section (key 'approach_and_methods',
  // title 'General Narrative') when nothing matched. We treat an empty question or
  // a default-titled fallback as "uncovered" so the UI is honest about it.
  const covered = safeQuestion.trim().length > 0 && section.title !== 'General Narrative';

  const checks = covered ? buildChecks(section, answerLower) : [];
  const chips = buildChips(safeQuestion, safeAnswer);

  return { section, covered, checks, chips };
}
