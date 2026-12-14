/** Deterministic rubric grader and RFP scoring-criteria formatter (pure, no `any`). */
import type { PhilV3Citation } from '../citation.ts';
// prettier-ignore
import type { ApplicationRubricGrade, CriterionCoverageEntry, RubricGrade, ScoringCriterion } from './grantDraft.types.ts';
// prettier-ignore
import { countWords, extractMissingFactPlaceholders, summarizeMissingFactGaps } from './grantDraftPlaceholders.ts';
import { splitSentenceSegments } from './sentenceSegments.io.ts';

export type { ApplicationRubricGrade, CriterionCoverageEntry, RubricGrade, ScoringCriterion };

const STOP_RE =
  /^(the|and|for|that|this|with|from|are|was|were|have|has|will|can|our|your|their|into|over|under|about|how|what|when|who|which|all|any|each|more|than|such|must|also|provide|describe|detail|document|explain|outline)$/;
const CITE_RE = /\[(?:ledger|program|outcome|chunk|sector|past_answer|opportunity):[^\]]+\]/gi;

export interface GradeSectionArgs {
  sectionId: string;
  content: string;
  scoringCriteria?: readonly ScoringCriterion[];
  wordLimit?: number | null;
  charLimit?: number | null;
  citations?: readonly PhilV3Citation[];
  missingFactPlaceholders?: readonly string[];
  inlineCitationsStripped?: boolean;
}

export interface GradeApplicationArgs {
  sections: readonly GradeSectionArgs[];
  scoringCriteria?: readonly ScoringCriterion[];
}

const weightPct = (w: number | null) => (w == null ? null : Math.round(w <= 1 ? w * 100 : w));

/** Format RFP scoring criteria cleanly for injection into the section drafting prompt. */
export function formatCriteriaForPrompt(criteria: readonly ScoringCriterion[]): string {
  if (criteria.length === 0) return '';
  const lines = criteria.map((c) => {
    const w = weightPct(c.weight);
    const sc = c.maxPoints != null ? ` (${c.maxPoints} pts)` : w != null ? ` (${w}% weight)` : '';
    return `- ${c.criterion}${sc}${c.description.trim() ? `: ${c.description.trim()}` : ''}`;
  });
  return `SCORING CRITERIA:\n${lines.join('\n')}`;
}

function evaluateCriteria(
  text: string,
  criteria: readonly ScoringCriterion[],
): CriterionCoverageEntry[] {
  const low = text.toLowerCase();
  return criteria.map((c) => {
    const words = `${c.criterion} ${c.description}`.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
    const kws = [...new Set(words.filter((w) => !STOP_RE.test(w)))];
    const matchedKeywords = kws.filter((kw) => low.includes(kw));
    // prettier-ignore
    return { id: c.id, criterion: c.criterion, covered: matchedKeywords.length >= 1, matchedKeywords, weight: c.weight, maxPoints: c.maxPoints };
  });
}

// prettier-ignore
function computeScore(cov: readonly CriterionCoverageEntry[], cites: number, uncited: number, limitsOk: boolean, missing: number): number {
  const weights = cov.map((c) => c.maxPoints ?? weightPct(c.weight) ?? 10);
  const total = weights.reduce((a, b) => a + b, 0);
  const covered = cov.reduce((a, c, i) => a + (c.covered ? weights[i] : 0), 0);
  const critPts = cov.length > 0 && total > 0 ? (covered / total) * 70 : 70;
  const citePts = cites > 0 ? Math.min(30, 20 + cites * 5) : 0;
  // prettier-ignore
  return Math.max(0, Math.min(100, Math.round(critPts + citePts - (limitsOk ? 0 : 15) - uncited * 12 - missing * 5)));
}

/** Deterministically grade a single drafted section against RFP criteria, limits, and grounding. */
export function gradeSectionAgainstRubric(args: GradeSectionArgs): RubricGrade {
  const gaps: string[] = [];
  const words = countWords(args.content);
  const chars = args.content.trim().length;
  let limitsOk = true;
  if (args.wordLimit && args.wordLimit > 0 && words > args.wordLimit) {
    limitsOk = false;
    gaps.push(`Word limit exceeded (${words}/${args.wordLimit})`);
  }
  if (args.charLimit && args.charLimit > 0 && chars > args.charLimit) {
    limitsOk = false;
    gaps.push(`Character limit exceeded (${chars}/${args.charLimit})`);
  }
  // prettier-ignore
  const citationCount = Math.max(args.content.match(CITE_RE)?.length ?? 0, args.citations?.length ?? 0);
  const segs = splitSentenceSegments(args.content);
  let uncited = 0;
  if (!args.inlineCitationsStripped) {
    for (const s of segs) {
      const t = s.text.trim();
      if (!t || !/[a-z]/i.test(t)) continue;
      CITE_RE.lastIndex = 0;
      if (!CITE_RE.test(t) && extractMissingFactPlaceholders(t).length === 0) uncited += 1;
    }
  }
  // prettier-ignore
  const missingFacts = [...new Set([...(args.missingFactPlaceholders ?? []), ...extractMissingFactPlaceholders(args.content)])];
  if (citationCount === 0) gaps.push('Section has zero surviving citations.');
  if (uncited > 0) gaps.push(`${uncited} uncited factual sentence(s) detected.`);
  gaps.push(...summarizeMissingFactGaps(missingFacts));
  const criteriaCoverage = evaluateCriteria(args.content, args.scoringCriteria ?? []);
  for (const c of criteriaCoverage) {
    if (!c.covered) gaps.push(`Criterion not clearly addressed: ${c.criterion}`);
  }
  return {
    sectionId: args.sectionId,
    // prettier-ignore
    overallScore: computeScore(criteriaCoverage, citationCount, uncited, limitsOk, missingFacts.length),
    criteriaCoverage,
    limitsOk,
    groundingOk: citationCount > 0 && uncited === 0,
    actionableGaps: gaps,
    citationCount,
    citationDensity: Number((citationCount / Math.max(1, segs.length)).toFixed(2)),
    uncitedSentences: uncited,
    missingFacts,
  };
}

/** Deterministically grade an entire drafted application across all drafted sections. */
export function gradeApplicationAgainstRubric(args: GradeApplicationArgs): ApplicationRubricGrade {
  // prettier-ignore
  const sections = args.sections.map((s) => ({ ...gradeSectionAgainstRubric({ ...s, scoringCriteria: s.scoringCriteria ?? [] }), sectionId: s.sectionId }));
  // prettier-ignore
  const criteriaCoverage = evaluateCriteria(args.sections.map((s) => s.content).join('\n'), args.scoringCriteria ?? []);
  const citationCount = sections.reduce((sum, s) => sum + (s.citationCount ?? 0), 0);
  const uncited = sections.reduce((sum, s) => sum + (s.uncitedSentences ?? 0), 0);
  const missingFacts = [...new Set(sections.flatMap((s) => s.missingFacts ?? []))];
  const limitsOk = sections.every((s) => s.limitsOk);
  // prettier-ignore
  const unmet = criteriaCoverage.filter((c) => !c.covered).map((c) => `Criterion not clearly addressed: ${c.criterion}`);
  const gaps = [...new Set([...sections.flatMap((s) => s.actionableGaps), ...unmet])];
  return {
    // prettier-ignore
    overallScore: computeScore(criteriaCoverage, citationCount, uncited, limitsOk, missingFacts.length),
    criteriaCoverage,
    limitsOk,
    groundingOk: citationCount > 0 && sections.every((s) => s.groundingOk),
    actionableGaps: gaps,
    citationCount,
    citationDensity: Number((citationCount / Math.max(1, sections.length)).toFixed(2)),
    uncitedSentences: uncited,
    missingFacts,
    sections,
  };
}
