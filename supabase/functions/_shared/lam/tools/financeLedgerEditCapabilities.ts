/**
 * Finance ledger edit capabilities (area cell UPKEEP-PHIL-EDIT-FINANCE-LEDGER, 2026-11-25).
 *
 * Phil may STAGE an edit to a ledger record a person can already edit by hand:
 *
 *   transaction_update   attribution (category, fund, memo) on any transaction, and
 *                        the core facts (amount, date, vendor, description) on a
 *                        manual entry only, the same split the Spending editor uses
 *                        (`src/features/financials/utils/expenseEditModel.ts`).
 *   financial_goal_cancel  archive one financial goal (status 'cancelled'), the
 *                        same soft delete the Goals tab does by hand.
 *
 * Not offered, because the workspace cannot do them by hand (UI product gaps):
 * fund name or description edit, fund close, goal field edit, recurring expense
 * edit. Transaction removal has no archive column, and hard deletes are out.
 *
 * RECORDS ONLY. Editing a ledger row never moves money, never calls a payment
 * provider, and never reaches the bank or the books. A connector row's core facts
 * stay read-only because the next sync would overwrite them.
 *
 * STAGE ONLY. Like the client-bridge capabilities, the Edge handler is a
 * fail-closed stub. The aware loop stages a `commits_on_approve` action and the
 * write runs in `src/api/domains/assistantActions/handlers/financeLedgerEdit.ts`
 * only after a person approves it. That handler re-reads the row scoped to the
 * caller's org, refuses a stale approval, and writes with an org guard.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { Capability, CapabilityHandler } from '../../world-model/registry/types.ts';

/** The fund tokens the Spending editor writes on a transaction. */
export const TRANSACTION_FUND_TYPES = [
  'unrestricted',
  'temporarily_restricted',
  'permanently_restricted',
] as const;

const stageOnly: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This edit is staged for approval only. It is written by the Finance handler after ' +
      'a person approves it, never from the Edge.',
  });

export const transactionUpdate: Capability = {
  name: 'transaction_update',
  description:
    'Use when an authenticated workspace user asks to correct or recode one recorded ' +
    'transaction: "change the memo on the Staples charge", "move that expense to the ' +
    'restricted fund", "the rent payment was $2,400 not $2,000", "fix the vendor name on ' +
    'that entry". Stages an edit of one financial_transactions row for approval; nothing is ' +
    'written until the person approves. Send only the fields that change. Category, fund ' +
    'and memo can change on any row. Amount, date, vendor and description can change only ' +
    'on a manual entry; on a bank or QuickBooks row they must be changed at the source. ' +
    'This never moves money. Do NOT use it to delete a transaction, to record a new one ' +
    '(use sid-expense-intake), or to match a payment to a bill (use transaction_match).',
  access: 'write',
  scope: 'workspace',
  domain: 'finance',
  input: {
    type: 'object',
    properties: {
      transaction_id: {
        type: 'string',
        description: 'The id of the transaction to edit, from list_recent_transactions.',
      },
      category: { type: 'string', description: 'New expense or income category.' },
      fund_type: {
        type: 'string',
        description: 'New fund restriction for this transaction.',
        enum: [...TRANSACTION_FUND_TYPES],
      },
      memo: { type: 'string', description: 'New internal memo. Empty clears it.' },
      amount: {
        type: 'number',
        description: 'New amount in dollars. Manual entries only.',
      },
      transaction_date: {
        type: 'string',
        description: 'New date as YYYY-MM-DD. Manual entries only.',
      },
      vendor_name: { type: 'string', description: 'New vendor or payee. Manual entries only.' },
      description: { type: 'string', description: 'New description. Manual entries only.' },
    },
    required: ['transaction_id'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that the edit was staged for approval.',
    fields: { staged: { type: 'boolean' } },
  },
  preconditions: { requiresAuth: true },
  handler: stageOnly,
  tags: ['finance', 'edit', 'client-bridge'],
};

export const financialGoalCancel: Capability = {
  name: 'financial_goal_cancel',
  description:
    'Use when an authenticated workspace user asks to cancel, drop or retire one of their ' +
    'financial goals: "cancel the financial goal for the new van", "we are dropping the ' +
    'operating reserve goal". Stages setting that nonprofit_goals row to cancelled for ' +
    'approval, the same thing the Goals delete button does by hand; the goal stays on record ' +
    'and nothing is deleted. Always send status "cancelled". Do NOT use it to change a ' +
    "goal's name, target or date: that is not something the workspace edits yet.",
  access: 'write',
  scope: 'workspace',
  domain: 'finance',
  input: {
    type: 'object',
    properties: {
      goal_id: { type: 'string', description: 'The id of the financial goal to cancel.' },
      status: {
        type: 'string',
        description: 'Always "cancelled".',
        enum: ['cancelled'],
      },
    },
    required: ['goal_id', 'status'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that the cancellation was staged for approval.',
    fields: { staged: { type: 'boolean' } },
  },
  preconditions: { requiresAuth: true },
  handler: stageOnly,
  tags: ['finance', 'edit', 'archive', 'client-bridge'],
};
