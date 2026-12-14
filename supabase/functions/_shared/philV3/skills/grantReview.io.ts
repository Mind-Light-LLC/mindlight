/**
 * Phil grant_review skill typed io + pure helpers (Edge / Deno runtime).
 *
 * The `read_only` readiness review's type surface and side-effect-free helpers.
 * Per the distillation `<skill>.io.ts` pattern this module is pure: no I/O, no
 * provider, no DB, no `any`. It declares:
 *   - the review input `GrantReviewInput`,
 *   - the loaded `GrantReviewRow` (the application's `question_answers` +
 *     `cited_evidence` + `status` + `phil_drafted_at`),
 *   - the per-question `ReviewQuestion`,
 *   - the `GrantReviewReadout` (`{ readiness, blockers, suggestions,
 *     evidenceCoverage }`),
 *   - the `GrantReviewPort` interface (the injectable seam: load the row, re-resolve
 *     one citation against LIVE rows for drift detection),
 *   - the readiness thresholds (the single edit point), and
 *   - the deterministic readiness / coverage helpers and the citation-drift
 *     classifier the skill body and its tests share.
 *
 * A readiness report asserts nothing new about the nonprofit (it is meta-commentary
 * on the draft), so the review carries an EMPTY `factualClaims` list and the
 * evidence gate is a no-op for it. Drift is surfaced inside the readout, not
 * enforced by the loop gate; the skill still re-resolves every existing
 * `cited_evidence` ref through `port.resolveCitation`.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { PhilV3Citation, PhilV3CitationKind } from '../citation.ts';
import { spansMultipleRecords } from './ownedRecordsIntent.ts';
import { EM_DASH } from './grantDraft.io.ts';
// prettier-ignore
import type { ApplicationRubricGrade, ComplianceApprovalStatus, ComplianceBudgetTableInput, ComplianceSectionInput, GrantComplianceBlocker, GrantComplianceBlockerCode } from './grantComplianceReview.ts';

// ─── Readiness thresholds (the single edit point) ────────────────────────────

/** Coverage ratio at or above which the draft is `ready` (with zero blockers). */
export const READY_RATIO = 0.9;
/** Coverage ratio at or above which the draft is `needs_review` (else `not_ready`). */
export const NEEDS_REVIEW_RATIO = 0.5;
/** Bound on how many suggestions the readout surfaces. */
export const SUGGESTION_MAX = 6;
/** Bound on a single user-visible suggestion / blocker label string. */
export const REVIEW_TEXT_MAX = 240;

/** A status is "decided" (terminal) once it leaves the editable draft lifecycle. */
export const DECIDED_STATUSES: readonly string[] = [
  'submitted',
  'awarded',
  'declined',
  'dismissed',
];

// ─── Input ───────────────────────────────────────────────────────────────────

/** The skill input: a single grant-application row, addressed by its id. */
export interface GrantReviewInput {
  applicationId: string;
}

// ─── Loaded row ───────────────────────────────────────────────────────────────

/**
 * One answered question's value as stored in `question_answers`. Defensive: only
 * `content` is relied on for the answered check; the rest is optional metadata.
 */
export interface ReviewAnswerValue {
  content: string;
  word_count?: number;
  ai_assisted?: boolean;
  last_saved?: string;
}

/** One citation ref as stored in a `cited_evidence[question_id]` array entry. */
export interface ReviewEvidenceRef {
  kind: string;
  ref_id: string;
  snippet?: string;
  confidence?: number;
}

/**
 * The loaded grant-application row the review reads. `questionAnswers` and
 * `citedEvidence` are keyed by the same question/section id (the existing
 * `nonprofit_grant_applications` shape). `philDraftedAt` is null for a
 * human-authored row.
 */
export interface GrantReviewRow {
  applicationId: string;
  status: string;
  philDraftedAt: string | null;
  questionAnswers: Record<string, ReviewAnswerValue>;
  citedEvidence: Record<string, ReviewEvidenceRef[]>;
  sections?: readonly ComplianceSectionInput[];
  documentChecklist?: unknown;
  solicitationParsed?: unknown;
  opportunityDeadline?: string | null;
  awardMin?: number | null;
  awardMax?: number | null;
  requiredDocuments?: unknown;
  amountRequested?: number | null;
  budgetTables?: readonly ComplianceBudgetTableInput[];
  approvedByUser?: string | null;
  approvedAt?: string | null;
  nowIso?: string;
}

// ─── Per-question review unit ─────────────────────────────────────────────────

/**
 * The per-question review unit the coverage helpers reason over: whether the
 * question is answered, and the citation refs the row carries for it (already
 * drift-classified into still-resolving and dropped).
 */
export interface ReviewQuestion {
  questionId: string;
  answered: boolean;
  /** Citation refs that still resolve against live rows. */
  resolvingRefs: ReviewEvidenceRef[];
  /** Citation refs that no longer resolve (drift). */
  driftedRefs: ReviewEvidenceRef[];
}

// ─── Readout ──────────────────────────────────────────────────────────────────

/** A single readiness blocker, machine-tagged by `code`, with a user-visible label. */
export interface ReviewBlocker {
  /** `unanswered_question` | `citation_drift` | `no_evidence` | compliance blocker code. */
  code: 'unanswered_question' | 'citation_drift' | 'no_evidence' | GrantComplianceBlockerCode;
  /** The question/section id the blocker is about. */
  questionId: string;
  /** Bounded, em-dash-free, user-visible detail. */
  detail: string;
}

/** The coverage facet of the readout (story scope item 1). */
export interface GrantReviewCoverage {
  /** Answered questions (a non-empty `content`). */
  answeredQuestions: number;
  /** Total questions present on the row (the union of answered + cited keys). */
  totalQuestions: number;
  /** Answered questions that carry >= 1 still-resolving citation. */
  citedQuestions: number;
  /** citedQuestions / max(1, totalQuestions), clamped to [0, 1]. */
  ratio: number;
}

/** The structured readiness review the skill returns. Writes nothing. */
export interface GrantReviewReadout {
  readiness: 'ready' | 'needs_review' | 'not_ready';
  blockers: ReviewBlocker[];
  /** Deterministic by default; a bounded provider list when suggestions are enabled. */
  suggestions: string[];
  evidenceCoverage: GrantReviewCoverage;
  complianceBlockers?: GrantComplianceBlocker[];
  rubricGrade?: ApplicationRubricGrade | null;
  approvalStatus?: ComplianceApprovalStatus;
}

// ─── The injectable port ───────────────────────────────────────────────────────

/**
 * The injectable DB seam. The skill depends only on this interface; tests inject
 * a fake (no live DB), and the entrypoint injects the real service-role port.
 *
 * `resolveCitation` here is a GENUINE live re-resolution (the drift check),
 * distinct from the slice-5 in-pack membership check: the review port loads the
 * live source rows fresh and confirms each cited `ref_id` still exists and is not
 * soft-deleted. False on any doubt; never throws.
 */
export interface GrantReviewPort {
  /** Read the grant-application row (answers + evidence + status). Null when absent. */
  loadApplication(nonprofitId: string, applicationId: string): Promise<GrantReviewRow | null>;
  /** Re-resolve one citation against LIVE rows (drift detection). False on doubt; never throws. */
  resolveCitation(nonprofitId: string, citation: PhilV3Citation): Promise<boolean>;
}

// ─── Pure helpers (shared by the skill body and the tests) ──────────────────────

/**
 * Grant-review intent phrases the routing predicate recognizes. Specific, not a
 * catch-all. A bare "check" is DELIBERATELY EXCLUDED: it over-matched general
 * questions ("give me a status check ... our open grants") because the incidental
 * grant word satisfied the context gate, so the turn dead-ended in grant_review
 * with no application to review. A genuine readiness ask uses "review", "ready",
 * "readiness", "good to go", or "before I submit", all of which remain here.
 */
export const GRANT_REVIEW_INTENT_KEYWORDS: readonly string[] = [
  'review',
  'ready',
  'readiness',
  'good to go',
  'before i submit',
  'before submitting',
];

/** A grant-context phrase that must co-occur with a review verb for a review intent. */
const GRANT_REVIEW_CONTEXT_KEYWORDS: readonly string[] = [
  'grant',
  'application',
  'proposal',
  'draft',
  'nofo',
  'rfp',
  'submission',
];

/**
 * Does the keyword START on a word boundary in this text?
 *
 * A LEADING boundary only, deliberately. `includes()` matched "ready" inside
 * "already", so every "scan the web for grants not ALREADY in our system" routed
 * to grant_review instead of grant_live_scan: the review verb was satisfied by a
 * substring of a different word, and the grant context word was right there in the
 * same sentence. That phrase is one of grant_live_scan's own live-web cues, so the
 * two skills collided on it by construction and grant_review won on registration
 * order. Verified against the real registry on 2026-07-30.
 *
 * A trailing boundary is NOT required, so "review" still matches "reviewing",
 * "reviewed", and "reviewer", which are genuine review intents. Requiring both
 * ends would have traded this bug for a worse one.
 */
function startsOnWordBoundary(text: string, keyword: string): boolean {
  let from = 0;
  for (;;) {
    const at = text.indexOf(keyword, from);
    if (at === -1) return false;
    const before = at === 0 ? ' ' : text[at - 1];
    if (!/[a-z0-9]/.test(before)) return true;
    from = at + 1;
  }
}

/**
 * The `match()` intent predicate: true only when the message asks to REVIEW /
 * READY-CHECK in a GRANT context. Requiring both a review verb and a grant-context
 * word keeps grant_review from stealing a plain "find grants" (grant_search) or
 * "draft the grant" (grant_draft) intent. Pure; no I/O.
 */
export function matchesGrantReviewIntent(text: string): boolean {
  // NOT isStateQuestion here, deliberately. That helper stands a skill down on a
  // leading interrogative, which is right for skills routing on a command verb
  // ("submit", "update the mission"). This skill's vocabulary is ADJECTIVAL
  // ("ready", "good to go"), so the canonical request IS a question: "Is my
  // grant application ready?". Applying it broke five golden cases.
  //
  // The real limit is arity: a readiness review needs ONE named application, so
  // it cannot answer a selector question spanning the pipeline.
  if (spansMultipleRecords(text)) return false;
  const lower = text.toLowerCase();
  const hasReviewVerb = GRANT_REVIEW_INTENT_KEYWORDS.some((kw) => startsOnWordBoundary(lower, kw));
  if (!hasReviewVerb) return false;
  return GRANT_REVIEW_CONTEXT_KEYWORDS.some((kw) => startsOnWordBoundary(lower, kw));
}

/** Strip every em dash a model may emit, replacing it with a comma + space. Defensive. */
export function stripReviewEmDash(text: string): string {
  if (!text.includes(EM_DASH)) return text;
  return text.split(EM_DASH).join(', ').replace(/\s+,/g, ',');
}

/** Bound a user-visible string to the review text cap without an ellipsis character. */
export function boundReviewText(value: string): string {
  const trimmed = stripReviewEmDash(value.trim());
  return trimmed.length > REVIEW_TEXT_MAX ? trimmed.slice(0, REVIEW_TEXT_MAX) : trimmed;
}

/** True when a status is decided (submitted or a terminal disposition). */
export function isDecidedStatus(status: string): boolean {
  return DECIDED_STATUSES.includes(status.trim().toLowerCase());
}

/** True when an answer value carries non-empty content (the "answered" definition). */
export function isAnswered(value: ReviewAnswerValue | undefined): boolean {
  return Boolean(value && typeof value.content === 'string' && value.content.trim().length > 0);
}

/**
 * The kinds a `cited_evidence` ref may carry that map to a live, addressable
 * citation. A ref whose `kind` is outside this set cannot be re-resolved and is
 * treated as drift (it never counts toward coverage).
 */
const REF_RESOLVABLE_KINDS: readonly string[] = [
  'ledger',
  'program',
  'outcome',
  'opportunity',
  'chunk',
];

/** True when a stored evidence ref names a resolvable kind and a non-empty ref id. */
export function refIsResolvableShape(ref: ReviewEvidenceRef): boolean {
  return (
    typeof ref.ref_id === 'string' &&
    ref.ref_id.trim().length > 0 &&
    REF_RESOLVABLE_KINDS.includes((ref.kind ?? '').trim().toLowerCase())
  );
}

/**
 * Map one stored `cited_evidence` ref to the typed `PhilV3Citation` the live
 * resolver re-checks. Returns null for an unresolvable shape (which the classifier
 * then counts as drift). The `ledger` table is not stored on the ref, so a
 * `ledger`-kind ref is mapped to a row-id-only ledger probe (the port resolves it
 * across the Ledger sub-tables); `chunk` carries a neutral score to satisfy the
 * citation shape. Pure; never throws.
 */
export function refToCitation(ref: ReviewEvidenceRef): PhilV3Citation | null {
  if (!refIsResolvableShape(ref)) return null;
  const refId = ref.ref_id.trim();
  switch ((ref.kind ?? '').trim().toLowerCase() as PhilV3CitationKind) {
    case 'ledger':
      // The stored ref does not carry the Ledger sub-table; the live port resolves
      // a ledger ref by row id across the Ledger family. Use the mission table as
      // the discriminant placeholder the port reads only for `kind`/`rowId`.
      return { kind: 'ledger', table: 'nonprofit_mission', rowId: refId };
    case 'program':
      return { kind: 'program', programId: refId };
    case 'outcome':
      return { kind: 'outcome', outcomeId: refId };
    case 'opportunity':
      return { kind: 'opportunity', opportunityId: refId };
    case 'chunk':
      return { kind: 'chunk', chunkId: refId, score: 1 };
    default:
      return null;
  }
}

/**
 * Build the per-question review units from the loaded row plus the resolved-drift
 * verdict map (keyed by the same stable ref key the skill resolves on). Splits each
 * question's refs into still-resolving and drifted, and marks whether the question
 * is answered. Pure; the live resolution happened upstream and is passed in.
 */
export function buildReviewQuestions(args: {
  row: GrantReviewRow;
  /** A predicate over a stored ref: true when it still resolves live. */
  refResolves: (questionId: string, ref: ReviewEvidenceRef) => boolean;
}): ReviewQuestion[] {
  const ids = collectQuestionIds(args.row);
  const units: ReviewQuestion[] = [];
  for (const questionId of ids) {
    const answered = isAnswered(args.row.questionAnswers[questionId]);
    const refs = args.row.citedEvidence[questionId] ?? [];
    const resolvingRefs: ReviewEvidenceRef[] = [];
    const driftedRefs: ReviewEvidenceRef[] = [];
    for (const ref of refs) {
      if (refIsResolvableShape(ref) && args.refResolves(questionId, ref)) {
        resolvingRefs.push(ref);
      } else {
        driftedRefs.push(ref);
      }
    }
    units.push({ questionId, answered, resolvingRefs, driftedRefs });
  }
  return units;
}

/** The union of answered-question ids and cited-evidence keys, de-duplicated + ordered. */
export function collectQuestionIds(row: GrantReviewRow): string[] {
  const ids = new Set<string>();
  for (const id of Object.keys(row.questionAnswers)) ids.add(id);
  for (const id of Object.keys(row.citedEvidence)) ids.add(id);
  return [...ids];
}

/** Compute the coverage facet from the per-question units. Ratio clamped to [0, 1]. */
export function computeCoverage(units: ReviewQuestion[]): GrantReviewCoverage {
  const totalQuestions = units.length;
  const answeredQuestions = units.filter((u) => u.answered).length;
  const citedQuestions = units.filter((u) => u.answered && u.resolvingRefs.length > 0).length;
  const ratio = clampRatio(citedQuestions / Math.max(1, totalQuestions));
  return { answeredQuestions, totalQuestions, citedQuestions, ratio };
}

/** Clamp a ratio into [0, 1]; a non-finite value collapses to 0. */
export function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * Build the readiness blockers from the per-question units: an answered question
 * with a drifted ref emits a `citation_drift` blocker naming the id; an answered
 * question with no resolving ref emits `no_evidence`; an unanswered question that
 * carries evidence (a stub) emits `unanswered_question`. Bounded + em-dash-free.
 */
export function buildBlockers(units: ReviewQuestion[]): ReviewBlocker[] {
  const blockers: ReviewBlocker[] = [];
  for (const unit of units) {
    if (!unit.answered) {
      // Only surface an unanswered question when the row references it at all
      // (it carries evidence keys), so an empty placeholder is flagged once.
      if (unit.driftedRefs.length > 0 || unit.resolvingRefs.length > 0) {
        blockers.push({
          code: 'unanswered_question',
          questionId: unit.questionId,
          detail: boundReviewText(`Question ${unit.questionId} has cited evidence but no answer.`),
        });
      }
      continue;
    }
    // A drifted citation and a missing citation are mutually exclusive per question:
    // when a ref drifted, the drift IS the reason there is no live evidence, so emit
    // only `citation_drift`. Emit `no_evidence` only when an answered question
    // carries NO citation at all (neither resolving nor drifted).
    if (unit.driftedRefs.length > 0) {
      blockers.push({
        code: 'citation_drift',
        questionId: unit.questionId,
        detail: boundReviewText(
          `Question ${unit.questionId} cites ${unit.driftedRefs.length} source(s) that no longer resolve.`,
        ),
      });
    } else if (unit.resolvingRefs.length === 0) {
      blockers.push({
        code: 'no_evidence',
        questionId: unit.questionId,
        detail: boundReviewText(
          `Question ${unit.questionId} is answered but carries no live citation.`,
        ),
      });
    }
  }
  return blockers;
}

/**
 * Deterministic readiness from coverage + blockers (the single decision point):
 *   - `ready`        when ratio >= READY_RATIO and there are zero blockers,
 *   - `needs_review` when ratio >= NEEDS_REVIEW_RATIO,
 *   - `not_ready`    otherwise.
 */
export function deriveReadiness(
  coverage: GrantReviewCoverage,
  blockers: ReviewBlocker[],
): GrantReviewReadout['readiness'] {
  if (coverage.ratio >= READY_RATIO && blockers.length === 0) return 'ready';
  if (coverage.ratio >= NEEDS_REVIEW_RATIO) return 'needs_review';
  return 'not_ready';
}

/**
 * The deterministic suggestion list (the default; the optional provider path may
 * replace it). One bounded line per blocker plus a coverage nudge, capped at
 * `SUGGESTION_MAX`. Pure; em-dash-free.
 */
export function buildDeterministicSuggestions(
  coverage: GrantReviewCoverage,
  blockers: ReviewBlocker[],
): string[] {
  const out: string[] = [];
  for (const blocker of blockers) {
    if (blocker.code === 'citation_drift') {
      out.push(
        boundReviewText(
          `Refresh or re-cite the evidence for question ${blocker.questionId}; a cited source has changed.`,
        ),
      );
    } else if (blocker.code === 'no_evidence') {
      out.push(
        boundReviewText(`Add a citation to question ${blocker.questionId} before submitting.`),
      );
    } else if (blocker.code === 'unanswered_question') {
      out.push(boundReviewText(`Answer question ${blocker.questionId}.`));
    } else {
      out.push(boundReviewText(blocker.detail));
    }
    if (out.length >= SUGGESTION_MAX) return out;
  }
  if (
    out.length < SUGGESTION_MAX &&
    coverage.totalQuestions > 0 &&
    coverage.citedQuestions < coverage.totalQuestions
  ) {
    out.push(
      boundReviewText(
        `Cited coverage is ${coverage.citedQuestions} of ${coverage.totalQuestions} questions.`,
      ),
    );
  }
  return out;
}

/** Render the readiness readout as bounded user-visible text. No domain, URL, or email. */
export function renderReviewText(readout: GrantReviewReadout): string {
  const cov = readout.evidenceCoverage;
  const head =
    readout.readiness === 'ready'
      ? 'This application looks ready to submit.'
      : readout.readiness === 'needs_review'
        ? 'This application needs review before submission.'
        : 'This application is not ready to submit yet.';
  const coverageLine = `Cited coverage: ${cov.citedQuestions} of ${cov.totalQuestions} questions (${Math.round(
    cov.ratio * 100,
  )} percent).`;
  const blockerLine =
    readout.blockers.length > 0 ? ` ${readout.blockers.length} item(s) to resolve.` : '';
  const rubricLine = readout.rubricGrade
    ? ` Rubric score: ${readout.rubricGrade.overallScore}/100.`
    : '';
  const approvalLine = readout.approvalStatus
    ? readout.approvalStatus.approved
      ? ' Human approval recorded.'
      : ' Human approval pending.'
    : '';
  return stripReviewEmDash(`${head} ${coverageLine}${blockerLine}${rubricLine}${approvalLine}`);
}

/** The citation kinds a review's evidence refs may resolve against (the allow-list). */
export const REVIEW_ALLOWED_CITATION_KINDS: readonly PhilV3CitationKind[] = [
  'ledger',
  'program',
  'outcome',
  'opportunity',
  'chunk',
];
