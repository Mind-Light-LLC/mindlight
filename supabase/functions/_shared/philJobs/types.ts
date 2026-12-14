/**
 * Phil job queue contract (Edge / Deno runtime).
 *
 * `public.phil_jobs` is the one durable queue for Phil work that must outlive an
 * HTTP request (20261007040427_phil_jobs_queue.sql). Status words are the table's
 * own: pending = queued, processing = running, completed = succeeded, failed,
 * cancelled, awaiting_approval (output staged as a phil_work_items row).
 *
 * Only the worker lane is ever claimed, and only service_role can enqueue to it
 * or call the claim, heartbeat and finish functions. Pure types, no I/O, no `any`.
 */

export type PhilJobStatus =
  'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'awaiting_approval';

/** The columns the worker reads off a claimed row. */
export interface PhilJob {
  id: string;
  nonprofit_id: string;
  user_id: string;
  job_type: string;
  status: PhilJobStatus;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
  created_at: string;
}

/** What a handler reports while it runs; written to `phil_jobs.progress`. */
export interface PhilJobProgress {
  done: number;
  total: number;
  message: string;
}

/** The single result of one attempt. */
export type PhilJobOutcome =
  | { kind: 'succeeded'; result: Record<string, unknown> }
  | { kind: 'awaiting_approval'; result: Record<string, unknown> }
  | { kind: 'failed'; error: string; retryable: boolean };

export interface PhilJobContext {
  job: PhilJob;
  /** Aborted when the handler's own time budget runs out. */
  signal: AbortSignal;
  /** Heartbeat with progress. False means the lease is lost: stop working. */
  reportProgress(progress: PhilJobProgress): Promise<boolean>;
  now(): Date;
}

export interface PhilJobHandler {
  kind: string;
  /** Wall-clock budget for one attempt, in milliseconds. */
  budgetMs: number;
  run(ctx: PhilJobContext): Promise<PhilJobOutcome>;
}

/** Queue operations, one per SQL function. Real impl in phil-job-worker/lib/queueOps.ts. */
export interface PhilJobQueueOps {
  claim(worker: string, kinds: string[], limit: number, leaseSeconds: number): Promise<PhilJob[]>;
  heartbeat(
    id: string,
    worker: string,
    progress: PhilJobProgress,
    leaseSeconds: number,
  ): Promise<boolean>;
  /** Returns the new status, or null when the lease was lost. */
  finish(input: {
    id: string;
    worker: string;
    outcome: PhilJobOutcome['kind'];
    result: Record<string, unknown> | null;
    error: string | null;
    retryAfterSeconds: number | null;
  }): Promise<PhilJobStatus | null>;
}
