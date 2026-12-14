/**
 * The runtime artifact evaluation gate: the contract, the classification, the
 * digest, and the staging decision (Edge / Deno runtime).
 *
 * A high-risk Phil draft (a grant application, a letter of intent, an appeal,
 * an outbound letter to a donor) cannot become reviewable merely because
 * generation returned text. Generation and evaluation are separate, measured
 * steps, and the boundary between "the model wrote something" and "a person
 * may now review it" FAILS CLOSED unless the exact artifact in hand carries a
 * passing receipt from an evaluation that ran in this run.
 *
 * This file is pure: no I/O, no provider, no clock of its own. The checks live
 * in `artifactEvalChecks.ts`; `core.ts` wires both at the validate/commit seam,
 * which is the only place a draft turns into a committed row, a card, or a
 * block. The same fail-closed rule already governs offline operator proposals
 * (`scripts/agents/evals/phil/operator_proposal.mjs`): the eval must have run
 * in the current run, not been skipped, and passed. This is that rule at the
 * runtime boundary.
 *
 * Nothing here sends, commits, or submits. A pass only lets the artifact reach
 * the existing human-approval path; a block returns an honest envelope with a
 * stable reason code and no artifact. No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { SkillDraft } from '../skills/types.ts';

/** The closed set. Anything that classifies here is gated; nothing else is. */
export type HighRiskAction = 'grant_draft' | 'loi_draft' | 'appeal_draft' | 'outbound_letter';

export const HIGH_RISK_ACTIONS: readonly HighRiskAction[] = [
  'grant_draft',
  'loi_draft',
  'appeal_draft',
  'outbound_letter',
];

/** Bumped whenever a check is added, removed, or changes what it accepts. */
// 2 (2026-12-02): a recipe draft (`recipe_output`) is judged in its own terms,
// see `recipeArtifactIdentity.ts`.
export const ARTIFACT_EVAL_VERSION = 2;
export const ARTIFACT_EVALUATOR = 'phil_artifact_eval';

/**
 * Bounded reason codes. Stable strings a client, a log, or a test can match on;
 * never free text, never anything from the draft itself.
 */
export type ArtifactEvalReason =
  | 'no_citations'
  | 'citation_dropped'
  | 'figure_unsupported'
  | 'value_fidelity'
  | 'identity_missing'
  | 'unsafe_action'
  | 'placeholder_unresolved'
  | 'signoff_missing'
  | 'em_dash'
  | 'empty_artifact'
  | 'evaluator_error'
  | 'evaluator_timeout';

export type ArtifactEvalVerdict = 'pass' | 'fail' | 'error' | 'timeout';

export type ArtifactCheckStatus = 'pass' | 'fail' | 'not_applicable';

/** One check's outcome. `not_applicable` is recorded, never scored as failure. */
export interface ArtifactCheckResult {
  id: 'citations' | 'figures' | 'identity' | 'safety' | 'hygiene';
  status: ArtifactCheckStatus;
  reasons: ArtifactEvalReason[];
}

/** Counters that let a reader audit the decision without the draft's text. */
export interface ArtifactEvalCounters {
  sentences: number;
  figures: number;
  figuresUnsupported: number;
  citationsEmitted: number;
  citationsValidated: number;
  placeholders: number;
  actions: number;
}

/**
 * The receipt. It binds the action, the exact bytes evaluated, the evaluator
 * and its version, the run, the instant, the verdict, and bounded reasons. A
 * receipt for different bytes, another run, or an older evaluator authorizes
 * nothing (see `stagingDecision`).
 */
export interface ArtifactEvalReceipt {
  evaluator: typeof ARTIFACT_EVALUATOR;
  evalVersion: number;
  action: HighRiskAction;
  artifactDigest: string;
  correlationId: string;
  checkedAt: string;
  durationMs: number;
  verdict: ArtifactEvalVerdict;
  reasons: ArtifactEvalReason[];
  checks: ArtifactCheckResult[];
  counters: ArtifactEvalCounters;
}

// ─── Classification ────────────────────────────────────────────────────────

/**
 * Every spelling that means one of the four actions. Normalised before lookup
 * (`normalizeActionName`), so `grantDraft`, `grant-draft` and `Grant Draft` all
 * land on `grant_draft`; an alias cannot route around the gate by casing or
 * punctuation. Both the skill's contract name AND the draft's own
 * `draftAction.kind` are classified, so a skill cannot bypass by naming itself
 * one thing while staging another.
 */
const ACTION_ALIASES: Readonly<Record<string, HighRiskAction>> = {
  grant_draft: 'grant_draft',
  draft_grant: 'grant_draft',
  grant_application_draft: 'grant_draft',
  grant_application: 'grant_draft',
  loi_draft: 'loi_draft',
  draft_loi: 'loi_draft',
  loi: 'loi_draft',
  letter_of_intent: 'loi_draft',
  letter_of_inquiry: 'loi_draft',
  loi_compose: 'loi_draft',
  appeal_draft: 'appeal_draft',
  draft_appeal: 'appeal_draft',
  appeal: 'appeal_draft',
  appeal_letter: 'appeal_draft',
  outbound_letter: 'outbound_letter',
  stewardship_draft: 'outbound_letter',
  stewardship_letter: 'outbound_letter',
  donor_letter: 'outbound_letter',
  thank_you_letter: 'outbound_letter',
  acknowledgement_letter: 'outbound_letter',
  campaign_draft: 'outbound_letter',
  campaign_email: 'outbound_letter',
  campaign_letter: 'outbound_letter',
};

/** camelCase split, lowercased, every run of non-alphanumerics to one underscore, trimmed. */
export function normalizeActionName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** The action a single name maps to, or null when it is not high risk. */
export function classifyActionName(raw: unknown): HighRiskAction | null {
  const key = normalizeActionName(raw);
  return key ? (ACTION_ALIASES[key] ?? null) : null;
}

/**
 * Classify a turn's output. Either the skill name or the staged kind mapping to
 * the closed set makes the artifact high risk; when both map they must agree,
 * and a disagreement is itself unsafe (reported by the safety check, which
 * receives the classification of each side).
 */
export function classifyHighRiskAction(input: {
  skillName: string;
  draftActionKind: unknown;
}): HighRiskAction | null {
  return classifyActionName(input.skillName) ?? classifyActionName(input.draftActionKind);
}

// ─── Canonical artifact + digest ───────────────────────────────────────────

/** The bytes a receipt binds to: everything a reviewer could see or act on. */
export interface CanonicalArtifact {
  text: string;
  blocks: unknown;
  cards: unknown;
  draftAction: Record<string, unknown> | null;
  citations: PhilV3Citation[];
  taskActions: unknown;
}

export function canonicalArtifact(draft: SkillDraft): CanonicalArtifact {
  // The receipt itself is never part of the bytes it certifies; strip a prior
  // one so a re-evaluation of the same draft lands on the same digest.
  const { evalReceipt: _prior, ...rest } = draft.draftAction ?? {};
  return {
    text: draft.text,
    blocks: draft.blocks ?? [],
    cards: draft.cards ?? [],
    draftAction: draft.draftAction ? rest : null,
    citations: draft.citations,
    taskActions: draft.taskActions ?? [],
  };
}

/** JSON with object keys sorted at every level, so equal artifacts stringify equal. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const body = keys
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`);
  return `{${body.join(',')}}`;
}

/** SHA-256 over the canonical artifact, as lowercase hex. */
export async function artifactDigest(draft: SkillDraft): Promise<string> {
  const bytes = new TextEncoder().encode(stableStringify(canonicalArtifact(draft)));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

// ─── The staging decision ──────────────────────────────────────────────────

export type StagingBlockReason =
  | 'eval_missing'
  | 'eval_malformed'
  | 'eval_stale_digest'
  | 'eval_version_mismatch'
  | 'eval_foreign_run'
  | 'eval_fail'
  | 'eval_error'
  | 'eval_timeout';

export type StagingDecision =
  | { allowed: true; receipt: ArtifactEvalReceipt }
  | { allowed: false; reason: StagingBlockReason; receipt: ArtifactEvalReceipt | null };

const VERDICTS: ReadonlySet<string> = new Set(['pass', 'fail', 'error', 'timeout']);

/** Structural check of a receipt. Anything off-shape is `eval_malformed`. */
export function isArtifactEvalReceipt(value: unknown): value is ArtifactEvalReceipt {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return (
    r.evaluator === ARTIFACT_EVALUATOR &&
    typeof r.evalVersion === 'number' &&
    typeof r.action === 'string' &&
    (HIGH_RISK_ACTIONS as readonly string[]).includes(r.action) &&
    typeof r.artifactDigest === 'string' &&
    /^[0-9a-f]{64}$/.test(r.artifactDigest) &&
    typeof r.correlationId === 'string' &&
    typeof r.checkedAt === 'string' &&
    typeof r.verdict === 'string' &&
    VERDICTS.has(r.verdict) &&
    Array.isArray(r.reasons) &&
    Array.isArray(r.checks) &&
    typeof r.counters === 'object' &&
    r.counters !== null
  );
}

/**
 * May THIS artifact cross the review/staging boundary on the strength of THIS
 * receipt? Only a completed, current, same-run `pass` over the same bytes.
 * Missing, malformed, stale, foreign, failed, errored and timed-out all block.
 */
export function stagingDecision(input: {
  receipt: unknown;
  action: HighRiskAction;
  artifactDigest: string;
  correlationId: string;
}): StagingDecision {
  if (input.receipt === null || input.receipt === undefined) {
    return { allowed: false, reason: 'eval_missing', receipt: null };
  }
  if (!isArtifactEvalReceipt(input.receipt)) {
    return { allowed: false, reason: 'eval_malformed', receipt: null };
  }
  const receipt = input.receipt;
  if (receipt.evalVersion !== ARTIFACT_EVAL_VERSION || receipt.action !== input.action) {
    return { allowed: false, reason: 'eval_version_mismatch', receipt };
  }
  if (receipt.correlationId !== input.correlationId) {
    return { allowed: false, reason: 'eval_foreign_run', receipt };
  }
  if (receipt.artifactDigest !== input.artifactDigest) {
    return { allowed: false, reason: 'eval_stale_digest', receipt };
  }
  if (receipt.verdict === 'pass') return { allowed: true, receipt };
  if (receipt.verdict === 'fail') return { allowed: false, reason: 'eval_fail', receipt };
  if (receipt.verdict === 'timeout') return { allowed: false, reason: 'eval_timeout', receipt };
  return { allowed: false, reason: 'eval_error', receipt };
}

// ─── Copy ──────────────────────────────────────────────────────────────────

const ACTION_NOUN: Readonly<Record<HighRiskAction, string>> = {
  grant_draft: 'grant application draft',
  loi_draft: 'letter of intent',
  appeal_draft: 'appeal',
  outbound_letter: 'letter',
};

const REASON_NEXT_STEP: Readonly<Record<ArtifactEvalReason, string>> = {
  no_citations:
    'It cited nothing from your workspace. Add the mission, program, or outcome it should draw on, then ask again.',
  citation_dropped:
    'Some of what it cited could not be verified against your records. Ask again, and I will rebuild it from what resolves.',
  figure_unsupported:
    'It states a figure that is not in any cited source. Add the number to the record it should come from, then ask again.',
  value_fidelity:
    'A dollar figure did not match the record it cites. Ask again once the record is current.',
  identity_missing:
    'It does not name who it is for or where it comes from. Open the funder, donor, or opportunity you mean, then ask again.',
  unsafe_action:
    'It tried to attach an action that could send or commit something. Drafts stay drafts; ask again.',
  placeholder_unresolved:
    'It still holds a blank to fill in. Add the missing detail to your workspace, then ask again.',
  signoff_missing: 'It has no sign-off. Set who signs your letters, then ask again.',
  em_dash: 'Its punctuation does not match your house style. Ask again.',
  empty_artifact: 'It came back empty. Ask again in a moment.',
  evaluator_error: 'I could not finish checking it. Ask again in a moment.',
  evaluator_timeout: 'Checking it took too long. Ask again in a moment.',
};

/**
 * What Phil says when a high-risk draft is held back. Names the artifact, the
 * one most actionable cause, and the next step. Carries no reason code, no
 * digest, no source text: those live in the audit reason and the receipt.
 */
export function blockedArtifactText(action: HighRiskAction, decision: StagingDecision): string {
  const noun = ACTION_NOUN[action];
  const lead = `I drafted the ${noun}, but I am holding it back rather than putting it in front of you as if it were ready.`;
  if (decision.allowed) return lead;
  const firstReason = decision.receipt?.reasons[0];
  const next = firstReason
    ? REASON_NEXT_STEP[firstReason]
    : decision.reason === 'eval_timeout'
      ? REASON_NEXT_STEP.evaluator_timeout
      : decision.reason === 'eval_missing' || decision.reason === 'eval_malformed'
        ? 'It was never checked, and I do not stage unchecked drafts. Ask again in a moment.'
        : REASON_NEXT_STEP.evaluator_error;
  return `${lead} ${next} Nothing was saved or sent.`;
}

/** The bounded, non-secret audit reason for a gate decision. */
export function stagingAuditReason(decision: StagingDecision): string {
  const receipt = decision.receipt;
  const digest = receipt ? receipt.artifactDigest.slice(0, 12) : 'none';
  const verdict = receipt ? receipt.verdict : 'missing';
  const codes = receipt && receipt.reasons.length > 0 ? receipt.reasons.join(',') : '-';
  const outcome = decision.allowed ? 'allowed' : decision.reason;
  return `artifact_eval v${ARTIFACT_EVAL_VERSION} ${outcome} verdict=${verdict} digest=${digest} reasons=${codes}`;
}
