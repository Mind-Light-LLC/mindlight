/**
 * Phil background tasks: the reads and writes, over a SERVICE-ROLE client (Edge / Deno).
 *
 * The task row is looked up by id only, then the handler compares its org and owner with the
 * job row, so a payload can never point the worker at another organization's task. `finish` only
 * changes a queued or running row: a task that already ended stays as it ended, whichever job
 * gets there second. No `any`, no em dashes.
 */

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import type {
  AgentTaskEnqueueInput,
  AgentTaskEnqueueResult,
  AgentTaskFinish,
  AgentTaskRow,
  AgentTaskStatus,
  AgentTaskStore,
} from './types.ts';

const TASK_COLUMNS =
  'id, nonprofit_id, user_id, title, kind, instructions, allowed_actions, status, steps_total, steps_done, notify, job_id, stop_requested_at, started_at, deleted_at';

const STATUSES: readonly AgentTaskStatus[] = ['queued', 'running', 'done', 'failed', 'stopped'];
const LIVE: AgentTaskStatus[] = ['queued', 'running'];

function rec(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function strOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function int(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : 0;
}

/** Map one row; exported for tests. An unknown status reads as ended so nothing runs it. */
export function agentTaskRowFrom(data: unknown): AgentTaskRow | null {
  const row = rec(data);
  const id = str(row.id);
  if (!id) return null;
  const status = STATUSES.find((s) => s === row.status) ?? 'failed';
  return {
    id,
    nonprofit_id: str(row.nonprofit_id),
    user_id: str(row.user_id),
    title: str(row.title),
    kind: str(row.kind),
    instructions: str(row.instructions),
    allowed_actions: Array.isArray(row.allowed_actions)
      ? row.allowed_actions.filter((a): a is string => typeof a === 'string')
      : [],
    status,
    steps_total: int(row.steps_total),
    steps_done: int(row.steps_done),
    notify: rec(row.notify),
    job_id: strOrNull(row.job_id),
    stop_requested_at: strOrNull(row.stop_requested_at),
    started_at: strOrNull(row.started_at),
    deleted_at: strOrNull(row.deleted_at),
  };
}

export function createAgentTaskStore(db: SupabaseClient): AgentTaskStore {
  return {
    async loadTask(taskId) {
      const { data, error } = await db
        .from('phil_agent_tasks')
        .select(TASK_COLUMNS)
        .eq('id', taskId)
        .maybeSingle();
      if (error) throw new Error(`phil_agent_tasks read failed: ${error.message}`);
      return agentTaskRowFrom(data);
    },

    async markRunning(taskId, jobId, startedAt) {
      const { error } = await db
        .from('phil_agent_tasks')
        .update({
          status: 'running',
          job_id: jobId,
          ...(startedAt ? { started_at: startedAt } : {}),
        })
        .eq('id', taskId)
        .in('status', LIVE);
      if (error) throw new Error(`phil_agent_tasks start failed: ${error.message}`);
    },

    async setStepsDone(taskId, stepsDone) {
      const { error } = await db
        .from('phil_agent_tasks')
        .update({ steps_done: stepsDone })
        .eq('id', taskId)
        .in('status', LIVE);
      if (error) throw new Error(`phil_agent_tasks progress failed: ${error.message}`);
    },

    async finish(taskId, fields: AgentTaskFinish) {
      const { error } = await db
        .from('phil_agent_tasks')
        .update({
          status: fields.status,
          steps_done: fields.stepsDone,
          result_summary: fields.resultSummary,
          result: fields.result,
          needs_review_count: fields.needsReviewCount,
          finished_at: fields.finishedAt,
        })
        .eq('id', taskId)
        .in('status', LIVE);
      if (error) throw new Error(`phil_agent_tasks finish failed: ${error.message}`);
    },

    async enqueue(input: AgentTaskEnqueueInput): Promise<AgentTaskEnqueueResult> {
      const { data, error } = await db
        .from('phil_jobs')
        .insert({
          nonprofit_id: input.nonprofitId,
          user_id: input.userId,
          job_type: input.kind,
          status: 'pending',
          lane: 'worker',
          payload: input.payload,
          idempotency_key: input.idempotencyKey,
          run_after: input.runAfter.toISOString(),
        })
        .select('id')
        .single();
      // uq_phil_jobs_idempotency: this tick is already queued.
      if (error?.code === '23505') return { status: 'duplicate' };
      if (error) return { status: 'failed', reason: error.message };
      return { status: 'queued', jobId: str(rec(data).id) };
    },
  };
}
