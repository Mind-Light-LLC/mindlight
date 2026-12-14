/**
 * Vendor invoice (bill) handlers for the finance bills tools: enter, correct, approve
 * and mark paid. Same contract as `financeBills.ts`: post-approval only, scoped to the
 * caller's organization, stale approvals refused.
 *
 * Approve records the decision through `record_finance_approval`, pinned to the
 * revision this handler read; the database refuses a direct status write. Mark paid
 * sets `status` and `paid_date` only, and only on an approved bill: the database does
 * not enforce that order (schema attestation 2026-11-25), so this handler does. The
 * payment itself happens at the bank; nothing here moves money.
 *
 * No `any`. No em dashes.
 */

import type { AssistantActionHandler, AssistantActionPayload } from '../../assistantActionsTypes';
import type { TablesUpdate } from '@/types/supabase';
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
  todayIso,
  type BillsRow,
} from './financeBillsGuard';

const REVISION = { approval_revision: 'approval_revision' } as const;

const EDIT_COLUMNS: Readonly<Record<string, string>> = {
  description: 'description',
  amount_cents: 'amount',
  invoice_number: 'invoice_number',
  invoice_date: 'invoice_date',
  due_date: 'due_date',
  ...REVISION,
};
const STATUS_COLUMNS = { status: 'status', ...REVISION } as const;
const PAID_COLUMNS = { status: 'status', paid_date: 'paid_date', ...REVISION } as const;

const WAITING = new Set(['pending', 'submitted']);

function label(row: BillsRow): string {
  const number = typeof row.invoice_number === 'string' ? row.invoice_number : null;
  return number ? `Bill ${number}` : 'The bill';
}

/** Read the bill in this org, or the refusal to return. */
async function loadBill(
  payload: AssistantActionPayload,
  nonprofitId: string,
  columns: Readonly<Record<string, string>>,
): Promise<{ id: string; row: BillsRow } | { refusal: string }> {
  const id = idArg(payload, 'invoice_id');
  if (!id || !nonprofitId) return { refusal: 'Which bill? Nothing changed.' };
  const current = await financeBillsStore.readInvoice(id, nonprofitId);
  if (current.error) return { refusal: 'Could not confirm the current bill. Nothing changed.' };
  if (!current.row) return { refusal: 'That bill is not in this workspace. Nothing changed.' };
  const stale = staleRefusal(payload, current.row, columns);
  return stale ? { refusal: stale } : { id, row: current.row };
}

function invoiceChanges(payload: AssistantActionPayload): {
  values: TablesUpdate<'vendor_invoices'>;
  error: string | null;
} {
  const values: TablesUpdate<'vendor_invoices'> = {};
  if ('description' in payload) {
    const description = textArg(payload, 'description');
    if (!description) return { values, error: 'A bill needs a description.' };
    values.description = description;
  }
  if ('amount_cents' in payload) {
    const amount = centsArg(payload, 'amount_cents');
    if (amount === null) return { values, error: 'The amount must be a positive number of cents.' };
    values.amount = amount;
  }
  if ('invoice_number' in payload) values.invoice_number = textArg(payload, 'invoice_number');
  for (const key of ['invoice_date', 'due_date'] as const) {
    if (!(key in payload)) continue;
    const date = dateArg(payload, key);
    if (!date) return { values, error: `The ${key.replace('_', ' ')} must be YYYY-MM-DD.` };
    values[key] = date;
  }
  return { values, error: null };
}

const invoiceUpdate: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApprovedRun(payload)) return refuse(NEEDS_APPROVAL);
  const { values, error } = invoiceChanges(payload);
  if (error) return refuse(`${error} Nothing changed.`);
  if (Object.keys(values).length === 0) return refuse('There was nothing to change.');
  const bill = await loadBill(payload, nonprofitId, EDIT_COLUMNS);
  if ('refusal' in bill) return refuse(bill.refusal);
  const saved = await financeBillsStore.updateInvoice(bill.id, nonprofitId, values);
  if (saved.error || !saved.row) {
    return refuse(`The bill was not saved: ${saved.error ?? 'no row was updated'}.`);
  }
  const reapproval = bill.row.status === 'approved' ? ' It goes back for approval.' : '';
  return { success: true, data: saved.row, message: `${label(bill.row)} is updated.${reapproval}` };
};

const invoiceApprove: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApprovedRun(payload)) return refuse(NEEDS_APPROVAL);
  if (payload.status !== 'approved') return refuse('Nothing to approve. Nothing changed.');
  const bill = await loadBill(payload, nonprofitId, STATUS_COLUMNS);
  if ('refusal' in bill) return refuse(bill.refusal);
  const status = String(bill.row.status ?? '');
  if (!WAITING.has(status)) {
    return refuse(
      `${label(bill.row)} is not waiting for approval (it is ${status}). Nothing changed.`,
    );
  }
  const revision = bill.row.approval_revision;
  if (typeof revision !== 'number') return refuse('Could not confirm the bill. Nothing changed.');
  const decided = await financeBillsStore.recordDecision({
    nonprofitId,
    entityType: 'invoice',
    entityId: bill.id,
    expectedRevision: revision,
    decision: 'approve',
    note: null,
  });
  if (decided.error === 'stale') return refuse(STALE_REFUSAL);
  if (decided.error || !decided.state) {
    return refuse(`The approval was not recorded: ${decided.error ?? 'unknown reason'}.`);
  }
  const { state } = decided;
  const message = state.approved
    ? `${label(bill.row)} for ${dollars(bill.row.amount)} is approved. No money moved.`
    : `Your approval is recorded (${state.approval_count} of ${state.required_approvals} needed).`;
  return { success: true, data: state, message };
};

const invoiceMarkPaid: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApprovedRun(payload)) return refuse(NEEDS_APPROVAL);
  if (payload.status !== 'paid') return refuse('Nothing to mark paid. Nothing changed.');
  const paidDate = 'paid_date' in payload ? dateArg(payload, 'paid_date') : todayIso();
  if (!paidDate) return refuse('The paid date must be YYYY-MM-DD. Nothing changed.');
  const bill = await loadBill(payload, nonprofitId, PAID_COLUMNS);
  if ('refusal' in bill) return refuse(bill.refusal);
  if (bill.row.status !== 'approved') {
    return refuse('Only an approved bill can be marked paid. Nothing changed.');
  }
  const saved = await financeBillsStore.updateInvoice(bill.id, nonprofitId, {
    status: 'paid',
    paid_date: paidDate,
  });
  if (saved.error || !saved.row) {
    return refuse(`The bill was not saved: ${saved.error ?? 'no row was updated'}.`);
  }
  return {
    success: true,
    data: saved.row,
    message: `${label(bill.row)} is recorded as paid on ${paidDate}. No money moved.`,
  };
};

const invoiceCreate: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApprovedRun(payload)) return refuse(NEEDS_APPROVAL);
  const vendorId = idArg(payload, 'vendor_id');
  if (!vendorId || !nonprofitId) return refuse('Which vendor is the bill from? Nothing added.');
  const { values, error } = invoiceChanges(payload);
  if (error) return refuse(`${error} Nothing was added.`);
  if (!values.description || typeof values.amount !== 'number') {
    return refuse('A bill needs a description and an amount. Nothing was added.');
  }
  const vendor = await financeBillsStore.readVendor(vendorId, nonprofitId);
  if (vendor.error || !vendor.row) {
    return refuse('That vendor is not in this workspace. Nothing was added.');
  }
  const userId = await financeBillsStore.currentUserId();
  const saved = await financeBillsStore.insertInvoice({
    nonprofit_id: nonprofitId,
    vendor_id: vendorId,
    description: values.description,
    amount: values.amount,
    invoice_number: values.invoice_number ?? null,
    invoice_date: values.invoice_date ?? todayIso(),
    due_date: values.due_date ?? null,
    currency: 'USD',
    status: 'draft',
    created_by: userId,
  });
  if (saved.error || !saved.row) {
    return refuse(`The bill was not added: ${saved.error ?? 'no row was returned'}.`);
  }
  const vendorName = typeof vendor.row.name === 'string' ? vendor.row.name : 'the vendor';
  return {
    success: true,
    data: saved.row,
    message: `A draft bill for ${dollars(values.amount)} from ${vendorName} is in Spending. Submit it for approval there.`,
  };
};

export const financeBillsInvoiceHandlers: Record<string, AssistantActionHandler> = {
  vendor_invoice_create: invoiceCreate,
  vendor_invoice_update: invoiceUpdate,
  vendor_invoice_approve: invoiceApprove,
  vendor_invoice_mark_paid: invoiceMarkPaid,
};
