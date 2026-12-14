/**
 * Reads the approved-write results off a stored LAM receipt (`msg.lamExecution`)
 * for `PhilActionReceipt`. The receipt is persisted with the thread, so it is
 * read defensively: a step missing any field the receipt needs is dropped,
 * never half drawn.
 *
 * No `any`. No em dashes.
 */

import type { LamApprovedWriteResult } from '../lam/executor/taskActionRunnerDeps';

/** How long the undo window is, for the card's notice. Mirrors the server (2 minutes). */
export const PHIL_UNDO_WINDOW_MINUTES = 2;

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function readOne(raw: unknown): LamApprovedWriteResult | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const writeAction = str(r.writeAction);
  if (!writeAction) return null;
  if (r.outcome === 'refused') {
    const message = str(r.message);
    return message ? { outcome: 'refused', writeAction, reason: str(r.reason), message } : null;
  }
  if (r.outcome !== 'committed') return null;
  const fields = {
    title: str(r.title),
    recordId: str(r.recordId),
    recordLink: str(r.recordLink),
    auditId: str(r.auditId),
    auditRecordId: str(r.auditRecordId),
    undoUntil: str(r.undoUntil),
  };
  if (Object.values(fields).some((v) => v.length === 0)) return null;
  return { outcome: 'committed', writeAction, ...fields };
}

/** Every approved-write result on a stored receipt, in step order. */
export function readApprovedWrites(lamExecution: unknown): LamApprovedWriteResult[] {
  if (typeof lamExecution !== 'object' || lamExecution === null) return [];
  const steps = (lamExecution as { steps?: unknown }).steps;
  if (!Array.isArray(steps)) return [];
  const out: LamApprovedWriteResult[] = [];
  for (const step of steps) {
    if (typeof step !== 'object' || step === null) continue;
    const result = readOne((step as { approvedWrite?: unknown }).approvedWrite);
    if (result) out.push(result);
  }
  return out;
}

/** `/dashboard?tab=events` -> `events`; null for anything that is not an in-app tab link. */
export function dashboardTabOf(link: string): string | null {
  if (!link.startsWith('/dashboard')) return null;
  const query = link.split('?')[1] ?? '';
  const tab = new URLSearchParams(query).get('tab');
  return tab && /^[a-z0-9_-]+$/i.test(tab) ? tab : null;
}

/** The workspace name a record link opens, for the Open control. */
export function workspaceLabelOf(tab: string | null): string {
  if (!tab) return 'record';
  return tab.charAt(0).toUpperCase() + tab.slice(1);
}

/** Honest receipt headline for a committed or undone approved write. */
export function receiptHeadlineOf(writeAction: string, title: string, undone: boolean): string {
  if (undone) {
    return writeAction === 'program-create'
      ? `Undone. "${title}" is inactive.`
      : `Undone. "${title}" is cancelled.`;
  }
  if (writeAction === 'program-create') return `Done. "${title}" is in Programs.`;
  if (writeAction === 'member-task-assign') return `Done. "${title}" is assigned in Team.`;
  if (writeAction === 'campaign-create') return `Done. "${title}" is in Campaigns as a draft.`;
  if (writeAction === 'volunteer-opportunity-create') {
    return `Done. "${title}" is in Volunteers as a draft.`;
  }
  return `Done. "${title}" is in Events as a draft.`;
}
