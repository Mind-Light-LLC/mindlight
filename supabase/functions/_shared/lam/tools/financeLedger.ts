/**
 * Phil tool declarations: Finance ledger (transactions, categories, payroll, overhead,
 * grant allocations, and annual budgets). One `PhilToolDecl` per tool; see `types.ts`.
 *
 * `transaction_update` is an edit tool: a from -> to card over the caller's own
 * transaction row, staged for approval and written by the client Finance handler
 * (`financeLedgerEdit.ts`). `financial_goal_cancel` archives one goal (status
 * 'cancelled'). `grant_allocation_upsert` and `budget_create_or_approve` stage
 * governed funding allocations and annual budget plans on `financials:funds`
 * (`financeLedgerAllocations.ts`). Records only: nothing here moves cash.
 * No `any`, no em dashes.
 */

import type { ChangeScalar } from '../../world-model/registry/staleCheck.ts';
import { card, type PhilToolDecl } from './types.ts';
import { budgetCreateOrApprove, grantAllocationUpsert } from './financeLedgerAllocCapabilities.ts';
import { financialGoalCancel, transactionUpdate } from './financeLedgerEditCapabilities.ts';

const GOAL_STATUS_WORDS: Readonly<Record<string, string>> = {
  active: 'Active',
  cancelled: 'Cancelled',
  completed: 'Completed',
};

/** `nonprofit_goals.status` (CHECK: active, cancelled, completed) in words. */
function goalStatusWords(value: ChangeScalar): string {
  return typeof value === 'string' && value in GOAL_STATUS_WORDS
    ? GOAL_STATUS_WORDS[value]
    : 'Unknown';
}

/** Plain wording for a text value; blank reads as "Blank". */
function textOrBlank(value: ChangeScalar): string {
  return typeof value === 'string' && value.trim() ? value.trim() : 'Blank';
}

/** Dollars with cents, the way the Spending list shows an amount. */
function dollars(value: ChangeScalar): string {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return 'Blank';
  const sign = n < 0 ? '-' : '';
  const body = Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}$${body}`;
}

const FUND_WORDS: Readonly<Record<string, string>> = {
  unrestricted: 'Unrestricted',
  temporarily_restricted: 'Temporarily restricted',
  permanently_restricted: 'Permanently restricted',
};

function fundWords(value: ChangeScalar): string {
  return typeof value === 'string' && value in FUND_WORDS ? FUND_WORDS[value] : textOrBlank(value);
}

/** Each editable arg key and its `financial_transactions` column (verified live 2026-11-25). */
const TRANSACTION_COLUMNS: Readonly<Record<string, string>> = {
  category: 'category',
  fund_type: 'fund_type',
  memo: 'memo',
  amount: 'amount',
  transaction_date: 'transaction_date',
  vendor_name: 'vendor_name',
  description: 'description',
};

// prettier-ignore
export const FINANCE_LEDGER_TOOLS: readonly PhilToolDecl[] = [
  { name: 'sid-overhead-setup', card: card('Configure Overhead Split', 'finance', 'financials', 'form') },
  { name: 'stage_expense_category', card: card('Categorize Expense', 'finance', 'financials', 'form') },
  { name: 'expense_categorize', card: card('Categorize Expense', 'finance', 'financials', 'form'), pillars: ['finance'] },
  { name: 'payroll_allocate', card: card('Allocate Payroll Split', 'finance', 'financials', 'form'), pillars: ['finance'] },
  { name: 'transaction_match', card: card('Match Financial Transaction', 'finance', 'financials', 'form'), pillars: ['finance'] },
  {
    name: 'transaction_update',
    card: card('Edit Transaction', 'finance', 'financials', 'form'),
    pillars: ['finance'],
    offered: true,
    capability: transactionUpdate,
    surface: { surfaceId: 'financials:spending', level: 'approve', executor: 'assistant_action', requiredTier: 'plus' },
    stageTier: 2,
    pack: 'finances',
    gate: { feature: 'financials', level: 'approve' },
    keywords: ['transaction', 'memo', 'category', 'recode', 'fund', 'restricted', 'amount', 'vendor', 'payee', 'description', 'date', 'charge'],
    change: {
      fields: [
        { key: 'category', label: 'Category', format: textOrBlank },
        { key: 'fund_type', label: 'Fund', format: fundWords },
        { key: 'memo', label: 'Memo', format: textOrBlank },
        { key: 'amount', label: 'Amount', format: dollars },
        { key: 'transaction_date', label: 'Date', format: textOrBlank },
        { key: 'vendor_name', label: 'Vendor', format: textOrBlank },
        { key: 'description', label: 'Description', format: textOrBlank },
      ],
      unchanged: 'Only this transaction changes. No money moves, and the bank and the books are untouched.',
      current: { table: 'financial_transactions', idArg: 'transaction_id', columns: TRANSACTION_COLUMNS },
    },
  },
  {
    name: 'financial_goal_cancel',
    card: card('Cancel Financial Goal', 'finance', 'financials', 'form'),
    pillars: ['finance'],
    offered: true,
    capability: financialGoalCancel,
    surface: { surfaceId: 'financials:goals', level: 'approve', executor: 'assistant_action', requiredTier: 'plus' },
    stageTier: 2,
    pack: 'finances',
    gate: { feature: 'financials', level: 'approve' },
    keywords: ['goal', 'financial goal', 'cancel', 'drop', 'retire', 'target'],
    change: {
      fields: [{ key: 'status', label: 'Goal status', format: goalStatusWords }],
      unchanged: 'The goal stays on record as cancelled. Nothing is deleted and no money moves.',
      current: { table: 'nonprofit_goals', idArg: 'goal_id', columns: { status: 'status' } },
    },
  },
  {
    name: 'grant_allocation_upsert',
    card: card('Save Grant Allocation', 'finance', 'financials', 'form'),
    pillars: ['finance', 'grants'],
    offered: true,
    capability: grantAllocationUpsert,
    surface: { surfaceId: 'financials:funds', level: 'approve', executor: 'assistant_action', requiredTier: 'plus' },
    stageTier: 2,
    pack: 'finances',
    gate: { feature: 'financials', level: 'approve' },
    keywords: ['grant allocation', 'award allocation', 'spend down', 'funder allocation'],
  },
  {
    name: 'budget_create_or_approve',
    card: card('Save or Approve Annual Budget', 'finance', 'financials', 'form'),
    pillars: ['finance'],
    offered: true,
    capability: budgetCreateOrApprove,
    surface: { surfaceId: 'financials:funds', level: 'approve', executor: 'assistant_action', requiredTier: 'plus' },
    stageTier: 2,
    pack: 'finances',
    gate: { feature: 'financials', level: 'approve' },
    keywords: ['annual budget', 'operating budget', 'approve budget', 'draft budget', 'fiscal year budget'],
  },
  {
    name: 'fund_upsert',
    card: card('Save Restricted or Unrestricted Fund', 'finance', 'financials', 'form'),
    pillars: ['finance', 'donors'],
    offered: false,
    stageTier: 2,
    pack: 'finances',
    keywords: ['fund', 'fund register', 'restricted fund', 'unrestricted fund', 'donor restrictions', 'net asset', 'board designated'],
  },
  {
    name: 'org_financial_snapshot_stage',
    card: card('Stage Financial Statement Snapshot', 'finance', 'financials', 'form'),
    pillars: ['finance', 'compliance'],
    offered: false,
    stageTier: 2,
    pack: 'finances',
    keywords: ['audited financials', 'audit snapshot', 'form 990', 'financial statement', 'functional expenses', 'balance sheet'],
  },
];
