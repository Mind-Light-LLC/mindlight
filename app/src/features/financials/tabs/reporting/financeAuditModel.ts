import type { FinanceAuditReceipt, FinanceAuditedTable } from '@api';

/**
 * Turns a finance receipt (an `audit_logs` row written by the operating-audit
 * trigger) into what a person reads on the Audit trail: when, who, which table,
 * what happened, and which fields moved from what to what. Pure, so the panel
 * can be tested without a database and the wording lives in one place.
 */

export type AuditAction = 'insert' | 'update' | 'delete' | 'moved_in' | 'moved_out' | 'other';

export interface AuditChange {
  field: string;
  before: string;
  after: string;
}

export interface AuditTrailEntry {
  id: string;
  at: string;
  actor: string;
  actorKind: 'human' | 'system';
  table: string;
  tableLabel: string;
  action: AuditAction;
  actionLabel: string;
  entityId: string | null;
  changes: AuditChange[];
}

export const TABLE_LABELS: Record<FinanceAuditedTable, string> = {
  vendor_invoices: 'Vendor invoices',
  expense_requests: 'Expense requests',
  payroll_allocations: 'Payroll allocations',
  nonprofit_funds: 'Funds',
  financial_transactions: 'Transactions',
  budgets: 'Budgets',
  budget_line_items: 'Budget lines',
};

const ACTION_LABELS: Record<AuditAction, string> = {
  insert: 'Created',
  update: 'Changed',
  delete: 'Deleted',
  moved_in: 'Moved into this organization',
  moved_out: 'Moved out of this organization',
  other: 'Recorded',
};

/** Fields that never carry a decision, so they are not shown as changes. */
const HOUSEKEEPING = new Set([
  'id',
  'nonprofit_id',
  'created_at',
  'updated_at',
  'last_sync_run_id',
]);

/** The first fields a person would look for on a created or deleted record. */
const NOTABLE = [
  'name',
  'title',
  'vendor_name',
  'amount',
  'balance',
  'status',
  'category',
  'description',
];

const MAX_SUMMARY_FIELDS = 4;
const MAX_VALUE_LENGTH = 80;

export function tableLabel(table: string): string {
  return (TABLE_LABELS as Record<string, string>)[table] ?? table.replace(/_/g, ' ');
}

export function actionOf(receipt: Pick<FinanceAuditReceipt, 'action' | 'metadata'>): AuditAction {
  const prefix = `${receipt.metadata.entity_type}_`;
  const verb = receipt.action.startsWith(prefix)
    ? receipt.action.slice(prefix.length)
    : receipt.action;
  return verb === 'insert' ||
    verb === 'update' ||
    verb === 'delete' ||
    verb === 'moved_in' ||
    verb === 'moved_out'
    ? verb
    : 'other';
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'empty';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2);
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH - 1)}…` : text;
}

function summaryFields(image: Record<string, unknown> | null): string[] {
  if (!image) return [];
  const keys = Object.keys(image).filter((k) => !HOUSEKEEPING.has(k));
  const notable = NOTABLE.filter((k) => keys.includes(k));
  const rest = keys.filter((k) => !notable.includes(k));
  return [...notable, ...rest].slice(0, MAX_SUMMARY_FIELDS);
}

export function changesOf(receipt: FinanceAuditReceipt): AuditChange[] {
  const action = actionOf(receipt);
  const before = receipt.original_data;
  const after = receipt.proposed_data;
  if (action === 'update') {
    return receipt.metadata.changed_fields
      .filter((field) => !HOUSEKEEPING.has(field))
      .map((field) => ({
        field,
        before: formatValue(before?.[field]),
        after: formatValue(after?.[field]),
      }));
  }
  if (action === 'insert' || action === 'moved_in') {
    return summaryFields(after).map((field) => ({
      field,
      before: '',
      after: formatValue(after?.[field]),
    }));
  }
  if (action === 'delete' || action === 'moved_out') {
    return summaryFields(before).map((field) => ({
      field,
      before: formatValue(before?.[field]),
      after: '',
    }));
  }
  return [];
}

/**
 * Who did it. The trigger records `actor_kind = 'human'` with `auth.uid()`
 * when a signed-in person wrote the row and `system:finance` with no user when
 * a service path did. A human it cannot name is still a person, never "system".
 */
export function actorOf(
  receipt: Pick<FinanceAuditReceipt, 'actor_kind' | 'user_id'>,
  resolveActor: (userId: string) => string | null,
): { actor: string; actorKind: 'human' | 'system' } {
  if (receipt.actor_kind === 'human' || receipt.user_id) {
    const name = receipt.user_id ? resolveActor(receipt.user_id) : null;
    return { actor: name?.trim() || 'A team member', actorKind: 'human' };
  }
  return { actor: 'System import', actorKind: 'system' };
}

export function toAuditTrailEntry(
  receipt: FinanceAuditReceipt,
  resolveActor: (userId: string) => string | null,
): AuditTrailEntry {
  const action = actionOf(receipt);
  const who = actorOf(receipt, resolveActor);
  return {
    id: receipt.id,
    at: receipt.created_at,
    actor: who.actor,
    actorKind: who.actorKind,
    table: receipt.metadata.entity_type,
    tableLabel: tableLabel(receipt.metadata.entity_type),
    action,
    actionLabel: action === 'other' ? receipt.action : ACTION_LABELS[action],
    entityId: receipt.metadata.entity_id,
    changes: changesOf(receipt),
  };
}
