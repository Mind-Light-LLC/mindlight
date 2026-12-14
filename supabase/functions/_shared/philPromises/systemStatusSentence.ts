/**
 * Deterministic status sentences across all four system state sources
 * (`task_runs`, `phil_jobs`, staged `phil_work_items`, and `phil_promises`)
 * plus unbacked status-sentence detection (Phil v1, workstream C2 & D2).
 *
 * Pure, zero I/O, no `any`, no em dashes.
 */

import { promiseStatusSentence } from './statusSentence.ts';
import type { PhilPromise, PromiseJobState } from './types.ts';

export type TaskRunStatus = 'delivered' | 'failed' | 'blocked' | 'awaiting_approval';

export interface TaskRunStatusInput {
  id: string;
  title?: string;
  status: TaskRunStatus;
  stagedCount?: number;
}

export type WorkItemStatus =
  'pending_approval' | 'approved' | 'rejected' | 'executed' | 'failed' | 'cancelled';

export interface WorkItemStatusInput {
  id: string;
  title: string;
  status: WorkItemStatus;
}

export interface JobStatusInput {
  id: string;
  kind: string;
  status: PromiseJobState['status'];
  progress?: { done: number; total: number } | null;
}

export type SystemStatusSourceKind = 'promise' | 'job' | 'work_item' | 'task_run';

export interface SystemStatusLine {
  text: string;
  sourceKind: SystemStatusSourceKind;
  sourceId: string;
}

export interface SystemStatusState {
  promises?: readonly PhilPromise[];
  jobsByPromiseId?: Readonly<Record<string, PromiseJobState | null | undefined>>;
  jobs?: readonly JobStatusInput[];
  workItems?: readonly WorkItemStatusInput[];
  taskRuns?: readonly TaskRunStatusInput[];
  now?: Date;
}

export interface UnbackedStatusCheckState {
  hasActiveJobOrSync: boolean;
  hasPendingApproval: boolean;
  hasCompletedRunOrSync: boolean;
  hasOpenPromise: boolean;
}

const WORK_NOUN: Readonly<Record<string, string>> = {
  connector_import: 'The import',
  donor_import: 'The import',
  report: 'The report',
  follow_up: 'The follow-up',
};

function workNoun(kind: string): string {
  return WORK_NOUN[kind] ?? 'The work';
}

function progressSuffix(progress: { done: number; total: number } | null | undefined): string {
  if (!progress || !(progress.total > 0)) return '';
  const total = Math.trunc(progress.total);
  const done = Math.max(0, Math.min(Math.trunc(progress.done), total));
  return ` (${done} of ${total} so far)`;
}

function stagedCountPhrase(stagedCount: number | undefined): string {
  if (!stagedCount || stagedCount <= 0) return '';
  const n = Math.trunc(stagedCount);
  return `${n} ${n === 1 ? 'item' : 'items'}`;
}

export function taskRunStatusSentence(run: TaskRunStatusInput): string {
  const cleanTitle = run.title?.trim();
  const label = cleanTitle ? `Task "${cleanTitle}"` : 'The task run';
  const staged = stagedCountPhrase(run.stagedCount);
  switch (run.status) {
    case 'delivered':
      return staged
        ? `${label} finished and staged ${staged} for your approval.`
        : `${label} finished and delivered its result.`;
    case 'awaiting_approval':
      return staged
        ? `${label} is waiting on your approval (${staged} staged).`
        : `${label} is waiting on your approval.`;
    case 'blocked':
      return `${label} is blocked and needs your input.`;
    case 'failed':
      return `${label} stopped with an error.`;
  }
}

export function workItemStatusSentence(item: WorkItemStatusInput): string {
  const cleanTitle = item.title.trim() || 'The staged item';
  switch (item.status) {
    case 'pending_approval':
      return `"${cleanTitle}" is waiting on your approval.`;
    case 'approved':
      return `"${cleanTitle}" is approved.`;
    case 'rejected':
      return `"${cleanTitle}" was declined.`;
    case 'executed':
      return `"${cleanTitle}" is complete.`;
    case 'failed':
      return `"${cleanTitle}" stopped with an error.`;
    case 'cancelled':
      return `"${cleanTitle}" was cancelled.`;
  }
}

export function jobStatusSentence(job: JobStatusInput): string {
  const noun = workNoun(job.kind);
  switch (job.status) {
    case 'pending':
      return `${noun} is queued.`;
    case 'processing':
      return `${noun} is running${progressSuffix(job.progress)}.`;
    case 'awaiting_approval':
      return `${noun} is waiting on your approval.`;
    case 'completed':
      return `${noun} is complete.`;
    case 'failed':
      return `${noun} stopped with an error.`;
    case 'cancelled':
      return `${noun} was cancelled.`;
  }
}

const ACTIVE_JOB_STATUSES: ReadonlySet<PromiseJobState['status']> = new Set([
  'pending',
  'processing',
  'awaiting_approval',
]);

export function renderSystemStatusSummary(state: SystemStatusState): {
  sentences: SystemStatusLine[];
  text: string;
} {
  const sentences: SystemStatusLine[] = [];
  const jobsById = new Map<string, JobStatusInput>();
  for (const job of state.jobs ?? []) {
    jobsById.set(job.id, job);
  }

  for (const promise of state.promises ?? []) {
    const mappedJob =
      state.jobsByPromiseId && Object.hasOwn(state.jobsByPromiseId, promise.id)
        ? state.jobsByPromiseId[promise.id]
        : promise.ownerJobId
          ? (jobsById.get(promise.ownerJobId) ?? null)
          : null;
    sentences.push({
      text: promiseStatusSentence(promise, mappedJob, { now: state.now }),
      sourceKind: 'promise',
      sourceId: promise.id,
    });
  }

  for (const job of state.jobs ?? []) {
    if (!ACTIVE_JOB_STATUSES.has(job.status)) continue;
    sentences.push({
      text: jobStatusSentence(job),
      sourceKind: 'job',
      sourceId: job.id,
    });
  }

  for (const item of state.workItems ?? []) {
    if (item.status !== 'pending_approval') continue;
    sentences.push({
      text: workItemStatusSentence(item),
      sourceKind: 'work_item',
      sourceId: item.id,
    });
  }

  for (const run of state.taskRuns ?? []) {
    sentences.push({
      text: taskRunStatusSentence(run),
      sourceKind: 'task_run',
      sourceId: run.id,
    });
  }

  return {
    sentences,
    text: sentences.map((line) => line.text).join(' '),
  };
}

const HEDGE_OR_NEGATION_RE =
  /\b(?:if|once|when you|after you|as soon as|until|unless|before you|would|could|should|might|may|not|never|no longer|unable|cannot|can't|won't|don't|doesn't|isn't|aren't|haven't|hasn't)\b/iu;

const ACTIVE_WORK_CLAIM_RE =
  /\b(?:is|are|am|we're|we are|I'm|I am)\s+(?:now\s+|currently\s+|already\s+|still\s+)?(?:drafting|importing|syncing|running|processing|queued|in progress|underway|building|generating|preparing)\b|\b(?:report|import|sync|task|job|draft)\s+(?:is|has been)\s+(?:now\s+|currently\s+)?(?:queued|drafting|running|in progress|underway|started)\b|\b(?:currently|now)\s+(?:importing|syncing|drafting|running|queued)\b/iu;

const PENDING_APPROVAL_CLAIM_RE =
  /\b(?:waiting (?:on|for) your approval|awaiting (?:your )?approval|staged for (?:your )?approval|ready for your approval|pending your approval)\b/iu;

const COMPLETED_WORK_CLAIM_RE =
  /\b(?:import|sync|report|task(?: run)?)\s+(?:is|has|have)\s+(?:now\s+|all\s+)?(?:completed|complete|finished|delivered|done)\b|\b(?:donors?|records?|contacts?)\s+(?:are|have been|were)\s+(?:all\s+|now\s+)?(?:imported|synced)\b/iu;

const OPEN_PROMISE_CLAIM_RE =
  /\b(?:I'll|I will|I’ll|I am going to|I'm going to)\s+(?:\w+\s+){0,3}(?:let you know|notify you|ping you|message you|follow up|update you|tell you|check back|send you)\b/iu;

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Returns any free-written status sentences in `text` whose corresponding
 * backing state boolean in `state` is false.
 */
export function findUnbackedStatusSentences(
  text: string,
  state: UnbackedStatusCheckState,
): string[] {
  const unbacked: string[] = [];
  for (const sentence of splitSentences(text)) {
    if (HEDGE_OR_NEGATION_RE.test(sentence)) continue;
    const unbackedActive = !state.hasActiveJobOrSync && ACTIVE_WORK_CLAIM_RE.test(sentence);
    const unbackedApproval = !state.hasPendingApproval && PENDING_APPROVAL_CLAIM_RE.test(sentence);
    const unbackedCompleted =
      !state.hasCompletedRunOrSync && COMPLETED_WORK_CLAIM_RE.test(sentence);
    const unbackedPromise = !state.hasOpenPromise && OPEN_PROMISE_CLAIM_RE.test(sentence);
    if (unbackedActive || unbackedApproval || unbackedCompleted || unbackedPromise) {
      unbacked.push(sentence);
    }
  }
  return unbacked;
}
