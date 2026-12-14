/**
 * Where a grant actually IS in its six-stage lifecycle, derived from real rows.
 *
 * The stage switcher used to be a tab bar: the indicator tracked which tab you
 * had clicked, so it said nothing about the grant. This module answers the other
 * question, the one a director actually asks walking past the screen, which is
 * how far along this application is. Every input is a real count or the real
 * `nonprofit_grant_applications.status` value; nothing here is stored, and
 * nothing is invented. An input the caller does not have yet defaults to zero,
 * which reads as "not reached" rather than as progress.
 *
 * Pure and IO-free so the rail can be tested without mounting a data layer.
 */

import { GRANT_STAGES, type VisibleGrantStage } from './grantStageModel';
import { toDisplayStatus, type DisplayStatusKey } from '../portfolio/statusModel';

/** How far a single stage has got. */
export type StageState = 'complete' | 'active' | 'upcoming';

export interface StageProgressInput {
  /** Raw `nonprofit_grant_applications.status`. Drives the post-draft stages. */
  status?: string | null;
  /** Rows in `grant_extracted_requirements` for this application. */
  requirementCount?: number;
  /** Whether the application carries a parsed `eligibility_trail`. */
  hasEligibilityTrail?: boolean;
  /** Deterministic eligibility decisions layered on the trail. */
  decisionCount?: number;
  /** Funder questions resolved for this application. */
  questionsTotal?: number;
  /** Those carrying a non-empty answer. */
  questionsAnswered?: number;
  /** Deliverables scaffolded from the NOFO. */
  sectionsTotal?: number;
  /** Deliverables marked done. */
  sectionsDone?: number;
  /** Rows in the append-only approval log. */
  approvalCount?: number;
  /** Recorded submissions / exported packages. */
  submissionCount?: number;
}

export interface StageProgress {
  /** Per-stage state, in `GRANT_STAGES` order. */
  states: ReadonlyArray<{ key: VisibleGrantStage; state: StageState }>;
  /**
   * Fractional index the glow reaches, 0..stageCount-1. A whole number lands on
   * that stage's node; a fraction sits between two nodes, which is how a
   * half-drafted application reads.
   */
  position: number;
  /** 0..100, for the accessible value announcement. */
  percent: number;
  /** One honest sentence naming what the position means. Never a fabricated date. */
  summary: string;
}

/** Statuses at or past the point where the application left the team's hands. */
const SUBMITTED_ONWARD: ReadonlySet<DisplayStatusKey> = new Set<DisplayStatusKey>([
  'submitted',
  'awarded',
  'declined',
]);

/** Terminal statuses: the funder has answered, so the audit trail is what remains. */
const TERMINAL: ReadonlySet<DisplayStatusKey> = new Set<DisplayStatusKey>(['awarded', 'declined']);

function count(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Per-stage completion, each from the row that proves it.
 *
 * Returns a number in 0..1 per stage: 1 is done, 0 is untouched, and a fraction
 * only ever comes from a real ratio (drafted sections over total sections), never
 * from a guess about how far along a stage "feels".
 */
function stageCompletion(input: StageProgressInput): Record<VisibleGrantStage, number> {
  const display = toDisplayStatus(input.status).key;
  const submitted = SUBMITTED_ONWARD.has(display);
  const sectionsTotal = count(input.sectionsTotal);
  const sectionsDone = Math.min(count(input.sectionsDone), sectionsTotal);
  const questionsTotal = count(input.questionsTotal);
  const questionsAnswered = Math.min(count(input.questionsAnswered), questionsTotal);

  return {
    // The NOFO was parsed into normalized requirement rows.
    requirements: count(input.requirementCount) > 0 ? 1 : 0,
    // An eligibility trail exists, or decisions were layered on one.
    eligibility: input.hasEligibilityTrail || count(input.decisionCount) > 0 ? 1 : 0,
    // A real ratio: answered funder questions over the questions that exist.
    // Submitted onward pins it to 1 regardless: an application that left the
    // team's hands had its questions answered, and older rows carry no parsed
    // question set at all, which would otherwise strand the rail short of the
    // end on a grant that has already been awarded.
    answers: submitted
      ? 1
      : questionsTotal > 0
        ? questionsAnswered / questionsTotal
        : sectionsTotal > 0
          ? sectionsDone / sectionsTotal
          : 0,
    // A sign-off was recorded, or the application has moved past review.
    review: count(input.approvalCount) > 0 || submitted ? 1 : 0,
    // A package was submitted or exported.
    export: count(input.submissionCount) > 0 || submitted ? 1 : 0,
    // Terminal only: the funder answered and the record is closed.
    audit: TERMINAL.has(display) ? 1 : 0,
  };
}

/** The sentence under the rail. Names the position; never invents a date. */
function summarize(
  states: ReadonlyArray<{ key: VisibleGrantStage; state: StageState }>,
  completion: Record<VisibleGrantStage, number>,
  input: StageProgressInput,
): string {
  const label = (key: VisibleGrantStage): string =>
    GRANT_STAGES.find((entry) => entry.key === key)?.label ?? key;

  const active = states.find((entry) => entry.state === 'active');
  if (!active) {
    const allDone = states.every((entry) => entry.state === 'complete');
    return allDone ? 'Every stage is complete.' : 'Nothing recorded on this grant yet.';
  }

  if (active.key === 'answers' && count(input.questionsTotal) > 0) {
    const answered = Math.min(count(input.questionsAnswered), count(input.questionsTotal));
    return `Answering: ${answered} of ${count(input.questionsTotal)} funder questions done.`;
  }
  if (active.key === 'answers' && count(input.sectionsTotal) > 0) {
    const done = Math.min(count(input.sectionsDone), count(input.sectionsTotal));
    return `Drafting: ${done} of ${count(input.sectionsTotal)} deliverables done.`;
  }
  const doneCount = states.filter((entry) => entry.state === 'complete').length;
  if (doneCount === 0) return `Not started. Next up: ${label(active.key)}.`;
  void completion;
  return `${doneCount} of ${states.length} stages complete. Now at ${label(active.key)}.`;
}

/**
 * Derive the rail's position from what the application really holds.
 *
 * A stage counts as complete only when a row proves it. The first stage that is
 * not complete is the active one, which is where the glow stops, so the bar
 * always points at the work in front of the team rather than the tab in front of
 * the reader.
 */
export function deriveStageProgress(input: StageProgressInput): StageProgress {
  const completion = stageCompletion(input);
  const stageCount = GRANT_STAGES.length;

  let activeIndex = -1;
  const states = GRANT_STAGES.map((entry, index) => {
    const done = completion[entry.key] >= 1;
    if (!done && activeIndex === -1) activeIndex = index;
    return {
      key: entry.key,
      state: done ? ('complete' as StageState) : ('upcoming' as StageState),
    };
  });
  if (activeIndex !== -1) states[activeIndex] = { ...states[activeIndex], state: 'active' };

  // The glow stops at the active stage, advanced by that stage's own ratio when
  // it reports one (only Draft does today). Everything complete pins it to the end.
  const position =
    activeIndex === -1
      ? stageCount - 1
      : activeIndex + Math.max(0, Math.min(1, completion[GRANT_STAGES[activeIndex].key]));

  const percent = Math.round((position / (stageCount - 1)) * 100);

  return {
    states,
    position,
    percent: Math.max(0, Math.min(100, percent)),
    summary: summarize(states, completion, input),
  };
}
