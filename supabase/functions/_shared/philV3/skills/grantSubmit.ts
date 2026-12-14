/**
 * Phil grant_submit skill (Edge / Deno runtime).
 *
 * A `commits_on_approve` skill that moves an APPROVED grant-application draft to
 * `status = 'submitted'` with `submitted_date = now()`. It makes no model call: the
 * gate and the status write are deterministic. `run()` loads the gate columns, runs
 * the pure `evaluateSubmitGate`, and:
 *   - on a non-approved / already-submitted / missing decision, ABSTAINS (no write),
 *   - on an `approved` decision, STAGES the submit payload on `draftAction` with NO
 *     factual claim, so the loop emits a `completed` envelope describing the pending
 *     submit and writes nothing (core.ts stages `commits_on_approve` skills, it does
 *     NOT auto-call `commit()`).
 *
 * The actual audited UPDATE happens in `commit()`, which the dedicated entrypoint
 * `grant_submit` ACTION invokes after re-running the gate. The port re-asserts the
 * approval gate in SQL (defense in depth behind the skill gate), so a race cannot
 * submit an unapproved row even if the skill gate were bypassed.
 *
 * The skill NEVER writes the approval columns: the staged payload type
 * (`GrantSubmitWritePayload`) cannot carry `approved_by_user` / `approved_at`, so
 * there is no model self-approval path. Consumes the spine ONLY via `../mod.ts`. No
 * cross-runtime import. No `any`. No em dashes.
 */

import type {
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import { matchesGrantReviewIntent } from './grantReview.io.ts';
import { isStateQuestion } from './writeIntentGuards.io.ts';
import { GRANT_SUBMIT_CONTRACT } from './contracts.generated.ts';
import {
  evaluateSubmitGate,
  renderSubmitText,
  submitAbstainReason,
  SUBMITTED_STATUS,
  type GrantSubmitPort,
  type GrantSubmitRow,
  type GrantSubmitWritePayload,
  type SubmitGateDecision,
} from './grantSubmit.io.ts';

/** Submit-intent phrases the routing predicate recognizes. Specific, not a catch-all. */
const SUBMIT_INTENT_KEYWORDS: readonly string[] = [
  'submit',
  'send the grant',
  'send the application',
  'send the proposal',
  'mark submitted',
  'mark it submitted',
];

/** A grant-context phrase that must co-occur with a submit verb for a submit intent. */
const SUBMIT_CONTEXT_KEYWORDS: readonly string[] = [
  'grant',
  'application',
  'proposal',
  'nofo',
  'rfp',
];

/**
 * The submit `match()` predicate: true when the message asks to SUBMIT a GRANT.
 * "submit" alone (with a grant context) routes here. A plain review intent
 * ("is this ready") is explicitly excluded so grant_review (registered before
 * grant_search but after grant_submit) keeps it. Pure; no I/O.
 */
export function matchesGrantSubmitIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const hasSubmitVerb = SUBMIT_INTENT_KEYWORDS.some((kw) => lower.includes(kw));
  if (!hasSubmitVerb) return false;
  // A QUESTION about a submission is not a submit command. `SUBMIT_INTENT_KEYWORDS`
  // carries a bare 'submit', which `includes()` also finds inside "submitted", so
  // "Has the Ford grant been submitted yet?" reached this write skill and dead-ended.
  // Polite commands ("Can you submit the Ford grant?") still route here by design.
  if (isStateQuestion(lower)) return false;
  // A review/readiness phrase is NOT a submit; let grant_review take it.
  if (matchesGrantReviewIntent(lower)) return false;
  return SUBMIT_CONTEXT_KEYWORDS.some((kw) => lower.includes(kw));
}

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/** Read the application id from the resolved turn context (ingress resolves it). */
function readApplicationId(args: SkillRunArgs): string | null {
  const fromExtra = args.ctx.extra?.applicationId;
  if (typeof fromExtra === 'string' && fromExtra.trim().length > 0) return fromExtra.trim();
  return null;
}

/**
 * An abstain draft: zero citations, zero asserted claims; the loop emits
 * `abstained`.
 *
 * TERMINAL BY DESIGN. `recoverable` is deliberately never set, so `core.ts`
 * (which requires `=== true`) never hands the turn back to the `assist` chat loop.
 * This is a `commits_on_approve` WRITE skill: an unmet write precondition is NOT a
 * data miss for assist to answer, and a write COMMAND must never silently degrade
 * into prose. QUESTIONS are kept out of this skill by the `isStateQuestion` guard on
 * the `match()` predicate, which is where that class belongs.
 */
function abstainDraft(reason: string): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason },
  };
}

/** Encode the staged submit payload onto the bounded `draftAction` mirror for the envelope + commit. */
function payloadToDraftAction(payload: GrantSubmitWritePayload): Record<string, unknown> {
  return {
    kind: 'grant_submit',
    applicationId: payload.applicationId,
    payload: payload as unknown as Record<string, unknown>,
  };
}

/** Decode the staged submit payload back from `draftAction` for `commit()`. Null when absent. */
export function draftActionToSubmitPayload(
  draftAction: Record<string, unknown> | null | undefined,
): GrantSubmitWritePayload | null {
  if (!draftAction || draftAction.kind !== 'grant_submit') return null;
  const payload = draftAction.payload;
  if (typeof payload !== 'object' || payload === null) return null;
  const p = payload as Record<string, unknown>;
  if (
    typeof p.applicationId !== 'string' ||
    typeof p.nonprofitId !== 'string' ||
    p.status !== SUBMITTED_STATUS ||
    typeof p.submittedDate !== 'string'
  ) {
    return null;
  }
  return {
    applicationId: p.applicationId,
    nonprofitId: p.nonprofitId,
    status: SUBMITTED_STATUS,
    submittedDate: p.submittedDate,
  };
}

/**
 * Build the staged submit payload from the loaded row. Carries ONLY the identity
 * pair + `status='submitted'` + a fresh `submitted_date`; it CANNOT carry an
 * approval column (the type forbids it).
 */
function buildSubmitPayload(args: {
  nonprofitId: string;
  row: GrantSubmitRow;
}): GrantSubmitWritePayload {
  return {
    applicationId: args.row.applicationId,
    nonprofitId: args.nonprofitId,
    status: SUBMITTED_STATUS,
    submittedDate: new Date().toISOString(),
  };
}

/**
 * The grant_submit skill, parameterized by an injected port. The port owns ALL
 * I/O; this body is the pure gate plus the staged payload. The loop STAGES this
 * `commits_on_approve` class and does NOT auto-call `commit()`; the entrypoint
 * `grant_submit` action invokes `commit()` after re-running `run()`.
 */
export function createGrantSubmitSkill(port: GrantSubmitPort): Skill {
  return {
    contract: GRANT_SUBMIT_CONTRACT,

    // Specific submit-of-grant predicate; pure, no I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesGrantSubmitIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const applicationId = readApplicationId(args);
      // No application in context. Only `grantSubmitAction.ts` threads an id, so a bare
      // CHAT turn lands here. Terminal on purpose: this is a submit COMMAND with an
      // unmet precondition, and saying so beats degrading into prose. The QUESTION
      // form ("Has the Ford grant been submitted yet?") never reaches here now, the
      // `isStateQuestion` guard on match() sends it to assist.
      if (!applicationId) return abstainDraft(renderSubmitText({ kind: 'missing' }));

      const row = await port.loadApplication(nonprofitId, applicationId);
      const decision: SubmitGateDecision = evaluateSubmitGate(row);

      // Non-approved or compliance-blocked decisions abstain (no write).
      if (decision.kind === 'compliance_blocked') {
        const blockerSummary = decision.blockers.map((b) => `[${b.code}] ${b.detail}`).join(' ');
        return abstainDraft(
          blockerSummary.length > 0
            ? `Cannot submit: compliance checks failed (${decision.blockers.length} blocker(s)): ${blockerSummary}`.slice(
                0,
                480,
              )
            : renderSubmitText(decision),
        );
      }
      const abstainReason = submitAbstainReason(decision);
      if (abstainReason || decision.kind !== 'approved' || !row) {
        return abstainDraft(abstainReason ?? renderSubmitText(decision));
      }

      // Approved: STAGE the submit. No factual claim; the loop emits a `completed`
      // envelope carrying this draftAction and writes nothing. The actual UPDATE is
      // performed by `commit()`, invoked from the entrypoint `grant_submit` action.
      const payload = buildSubmitPayload({ nonprofitId, row });
      return {
        text: renderSubmitText(decision),
        reasoningSummary: null,
        citations: [],
        assertedClaims: [],
        taskActions: [],
        draftAction: payloadToDraftAction(payload),
        abstained: null,
      };
    },

    // Governed write: run the single gated UPDATE + ONE audit row via the port.
    // Invoked by the entrypoint `grant_submit` action (NOT by the chat loop, which
    // stages this class). Idempotent at the SQL layer (WHERE status <> 'submitted').
    async commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      const payload = draftActionToSubmitPayload(draft.draftAction);
      if (payload) {
        await port.submit(payload);
      }
      return {
        text: draft.text,
        citations: draft.citations,
        taskActions: draft.taskActions ?? [],
        draftAction: draft.draftAction ?? null,
      };
    },
  };
}
