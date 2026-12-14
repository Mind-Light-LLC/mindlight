/**
 * Phil mission_edit skill (Edge / Deno runtime).
 *
 * A `commits_on_approve` skill that proposes ONE Mission Ledger field revision with a
 * REQUIRED rationale that cites at least one source, and ABSTAINS when the new value
 * contradicts a recent revision without a human override. It makes NO model call: the
 * gate is deterministic and the field / value / rationale / source are pure human
 * inputs threaded through the entrypoint (the model never self-confirms a Ledger
 * change).
 *
 * Flow:
 *   - `run()` loads the current field value + the latest `mission_ledger_revisions`
 *     snapshot for the section via the port, runs the pure `evaluateEditGate`, and:
 *       - on missing-row / missing-rationale / missing-source / contradiction-without-
 *         override, ABSTAINS (no write),
 *       - on `editable`, STAGES the single-field write payload on `draftAction` with a
 *         `ledger` / `user` citation, so the loop emits a `completed` envelope and
 *         writes nothing (core.ts stages `commits_on_approve` skills, it does NOT
 *         auto-call `commit()`).
 *
 * The actual audited write happens in `commit()`, which the dedicated entrypoint
 * `mission_edit` ACTION invokes after re-running the gate. The port UPDATEs the ONE
 * named field on the content table (setting `source_system='phil'` +
 * `updated_by=<JWT actor>`) so the SECURITY DEFINER `log_mission_ledger_revision()`
 * trigger appends the revision. There is NEVER a direct `mission_ledger_revisions`
 * INSERT, and the staged payload type forbids a second field / a forged source.
 *
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em
 * dashes.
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
import {
  buildEditPayload,
  editAbstainReason,
  evaluateEditGate,
  isMissionEditSection,
  renderEditText,
  trimOrNull,
  MISSION_EDIT_KIND,
  type EditGateDecision,
  type MissionEditCurrent,
  type MissionEditInput,
  type MissionEditPort,
  type MissionEditWritePayload,
} from './missionEdit.io.ts';
import type { PhilV3Citation } from '../citation.ts';
import { isPhilV3Citation } from '../citation.ts';
import { isStateQuestion } from './writeIntentGuards.io.ts';
import { MISSION_EDIT_CONTRACT } from './contracts.generated.ts';

/** Edit-intent phrases the routing predicate recognizes. Specific, not a catch-all. */
const EDIT_INTENT_KEYWORDS: readonly string[] = [
  'edit the mission',
  'edit our mission',
  'change the mission',
  'change our mission',
  'update the mission',
  'update our mission',
  'revise the mission',
  'fix the mission',
  'edit the ledger',
  'change the ledger',
  'update the ledger',
  'revise the ledger',
  'change the tone',
  'update the tone',
  'edit a pillar',
  'change a pillar',
  'update a pillar',
  'edit an aspiration',
  'change an aspiration',
  'update an aspiration',
];

/**
 * The edit `match()` predicate: true when the message asks to EDIT / CHANGE / UPDATE
 * an existing Mission Ledger field. Pure; no I/O. mission_seed excludes this set, so
 * a seed intent never lands here.
 */
export function matchesMissionEditIntent(text: string): boolean {
  const lower = text.toLowerCase();
  if (!EDIT_INTENT_KEYWORDS.some((kw) => lower.includes(kw))) return false;
  // A QUESTION about the mission is not a command to edit it. This skill had no
  // interrogative guard, so "Should we update the mission this year?" matched
  // 'update the mission' and dead-ended in a write skill.
  return !isStateQuestion(lower);
}

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/**
 * Read the human-confirmed single-field edit off the resolved turn context. The
 * entrypoint action threads it on `ctx.extra.edit`; the chat loop never carries it (a
 * chat turn has no human-confirmed field / rationale yet, so it abstains for lack of
 * an edit). The model NEVER supplies this: field / value / rationale / source are pure
 * human inputs. Returns null when the shape is invalid.
 */
export function readEditInput(args: SkillRunArgs): MissionEditInput | null {
  const raw = args.ctx.extra?.edit;
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  if (!isMissionEditSection(obj.section)) return null;
  const field = trimOrNull(typeof obj.field === 'string' ? obj.field : null);
  if (!field) return null;
  const newValue = typeof obj.newValue === 'string' ? obj.newValue : null;
  if (newValue === null) return null;
  const rationale = typeof obj.rationale === 'string' ? obj.rationale : '';
  const citations = sanitizeCitations(obj.citations);
  const entityId = trimOrNull(typeof obj.entityId === 'string' ? obj.entityId : null);
  const override = obj.override === true;
  return {
    nonprofitId: args.message.nonprofitId,
    section: obj.section,
    entityId,
    field,
    newValue,
    rationale,
    citations,
    override,
  };
}

/** Keep only structurally valid citations (the validator's shape guard, applied here too). */
function sanitizeCitations(raw: unknown): PhilV3Citation[] {
  if (!Array.isArray(raw)) return [];
  const out: PhilV3Citation[] = [];
  for (const entry of raw) {
    if (isPhilV3Citation(entry)) out.push(entry);
  }
  return out;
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

/** Encode the staged single-field write payload onto the bounded `draftAction` mirror. */
function payloadToDraftAction(
  payload: MissionEditWritePayload,
  citations: PhilV3Citation[],
): Record<string, unknown> {
  return {
    kind: MISSION_EDIT_KIND,
    nonprofitId: payload.nonprofitId,
    payload: payload as unknown as Record<string, unknown>,
    citations: citations as unknown as Record<string, unknown>[],
  };
}

/**
 * Decode the staged single-field write payload back from `draftAction` for `commit()`.
 * Null when absent or shape-invalid. The decode REJECTS any payload that does not name
 * exactly one editable section + a single `field` + a `rowId`, so a tampered
 * multi-field or section-less write can never reach the port.
 */
export function draftActionToEditPayload(
  draftAction: Record<string, unknown> | null | undefined,
): MissionEditWritePayload | null {
  if (!draftAction || draftAction.kind !== MISSION_EDIT_KIND) return null;
  const payload = draftAction.payload;
  if (typeof payload !== 'object' || payload === null) return null;
  const p = payload as Record<string, unknown>;
  if (!isMissionEditSection(p.section)) return null;
  if (typeof p.nonprofitId !== 'string' || p.nonprofitId.trim().length === 0) return null;
  if (typeof p.rowId !== 'string' || p.rowId.trim().length === 0) return null;
  if (typeof p.field !== 'string' || p.field.trim().length === 0) return null;
  if (typeof p.newValue !== 'string') return null;
  if (typeof p.rationale !== 'string' || p.rationale.trim().length === 0) return null;
  return {
    nonprofitId: p.nonprofitId,
    section: p.section,
    rowId: p.rowId,
    entityId: typeof p.entityId === 'string' ? p.entityId : null,
    field: p.field,
    newValue: p.newValue,
    rationale: p.rationale,
  };
}

/**
 * The mission_edit skill, parameterized by an injected port. The port owns ALL I/O;
 * this body is the pure gate plus the staged single-field payload assembled from human
 * input. The loop STAGES this `commits_on_approve` class and does NOT auto-call
 * `commit()`; the entrypoint `mission_edit` action invokes `commit()` after re-running
 * `run()`.
 */
export function createMissionEditSkill(port: MissionEditPort): Skill {
  return {
    contract: MISSION_EDIT_CONTRACT,

    // Specific edit-the-mission predicate; pure, no I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesMissionEditIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      // A bare chat turn carries no human-confirmed edit; abstain (no field / rationale
      // yet). The entrypoint action threads the edit on ctx.extra.edit. The model
      // supplies NONE of it.
      // Terminal on purpose (an edit COMMAND with no edit threaded). The QUESTION
      // form ("Should we update the mission this year?") never reaches here now, the
      // `isStateQuestion` guard on match() sends it to assist.
      const input = readEditInput(args);
      if (!input) {
        return abstainDraft(
          renderEditText({ kind: 'missing_rationale' }) +
            ' Tell me the field, the new value, the reason, and a source.',
        );
      }

      const current: MissionEditCurrent = await port.loadMissionField(input);
      const decision: EditGateDecision = evaluateEditGate(input, current);

      // Every non-editable decision abstains (no write). The reason routes the human
      // (add a rationale / a source / confirm an override). Abstain over fabricate.
      const abstainReason = editAbstainReason(decision);
      if (abstainReason || decision.kind !== 'editable' || !current.rowId) {
        return abstainDraft(abstainReason ?? renderEditText(decision));
      }

      // Editable: STAGE the single-field write. The factual claim (the revised field)
      // carries the supplied source citation(s). The loop emits a `completed` envelope
      // carrying this draftAction and writes nothing; the actual UPDATE is performed by
      // `commit()`, invoked from the entrypoint action.
      const payload = buildEditPayload(input, current.rowId);
      return {
        text: renderEditText(decision),
        reasoningSummary: null,
        citations: input.citations,
        assertedClaims: MISSION_EDIT_CONTRACT.factualClaims,
        taskActions: [],
        draftAction: payloadToDraftAction(payload, input.citations),
        abstained: null,
      };
    },

    // Governed write: run the single gated content-table UPDATE + ONE audit row via the
    // port. Invoked by the entrypoint `mission_edit` action (NOT by the chat loop,
    // which stages this class). The port UPDATEs one field (firing the revision
    // trigger); it NEVER inserts mission_ledger_revisions directly.
    async commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      const payload = draftActionToEditPayload(draft.draftAction);
      if (payload) {
        await port.applyMissionEdit(payload);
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
