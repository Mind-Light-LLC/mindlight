/**
 * Domain API for `public.finance_close_items`.
 * Persists month-close readiness checks, Form 990 schedule checks, upcoming
 * deadline overrides, and audit receipt voucher notes per organization.
 * No em dashes.
 */
import api from '@api/client';

export type FinanceCloseWorkbench =
  'board_close' | 'tax_990' | 'up_next_deadline' | 'audit_voucher';

export interface FinanceCloseItemRow {
  id: string;
  nonprofit_id: string;
  workbench: FinanceCloseWorkbench;
  scope_key: string;
  item_key: string;
  completed: boolean;
  target_date: string | null;
  note: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface UpsertFinanceCloseItemInput {
  nonprofitId: string;
  workbench: FinanceCloseWorkbench;
  scopeKey?: string;
  itemKey: string;
  completed?: boolean;
  targetDate?: string | null;
  note?: string | null;
  updatedBy?: string | null;
}

interface CloseItemReadChain {
  select: (columns: string) => CloseItemReadChain;
  eq: (column: string, value: string) => CloseItemReadChain;
  is: (column: string, value: null) => CloseItemReadChain;
  order: (column: string, options: { ascending: boolean }) => CloseItemReadChain;
}

const CLOSE_ITEM_SELECT_COLUMNS =
  'id, nonprofit_id, workbench, scope_key, item_key, completed, target_date, note, updated_by, created_at, updated_at, deleted_at';

export const financeCloseItemsApi = {
  listFinanceCloseItems: async (
    nonprofitId: string,
    workbench: FinanceCloseWorkbench,
    scopeKey = 'org',
  ): Promise<{ data: FinanceCloseItemRow[]; error: unknown }> => {
    const normalizedScope = scopeKey.trim() || 'org';
    const res = await api.query('finance_close_items', (q: unknown) =>
      (q as CloseItemReadChain)
        .select(CLOSE_ITEM_SELECT_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .eq('workbench', workbench)
        .eq('scope_key', normalizedScope)
        .is('deleted_at', null)
        .order('item_key', { ascending: true }),
    );
    return {
      data: (res.data ?? []) as FinanceCloseItemRow[],
      error: res.error ?? null,
    };
  },

  upsertFinanceCloseItem: async (
    input: UpsertFinanceCloseItemInput,
  ): Promise<{ data: FinanceCloseItemRow | null; error: unknown }> => {
    const normalizedScope = input.scopeKey?.trim() || 'org';
    const normalizedItemKey = input.itemKey.trim();
    const normalizedDate =
      typeof input.targetDate === 'string' ? input.targetDate.trim() || null : null;
    const normalizedNote = typeof input.note === 'string' ? input.note.trim() || null : null;

    const res = await api.upsert(
      'finance_close_items',
      {
        nonprofit_id: input.nonprofitId,
        workbench: input.workbench,
        scope_key: normalizedScope,
        item_key: normalizedItemKey,
        completed: Boolean(input.completed),
        target_date: normalizedDate,
        note: normalizedNote,
        updated_by: input.updatedBy ?? null,
        deleted_at: null,
      },
      { onConflict: 'nonprofit_id,workbench,scope_key,item_key' },
    );

    return {
      data: (res.data as FinanceCloseItemRow | null) ?? null,
      error: res.error ?? null,
    };
  },
};
