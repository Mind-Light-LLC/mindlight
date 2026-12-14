/**
 * Phil grant_outcome skill (Edge / Deno runtime).
 *
 * A `commits_on_approve` skill that RECORDS a grant decision (funded or declined)
 * plus the measured program outcomes, WITHOUT ever moving money. It makes no model
 * call on the decision / amount path: the gate is deterministic and the verdict and
 * amount are pure HUMAN inputs threaded through the entrypoint. `run()` loads the
 * gate columns, runs the pure `evaluateOutcomeGate`, and:
 *   - on a not-submitted / already-decided / missing decision, ABSTAINS (no write),
 *   - on a `recordable` (submitted) row, STAGES the decision payload assembled from
 *     the human-confirmed input on `draftAction` with NO factual claim, so the loop
 *     emits a `completed` envelope describing the pending decision and writes nothing
 *     (core.ts stages `commits_on_approve` skills, it does NOT auto-call `commit()`).
 *
 * The actual audited write happens in `commit()`, which the dedicated entrypoint
 * `grant_outcome` ACTION invokes after re-running the gate with the human-confirmed
 * input. The port re-asserts the gate in SQL (`status='submitted'`), so the money
 * trigger (`status='awarded'`, `baseline.sql:1799`) can never fire from this path.
 *
 * THE MONEY-SAFETY INVARIANT: the staged payload's `decisionStatus` is the
 * `'declined' | 'submitted'` union (`'awarded'` is unrepresentable). FUNDED leaves
 * the status at `submitted` and records the fact in `decision_date` + `amount_awarded`
 * + `notes`; DECLINED sets `status='declined'`. Neither sets `'awarded'`, so no
 * `financial_transactions` row and no fund movement is possible.
 *
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em
 * dashes.
 */

import type {
  PhilV3Citation,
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
import { matchesGrantSubmitIntent } from './grantSubmit.ts';
import { GRANT_OUTCOME_CONTRACT } from './contracts.generated.ts';
import {
  evaluateOutcomeGate,
  normalizeProgramOutcomes,
  outcomeAbstainReason,
  outcomeDecisionStatus,
  renderOutcomeText,
  trimOrNull,
  finiteOrNull,
  type GrantOutcomeConfirmedInput,
  type GrantOutcomeKind,
  type GrantOutcomePort,
  type GrantOutcomeProgramRow,
  type GrantOutcomeRow,
  type GrantOutcomeWritePayload,
  type OutcomeDecisionStatus,
  type OutcomeGateDecision,
} from './grantOutcome.io.ts';

/** Record-decision intent phrases the routing predicate recognizes. Specific, not a catch-all. */
const OUTCOME_INTENT_KEYWORDS: readonly string[] = [
  'record the grant outcome',
  'record the outcome',
  'record the grant decision',
  'record the decision',
  'log the grant decision',
  'log the grant outcome',
  'log the decision',
  'log the outcome',
  'mark this grant funded',
  'mark the grant funded',
  'mark it funded',
  'mark this grant declined',
  'mark the grant declined',
  'mark it declined',
  'grant was funded',
  'grant was declined',
  'we were funded',
  'we got the grant',
  'we were declined',
  'we got declined',
];

/**
 * The outcome `match()` predicate: true when the message asks to RECORD a grant
 * DECISION (funded / declined). A plain review / readiness intent ("is this ready")
 * and a submit intent ("submit the grant") are explicitly excluded so grant_review
 * and grant_submit keep them. Pure; no I/O.
 */
export function matchesGrantOutcomeIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const hasOutcomeVerb = OUTCOME_INTENT_KEYWORDS.some((kw) => lower.includes(kw));
  if (!hasOutcomeVerb) return false;
  // A QUESTION about an outcome is not a command to record one. This skill had NO
  // context gate at all, so "Why do you think we were declined?" matched the
  // 'we were declined' phrase and dead-ended in a write skill.
  if (isStateQuestion(lower)) return false;
  // A review/readiness phrase routes to grant_review; a submit phrase to grant_submit.
  if (matchesGrantReviewIntent(lower)) return false;
  if (matchesGrantSubmitIntent(lower)) return false;
  return true;
}

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/**
 * The value-fidelity claim key for the funded awarded amount. The validate phase
 * (axis 2) resolves the authoritative awarded value off the cited program row and
 * reconciles the human-confirmed `amountAwarded` against it: a governed write (this
 * skill is `commits_on_approve`) BLOCKS an out-of-tolerance divergence unless the
 * staged value is reconciled to the evidence value. This is the rule that makes
 * `grant_outcome.record_funded` provable instead of silently emitting `38000`
 * against a `40000` evidence row.
 */
export const OUTCOME_AWARDED_CLAIM_KEY = 'awarded_amount' as const;

/** Read the application id from the resolved turn context (ingress resolves it). */
function readApplicationId(args: SkillRunArgs): string | null {
  const fromExtra = args.ctx.extra?.applicationId;
  if (typeof fromExtra === 'string' && fromExtra.trim().length > 0) return fromExtra.trim();
  return null;
}

/**
 * Read the funded program id the awarded amount is keyed to (the evidence row the
 * value-fidelity rule resolves the awarded value off of). The entrypoint threads it
 * on `ctx.extra.fundedProgramId`; absent on a bare chat turn. Null when missing.
 */
function readFundedProgramId(args: SkillRunArgs): string | null {
  const fromExtra = args.ctx.extra?.fundedProgramId;
  if (typeof fromExtra === 'string' && fromExtra.trim().length > 0) return fromExtra.trim();
  return null;
}

/**
 * Read the human-confirmed decision from the resolved turn context. The entrypoint
 * action threads it on `ctx.extra.confirmed`; the chat loop never carries it (a chat
 * turn has no human-confirmed verdict yet, so it abstains for lack of a decision).
 * The model NEVER supplies this: it is a pure human input.
 */
export function readConfirmedInput(args: SkillRunArgs): GrantOutcomeConfirmedInput | null {
  const raw = args.ctx.extra?.confirmed;
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  const outcome = obj.outcome;
  if (outcome !== 'funded' && outcome !== 'declined') return null;
  const awardedAmount = finiteOrNull(
    typeof obj.awardedAmount === 'number' ? obj.awardedAmount : null,
  );
  const decisionNotes = trimOrNull(
    typeof obj.decisionNotes === 'string' ? obj.decisionNotes : null,
  );
  const programOutcomes = Array.isArray(obj.programOutcomes)
    ? (obj.programOutcomes as GrantOutcomeConfirmedInput['programOutcomes'])
    : undefined;
  return { outcome, awardedAmount, decisionNotes, programOutcomes };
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
function abstainDraft(reason: string, recoverable = false): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: recoverable ? { reason, recoverable: true } : { reason },
  };
}

/**
 * Assemble the staged decision payload from the loaded row + the human-confirmed
 * input. The funded path leaves `decisionStatus` at `submitted` (unchanged) and
 * carries the human `amountAwarded`; the declined path sets `decisionStatus='declined'`
 * and carries a null amount (a declined outcome never awards). `decisionStatus` is
 * the `'declined' | 'submitted'` union BY CONSTRUCTION, so `'awarded'` is impossible.
 */
function buildOutcomePayload(args: {
  nonprofitId: string;
  runId: string;
  row: GrantOutcomeRow;
  confirmed: GrantOutcomeConfirmedInput;
}): GrantOutcomeWritePayload {
  const outcome: GrantOutcomeKind = args.confirmed.outcome;
  const decisionStatus: OutcomeDecisionStatus = outcomeDecisionStatus(outcome);
  // The declined path ignores any supplied awardedAmount (declined outcomes do not
  // award); the funded path carries the human-confirmed amount as supplied (0 / null
  // allowed). Either way money never moves: decisionStatus is never 'awarded'.
  const amountAwarded = outcome === 'funded' ? finiteOrNull(args.confirmed.awardedAmount) : null;
  const programOutcomes: GrantOutcomeProgramRow[] = normalizeProgramOutcomes(
    args.confirmed.programOutcomes,
  );
  return {
    applicationId: args.row.applicationId,
    nonprofitId: args.nonprofitId,
    runId: args.runId,
    decisionStatus,
    outcome,
    decisionDate: new Date().toISOString(),
    amountAwarded,
    notes: trimOrNull(args.confirmed.decisionNotes),
    programOutcomes,
  };
}

/** Encode the staged decision payload onto the bounded `draftAction` mirror for the envelope + commit. */
function payloadToDraftAction(payload: GrantOutcomeWritePayload): Record<string, unknown> {
  return {
    kind: 'grant_outcome',
    applicationId: payload.applicationId,
    payload: payload as unknown as Record<string, unknown>,
  };
}

/**
 * Decode the staged decision payload back from `draftAction` for `commit()`. Null
 * when absent or shape-invalid. The decode REJECTS any payload whose `decisionStatus`
 * is not one of the `'declined' | 'submitted'` literals, so a tampered `'awarded'`
 * can never reach the port (defense in depth behind the type invariant).
 */
export function draftActionToOutcomePayload(
  draftAction: Record<string, unknown> | null | undefined,
): GrantOutcomeWritePayload | null {
  if (!draftAction || draftAction.kind !== 'grant_outcome') return null;
  const payload = draftAction.payload;
  if (typeof payload !== 'object' || payload === null) return null;
  const p = payload as Record<string, unknown>;
  const decisionStatus = p.decisionStatus;
  if (decisionStatus !== 'declined' && decisionStatus !== 'submitted') return null;
  const outcome = p.outcome;
  if (outcome !== 'funded' && outcome !== 'declined') return null;
  if (
    typeof p.applicationId !== 'string' ||
    typeof p.nonprofitId !== 'string' ||
    typeof p.runId !== 'string' ||
    typeof p.decisionDate !== 'string'
  ) {
    return null;
  }
  const amountAwarded = typeof p.amountAwarded === 'number' ? p.amountAwarded : null;
  const notes = typeof p.notes === 'string' ? p.notes : null;
  const programOutcomes = Array.isArray(p.programOutcomes)
    ? (p.programOutcomes as GrantOutcomeProgramRow[])
    : [];
  return {
    applicationId: p.applicationId,
    nonprofitId: p.nonprofitId,
    runId: p.runId,
    decisionStatus,
    outcome,
    decisionDate: p.decisionDate,
    amountAwarded,
    notes,
    programOutcomes,
  };
}

/**
 * The grant_outcome skill, parameterized by an injected port. The port owns ALL
 * I/O; this body is the pure gate plus the staged payload assembled from human
 * input. The loop STAGES this `commits_on_approve` class and does NOT auto-call
 * `commit()`; the entrypoint `grant_outcome` action invokes `commit()` after
 * re-running `run()`.
 */
export function createGrantOutcomeSkill(port: GrantOutcomePort): Skill {
  return {
    contract: GRANT_OUTCOME_CONTRACT,

    // Specific record-decision-of-grant predicate; pure, no I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesGrantOutcomeIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const applicationId = readApplicationId(args);
      // When invoked from chat without a pre-resolved applicationId, hand back to
      // assist (`recoverable: true`) so the aware loop can look up the application
      // with `list_grant_applications` and stage `grant_outcome` on it (SE-04).
      if (!applicationId) return abstainDraft(renderOutcomeText({ kind: 'missing' }), true);

      const row = await port.loadApplication(nonprofitId, applicationId);
      const decision: OutcomeGateDecision = evaluateOutcomeGate(row);

      // Non-recordable decisions abstain (no write). The reason routes the user (submit
      // first / explains the no-op). Abstain over fabricate.
      const abstainReason = outcomeAbstainReason(decision);
      if (abstainReason || decision.kind !== 'recordable' || !row) {
        return abstainDraft(abstainReason ?? renderOutcomeText(decision));
      }

      // A recordable row needs the human-confirmed decision to stage anything. The
      // chat loop never carries it (no verdict yet), so a bare chat turn abstains; the
      // entrypoint action threads it on ctx.extra.confirmed. The model supplies NONE
      // of it (verdict + amount are human input).
      const confirmed = readConfirmedInput(args);
      if (!confirmed) {
        return abstainDraft(
          renderOutcomeText({ kind: 'recordable' }) +
            ' Confirm the decision (funded or declined) to record it.',
        );
      }

      // Recordable + confirmed: STAGE the decision. No factual claim; the loop emits a
      // `completed` envelope carrying this draftAction and writes nothing. The actual
      // write is performed by `commit()`, invoked from the entrypoint action.
      const payload = buildOutcomePayload({
        nonprofitId,
        runId: args.ctx.runId ?? '',
        row,
        confirmed,
      });

      // Value-fidelity (axis 2): a FUNDED outcome emits the awarded amount as a
      // money fact, so declare it for the validate phase to reconcile against its
      // cited program evidence row. The amount is keyed to the funded program
      // citation (`OUTCOME_AWARDED_CLAIM_KEY`); the entrypoint-injected
      // `resolveCitationValue` reads the authoritative awarded value off that row.
      // Declared ONLY when there is a funded amount AND a program to cite (the
      // value rule is presence-only without a resolver; with one, a governed write
      // BLOCKS an out-of-tolerance divergence). A declined outcome awards nothing,
      // so it carries no monetary claim.
      const fundedProgramId = readFundedProgramId(args);
      const stageAmount = payload.amountAwarded;
      const declaresMoney =
        confirmed.outcome === 'funded' &&
        typeof stageAmount === 'number' &&
        Number.isFinite(stageAmount) &&
        fundedProgramId !== null;
      const citations: PhilV3Citation[] = declaresMoney
        ? [{ kind: 'program', programId: fundedProgramId as string }]
        : [];
      const monetaryClaims = declaresMoney
        ? {
            [OUTCOME_AWARDED_CLAIM_KEY]: {
              statedValue: stageAmount as number,
              citationRef: fundedProgramId as string,
            },
          }
        : undefined;

      return {
        text: renderOutcomeText({ kind: 'recordable' }, confirmed.outcome),
        reasoningSummary: null,
        citations,
        assertedClaims: [],
        monetaryClaims,
        taskActions: [],
        draftAction: payloadToDraftAction(payload),
        abstained: null,
      };
    },

    // Governed write: run the single gated decision UPDATE + program-outcome inserts
    // + ONE audit row via the port. Invoked by the entrypoint `grant_outcome` action
    // (NOT by the chat loop, which stages this class). The port re-asserts the
    // status='submitted' gate in SQL, so the money trigger can never fire.
    async commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      const payload = draftActionToOutcomePayload(draft.draftAction);
      if (payload) {
        await port.recordOutcome(payload);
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
