// Length discipline for a drafted grant section.
//
// The funder states a word limit per question (`nofo_parsed_questions[].word_limit`,
// surfaced as NofoQuestion.wordLimit). Until now that limit reached the model as
// one polite sentence, " Keep it under N words.", and was never checked.
//
// Two distinct failures, neither of which anything caught:
//
//   OVER  - the harder failure. A portal that enforces the limit rejects or
//           silently truncates the answer. Truncation is the worse of the two:
//           the org submits a sentence that stops mid-thought and never knows.
//
//   UNDER - the quieter one, and structural rather than accidental. The
//           cite-or-strip loop accepts the moment nothing is uncited, so a fully
//           cited 120-word answer in a 250-word box is accepted as finished. The
//           strip step also removes sentences AFTER the model has budgeted its
//           length, so the guardrail that keeps Phil honest is the same thing
//           that quietly shortens the answer, with no step that refills it.
//
// The rule that governs the fix: an under-length answer is NOT automatically a
// defect. If the source pack cannot evidence more, short IS the correct answer,
// and padding it would trade a real problem (a thin application) for a much
// worse one (a fabricated one). So an under-length re-prompt may only ever ask
// for more of the PACK, never for more words.

import { countWords } from './grantDraft.io.ts';

/** Below this share of the funder's limit, an answer is materially short. */
export const UNDER_FILL_RATIO = 0.7;

export type LengthState = 'no-limit' | 'within' | 'under' | 'over';

export interface SectionLengthAudit {
  words: number;
  limit: number | null;
  chars: number;
  charLimit: number | null;
  state: LengthState;
  /** Highest share of active limits used (words/limit or chars/charLimit), or null when none set. */
  fill: number | null;
}

export type LengthAssessment = SectionLengthAudit;

const capLimit = (v: number | null | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : null;

function auditStats(
  words: number,
  chars: number,
  limit: number | null,
  charLimit: number | null,
): SectionLengthAudit {
  const wCap = capLimit(limit);
  const cCap = capLimit(charLimit);
  if (wCap === null && cCap === null)
    return { words, limit: null, chars, charLimit: null, state: 'no-limit', fill: null };
  const fill = Math.max(wCap !== null ? words / wCap : 0, cCap !== null ? chars / cCap : 0);
  const over = (wCap !== null && words > wCap) || (cCap !== null && chars > cCap);
  const state: LengthState = over ? 'over' : fill < UNDER_FILL_RATIO ? 'under' : 'within';
  return { words, limit: wCap, chars, charLimit: cCap, state, fill };
}

/**
 * Assess a drafted section against the funder's limit.
 *
 * Deliberately reuses `countWords` from grantDraft.io.ts rather than defining a
 * second counter. That one is canonical: it is exported from the spine's mod.ts
 * and it is what writes `question_answers.word_count` onto the draft row. A
 * private counter here would mean the loop reasoned about one number while the
 * database recorded another, and the two would drift. If the counting rule
 * itself needs changing (markers, punctuation), change it there, once.
 */
export function assessLength(
  content: string,
  limit: number | null,
  charLimit: number | null = null,
): SectionLengthAudit {
  return auditStats(countWords(content), content.trim().length, limit, charLimit);
}

/**
 * The instruction for a length re-prompt, or null when the draft's length is
 * already acceptable (or the funder set no limit).
 *
 * The UNDER instruction is the careful one. It offers an exit ("leave the draft
 * as it is") and forbids the failure mode by name, because a model told only
 * "you are 100 words short" will reliably invent 100 words.
 */
export function lengthRepromptInstruction(assessment: SectionLengthAudit): string | null;
export function lengthRepromptInstruction(
  assessment: SectionLengthAudit,
  wordLimit?: number | null,
  charLimit?: number | null,
): string | null;
export function lengthRepromptInstruction(
  content: string,
  wordLimit: number | null,
  charLimit?: number | null,
): string | null;
export function lengthRepromptInstruction(
  input: SectionLengthAudit | string,
  wordLimit: number | null = null,
  charLimit: number | null = null,
): string | null {
  const assessment =
    typeof input === 'string'
      ? assessLength(input, wordLimit, charLimit)
      : wordLimit != null || charLimit != null
        ? auditStats(
            input.words,
            input.chars,
            input.limit ?? wordLimit,
            input.charLimit ?? charLimit,
          )
        : input;
  if (assessment.state === 'over') {
    const over: string[] = [];
    if (assessment.limit !== null && assessment.words > assessment.limit) {
      over.push(`${assessment.words} words (word limit: ${assessment.limit} words)`);
    }
    if (assessment.charLimit !== null && assessment.chars > assessment.charLimit) {
      over.push(
        `${assessment.chars} characters (character limit: ${assessment.charLimit} characters)`,
      );
    }
    return (
      `Your draft exceeds the funder cap at ${over.join(' and ')}. ` +
      'Tighten the wording until it fits. Do NOT drop a cited fact to save room: cut adjectives, ' +
      'combine sentences, and keep every citation you already have.'
    );
  }
  if (assessment.state === 'under') {
    const caps: string[] = [];
    if (assessment.limit !== null) caps.push(`up to ${assessment.limit} words`);
    if (assessment.charLimit !== null) caps.push(`up to ${assessment.charLimit} characters`);
    return (
      `Your draft is ${assessment.words} words (${assessment.chars} characters) and the funder allows ${caps.join(' and ')}, ` +
      'so there is room for more. If the SOURCE PACK supports further specifics, add them, with a ' +
      'citation on every factual sentence, the same as before. If the pack does not support more, ' +
      'leave the draft exactly as it is and return it unchanged. Never add a sentence you cannot ' +
      'cite, and never pad with generalities to reach the limit: a short answer that is true beats ' +
      'a long one that is not.'
    );
  }
  return null;
}

/**
 * Is `candidate` a better final answer than `incumbent`?
 *
 * Ranks by how well the length serves the ORG, not by size. Within budget beats
 * everything. Under beats over, because a reviewer can read a short answer while
 * a portal may reject or truncate a long one. Between two of the same state, the
 * fuller one wins: it used more of the space the funder offered.
 */
export function isBetterLength(
  candidate: SectionLengthAudit,
  incumbent: SectionLengthAudit,
): boolean {
  const rank = (a: SectionLengthAudit): number =>
    a.state === 'within' || a.state === 'no-limit' ? 2 : a.state === 'under' ? 1 : 0;
  const candidateRank = rank(candidate);
  const incumbentRank = rank(incumbent);
  if (candidateRank !== incumbentRank) return candidateRank > incumbentRank;
  // Same state: prefer the one that uses more of the budget, except when over
  // the limit, where less overshoot is better.
  if (candidate.state === 'over') {
    const cOver = candidate.fill ?? candidate.words;
    const iOver = incumbent.fill ?? incumbent.words;
    return cOver !== iOver ? cOver < iOver : candidate.words < incumbent.words;
  }
  if (candidate.state === 'under' && (candidate.fill ?? 0) !== (incumbent.fill ?? 0)) {
    return (candidate.fill ?? 0) > (incumbent.fill ?? 0);
  }
  return candidate.words > incumbent.words;
}
