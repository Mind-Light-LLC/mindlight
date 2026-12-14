/**
 * Phil surface_edit skill (Edge / Deno runtime).
 *
 * A `commits_on_approve` skill that turns an add-a-tool COMMAND spoken inside a
 * program workspace into a STAGED `program-surface-edit`: one module from the
 * CLOSED `program_surface_v1` set, with a grounded or default title. It makes
 * NO model call: the predicate, the extraction, and the renderers are
 * deterministic (`surfaceEdit.io.ts`), so nothing outside the closed set can
 * ever be proposed and nothing absent from the sentence is invented.
 *
 * Flow:
 *   - `run()` reads the open program from `ctx.extra.programId` (resolved and
 *     uuid-bounded by the ingress; NEVER model output). Absent, it ASKS the
 *     user to open the program (a plain completed turn; no stage, no claims).
 *   - With a program but no groundable tool kind, it ASKS which kind.
 *   - Otherwise it STAGES `{ programId, module: { type, title } }` on
 *     `draftAction` (`action: 'program-surface-edit'`). The text is a RESULT
 *     LINE; the conversational prose rides the staged card
 *     (`draftAction.prose`). core.ts stages `commits_on_approve` skills and
 *     never auto-calls `commit()`.
 *   - Approval executes CLIENT-SIDE via the governed `program-surface-edit`
 *     assistant action, which reloads the row, rebuilds the module through
 *     `createProgramSurfaceModule`, revalidates through
 *     `parseProgramSurfaceV1`, and updates through the authenticated
 *     manage-programs door. This skill must never be the thing that writes.
 *
 * Consumes nothing from the spine (pure predicate + extraction). No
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
import {
  extractSurfaceModuleCandidate,
  extractSurfaceModuleCandidates,
  matchesSurfaceEditIntent,
  renderSurfaceEditLine,
  renderSurfaceEditProse,
  SURFACE_EDIT_KIND_ASK,
  SURFACE_EDIT_PROGRAM_ASK,
} from './surfaceEdit.io.ts';
import { SURFACE_EDIT_CONTRACT } from './contracts.generated.ts';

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

/** The surface_edit staged-recompose skill. Pure; no port, no provider. */
export function createSurfaceEditSkill(): Skill {
  return {
    contract: SURFACE_EDIT_CONTRACT,

    // Pure predicate: an add-a-tool COMMAND aimed at an existing program's
    // surface. Creates, questions, and other record nouns stand down. No I/O.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesSurfaceEditIntent(message.text);
    },

    run(args: SkillRunArgs): Promise<SkillDraft> {
      // The target is the OPEN program, resolved server-side by the ingress
      // and uuid-bounded there. Model output never picks the target org or row.
      const programId =
        typeof args.ctx.extra?.programId === 'string' ? args.ctx.extra.programId.trim() : '';
      if (programId.length === 0) return Promise.resolve(askDraft(SURFACE_EDIT_PROGRAM_ASK));

      const candidate = extractSurfaceModuleCandidate(args.message.text);
      if (!candidate.type) return Promise.resolve(askDraft(SURFACE_EDIT_KIND_ASK));
      const allCandidates = extractSurfaceModuleCandidates(args.message.text).filter(
        (c): c is { type: NonNullable<typeof c.type>; title: string } => c.type !== null,
      );

      return Promise.resolve({
        text: renderSurfaceEditLine(candidate),
        reasoningSummary: null,
        // Staging the user's own request asserts no org fact, so this turn
        // carries no factual claims and needs no citations.
        citations: [],
        assertedClaims: [],
        taskActions: [],
        draftAction: {
          kind: 'surface_edit',
          action: 'program-surface-edit',
          programId,
          module: { type: candidate.type, title: candidate.title },
          modules: allCandidates.map((c) => ({ type: c.type, title: c.title })),
          prose: renderSurfaceEditProse(candidate),
        },
        abstained: null,
      });
    },

    /**
     * Pass-through: approval executes client-side via the governed
     * `program-surface-edit` assistant action. A server-side approve
     * entrypoint is a later slice; when it arrives it revalidates through the
     * same closed set.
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
