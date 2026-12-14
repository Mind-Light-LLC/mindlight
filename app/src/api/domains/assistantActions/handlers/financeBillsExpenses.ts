/**
 * Expense request handlers for the finance bills tools: submit, approve and reject a
 * staff spend request. Same contract as `financeBills.ts`: post-approval only, scoped
 * to the caller's organization, stale approvals refused.
 *
 * Approve and reject go through `record_finance_approval`, pinned to the revision
 * this handler read; the database refuses a direct status write. A rejection carries
 * its reason (the RPC requires a note). Nothing here reimburses anyone or moves money.
 *
 * No `any`. No em dashes.
 */

import type { AssistantActionHandler, AssistantActionPayload } from '../../assistantActionsTypes';
import { financeBillsStore } from './financeBillsStore';
import {
  NEEDS_APPROVAL,
  STALE_REFUSAL,
  centsArg,
  dateArg,
  dollars,
  idArg,
  isApprovedRun,
  refuse,
  staleRefusal,
  textArg,
} from './financeBillsGuard';

const DECISION_COLUMNS = { status: 'status', approval_revision: 'approval_revision' } as const;
const WAITING = new Set(['submitted', 'pending', 'under_review']);
const NOTE_MAX = 2000;

function decide(decision: 'approve' | 'reject'): AssistantActionHandler {
  const target = decision === 'approve' ? 'approved' : 'rejected';
  return async (payload: AssistantActionPayload, nonprofitId: string) => {
    if (!isApprovedRun(payload)) return refuse(NEEDS_APPROVAL);
    if (payload.status !== target) return refuse(`Nothing to ${decision}. Nothing changed.`);
    const note = textArg(payload, 'review_notes');
    if (decision === 'reject' && !note) {
      return refuse('A rejection needs a reason for the requester. Nothing changed.');
    }
    if (note && note.length > NOTE_MAX) return refuse('The note is too long. Nothing changed.');
    const id = idArg(payload, 'request_id');
    if (!id || !nonprofitId) return refuse('Which request? Nothing changed.');

    const current = await financeBillsStore.readExpenseRequest(id, nonprofitId);
    if (current.error) return refuse('Could not confirm the current request. Nothing changed.');
    if (!current.row) return refuse('That request is not in this workspace. Nothing changed.');
    const stale = staleRefusal(payload, current.row, DECISION_COLUMNS);
    if (stale) return refuse(stale);
    const status = String(current.row.status ?? '');
    if (!WAITING.has(status)) {
      return refuse(
        `That request is not waiting for a decision (it is ${status}). Nothing changed.`,
      );
    }
    const revision = current.row.approval_revision;
    if (typeof revision !== 'number')
      return refuse('Could not confirm the request. Nothing changed.');

    const decided = await financeBillsStore.recordDecision({
      nonprofitId,
      entityType: 'expense_request',
      entityId: id,
      expectedRevision: revision,
      decision,
      note,
    });
    if (decided.error === 'stale') return refuse(STALE_REFUSAL);
    if (decided.error || !decided.state) {
      return refuse(`The decision was not recorded: ${decided.error ?? 'unknown reason'}.`);
    }
    const { state } = decided;
    const what = typeof current.row.description === 'string' ? current.row.description : 'request';
    const done = decision === 'approve' ? state.approved : state.rejected;
    const message = done
      ? `The ${dollars(current.row.amount)} request "${what}" is ${target}. No money moved.`
      : `Your decision is recorded (${state.approval_count} of ${state.required_approvals} needed).`;
    return { success: true, data: state, message };
  };
}

/**
 * `expense_requests` has no vendor column, so the payee Phil read off the receipt is
 * kept at the top of the request notes, where the reviewer sees it.
 */
function requestNotes(payload: AssistantActionPayload): string | null {
  const vendor = textArg(payload, 'vendor');
  const notes = textArg(payload, 'notes');
  const lines = [vendor ? `Vendor: ${vendor}` : null, notes].filter(
    (line): line is string => line !== null,
  );
  return lines.length > 0 ? lines.join('\n') : null;
}

/**
 * The receipt link for a request read from an uploaded file: the file's own URL, read
 * inside this organization. `undefined` when no file was named; null when one was
 * named but is not a file of this workspace, which refuses the whole request.
 */
async function receiptUrl(
  payload: AssistantActionPayload,
  nonprofitId: string,
): Promise<string | null | undefined> {
  if (!('source_file_id' in payload) || payload.source_file_id == null) return undefined;
  const fileId = idArg(payload, 'source_file_id');
  if (!fileId) return null;
  const file = await financeBillsStore.readWorkspaceFile(fileId, nonprofitId);
  const url = file.row?.public_url;
  return file.error || typeof url !== 'string' || !url ? null : url;
}

const expenseRequestCreate: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApprovedRun(payload)) return refuse(NEEDS_APPROVAL);
  const description = textArg(payload, 'description');
  const amount = centsArg(payload, 'amount_cents');
  if (!description || amount === null || !nonprofitId) {
    return refuse('A request needs what it is for and a positive amount. Nothing was submitted.');
  }
  if (payload.expense_date != null && !dateArg(payload, 'expense_date')) {
    return refuse('The expense date must be YYYY-MM-DD. Nothing was submitted.');
  }
  const receipt = await receiptUrl(payload, nonprofitId);
  if (receipt === null) {
    return refuse('That receipt is not a file in this workspace. Nothing was submitted.');
  }
  const userId = await financeBillsStore.currentUserId();
  if (!userId) return refuse('Could not confirm who is submitting. Nothing was submitted.');
  const saved = await financeBillsStore.insertExpenseRequest({
    nonprofit_id: nonprofitId,
    submitted_by: userId,
    description,
    amount,
    category: textArg(payload, 'category') ?? 'other',
    expense_date: dateArg(payload, 'expense_date'),
    notes: requestNotes(payload),
    receipt_url: receipt ?? null,
    currency: 'USD',
    status: 'submitted',
  });
  if (saved.error || !saved.row) {
    return refuse(`The request was not submitted: ${saved.error ?? 'no row was returned'}.`);
  }
  return {
    success: true,
    data: saved.row,
    message: `Submitted a ${dollars(amount)} request for "${description}". It waits in Requests for a decision.`,
  };
};

export const financeBillsExpenseHandlers: Record<string, AssistantActionHandler> = {
  expense_request_create: expenseRequestCreate,
  expense_request_approve: decide('approve'),
  expense_request_reject: decide('reject'),
};
