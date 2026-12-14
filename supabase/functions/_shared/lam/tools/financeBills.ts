/**
 * Phil tool declarations: Finance bills (vendors, receipts, payables). One `PhilToolDecl` per tool; see `types.ts`.
 *
 * The nine tools after the two legacy intake rows (area cell PHIL-EDIT-FINANCE-BILLS,
 * 2026-11-25) stage a change a person can already make by hand in Finance, Spending.
 * Each carries a governed surface write executed by the client handler
 * (`src/api/domains/assistantActions/handlers/financeBills.ts`) after approval, and
 * its capability (`financeBillsCapabilities.ts`, `financeBillsInvoiceCapabilities.ts`).
 * The edits carry a `change` spec: the from -> to card and its tenant-scoped
 * current-value read. Approve, reject and mark paid are status changes only; none
 * moves money.
 *
 * OFFERED. The vendor tools and `expense_request_create` are offered to the model.
 * `expense_request_create` was reviewed on, with amounts in integer cents, by Dishant
 * on 2026-11-29 (UPKEEP-PHIL-EXPENSE-DONOR-AMOUNTS); it replaces the legacy
 * `sid-expense-intake`, which staged only a vendor name, so every approval failed.
 * `sid-expense-intake` stays declared because the domain registry, widget aliases and
 * older work items still name it, but it is no longer offered (see
 * `philV3/agent/actionTools.ts`). `vendor_invoice_create` is offered as a stage-only
 * payable record entry (human confirm required; no payment or money movement). The
 * invoice edit/approve/paid tools and the expense decisions stay dark (`offered`
 * omitted) until individually reviewed; `tests/philv3-action-tools-stage-only.test.ts`
 * pins the exact reviewed invoice and expense names.
 *
 * `approval_revision` is read beside the shown fields wherever it exists. The
 * database bumps it on every content edit, so a stage made before any other edit is
 * refused at approval even when the edited field itself looks the same.
 *
 * No `any`, no em dashes.
 */

import { card, type PhilToolDecl, type PhilToolSurfaceWrite } from './types.ts';
import {
  expenseRequestApprove,
  expenseRequestCreate,
  expenseRequestReject,
  vendorCreate,
  vendorUpdate,
} from './financeBillsCapabilities.ts';
import {
  vendorInvoiceApprove,
  vendorInvoiceCreate,
  vendorInvoiceMarkPaid,
  vendorInvoiceUpdate,
} from './financeBillsInvoiceCapabilities.ts';
import { billStatus, calendarDate, cents, optionLabel, plainText } from './financeBillsFormat.ts';

/** Every bills write lives on Spending, confirm level, Finance plan (as the sid-* writes). */
const SPENDING: PhilToolSurfaceWrite = {
  surfaceId: 'financials:spending',
  level: 'confirm',
  executor: 'assistant_action',
  requiredTier: 'plus',
};

const fin = (title: string) => card(title, 'finance', 'financials', 'form');

const REVISION = { approval_revision: 'approval_revision' } as const;

const statusRow = (label: string) => [{ key: 'status', label, format: billStatus }];

/**
 * The F3 list fields every bills tool shares (`types.ts`): staged by the finance
 * seats (tier 2 and above, as the sid-* finance writes), loaded with the finances
 * pack, and granted at `confirm` by the write gate under `financials`, matching the
 * Spending surface level. Risk is the default, `commits_on_approve`. The client half
 * (routing seat and access check) lives in
 * `src/api/domains/assistantActions/metadata/financeBills.ts`.
 */
const BILLS_LISTS = {
  stageTier: 2,
  pack: 'finances',
  gate: { feature: 'financials', level: 'confirm' },
} as const;

// prettier-ignore
export const FINANCE_BILLS_TOOLS: readonly PhilToolDecl[] = [
  { name: 'sid-expense-intake', card: card('Log Expense Receipt', 'finance', 'financials', 'form'), pillars: ['finance'] },
  { name: 'sid-vendor-add', card: card('Add Vendor Record', 'finance', 'financials', 'form') },
  {
    name: 'vendor_update', card: fin('Update Vendor'), pillars: ['finance'], offered: true,
    capability: vendorUpdate, surface: SPENDING, ...BILLS_LISTS,
    keywords: ['vendor', 'email', 'phone', 'contact', 'w-9', 'w9', 'payment terms', 'net 15', 'net 30', 'net 60'],
    change: {
      fields: [
        { key: 'category', label: 'Category', format: optionLabel },
        { key: 'contact_name', label: 'Contact', format: plainText },
        { key: 'contact_email', label: 'Contact email', format: plainText },
        { key: 'contact_phone', label: 'Contact phone', format: plainText },
        { key: 'payment_terms', label: 'Payment terms', format: optionLabel },
        { key: 'w9_status', label: 'W-9', format: optionLabel },
        { key: 'notes', label: 'Notes', format: plainText },
      ],
      unchanged: 'Everything else about the vendor and its bills stays the same.',
      current: {
        table: 'vendors', idArg: 'vendor_id',
        columns: {
          category: 'category', contact_name: 'contact_name', contact_email: 'contact_email',
          contact_phone: 'contact_phone', payment_terms: 'payment_terms', w9_status: 'w9_status',
          notes: 'notes',
        },
      },
    },
  },
  { name: 'vendor_create', card: fin('Add Vendor'), pillars: ['finance'], offered: true, capability: vendorCreate, surface: SPENDING, ...BILLS_LISTS,
    keywords: ['vendor', 'payee', 'supplier'], },
  {
    name: 'vendor_invoice_update', card: fin('Update Vendor Bill'), pillars: ['finance'],
    capability: vendorInvoiceUpdate, surface: SPENDING, ...BILLS_LISTS,
    keywords: ['bill', 'bill amount', 'due date', 'invoice number', 'invoice date'],
    change: {
      fields: [
        { key: 'description', label: 'Description', format: plainText },
        { key: 'amount_cents', label: 'Amount', format: cents },
        { key: 'invoice_number', label: 'Invoice number', format: plainText },
        { key: 'invoice_date', label: 'Invoice date', format: calendarDate },
        { key: 'due_date', label: 'Due date', format: calendarDate },
      ],
      unchanged: 'The vendor stays the same. An approved bill goes back for approval.',
      current: {
        table: 'vendor_invoices', idArg: 'invoice_id',
        columns: {
          description: 'description', amount_cents: 'amount', invoice_number: 'invoice_number',
          invoice_date: 'invoice_date', due_date: 'due_date', ...REVISION,
        },
      },
    },
  },
  {
    name: 'vendor_invoice_approve', card: fin('Approve Vendor Bill'), pillars: ['finance'],
    capability: vendorInvoiceApprove, surface: SPENDING, ...BILLS_LISTS,
    keywords: ['approve', 'approve bill'],
    change: {
      fields: statusRow('Bill status'),
      unchanged: 'Only the approval is recorded. Nothing is paid and no money moves.',
      current: { table: 'vendor_invoices', idArg: 'invoice_id', columns: { status: 'status', ...REVISION } },
    },
  },
  {
    name: 'vendor_invoice_mark_paid', card: fin('Mark Vendor Bill Paid'), pillars: ['finance'],
    capability: vendorInvoiceMarkPaid, surface: SPENDING, ...BILLS_LISTS,
    keywords: ['paid', 'mark paid', 'bill paid'],
    change: {
      fields: [...statusRow('Bill status'), { key: 'paid_date', label: 'Paid on', format: calendarDate }],
      unchanged: 'This records a payment already made at the bank. No money moves.',
      current: {
        table: 'vendor_invoices', idArg: 'invoice_id',
        columns: { status: 'status', paid_date: 'paid_date', ...REVISION },
      },
    },
  },
  { name: 'vendor_invoice_create', card: fin('Enter Vendor Bill'), pillars: ['finance'], offered: true, capability: vendorInvoiceCreate, surface: SPENDING, ...BILLS_LISTS,
    keywords: ['bill', 'enter bill', 'log bill', 'vendor invoice', 'payable'], },
  {
    name: 'expense_request_approve', card: fin('Approve Expense Request'), pillars: ['finance'],
    capability: expenseRequestApprove, surface: SPENDING, ...BILLS_LISTS,
    keywords: ['approve', 'expense request', 'reimbursement'],
    change: {
      fields: statusRow('Request status'),
      unchanged: 'Only the decision is recorded. No money moves.',
      current: { table: 'expense_requests', idArg: 'request_id', columns: { status: 'status', ...REVISION } },
    },
  },
  {
    name: 'expense_request_reject', card: fin('Reject Expense Request'), pillars: ['finance'],
    capability: expenseRequestReject, surface: SPENDING, ...BILLS_LISTS,
    keywords: ['reject', 'decline', 'expense request', 'reimbursement'],
    change: {
      fields: statusRow('Request status'),
      unchanged: 'Only the decision and its reason are recorded. No money moves.',
      current: { table: 'expense_requests', idArg: 'request_id', columns: { status: 'status', ...REVISION } },
    },
  },
  { name: 'expense_request_create', card: fin('Submit Expense Request'), pillars: ['finance'], offered: true, capability: expenseRequestCreate, surface: SPENDING, ...BILLS_LISTS,
    keywords: ['expense request', 'reimbursement', 'spend request', 'submit', 'expense', 'receipt', 'log expense'], },
];
