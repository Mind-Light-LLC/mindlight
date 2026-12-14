import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';

/**
 * Finance receipts: the `audit_logs` rows the operating-audit triggers write.
 *
 * There is no `finance_operating_audit` table. The migration of that name
 * (20260910200630) installs a trigger function on seven finance tables that
 * writes one `audit_logs` row per insert, update or delete, stamped
 * `metadata.source = 'finance-db-trigger'`, with the before and after images
 * minus the private fields (`raw_data`, `receipt_url`, `attachment_url`,
 * `employee_ref`) and the list of fields that changed. Those rows are what
 * this module reads, and only those: the stamp is part of every query.
 *
 * Read-only by construction. The trigger `guard_finance_audit_receipts`
 * refuses UPDATE, DELETE and TRUNCATE of a stamped row, and the live
 * `audit_logs` policies deny UPDATE and DELETE to every authenticated user, so
 * a receipt cannot be edited from here even if this module tried.
 */

export const FINANCE_AUDIT_SOURCE = 'finance-db-trigger';

export const FINANCE_AUDITED_TABLES = [
  'vendor_invoices',
  'expense_requests',
  'payroll_allocations',
  'nonprofit_funds',
  'financial_transactions',
  'budgets',
  'budget_line_items',
] as const;
export type FinanceAuditedTable = (typeof FINANCE_AUDITED_TABLES)[number];

export interface FinanceAuditReceipt {
  id: string;
  created_at: string;
  user_id: string | null;
  nonprofit_id: string;
  action: string;
  status: string;
  original_data: Record<string, unknown> | null;
  proposed_data: Record<string, unknown> | null;
  actor_kind: string | null;
  metadata: {
    source: string;
    entity_type: string;
    entity_id: string | null;
    changed_fields: string[];
  };
}

export interface FinanceAuditQuery {
  nonprofitId: string;
  /** One audited table, or every table when omitted. */
  table?: FinanceAuditedTable | null;
  /** Inclusive calendar dates, YYYY-MM-DD. */
  from?: string | null;
  to?: string | null;
  limit?: number;
}

const RECEIPT_COLUMNS =
  'id, created_at, user_id, nonprofit_id, action, status, original_data, proposed_data, actor_kind, metadata';
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

interface ReceiptQuery {
  select(columns: string): ReceiptQuery;
  eq(column: string, value: string): ReceiptQuery;
  gte(column: string, value: string): ReceiptQuery;
  lte(column: string, value: string): ReceiptQuery;
  order(column: string, options: { ascending: boolean }): ReceiptQuery;
  limit(count: number): ReceiptQuery;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isAuditedTable = (value: unknown): value is FinanceAuditedTable =>
  typeof value === 'string' && (FINANCE_AUDITED_TABLES as readonly string[]).includes(value);

/**
 * One row, checked field by field. A row that is not a finance receipt for
 * this organization is dropped rather than shown: a filter the server ignored
 * must not become a leak on screen.
 */
export function receiptFromRow(value: unknown, nonprofitId: string): FinanceAuditReceipt | null {
  if (!isRecord(value) || !isRecord(value.metadata)) return null;
  const meta = value.metadata;
  if (
    value.nonprofit_id !== nonprofitId ||
    meta.source !== FINANCE_AUDIT_SOURCE ||
    typeof value.id !== 'string' ||
    typeof value.created_at !== 'string' ||
    !Number.isFinite(Date.parse(value.created_at)) ||
    typeof value.action !== 'string' ||
    typeof meta.entity_type !== 'string'
  ) {
    return null;
  }
  return {
    id: value.id,
    created_at: value.created_at,
    user_id: typeof value.user_id === 'string' ? value.user_id : null,
    nonprofit_id: nonprofitId,
    action: value.action,
    status: typeof value.status === 'string' ? value.status : '',
    original_data: isRecord(value.original_data) ? value.original_data : null,
    proposed_data: isRecord(value.proposed_data) ? value.proposed_data : null,
    actor_kind: typeof value.actor_kind === 'string' ? value.actor_kind : null,
    metadata: {
      source: FINANCE_AUDIT_SOURCE,
      entity_type: meta.entity_type,
      entity_id: typeof meta.entity_id === 'string' ? meta.entity_id : null,
      changed_fields: Array.isArray(meta.changed_fields)
        ? meta.changed_fields.filter((f): f is string => typeof f === 'string')
        : [],
    },
  };
}

export const financeAuditApi = {
  /** Newest first. Never throws: a refused read comes back as `error`. */
  list: async (query: FinanceAuditQuery): Promise<ApiResponse<FinanceAuditReceipt[]>> => {
    const nonprofitId = query.nonprofitId;
    if (typeof nonprofitId !== 'string' || !nonprofitId.trim()) {
      return { data: null, error: new Error('An organization is required.') };
    }
    if (query.table != null && !isAuditedTable(query.table)) {
      return { data: null, error: new Error('That table is not part of the finance audit.') };
    }
    for (const bound of [query.from, query.to]) {
      if (bound != null && bound !== '' && !DATE.test(bound)) {
        return { data: null, error: new Error('Enter the date range as calendar dates.') };
      }
    }
    const limit = Math.min(Math.max(1, Math.trunc(query.limit ?? DEFAULT_LIMIT)), MAX_LIMIT);
    try {
      const { data, error } = await api.query('audit_logs', (q: ReceiptQuery) => {
        let built = q
          .select(RECEIPT_COLUMNS)
          .eq('nonprofit_id', nonprofitId)
          .eq('metadata->>source', FINANCE_AUDIT_SOURCE);
        if (query.table) built = built.eq('metadata->>entity_type', query.table);
        if (query.from) built = built.gte('created_at', `${query.from}T00:00:00.000Z`);
        if (query.to) built = built.lte('created_at', `${query.to}T23:59:59.999Z`);
        return built.order('created_at', { ascending: false }).limit(limit);
      });
      if (error) throw error;
      const rows = Array.isArray(data) ? data : [];
      const receipts = rows
        .map((row) => receiptFromRow(row, nonprofitId))
        .filter((r): r is FinanceAuditReceipt => r !== null);
      return { data: receipts, error: null };
    } catch (caught) {
      return {
        data: null,
        error: caught instanceof Error ? caught : new Error('The audit trail could not be read.'),
      };
    }
  },
};
