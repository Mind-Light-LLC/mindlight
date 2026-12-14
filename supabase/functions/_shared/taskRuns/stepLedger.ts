/**
 * The live step ledger over a SERVICE-ROLE client (Edge / Deno runtime).
 *
 * Table: public.task_run_steps (20261019181645). Service role is its only
 * reader and writer; every query is filtered by the org the handler resolved
 * from the install row, never from a request body or model output.
 *
 * Reads must succeed before a task starts. Checkpoint write failures remain
 * retryable, so the next attempt reads the saved result before continuing.
 * No `any`, no em dashes.
 */

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import {
  type BeginStep,
  type StepLedger,
  StepPersistenceError,
  type StepRow,
  type StepStatus,
} from './steps.ts';

const TABLE = 'task_run_steps';
const LIST_CAP = 200;

function asStatus(value: unknown): StepStatus | null {
  return value === 'started' || value === 'succeeded' || value === 'cancelled' ? value : null;
}

function toRow(raw: unknown): StepRow | null {
  if (raw === null || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const status = asStatus(r.status);
  if (
    status === null ||
    typeof r.step_index !== 'number' ||
    typeof r.tool !== 'string' ||
    typeof r.idempotency_key !== 'string'
  ) {
    return null;
  }
  return {
    stepIndex: r.step_index,
    tool: r.tool,
    idempotencyKey: r.idempotency_key,
    status,
    result: r.result ?? null,
  };
}

export function createLiveStepLedger(db: SupabaseClient): StepLedger {
  return {
    async list(nonprofitId, runKey) {
      const { data, error } = await db
        .from(TABLE)
        .select('step_index, tool, idempotency_key, status, result')
        .eq('nonprofit_id', nonprofitId)
        .eq('run_key', runKey)
        .is('deleted_at', null)
        .order('step_index', { ascending: true })
        .limit(LIST_CAP);
      if (error) throw new Error(`task_run_steps read failed: ${error.code ?? error.message}`);
      return (Array.isArray(data) ? data : [])
        .map(toRow)
        .filter((row): row is StepRow => row !== null);
    },

    async begin(step: BeginStep) {
      // A repeat of the same key is a no-op. A different key at the same index
      // hits task_run_steps_run_index_unique and throws: the run would fork.
      const { error } = await db.from(TABLE).upsert(
        {
          nonprofit_id: step.nonprofitId,
          run_key: step.runKey,
          step_index: step.stepIndex,
          tool: step.tool,
          args_hash: step.argsHash,
          idempotency_key: step.idempotencyKey,
          job_id: step.jobId,
          status: 'started',
        },
        { onConflict: 'nonprofit_id,idempotency_key', ignoreDuplicates: true },
      );
      if (error) {
        throw new StepPersistenceError(
          `task_run_steps begin failed: ${error.code ?? error.message}`,
        );
      }
    },

    async complete(nonprofitId, idempotencyKey, result) {
      const { data, error } = await db
        .from(TABLE)
        .update({ status: 'succeeded', result, completed_at: new Date().toISOString() })
        .eq('nonprofit_id', nonprofitId)
        .eq('idempotency_key', idempotencyKey)
        .eq('status', 'started')
        .is('deleted_at', null)
        .select('id');
      if (error) {
        throw new StepPersistenceError(
          `task_run_steps complete failed: ${error.code ?? error.message}`,
        );
      }
      const row: unknown = Array.isArray(data) && data.length === 1 ? data[0] : null;
      if (
        row === null ||
        typeof row !== 'object' ||
        !('id' in row) ||
        typeof row.id !== 'string' ||
        row.id.length === 0
      ) {
        throw new StepPersistenceError('task_run_steps completion did not persist one live row');
      }
    },

    async cancelFrom(nonprofitId, runKey, fromIndex) {
      const { data, error } = await db
        .from(TABLE)
        .update({ status: 'cancelled' })
        .eq('nonprofit_id', nonprofitId)
        .eq('run_key', runKey)
        .eq('status', 'started')
        .gte('step_index', fromIndex)
        .select('id');
      if (error) throw new Error(`task_run_steps cancel failed: ${error.code ?? error.message}`);
      return Array.isArray(data) ? data.length : 0;
    },
  };
}
