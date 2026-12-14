/**
 * Finance bills capabilities: vendor invoices (bills to pay), area cell
 * PHIL-EDIT-FINANCE-BILLS, 2026-11-25. Same stage-only contract as
 * `financeBillsCapabilities.ts`: the Edge handler refuses, and the write runs in the
 * client `assistantActions` handler after a person approves the work item.
 *
 * "Approve" records the decision through the database's approval door
 * (`record_finance_approval`); "mark paid" sets the status and paid date only. The
 * payment itself happens at the bank. Nothing here pays a vendor, calls a payment
 * provider, or touches Stripe.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { ParameterDef } from '../../world-model/registry/types.ts';
import { billsCapability, CENTS_NOTE, DATE_NOTE, NO_MONEY } from './financeBillsCapabilities.ts';

const text = (description: string): ParameterDef => ({ type: 'string', description });

const INVOICE_DETAILS: Record<string, ParameterDef> = {
  description: text('What the bill is for.'),
  amount_cents: { type: 'integer', minimum: 1, description: CENTS_NOTE },
  invoice_number: text('The vendor invoice number.'),
  invoice_date: text(`Invoice date. ${DATE_NOTE}`),
  due_date: text(`Due date. ${DATE_NOTE}`),
};

const INVOICE_ID = { invoice_id: text('The vendor invoice id.') };

export const vendorInvoiceCreate = billsCapability(
  'vendor_invoice_create',
  'Use when a workspace user asks to enter a bill they received from a vendor: "log the ' +
    '$1,200 invoice from Acme Printing due Dec 15". Stages a draft bill on that vendor for ' +
    'approval. The vendor id comes from the vendor list; add the vendor first with ' +
    'vendor_create if it is new. ' +
    NO_MONEY,
  { vendor_id: text('The vendor id the bill is from.'), ...INVOICE_DETAILS },
  ['vendor_id', 'description', 'amount_cents'],
  ['vendor_invoices', 'create'],
);

export const vendorInvoiceUpdate = billsCapability(
  'vendor_invoice_update',
  'Use when a workspace user asks to correct an existing vendor bill: "fix the amount on ' +
    'the Acme bill to $1,150", "move its due date to Jan 5". Stages the change for approval ' +
    'and shows what each field changes from and to. Pass ONLY the fields that change. ' +
    'Editing an approved bill sends it back for approval. Never deletes a bill.',
  { ...INVOICE_ID, ...INVOICE_DETAILS },
  ['invoice_id'],
  ['vendor_invoices', 'edit'],
);

export const vendorInvoiceApprove = billsCapability(
  'vendor_invoice_approve',
  'Use when a workspace user asks to approve a vendor bill that is waiting for approval: ' +
    '"approve the Acme bill". Stages the approval; when approved it records the decision as ' +
    'the approving person. ' +
    NO_MONEY,
  {
    ...INVOICE_ID,
    status: { type: 'string', description: 'Always "approved".', enum: ['approved'] },
  },
  ['invoice_id', 'status'],
  ['vendor_invoices', 'approve'],
);

export const vendorInvoiceMarkPaid = billsCapability(
  'vendor_invoice_mark_paid',
  'Use when a workspace user says an approved vendor bill has already been paid at the ' +
    'bank and wants it recorded: "mark the Acme bill paid". Stages the status change and ' +
    'paid date for approval. Only an approved bill can be marked paid. ' +
    NO_MONEY,
  {
    ...INVOICE_ID,
    status: { type: 'string', description: 'Always "paid".', enum: ['paid'] },
    paid_date: text(`The day it was paid. ${DATE_NOTE} Defaults to today.`),
  },
  ['invoice_id', 'status'],
  ['vendor_invoices', 'mark_paid'],
);
