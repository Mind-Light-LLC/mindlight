/**
 * Pure, read-only citation coverage model over the Answer Studio data shapes
 * (no I/O, no React, no `any`, never throws). It measures how well the draft
 * answers already on the application are sourced: per question, whether it is
 * answered and whether it carries at least one citation, plus an overall
 * coverage percentage and the list of answered-but-uncited question ids.
 *
 * This is advisory. It measures and surfaces what is already there; it never
 * drafts, never calls Phil, and never fabricates a citation. It reuses the
 * existing readbacks from `answerModel.ts` (`readQuestionAnswers`,
 * `readAnswerValue`, `isAnswered`, `readCitedEvidence`) so there is one source
 * of truth for the answer and citation shapes. No em dashes.
 */
import { readQuestionAnswers, readCitedEvidence, isAnswered } from './answerModel';

/** Coverage state for one question in the application. */
export interface QuestionCoverage {
  questionId: string;
  answered: boolean;
  cited: boolean;
}

/** The whole-application citation coverage view (advisory, read-only). */
export interface CitationCoverage {
  /** Per-question coverage, in the order the question list is built. */
  perQuestion: QuestionCoverage[];
  /** Count of answered questions (the coverage denominator). */
  answeredCount: number;
  /** Count of answered questions that carry at least one citation. */
  citedAnsweredCount: number;
  /** Total questions considered (answered + unanswered), for answered-vs-total display. */
  totalCount: number;
  /** cited answered / answered, rounded to an integer 0 to 100. 0 when none answered. */
  coveragePercent: number;
  /** Ids of answered questions that carry no citation (advisory "needs a source"). */
  uncitedAnsweredIds: string[];
}

/**
 * Compute the citation coverage view from the loosely-typed application JSON.
 * Reuses `readQuestionAnswers` and `readCitedEvidence` from `answerModel.ts`.
 * Denominator is answered questions only: unanswered questions never count
 * toward the numerator or denominator and never appear in `uncitedAnsweredIds`.
 *
 * `questionOrder` is the built question list ids (from `buildQuestionList`) so
 * the per-question output matches the order the UI renders. When omitted, the
 * answered-map key order is used. Any answered id not present in `questionOrder`
 * is still appended so saved work is never hidden.
 */
export function buildCitationCoverage(
  questionAnswers: unknown,
  citedEvidence: unknown,
  questionOrder?: readonly string[],
): CitationCoverage {
  const answers = readQuestionAnswers(questionAnswers);
  const evidence = readCitedEvidence(citedEvidence);

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  if (questionOrder) {
    for (const id of questionOrder) {
      if (seen.has(id)) continue;
      seen.add(id);
      orderedIds.push(id);
    }
  }
  for (const id of answers.keys()) {
    if (seen.has(id)) continue;
    seen.add(id);
    orderedIds.push(id);
  }

  const perQuestion: QuestionCoverage[] = [];
  const uncitedAnsweredIds: string[] = [];
  let answeredCount = 0;
  let citedAnsweredCount = 0;

  for (const questionId of orderedIds) {
    const value = answers.get(questionId);
    const answered = value ? isAnswered(value) : false;
    // `readCitedEvidence` drops empty ref arrays, so map presence implies a ref.
    const cited = evidence.has(questionId);
    perQuestion.push({ questionId, answered, cited });
    if (!answered) continue;
    answeredCount += 1;
    if (cited) {
      citedAnsweredCount += 1;
    } else {
      uncitedAnsweredIds.push(questionId);
    }
  }

  const coveragePercent =
    answeredCount > 0 ? Math.round((citedAnsweredCount / answeredCount) * 100) : 0;

  return {
    perQuestion,
    answeredCount,
    citedAnsweredCount,
    totalCount: perQuestion.length,
    coveragePercent,
    uncitedAnsweredIds,
  };
}
