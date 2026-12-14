import api from '@api/client';
import { utcDateOnly } from '@lib/orgLocalDate';
import { z } from 'zod';
import type { ApiResponse } from '../../apiClientTypes';
import type { ExpenseEntryReceipt, RecordFinanceExpenseParams } from './expenseEntryTypes';

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const timestamp = z.string().datetime({ offset: true });
const currency = z.string().regex(/^[A-Z]{3}$/);
const major = z.string().regex(/^(0|[1-9]\d*)(\.\d{1,2})?$/);
const allocationCheck = z.discriminatedUnion('state', [
  z.object({ state: z.literal('unallocated'), basis: z.literal('recorded_unreconciled') }),
  z.object({
    state: z.literal('matched_at_entry'),
    basis: z.literal('local_recorded_linked_expenses'),
    allocation_id: uuid,
    grant_id: uuid,
    scope_hash: z.string().regex(/^[a-f0-9]{64}$/),
    allocation_updated_at: timestamp,
    currency,
    allocation_amount_major: major,
    previously_recorded_major: major,
    proposed_major: major,
    remaining_after_major: major,
    linked_record_count: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  }),
]);
const receiptSchema: z.ZodType<ExpenseEntryReceipt> = z
  .object({
    duplicate: z.boolean(),
    transaction: z
      .object({
        id: uuid,
        nonprofit_id: z.string().min(1),
        source: z.literal('manual'),
        external_type: z.literal('manual_expense'),
        external_id: z.string().min(1),
        transaction_type: z.literal('expense'),
        transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        amount: z
          .string()
          .regex(/^-(0|[1-9]\d{0,9})\.\d{2}$/)
          .refine((value) => value !== '-0.00'),
        currency,
        vendor_name: z.string().min(1),
        vendor_id: uuid.nullable(),
        function_type: z.enum(['program', 'management', 'fundraising']),
        fund_type: z.enum(['unrestricted', 'temporarily_restricted', 'permanently_restricted']),
        program_id: uuid.nullable(),
        allocation_id: uuid.nullable(),
        grant_id: uuid.nullable(),
        category: z.string().nullable(),
        receipt_url: z.string().nullable(),
        memo: z.string().nullable(),
        status: z.string().min(1),
        allowability_status: z.enum(['allowed', 'not_allowed', 'needs_review']),
        approved_by: uuid.nullable(),
        approved_at: timestamp.nullable(),
        reconciled_at: timestamp.nullable(),
        reconciliation_meta: z.object({
          manual_expense: z.object({
            version: z.literal(1),
            actor_id: uuid,
            recorded_at: timestamp,
            basis: z.literal('recorded_unreconciled'),
            allocation_check: allocationCheck,
          }),
        }),
      })
      .transform((row) => ({
        ...row,
        vendor_id: row.vendor_id,
        program_id: row.program_id,
        allocation_id: row.allocation_id,
        grant_id: row.grant_id,
        category: row.category,
        receipt_url: row.receipt_url,
        memo: row.memo,
        approved_by: row.approved_by,
        approved_at: row.approved_at,
        reconciled_at: row.reconciled_at,
        reconciliation_meta: {
          manual_expense: {
            ...row.reconciliation_meta.manual_expense,
            allocation_check: row.reconciliation_meta.manual_expense.allocation_check,
          },
        },
      })),
  })
  .transform((receipt) => ({ duplicate: receipt.duplicate, transaction: receipt.transaction }));

export class FinanceExpenseEntryError extends Error {
  constructor(
    message: string,
    readonly code: string | null,
    readonly details: string | null,
    readonly outcome: 'refused' | 'unknown',
  ) {
    super(message);
    this.name = 'FinanceExpenseEntryError';
  }
  get requiresReview(): boolean {
    return this.details?.startsWith('needs_review:') ?? false;
  }
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function failure(value: unknown): FinanceExpenseEntryError {
  const error = object(value) ? value : {};
  const message =
    typeof error.message === 'string' && error.message
      ? error.message
      : 'The expense could not be recorded.';
  const code = typeof error.code === 'string' ? error.code : null;
  const details = typeof error.details === 'string' ? error.details : null;
  const refused = ['22023', '23514', '23505', '23503', '42501', '42883', 'P0002', '40001'].includes(
    code ?? '',
  );
  return new FinanceExpenseEntryError(message, code, details, refused ? 'refused' : 'unknown');
}
function unverified(): FinanceExpenseEntryError {
  return new FinanceExpenseEntryError(
    'The expense save result could not be verified. Retry this expense.',
    'EXPENSE_RECEIPT_UNVERIFIED',
    null,
    'unknown',
  );
}
function payload(expense: RecordFinanceExpenseParams['expense']) {
  return {
    expense_date: expense.expenseDate,
    amount: expense.amount,
    currency: expense.currency,
    payee: expense.payee.trim(),
    function_type: expense.functionType,
    fund_type: expense.fundType,
    program_id: expense.programId?.toLowerCase() || null,
    vendor_id: expense.vendorId?.toLowerCase() || null,
    allocation_id: expense.allocationId?.toLowerCase() || null,
    category: expense.category?.trim() || null,
    receipt_url: expense.receiptUrl?.trim() || null,
    memo: expense.memo?.trim() || null,
  };
}
function matchesRequest(
  receipt: ExpenseEntryReceipt,
  params: RecordFinanceExpenseParams,
  input: ReturnType<typeof payload>,
): boolean {
  const row = receipt.transaction;
  const parts = input.amount.match(/^(0|[1-9]\d{0,9})(?:\.(\d{1,2}))?$/);
  if (!parts || row.amount !== `-${parts[1]}.${(parts[2] ?? '').padEnd(2, '0')}`) return false;
  if (
    row.nonprofit_id !== params.nonprofitId ||
    row.external_id !== `manual-expense:${params.requestId.toLowerCase()}` ||
    row.currency !== input.currency ||
    row.transaction_date !== input.expense_date ||
    row.vendor_name !== input.payee ||
    row.vendor_id !== input.vendor_id ||
    row.function_type !== input.function_type ||
    row.fund_type !== input.fund_type ||
    row.program_id !== input.program_id ||
    row.allocation_id !== input.allocation_id ||
    row.category !== input.category ||
    row.receipt_url !== input.receipt_url ||
    row.memo !== input.memo
  )
    return false;
  const date = new Date(`${row.transaction_date}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || utcDateOnly(date) !== row.transaction_date) return false;
  const check = row.reconciliation_meta.manual_expense.allocation_check;
  if (row.allocation_id === null) {
    if (check.state !== 'unallocated' || row.grant_id !== null || row.fund_type !== 'unrestricted')
      return false;
  } else if (
    check.state !== 'matched_at_entry' ||
    check.allocation_id !== row.allocation_id ||
    check.grant_id !== row.grant_id ||
    check.currency !== row.currency
  )
    return false;
  return (
    receipt.duplicate ||
    (row.status === 'pending' &&
      row.allowability_status === 'needs_review' &&
      row.approved_by === null &&
      row.approved_at === null &&
      row.reconciled_at === null)
  );
}

export const expenseEntryApi = {
  async record(params: RecordFinanceExpenseParams): Promise<ApiResponse<ExpenseEntryReceipt>> {
    try {
      const input = payload(params.expense);
      const response: unknown = await api.rpc('record_finance_expense', {
        p_nonprofit_id: params.nonprofitId,
        p_request_id: params.requestId.toLowerCase(),
        p_expense: input,
      });
      if (!object(response) || !('error' in response)) return { data: null, error: unverified() };
      if (response.error !== null) return { data: null, error: failure(response.error) };
      const parsed = receiptSchema.safeParse(response.data);
      if (!parsed.success || !matchesRequest(parsed.data, params, input))
        return { data: null, error: unverified() };
      return { data: parsed.data, error: null };
    } catch (error: unknown) {
      return { data: null, error: failure(error) };
    }
  },
};
