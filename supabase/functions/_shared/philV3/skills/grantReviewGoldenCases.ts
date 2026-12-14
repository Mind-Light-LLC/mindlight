/**
 * Phil grant_review golden eval fixtures (Edge / Deno runtime).
 *
 * Two pure data fixtures the Deno suite consumes (no `phil:eval` runner rewire;
 * that is out of scope per the story):
 *   - `reviewOfFullDraft`: a fully cited, unsubmitted draft whose every citation
 *     still resolves, expecting `completed` with high `evidenceCoverage`, the
 *     `ready` readiness, and zero blockers.
 *   - `reviewWithCitationDrift`: a draft whose one citation no longer resolves,
 *     expecting `completed` with a `citation_drift` blocker and reduced coverage.
 *
 * Each fixture carries the inbound `message`, the `session`, the loaded
 * `GrantReviewRow` the fake port returns, the set of ref ids the fake port reports
 * as STILL resolving (the drift control), the requested `applicationId` (the turn
 * ctx), the `expectedReadiness`, and a coverage expectation. Pure data; no I/O, no
 * provider, no DB, no `any`. No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type { GrantReviewReadout, GrantReviewRow } from './grantReview.io.ts';

/** One pure grant_review golden fixture. */
export interface GrantReviewGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** Application id threaded into the turn ctx.extra. */
  applicationId: string;
  /** The row the fake port returns for this fixture. */
  row: GrantReviewRow;
  /** The ref ids the fake port reports as STILL resolving (every other ref is drift). */
  resolvingRefIds: string[];
  /** Expected readiness verdict. */
  expectedReadiness: GrantReviewReadout['readiness'];
  /** Expected cited-question count in the readout coverage. */
  expectedCitedQuestions: number;
  /** Expected blocker count in the readout. */
  expectedBlockerCount: number;
}

const SESSION: SkillSession = { id: 'review-session-1', nonprofitId: 'np-golden', channel: 'web' };

function message(text: string): SkillMessage {
  return {
    userId: 'user-golden',
    nonprofitId: 'np-golden',
    channel: 'web',
    sessionToken: 'tok-golden',
    text,
    receivedAt: new Date(0).toISOString(),
  };
}

// ─── Fixture 1: review of a full, fully-resolving draft ──────────────────────

const FULL_APPLICATION_ID = 'app-review-full';

const FULL_ROW: GrantReviewRow = {
  applicationId: FULL_APPLICATION_ID,
  status: 'saved',
  philDraftedAt: new Date(0).toISOString(),
  questionAnswers: {
    need: {
      content: 'We serve at-risk youth in California through youth mentoring.',
      word_count: 10,
      ai_assisted: true,
      last_saved: new Date(0).toISOString(),
    },
    outcomes: {
      content: '92 of 100 mentored students graduated on time.',
      word_count: 9,
      ai_assisted: true,
      last_saved: new Date(0).toISOString(),
    },
  },
  citedEvidence: {
    need: [
      { kind: 'ledger', ref_id: 'mission-golden-1', snippet: 'Mission.', confidence: 1 },
      { kind: 'program', ref_id: 'program-golden-1', snippet: 'Program.', confidence: 1 },
    ],
    outcomes: [{ kind: 'outcome', ref_id: 'outcome-golden-1', snippet: 'Outcome.', confidence: 1 }],
  },
};

/** Full-draft golden case: every citation resolves, so coverage is full and readiness is ready. */
export const reviewOfFullDraft: GrantReviewGoldenCase = {
  name: 'reviewOfFullDraft',
  message: message('is this grant application ready to submit?'),
  session: SESSION,
  applicationId: FULL_APPLICATION_ID,
  row: FULL_ROW,
  resolvingRefIds: ['mission-golden-1', 'program-golden-1', 'outcome-golden-1'],
  expectedReadiness: 'ready',
  expectedCitedQuestions: 2,
  expectedBlockerCount: 0,
};

// ─── Fixture 2: review with one citation drifted ─────────────────────────────

const DRIFT_APPLICATION_ID = 'app-review-drift';

const DRIFT_ROW: GrantReviewRow = {
  applicationId: DRIFT_APPLICATION_ID,
  status: 'in_progress',
  philDraftedAt: new Date(0).toISOString(),
  questionAnswers: {
    need: {
      content: 'We serve at-risk youth in California through youth mentoring.',
      word_count: 10,
      ai_assisted: true,
      last_saved: new Date(0).toISOString(),
    },
    outcomes: {
      content: '92 of 100 mentored students graduated on time.',
      word_count: 9,
      ai_assisted: true,
      last_saved: new Date(0).toISOString(),
    },
  },
  citedEvidence: {
    need: [{ kind: 'ledger', ref_id: 'mission-golden-1', snippet: 'Mission.', confidence: 1 }],
    // This outcome was deleted upstream: it no longer resolves (drift).
    outcomes: [
      { kind: 'outcome', ref_id: 'outcome-deleted', snippet: 'Stale outcome.', confidence: 1 },
    ],
  },
};

/**
 * Drift golden case: the `need` citation still resolves but the `outcomes` citation
 * was deleted upstream, so the review completes with one `citation_drift` blocker and
 * reduced coverage (1 of 2 questions cited).
 */
export const reviewWithCitationDrift: GrantReviewGoldenCase = {
  name: 'reviewWithCitationDrift',
  message: message('review my grant application before i submit'),
  session: SESSION,
  applicationId: DRIFT_APPLICATION_ID,
  row: DRIFT_ROW,
  resolvingRefIds: ['mission-golden-1'],
  expectedReadiness: 'needs_review',
  expectedCitedQuestions: 1,
  expectedBlockerCount: 1,
};

/** Both golden cases, for a suite that iterates them. */
export const GRANT_REVIEW_GOLDEN_CASES: readonly GrantReviewGoldenCase[] = [
  reviewOfFullDraft,
  reviewWithCitationDrift,
];
