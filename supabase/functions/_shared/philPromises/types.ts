/**
 * Phil promise ledger contract (Edge / Deno runtime). Phil v1, workstream C1.
 *
 * `public.phil_promises` (20261013181826_phil_promises.sql) holds one row per
 * commitment Phil made to a person, owned by the phil_jobs row that will keep
 * it. Domain fact, not a model fact: a promise is a record about the org's
 * work, whatever model phrased it. Pure types, no I/O, no `any`.
 */

import type { PhilJobStatus } from '../philJobs/types.ts';

export type PromiseStatus = 'open' | 'kept' | 'broken' | 'cancelled';

export const PROMISE_STATUSES: readonly PromiseStatus[] = ['open', 'kept', 'broken', 'cancelled'];

/** One ledger row, camel-cased. */
export interface PhilPromise {
  id: string;
  nonprofitId: string;
  userId: string;
  threadId: string | null;
  statement: string;
  kind: string;
  dueAt: string | null;
  status: PromiseStatus;
  ownerJobId: string | null;
  keptAt: string | null;
  sourceTurnId: string | null;
  createdAt: string;
}

export interface RecordPromiseInput {
  nonprofitId: string;
  userId: string;
  statement: string;
  kind?: string;
  threadId?: string | null;
  dueAt?: string | null;
  ownerJobId?: string | null;
  sourceTurnId?: string | null;
}

/** The owning job's state, as the status sentence needs it. */
export interface PromiseJobState {
  status: PhilJobStatus;
  progress?: { done: number; total: number } | null;
}

/** Column filters the store issues; every value is an equality except `dueBefore`. */
export interface PromiseFilter {
  id?: string;
  nonprofitId?: string;
  ownerJobId?: string;
  status?: PromiseStatus;
  dueBefore?: string;
}

export interface PromiseRowPatch {
  status: PromiseStatus;
  kept_at: string | null;
}

export interface RowsResult {
  rows: Record<string, unknown>[];
  error: string | null;
}

/**
 * The narrow table client the store is written against. The live adapter
 * (live.ts) maps it onto a service-role supabase-js client; tests pass a fake.
 * Reads and updates only ever touch live rows (deleted_at is null).
 */
export interface PromiseRowsClient {
  insert(row: Record<string, unknown>): Promise<RowsResult>;
  update(filter: PromiseFilter, patch: PromiseRowPatch): Promise<RowsResult>;
  select(filter: PromiseFilter, limit: number): Promise<RowsResult>;
}

/** Given candidate `phil_jobs.id` values, returns the subset currently in `status = 'failed'`. */
export type FailedJobIdsLookup = (jobIds: readonly string[]) => Promise<Iterable<string>>;

export interface PromiseStore {
  recordPromise(input: RecordPromiseInput): Promise<PhilPromise>;
  /** Mark one open promise kept. Returns false when it was not open in that org. */
  keepPromise(promiseId: string, nonprofitId: string): Promise<boolean>;
  /** Mark one open promise broken. Returns false when it was not open in that org. */
  breakPromise(promiseId: string, nonprofitId: string): Promise<boolean>;
  /** Keep every open promise owned by the job, unless the result hands off (continued). */
  keepPromisesForJob(jobId: string, result: Record<string, unknown> | null): Promise<number>;
  /** Mark one open promise cancelled (a person declined the work). False when it was not open in that org. */
  cancelPromise(promiseId: string, nonprofitId: string): Promise<boolean>;
  /** Cancel every open promise the job owns in that org. Returns how many moved. */
  cancelPromisesForJob(jobId: string, nonprofitId: string): Promise<number>;
  /**
   * Find open promises with a non-null `ownerJobId` whose `phil_jobs` row has
   * `status = 'failed'` and mark those promises `broken`. Returns how many moved.
   */
  breakPromisesForFailedJobs(findFailedJobIds: FailedJobIdsLookup): Promise<number>;
  listOpenPromises(nonprofitId: string): Promise<PhilPromise[]>;
  /** Open promises past their due time, across orgs (a service-role sweep). */
  overduePromises(now: Date): Promise<PhilPromise[]>;
}
