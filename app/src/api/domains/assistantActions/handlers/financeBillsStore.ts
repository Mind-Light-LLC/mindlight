/**
 * Data access for the finance bills handlers. Every read and update is scoped to the
 * caller's organization by `nonprofit_id` on top of RLS (active org admins only, per
 * the 2026-11-25 schema attestation), and every update returns the row it changed so
 * a write RLS silently filtered out reads as "not saved", never as success.
 *
 * Columns are the live ones (schema attestation, Finance bills, 2026-11-25). Amounts
 * are integer cents. Approve and reject never write `status` directly: the database
 * trigger `guard_finance_approval_record` refuses that for every non-owner caller, so
 * decisions go through `record_finance_approval` (`financeApprovalApi`).
 *
 * No `any`. No em dashes.
 */

import api from '@api/client';
import type { TablesInsert, TablesUpdate } from '@/types/supabase';
import { financeApprovalApi } from '../../approvals';
import type { FinanceApprovalEntityType, FinanceApprovalState } from '../../approvals';
import type { BillsRow } from './financeBillsGuard';

export interface StoreResult {
  row: BillsRow | null;
  error: string | null;
}

interface RawResult {
  data: unknown;
  error: { message: string } | null;
}

function first(result: RawResult): StoreResult {
  if (result.error) return { row: null, error: result.error.message || 'Database error' };
  const rows = Array.isArray(result.data) ? result.data : [];
  const row = rows[0];
  return { row: row && typeof row === 'object' ? (row as BillsRow) : null, error: null };
}

const VENDOR_COLUMNS =
  'id, name, category, contact_name, contact_email, contact_phone, payment_terms, w9_status, notes';
const INVOICE_COLUMNS =
  'id, vendor_id, description, amount, invoice_number, invoice_date, due_date, status, paid_date, approval_revision';
const EXPENSE_COLUMNS = 'id, description, amount, status, approval_revision';

export const financeBillsStore = {
  async readVendor(id: string, nonprofitId: string): Promise<StoreResult> {
    const result = await api.supabase
      .from('vendors')
      .select(VENDOR_COLUMNS)
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .limit(1);
    return first(result);
  },

  async readInvoice(id: string, nonprofitId: string): Promise<StoreResult> {
    const result = await api.supabase
      .from('vendor_invoices')
      .select(INVOICE_COLUMNS)
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .limit(1);
    return first(result);
  },

  async readExpenseRequest(id: string, nonprofitId: string): Promise<StoreResult> {
    const result = await api.supabase
      .from('expense_requests')
      .select(EXPENSE_COLUMNS)
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .limit(1);
    return first(result);
  },

  async updateVendor(
    id: string,
    nonprofitId: string,
    values: TablesUpdate<'vendors'>,
  ): Promise<StoreResult> {
    const result = await api.supabase
      .from('vendors')
      .update({ ...values, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .select('id')
      .limit(1);
    return first(result);
  },

  async updateInvoice(
    id: string,
    nonprofitId: string,
    values: TablesUpdate<'vendor_invoices'>,
  ): Promise<StoreResult> {
    const result = await api.supabase
      .from('vendor_invoices')
      .update({ ...values, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .select('id')
      .limit(1);
    return first(result);
  },

  async insertVendor(values: TablesInsert<'vendors'>): Promise<StoreResult> {
    return first(await api.supabase.from('vendors').insert(values).select('id').limit(1));
  },

  async insertInvoice(values: TablesInsert<'vendor_invoices'>): Promise<StoreResult> {
    return first(await api.supabase.from('vendor_invoices').insert(values).select('id').limit(1));
  },

  /**
   * The receipt file an expense was read from, scoped to the caller's organization and
   * never a deleted one. Its `public_url` is what the expense form stores as
   * `receipt_url`, so a Phil-staged request links its document the same way.
   */
  async readWorkspaceFile(id: string, nonprofitId: string): Promise<StoreResult> {
    const result = await api.supabase
      .from('workspace_files')
      .select('id, public_url')
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .limit(1);
    return first(result);
  },

  async insertExpenseRequest(values: TablesInsert<'expense_requests'>): Promise<StoreResult> {
    return first(await api.supabase.from('expense_requests').insert(values).select('id').limit(1));
  },

  /** The signed-in person, who is the approver on the post-approval path. */
  async currentUserId(): Promise<string | null> {
    try {
      const { data } = await api.supabase.auth.getUser();
      return data?.user?.id ?? null;
    } catch {
      return null;
    }
  },

  /**
   * Record an approve or reject decision through the database's approval door. The
   * decision is pinned to the revision and content hash the approval state reports,
   * and refused when that revision is not the one the handler just read.
   */
  async recordDecision(input: {
    nonprofitId: string;
    entityType: FinanceApprovalEntityType;
    entityId: string;
    expectedRevision: number;
    decision: 'approve' | 'reject';
    note: string | null;
  }): Promise<{ state: FinanceApprovalState | null; error: string | null }> {
    const subject = {
      nonprofitId: input.nonprofitId,
      entityType: input.entityType,
      entityId: input.entityId,
    };
    const current = await financeApprovalApi.getState(subject);
    const state = current.data;
    if (current.error || !state) {
      return { state: null, error: 'Could not read the approval state. Nothing changed.' };
    }
    if (state.revision !== input.expectedRevision) {
      return { state: null, error: 'stale' };
    }
    if (state.block_reason) return { state: null, error: state.block_reason };
    const recorded = await financeApprovalApi.recordDecision({
      ...subject,
      expectedRevision: state.revision,
      expectedContentHash: state.content_hash,
      expectedPolicyRevision: state.policy_revision,
      expectedPolicyHash: state.policy_hash,
      decision: input.decision,
      note: input.note ?? undefined,
    });
    if (recorded.error || !recorded.data) {
      const message =
        recorded.error && typeof recorded.error === 'object' && 'message' in recorded.error
          ? String((recorded.error as { message: unknown }).message)
          : 'The decision was not recorded.';
      return { state: null, error: message };
    }
    return { state: recorded.data, error: null };
  },
};
