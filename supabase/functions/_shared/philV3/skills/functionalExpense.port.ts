/**
 * Phil functional_expense DB port interface (Edge / Deno runtime).
 *
 * The injectable seam that owns the skill's single READ so the skill body stays pure
 * split math (mirrors financeHealth.port.ts). The skill only ever sees the
 * `FunctionalExpensePort` interface; tests inject a fake, and the deployable
 * entrypoint injects `createFunctionalExpensePort(serviceRoleClient)` from
 * `phil/lib/functionalExpensePort.ts`.
 *
 * One read, READ ONLY: the org's expense-like `financial_transactions` rows with their
 * `function_type` tag, org-scoped by an explicit `nonprofit_id` filter (RED-tier). A
 * read failure throws a typed `FunctionalExpensePortError`; the skill abstains. DB row
 * types are hand-mirrored Edge types. No cross-runtime import. No `any`. No em dashes.
 */

/**
 * One `financial_transactions` row the functional split reads. `functionType` is the
 * 990 functional class (`program | management | fundraising`) or null (untagged). The
 * id is retained so a stated split figure can cite the tagged rows.
 */
export interface FunctionalTxnRow {
  /** financial_transactions.id, the row a citation points at. */
  id: string;
  /** Signed amount; the split takes the absolute value of expense rows. */
  amount: number;
  /** The 990 functional class, or null when untagged. */
  functionType: string | null;
  /** The ledger transaction type (used to filter to expense-like rows), or null. */
  transactionType: string | null;
}

/**
 * The expense-like `transaction_type` values the functional split counts. The single
 * source of truth shared with the DB port (`createFunctionalExpensePort`) and the
 * pure in-memory filter (`EXPENSE_STYLE` in `functionalExpense.io.ts`), so the SQL
 * `.in()` filter and the in-memory filter cannot drift. Income / `'transfer'` /
 * `'refund_received'` rows are kept out of the read window this way, so they can no
 * longer consume the scan cap and push expense rows out of the answer. Stored
 * lowercase (the Plaid, Stripe, and QuickBooks writers all use lowercase).
 */
export const EXPENSE_TYPES: readonly string[] = [
  'expense',
  'payroll',
  'reimbursement',
  'transfer_out',
  'bill',
  'refund_issued',
];

/** Arguments to the functional-expense read. */
export interface LoadFunctionTypeRowsArgs {
  nonprofitId: string;
}

/** The injectable port. The skill depends only on this interface. */
export interface FunctionalExpensePort {
  /**
   * Load the org's expense-like `financial_transactions` rows with their
   * `function_type`, org-scoped by `nonprofit_id`. Empty-safe: no rows yields `[]`.
   */
  loadFunctionTypeRows(args: LoadFunctionTypeRowsArgs): Promise<FunctionalTxnRow[]>;
}

/** Read a finite number from an unknown value, defaulting to 0 (never throws). */
function toFiniteNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = typeof value === 'string' ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Read a nullable string field (null when absent / empty / non-string). */
function toNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

/**
 * Normalize one raw DB row into a `FunctionalTxnRow`. Pure; never throws. A row with
 * no usable id is dropped by the caller (an id is required to cite the figure).
 */
export function normalizeFunctionalRow(raw: unknown): FunctionalTxnRow | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === 'string' && row.id.trim().length > 0 ? row.id : '';
  if (id.length === 0) return null;
  return {
    id,
    amount: toFiniteNumber(row.amount),
    functionType: toNullableString(row.function_type),
    transactionType: toNullableString(row.transaction_type),
  };
}

/**
 * Typed port failure. Carries a FIXED, non-sensitive message only; never the raw DB
 * error string, SQL, or any secret. The skill turns this into an abstain.
 */
export class FunctionalExpensePortError extends Error {
  constructor() {
    super('functional_expense read failed');
    this.name = 'FunctionalExpensePortError';
  }
}
