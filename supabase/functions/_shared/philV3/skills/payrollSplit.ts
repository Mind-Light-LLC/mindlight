/**
 * Phil payroll_split skill (Edge / Deno runtime).
 *
 * Read-only "Show payroll split": Finance-green surface + navigate to Overhead.
 * Never cuts paychecks. Never moves cash.
 */

import { PAYROLL_SPLIT_CONTRACT } from './contracts.generated.ts';
import type {
  Skill,
  SkillCommit,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import {
  buildPayrollSplitSurface,
  matchesPayrollSplitIntent,
  PAYROLL_SPLIT_FAILED_TEXT,
} from './payrollSplit.io.ts';
import { PayrollSplitPortError, type PayrollSplitPort } from './payrollSplit.port.ts';

function abstainDraft(reason: string, recoverable = false): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason, recoverable },
  };
}

export function createPayrollSplitSkill(port: PayrollSplitPort): Skill {
  return {
    contract: PAYROLL_SPLIT_CONTRACT,

    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesPayrollSplitIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      let rows;
      try {
        rows = await port.loadPayrollAllocations({
          nonprofitId: args.message.nonprofitId,
          limit: 40,
        });
      } catch (err) {
        if (err instanceof PayrollSplitPortError) {
          return abstainDraft(PAYROLL_SPLIT_FAILED_TEXT);
        }
        throw err;
      }

      const built = buildPayrollSplitSurface(rows);
      return {
        text: built.text,
        reasoningSummary: null,
        citations: built.citations,
        assertedClaims: [],
        taskActions: built.taskActions,
        draftAction: {
          kind: 'payroll_split',
          rowCount: rows.length,
        },
        blocks: built.blocks,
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
