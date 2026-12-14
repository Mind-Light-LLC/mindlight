/**
 * Client callers for the `phil` approve and undo actions (thread 3, behind
 * `phil.action_receipts`).
 *
 * - `approve-staged-write`: a person's Approve click on a write Phil staged in
 *   chat. The server re-checks the JWT, membership, the org flag, the payload
 *   schema, one approval per staged action id, the role tier and the human
 *   write gate, then returns a receipt.
 * - `undo-write`: reverses that write (it cancels the event, never deletes it)
 *   while the server's 2-minute window is open, for the approver only.
 *
 * The result types mirror the Edge originals in
 * `supabase/functions/phil/lib/{approvedWriteAction,undoWriteAction}.ts` on
 * purpose: there is no cross-runtime import between `src/` and
 * `supabase/functions/`. Keep them in step.
 *
 * The server owns every check and the undo window. These readers only
 * normalize what came back, and an unreadable shape fails closed (never a
 * false "created" or "undone").
 *
 * No `any`. No em dashes.
 */

import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import { PHIL_SUPABASE_FUNCTION } from './philSupabaseFunctionNames';

/** The writes the server lets a person approve in chat. Every other write stays blocked. */
export const PHIL_APPROVABLE_WRITE_ACTIONS: ReadonlySet<string> = new Set([
  'event-create',
  'program-create',
  'member-task-assign',
  'campaign-create',
  'volunteer-opportunity-create',
]);

export function isPhilApprovableWriteAction(name: string): boolean {
  return PHIL_APPROVABLE_WRITE_ACTIONS.has(name.trim());
}

export interface PhilApproveStagedWriteParams {
  nonprofitId: string;
  writeAction: string;
  /** The staged action's own id; the server allows one approval per id. */
  stagedActionId: string;
  payload: Record<string, unknown>;
  conversationId?: string | null;
  runId?: string | null;
}

export interface PhilUndoWriteParams {
  nonprofitId: string;
  /** Full id of the approved-write audit row (`auditRecordId` on the receipt). */
  auditRecordId: string;
}

/** What a committed approval returned, read from the server's receipt. */
export interface PhilApprovedWriteReceipt {
  writeAction: string;
  recordId: string;
  /** In-app link to the record's workspace (no per-event link exists yet). */
  recordLink: string;
  /** Short audit id for people. */
  auditId: string;
  /** Full audit row id; `undo-write` takes this. */
  auditRecordId: string;
  /** Server clock, ISO. The UI countdown is display only. */
  undoUntil: string;
  undoWindowSeconds: number;
  message: string;
}

/** A refusal or failure, in the server's own words when it gave any. */
export interface PhilWriteRefusal {
  ok: false;
  reason: string;
  message: string;
}

export type PhilApproveWriteOutcome =
  { ok: true; receipt: PhilApprovedWriteReceipt } | PhilWriteRefusal;

export type PhilUndoWriteOutcome =
  { ok: true; message: string; auditId: string | null } | PhilWriteRefusal;

/** Narrows an outcome to its refusal (works without strict null checks). */
export function isPhilWriteRefusal(
  outcome: PhilApproveWriteOutcome | PhilUndoWriteOutcome,
): outcome is PhilWriteRefusal {
  return outcome.ok === false && 'reason' in outcome;
}

const UNREADABLE = 'Phil returned an unexpected response.';

/** Undo refusals worth retrying: the server could not check, or the call never landed. */
export const PHIL_UNDO_RETRYABLE_REASONS: ReadonlySet<string> = new Set([
  'check_failed',
  'transport_error',
  'unreadable',
]);

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asRecord(data: unknown): Record<string, unknown> | null {
  return typeof data === 'object' && data !== null && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

/** The exact `api.invoke` body for `approve-staged-write`; optional context only when set. */
export function buildApproveStagedWriteArgs(
  params: PhilApproveStagedWriteParams,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    action: 'approve-staged-write',
    nonprofitId: params.nonprofitId,
    writeAction: params.writeAction,
    stagedActionId: params.stagedActionId,
    payload: params.payload,
  };
  if (params.conversationId) body.conversationId = params.conversationId;
  if (params.runId) body.runId = params.runId;
  return body;
}

export function buildUndoWriteArgs(params: PhilUndoWriteParams): Record<string, unknown> {
  return {
    action: 'undo-write',
    nonprofitId: params.nonprofitId,
    auditRecordId: params.auditRecordId,
  };
}

/** Read an `approve-staged-write` result. Committed only with every receipt field present. */
export function readApproveStagedWriteResult(data: unknown): PhilApproveWriteOutcome {
  const d = asRecord(data);
  if (!d) return { ok: false, reason: 'unreadable', message: UNREADABLE };
  const message = text(d.message);
  const record = asRecord(d.record);
  const receipt = {
    writeAction: text(d.writeAction),
    recordId: text(record?.id) || text(d.id),
    recordLink: text(record?.link),
    auditId: text(d.auditId),
    auditRecordId: text(d.auditRecordId),
    undoUntil: text(d.undoUntil),
  };
  const complete = Object.values(receipt).every((v) => v.length > 0);
  if (d.committed === true && complete && !Number.isNaN(Date.parse(receipt.undoUntil))) {
    const seconds = typeof d.undoWindowSeconds === 'number' ? d.undoWindowSeconds : 120;
    return { ok: true, receipt: { ...receipt, undoWindowSeconds: seconds, message } };
  }
  return {
    ok: false,
    reason: text(d.reason) || (d.committed === true ? 'unreadable' : 'not_committed'),
    message: message || UNREADABLE,
  };
}

/** Read an `undo-write` result. A refusal keeps the server's own words. */
export function readUndoWriteResult(data: unknown): PhilUndoWriteOutcome {
  const d = asRecord(data);
  if (!d) return { ok: false, reason: 'unreadable', message: UNREADABLE };
  const message = text(d.message);
  if (d.undone === true) {
    return { ok: true, message, auditId: text(d.auditId) || null };
  }
  return { ok: false, reason: text(d.reason) || 'not_undone', message: message || UNREADABLE };
}

function transportFailure(error: Error | null, fallback: string) {
  return {
    ok: false as const,
    reason: 'transport_error',
    message: error?.message?.trim() || fallback,
  };
}

/** Approve, then normalize. A transport fault is not a refusal: the write may have landed. */
export async function approveStagedWrite(
  params: PhilApproveStagedWriteParams,
): Promise<PhilApproveWriteOutcome> {
  const res: ApiResponse = await api.invoke(
    PHIL_SUPABASE_FUNCTION,
    buildApproveStagedWriteArgs(params),
  );
  if (res.error) {
    return transportFailure(
      res.error,
      'Phil could not confirm this. Check Events before you approve again.',
    );
  }
  return readApproveStagedWriteResult(res.data);
}

export async function undoApprovedWrite(
  params: PhilUndoWriteParams,
): Promise<PhilUndoWriteOutcome> {
  const res: ApiResponse = await api.invoke(PHIL_SUPABASE_FUNCTION, buildUndoWriteArgs(params));
  if (res.error) return transportFailure(res.error, 'Could not reach Phil to undo. Try again.');
  return readUndoWriteResult(res.data);
}

/** Composed into the canonical `intelligenceApi`. */
export function intelligenceApiPhilApprovedWriteMethods() {
  return {
    philApproveStagedWrite: approveStagedWrite,
    philUndoWrite: undoApprovedWrite,
  };
}
