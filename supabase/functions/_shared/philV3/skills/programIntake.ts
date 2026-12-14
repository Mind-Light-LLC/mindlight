/**
 * Phil program_intake skill (Edge / Deno runtime).
 *
 * A `commits_on_approve` skill that turns a create-a-program COMMAND into a
 * STAGED program draft, validated through the mirrored `PROGRAM_DRAFT_CONTRACT`
 * (the exact contract the Blueprint sheet runs, enforced verbatim by
 * `creation:mirror:check`), so Phil and the sheet can never disagree about what
 * a valid program is. It makes NO model call: extraction is deterministic and
 * nothing is invented, so an absent field stays an open question rather than a
 * guessed value.
 *
 * Flow:
 *   - `run()` extracts grounded fields from the ONE inbound sentence, validates
 *     them through the contract, and:
 *       - with no groundable name, ASKS (a plain completed turn with one
 *         question and one example; no stage, no claims),
 *       - otherwise STAGES `toCreateData(draft)` on `draftAction`
 *         (`action: 'program-create'`) with the still-open setup fields listed.
 *         The text is a RESULT LINE; the conversational prose rides the staged
 *         card (`draftAction.prose`). core.ts stages `commits_on_approve`
 *         skills and never auto-calls `commit()`.
 *   - Approval executes CLIENT-SIDE via the existing `program-create` assistant
 *     action (draft / approval / audit), which is why `commit()` here is a
 *     pass-through: there is no server-side approve entrypoint this wave, and
 *     this skill must never be the thing that writes.
 *
 * Consumes the spine and the creation contracts ONLY via `../mod.ts`. No
 * cross-runtime import. No `any`. No em dashes.
 */

import type {
  Skill,
  SkillCommit,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import { PROGRAM_DRAFT_CONTRACT, toCreateData } from '../mod.ts';
import {
  extractProgramDraftCandidate,
  INTAKE_NAME_ASK,
  matchesProgramIntakeIntent,
  missingRecommendedFields,
  renderStagedLine,
  renderStagedProse,
} from './programIntake.io.ts';
import { PROGRAM_INTAKE_CONTRACT } from './contracts.generated.ts';

/** A plain completed ask turn: no stage, no claims, no citations. */
function askDraft(text: string): SkillDraft {
  return {
    text,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: null,
  };
}

/** The program_intake staged-create skill. Pure; no port, no provider. */
export function createProgramIntakeSkill(): Skill {
  return {
    contract: PROGRAM_INTAKE_CONTRACT,

    // Pure predicate: a create-a-program COMMAND, or a direct reply to INTAKE_NAME_ASK.
    // Questions about creating, and creates of other record kinds, stand down.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesProgramIntakeIntent(message.text, message.history);
    },

    run(args: SkillRunArgs): Promise<SkillDraft> {
      const candidate = extractProgramDraftCandidate(args.message.text, args.message.history);
      if (!candidate.name) return Promise.resolve(askDraft(INTAKE_NAME_ASK));

      const result = PROGRAM_DRAFT_CONTRACT.validate({
        name: candidate.name,
        description: candidate.description ?? null,
        category: candidate.category,
        frequency: candidate.frequency,
        status: 'planning',
        kpis: candidate.kpiTarget ? { targets: [candidate.kpiTarget] } : null,
      });
      // The only checked constraint a grounded candidate can trip is the name,
      // and that was handled above; anything else means the extractor produced
      // an out-of-contract value, which must fall back to the ask, not stage.
      if ('issues' in result) return Promise.resolve(askDraft(INTAKE_NAME_ASK));

      const draft = result.draft;
      const missing = missingRecommendedFields(draft);

      return Promise.resolve({
        text: renderStagedLine(draft, missing),
        reasoningSummary: null,
        // A stage of the user's own stated values asserts no org fact, so this
        // turn carries no factual claims and needs no citations.
        citations: [],
        assertedClaims: [],
        taskActions: [],
        draftAction: {
          kind: 'program_intake',
          action: 'program-create',
          // The payload carries the user's own sentence beside the contract
          // fields (bounded; the create handler rebuilds the row from known
          // keys only, so it never reaches a column): the client's
          // deterministic tool proposer reads `payload.sourceText` at approval
          // so the composed starting surface can key on words the contract
          // fields do not carry ("volunteers pack Thursdays"). The card's
          // display and the approval's write derive from the same text.
          payload: { ...toCreateData(draft), sourceText: args.message.text.slice(0, 600) },
          missing,
          prose: renderStagedProse(draft, missing),
        },
        abstained: null,
      });
    },

    /**
     * Pass-through: approval executes client-side via the `program-create`
     * assistant action. A server-side approve entrypoint is a later slice; when
     * it arrives it re-validates through the same mirrored contract.
     */
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: draft.taskActions ?? [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks ?? [],
      });
    },
  };
}
