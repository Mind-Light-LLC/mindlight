/**
 * One honest status sentence for a promise (Phil v1, workstream C2). Pure.
 *
 * Built only from the ledger row and its owning job's state, never from free
 * model text, so "your import is running" can only be said while a job is in
 * fact running. No `any`, no em dashes.
 */

import type { PhilPromise, PromiseJobState } from './types.ts';

/** What the work is called in a status sentence, by promise kind. Domain wording. */
const WORK_NOUN: Readonly<Record<string, string>> = {
  connector_import: 'The import',
  donor_import: 'The import',
  report: 'The report',
  follow_up: 'The follow-up',
};

function workNoun(kind: string): string {
  return WORK_NOUN[kind] ?? 'The work';
}

function stripEnd(text: string): string {
  return text.trim().replace(/[.!\s]+$/u, '');
}

/** "I will tell you when X" becomes "I said I would tell you when X." */
export function saidClause(statement: string): string {
  const s = stripEnd(statement);
  const match = /^(?:I will|I'll|I’ll)\s+(.+)$/iu.exec(s);
  if (match) return `I said I would ${match[1]}.`;
  return `I said: "${s}."`;
}

function progressNote(job: PromiseJobState): string {
  const p = job.progress;
  if (!p || !(p.total > 0)) return '';
  const done = Math.max(0, Math.min(Math.trunc(p.done), Math.trunc(p.total)));
  return ` (${done} of ${Math.trunc(p.total)} so far)`;
}

function jobClause(promise: PhilPromise, job: PromiseJobState | null | undefined): string {
  const noun = workNoun(promise.kind);
  if (!job) {
    return promise.ownerJobId
      ? `I cannot see the state of ${noun.toLowerCase()} right now.`
      : `Nothing is working on it yet.`;
  }
  switch (job.status) {
    case 'pending':
      return `${noun} is queued.`;
    case 'processing':
      return `${noun} is running${progressNote(job)}.`;
    case 'awaiting_approval':
      return `${noun} is waiting on your approval.`;
    case 'completed':
      // The owning link finished but the promise is still open: a continuation carries it.
      return `${noun} is still going.`;
    case 'failed':
      return `${noun} stopped with an error.`;
    case 'cancelled':
      return `${noun} was cancelled.`;
  }
}

function isOverdue(promise: PhilPromise, now: Date): boolean {
  if (!promise.dueAt) return false;
  const due = Date.parse(promise.dueAt);
  return Number.isFinite(due) && due < now.getTime();
}

export function promiseStatusSentence(
  promise: PhilPromise,
  job?: PromiseJobState | null,
  options: { now?: Date } = {},
): string {
  const said = saidClause(promise.statement);
  switch (promise.status) {
    case 'kept':
      return `${said} That is done.`;
    case 'broken':
      return `${said} I could not finish it.`;
    case 'cancelled':
      return `${said} That was cancelled.`;
    case 'open': {
      const late = isOverdue(promise, options.now ?? new Date())
        ? ' It is past the time I gave.'
        : '';
      return `${said} ${jobClause(promise, job)}${late}`;
    }
  }
}
