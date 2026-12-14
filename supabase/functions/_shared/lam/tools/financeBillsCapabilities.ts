/**
 * Finance bills capabilities: vendors and expense requests (area cell
 * PHIL-EDIT-FINANCE-BILLS, 2026-11-25). Vendor invoices live in
 * `financeBillsInvoiceCapabilities.ts`.
 *
 * Phil may STAGE a change a person can already make by hand in Finance, Spending.
 * Each capability is staged for approval and never executed on the Edge: the
 * handler below is a fail-closed stub, the aware loop stages a
 * `commits_on_approve` action, the work-item bridge marks it `assistant_action`
 * (the surface executor), and the write runs in
 * `src/api/domains/assistantActions/handlers/financeBills.ts` only after a named
 * person approves the work item. That handler re-reads the row scoped to the
 * caller's org and refuses a stale approval.
 *
 * Approve and reject change a record's status ONLY, through the database's own
 * approval door (`record_finance_approval`). Nothing here moves money, calls a
 * payment provider, or touches Stripe.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type {
  Capability,
  CapabilityHandler,
  ParameterDef,
} from '../../world-model/registry/types.ts';
import { PAYMENT_TERMS, VENDOR_CATEGORIES, W9_STATUSES } from './financeBillsFormat.ts';

/** Fail-closed Edge handler shared by every finance bills capability. */
export const financeBillsStagedOnly: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This finance change is staged for approval only. It runs through the ' +
      'assistantActions handler after a person approves it; it is not executable ' +
      'from the Edge capability path.',
  });

/** Shared input fragments, so every tool names a field the same way. */
export const CENTS_NOTE =
  'Amount in US cents as a whole number: $1,250.00 is 125000. Never pass dollars.';
export const DATE_NOTE = 'A calendar date as YYYY-MM-DD.';
export const NO_MONEY =
  'This records a status in the workspace only. It never pays anyone or moves money.';

const text = (description: string): ParameterDef => ({ type: 'string', description });

const STAGED_OUTPUT = (description: string): Capability['output'] => ({
  type: 'object',
  description,
  fields: { staged: { type: 'boolean' } },
});

/** Build one stage-only finance bills capability. */
export function billsCapability(
  name: string,
  description: string,
  properties: Record<string, ParameterDef>,
  required: string[],
  tags: string[],
): Capability {
  return {
    name,
    description,
    access: 'write',
    scope: 'workspace',
    domain: 'finance',
    input: { type: 'object', properties, required },
    output: STAGED_OUTPUT(`Confirmation that ${name} was staged for approval.`),
    preconditions: { requiresAuth: true },
    handler: financeBillsStagedOnly,
    tags: ['finance', 'bills', ...tags],
  };
}

const VENDOR_FIELDS: Record<string, ParameterDef> = {
  category: {
    type: 'string',
    description: 'Vendor category.',
    enum: [...VENDOR_CATEGORIES],
  },
  contact_name: text('Main contact at the vendor. Empty string clears it.'),
  contact_email: text('Contact email. Empty string clears it.'),
  contact_phone: text('Contact phone. Empty string clears it.'),
  payment_terms: {
    type: 'string',
    description: 'Payment terms the vendor gives.',
    enum: [...PAYMENT_TERMS],
  },
  w9_status: {
    type: 'string',
    description: 'Where the vendor W-9 stands.',
    enum: [...W9_STATUSES],
  },
  notes: text('Notes about the vendor. Empty string clears them.'),
};

export const vendorCreate = billsCapability(
  'vendor_create',
  'Use when a workspace user asks to add a new vendor or payee to their vendor ' +
    'directory: "add Acme Printing as a vendor", "set up a new vendor for our caterer". ' +
    'Stages the new vendor for approval. Include contact, terms and W-9 status when the ' +
    'user gave them. Do NOT use it to change an existing vendor (use vendor_update).',
  { name: text('Vendor name.'), ...VENDOR_FIELDS },
  ['name'],
  ['vendors', 'create'],
);

export const vendorUpdate = billsCapability(
  'vendor_update',
  'Use when a workspace user asks to change an existing vendor: "update the email for ' +
    'Acme Printing", "mark the W-9 for our caterer on file", "change their terms to net 15". ' +
    'Stages the change for approval and shows what each field changes from and to. Pass ' +
    'ONLY the fields that change. The vendor id comes from the vendor list. Never deletes ' +
    'a vendor.',
  { vendor_id: text('The vendor id.'), ...VENDOR_FIELDS },
  ['vendor_id'],
  ['vendors', 'edit'],
);

export const expenseRequestCreate = billsCapability(
  'expense_request_create',
  'Use when a workspace user asks to log an expense or receipt, or to submit a staff ' +
    'spend or reimbursement request: "log this $123.45 receipt from Staples", "request ' +
    '$45 for workshop supplies", "submit my mileage for approval". Stages the request for ' +
    'approval; once approved it waits in Requests. Pass the amount in cents. When the ' +
    'expense comes from an uploaded receipt, pass its workspace file id as source_file_id. ' +
    NO_MONEY,
  {
    description: text('What the money is for.'),
    amount_cents: { type: 'integer', minimum: 1, description: CENTS_NOTE },
    vendor: text('Who was paid: the store, vendor or payee on the receipt.'),
    category: text('Expense category, e.g. supplies, travel, other.'),
    expense_date: text(DATE_NOTE),
    notes: text('Justification or notes.'),
    source_file_id: text(
      'Optional workspace file id of the receipt this expense was read from, so the request links it.',
    ),
  },
  ['description', 'amount_cents'],
  ['expense_requests', 'create'],
);

const DECISION_ID = { request_id: text('The expense request id.') };

export const expenseRequestApprove = billsCapability(
  'expense_request_approve',
  'Use when a workspace user asks to approve a staff expense request that is waiting: ' +
    '"approve Maria\'s supplies request". Stages the approval; when approved it records ' +
    'the decision as the approving person. ' +
    NO_MONEY,
  {
    ...DECISION_ID,
    status: { type: 'string', description: 'Always "approved".', enum: ['approved'] },
    review_notes: text('Optional note to the requester.'),
  },
  ['request_id', 'status'],
  ['expense_requests', 'approve'],
);

export const expenseRequestReject = billsCapability(
  'expense_request_reject',
  'Use when a workspace user asks to reject or decline a staff expense request: ' +
    '"reject the conference request, it is over budget". Stages the rejection with the ' +
    'reason. ' +
    NO_MONEY,
  {
    ...DECISION_ID,
    status: { type: 'string', description: 'Always "rejected".', enum: ['rejected'] },
    review_notes: text('Why it is rejected. Required.'),
  },
  ['request_id', 'status', 'review_notes'],
  ['expense_requests', 'reject'],
);
