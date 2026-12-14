/**
 * Tell a person their background task ended (Edge / Deno runtime). Phil background tasks, C2.
 * Called by the `agent_task` handler once the task row is final; never part of the task's own
 * success.
 *
 * Order: `planAgentTaskNotice` decides (every end is worth a notice). One inbox row for the
 * owner, `source_kind = 'system'` with the task id as `source_id`, idempotent on `agent:<id>`,
 * and, when the person chose text or email for this task (`action`), one `phil_notify` job that
 * decides delivery under their prefs, quiet hours, cap and consent. The `agent_tasks` org flag
 * gates the whole engine upstream, so this writes the inbox row without reading `PHIL_NOTIFY`;
 * the delivery job still honours it. Every failure is logged and swallowed: a notice that
 * could not be written never turns a finished task into a failed one. No `any`, no em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { type FinishedAgentTask, planAgentTaskNotice, type RunNotice } from './notifyPolicy.ts';
import { enqueueNotify, insertNotice, type NotifyScope } from './notifyStore.ts';

export interface AgentTaskNoticeInput extends FinishedAgentTask {
  nonprofitId: string;
  /** The person who started the task. */
  userId: string;
}

export type AgentTaskNoticeOutcome = 'inbox' | 'queued' | 'skipped' | 'failed';

export type AgentTaskNotifier = (input: AgentTaskNoticeInput) => Promise<AgentTaskNoticeOutcome>;

/** The two writes, so tests can fake them without a database. */
export interface AgentTaskNoticeWrites {
  insert(
    target: NotifyScope & { sourceKind: 'system'; sourceId: string },
    notice: RunNotice,
  ): Promise<string | null>;
  enqueue(
    scope: NotifyScope,
    noticeId: string,
    at: Date,
  ): Promise<'queued' | 'duplicate' | 'failed'>;
}

export function agentTaskNoticeWrites(client: SupabaseClient): AgentTaskNoticeWrites {
  return {
    insert: (target, notice) => insertNotice(client, target, notice),
    enqueue: (scope, noticeId, at) => enqueueNotify(client, scope, noticeId, at),
  };
}

export function createAgentTaskNotifier(
  writes: AgentTaskNoticeWrites,
  now: () => Date = () => new Date(),
): AgentTaskNotifier {
  return async (input) => {
    const notice = planAgentTaskNotice(input);
    if (!notice) return 'skipped';
    try {
      const scope = { nonprofitId: input.nonprofitId, userId: input.userId };
      const id = await writes.insert(
        { ...scope, sourceKind: 'system', sourceId: input.taskId },
        notice,
      );
      if (!id) {
        console.warn('[agent-task-notify] notice not written', input.taskId);
        return 'failed';
      }
      if (notice.urgency === 'info') return 'inbox';
      const queued = await writes.enqueue(scope, id, now());
      if (queued === 'failed') {
        console.warn('[agent-task-notify] delivery not queued', id);
        return 'failed';
      }
      return 'queued';
    } catch (err) {
      console.warn('[agent-task-notify] notifier failed', err instanceof Error ? err.message : err);
      return 'failed';
    }
  };
}
