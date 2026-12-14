/**
 * Phil finance_health DB port interface (Edge / Deno runtime).
 *
 * The injectable seam that owns the skill's single READ so the skill body stays
 * pure aggregation (mirrors donorBrief.port.ts). The skill only ever sees the
 * `FinanceHealthPort` interface; tests inject a fake (no live DB), and the
 * deployable entrypoint injects `createFinanceHealthPort(serviceRoleClient)` from
 * `phil/lib/financeHealthPort.ts`.
 *
 * One read, READ ONLY: the org's expense-like `financial_transactions` rows inside a
 * rolling window, org-scoped by an explicit `nonprofit_id` filter (RED-tier: a
 * missing filter leaks another org's finances). The port never leaks a raw DB
 * error: it throws a typed `FinanceHealthPortError` with a fixed message; the skill
 * catches it and abstains. DB row types are hand-mirrored Edge types (the deliberate
 * Edge-mirror duplication), not imported from `src/`. No cross-runtime import. No
 * `any`. No em dashes.
 */

/**
 * One `financial_transactions` row the snapshot rolls up. The row id is retained so
 * the aggregated figure can cite representative rows (`transaction` citations). The
 * shape is the minimal projection the aggregation needs; it carries no donor or
 * account PII.
 */
export interface FinanceTxnRow {
  /** financial_transactions.id, the row a citation points at. */
  id: string;
  /** Signed amount; the aggregation takes the absolute value of expense rows. */
  amount: number;
  /** ISO date string (YYYY-MM-DD or full ISO), or null when unknown. */
  transactionDate: string | null;
  /** The ledger transaction type (expense / payroll / bill / ...), or null. */
  transactionType: string | null;
  /** Free-form category label, or null. */
  category: string | null;
  /** The program the spend is tagged to, or null (untagged = overhead bucket). */
  programArea: string | null;
}

/** Arguments to the expense read. */
export interface LoadExpenseTransactionsArgs {
  nonprofitId: string;
  /** Inclusive lower bound on `transaction_date` (YYYY-MM-DD), the window start. */
  sinceYmd: string;
}

/** The injectable port. The skill depends only on this interface. */
export interface FinanceHealthPort {
  /**
   * Load the org's `financial_transactions` rows on/after `sinceYmd`, org-scoped
   * by `nonprofit_id`. Empty-safe: no rows yields `[]`. The skill filters to
   * expense-like rows in pure code so the aggregation matches the dashboard model.
   */
  loadExpenseTransactions(args: LoadExpenseTransactionsArgs): Promise<FinanceTxnRow[]>;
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
 * Normalize one raw DB row into a `FinanceTxnRow`. Pure; never throws. A row with no
 * usable id is dropped by the caller (an id is required to cite the figure).
 */
export function normalizeFinanceRow(raw: unknown): FinanceTxnRow | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === 'string' && row.id.trim().length > 0 ? row.id : '';
  if (id.length === 0) return null;
  return {
    id,
    amount: toFiniteNumber(row.amount),
    transactionDate: toNullableString(row.transaction_date),
    transactionType: toNullableString(row.transaction_type),
    category: toNullableString(row.category),
    programArea: toNullableString(row.program_area),
  };
}

/**
 * Typed port failure. Carries a FIXED, non-sensitive message only; never the raw DB
 * error string, SQL, or any secret. The skill turns this into an abstain.
 */
export class FinanceHealthPortError extends Error {
  constructor() {
    super('finance_health read failed');
    this.name = 'FinanceHealthPortError';
  }
}
