/**
 * Phil case_desk skill (Edge / Deno runtime).
 *
 * Read-only answer to "who needs me this morning" and "what is waiting in
 * verification" for the four-room product. Deterministic: the port reads, the pure
 * fold in `caseDesk.io.ts` ranks, and the answer cites the desk read. Never writes.
 * Offered only to orgs with `cases.card_grid` on (gated in `phil/lib/deps.ts`).
 */

import { CASE_DESK_CONTRACT } from './contracts.generated.ts';
import type {
  Skill,
  SkillCommit,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import {
  CASE_DESK_FAILED_TEXT,
  CASE_DESK_READ,
  CASE_DESK_UNAVAILABLE_TEXT,
  caseDeskCitation,
  caseDeskText,
  caseDeskViewFor,
  foldCaseDesk,
} from './caseDesk.io.ts';
import { type CaseDeskPort, CaseDeskPortError } from './caseDesk.port.ts';

function abstainDraft(reason: string): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason, recoverable: false },
  };
}

/** `now` is injectable so tests pin the date the desk is read for. */
export function createCaseDeskSkill(port: CaseDeskPort, now: () => Date = () => new Date()): Skill {
  return {
    contract: CASE_DESK_CONTRACT,

    match(message: SkillMessage, _session: SkillSession): boolean {
      return caseDeskViewFor(message.text) !== null;
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      // A specialist-tool call may not phrase it as a cue; triage is the default view.
      const view = caseDeskViewFor(args.message.text) ?? 'triage';
      const today = now().toISOString().slice(0, 10);
      let raw;
      try {
        raw = await port.loadCaseDesk({
          nonprofitId: args.message.nonprofitId,
          userId: args.message.userId,
          view,
          today,
        });
      } catch (err) {
        if (err instanceof CaseDeskPortError) return abstainDraft(CASE_DESK_FAILED_TEXT);
        throw err;
      }
      if (!raw.available) return abstainDraft(CASE_DESK_UNAVAILABLE_TEXT);
      const items = foldCaseDesk(raw, view, today);
      const citation = caseDeskCitation(view);
      return {
        text: caseDeskText(items, view, raw.scope),
        reasoningSummary: null,
        citations: [citation],
        assertedClaims: [CASE_DESK_READ],
        taskActions: [],
        draftAction: { kind: 'case_desk', view, count: items.length, scope: raw.scope },
        abstained: null,
      };
    },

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
