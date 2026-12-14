/**
 * Phil finance_coding_queue skill (Edge / Deno runtime).
 *
 * Read-only answer to "What needs coding?": Finance-green surface of Inbox rows
 * plus a navigate TaskAction to Spending › Inbox. Never moves cash.
 */

import { FINANCE_CODING_QUEUE_CONTRACT } from './contracts.generated.ts';
import type {
  Skill,
  SkillCommit,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import {
  buildCodingQueueSurface,
  FINANCE_CODING_QUEUE_FAILED_TEXT,
  matchesFinanceCodingQueueIntent,
} from './financeCodingQueue.io.ts';
import {
  FinanceCodingQueuePortError,
  type FinanceCodingQueuePort,
} from './financeCodingQueue.port.ts';

const CODING_QUEUE_CLAIM = 'coding_queue';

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

export function createFinanceCodingQueueSkill(port: FinanceCodingQueuePort): Skill {
  return {
    contract: FINANCE_CODING_QUEUE_CONTRACT,

    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesFinanceCodingQueueIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      let rows;
      try {
        rows = await port.loadUncodedExpenses({
          nonprofitId: args.message.nonprofitId,
          limit: 40,
        });
      } catch (err) {
        if (err instanceof FinanceCodingQueuePortError) {
          return abstainDraft(FINANCE_CODING_QUEUE_FAILED_TEXT);
        }
        throw err;
      }

      const built = buildCodingQueueSurface(rows);
      return {
        text: built.text,
        reasoningSummary: null,
        citations: built.citations,
        assertedClaims: built.citations.length > 0 ? [CODING_QUEUE_CLAIM] : [],
        taskActions: built.taskActions,
        draftAction: {
          kind: 'finance_coding_queue',
          inboxCount: built.citations.length,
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
