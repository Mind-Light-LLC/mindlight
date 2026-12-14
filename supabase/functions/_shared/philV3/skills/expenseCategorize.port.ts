/**
 * Phil expense_categorize DB port interface (Edge / Deno runtime).
 *
 * The injectable seam for the `commits_on_approve` write (mirrors
 * grantOutcome.io.ts's port). The skill only ever sees the `ExpenseCategorizePort`
 * interface; tests inject a fake (no live DB), and the deployable entrypoint injects
 * `createExpenseCategorizePort(serviceRoleClient, actorUserId)` from
 * `phil/lib/expenseCategorizePort.ts`.
 *
 * Two responsibilities:
 *   1. `loadTransaction(nonprofitId, transactionId)` reads the gate columns
 *      (`function_type`) scoped by id + nonprofit_id (a foreign-org row loads as
 *      null, which the gate reads as `missing`).
 *   2. `categorizeExpense(payload)` performs the SINGLE gated
 *      `UPDATE financial_transactions SET function_type` with the org scope
 *      RE-ASSERTED in SQL, plus exactly one audit row.
 *
 * The port never leaks a raw DB error: it throws a typed `ExpenseCategorizePortError`.
 * DB row types are hand-mirrored Edge types. No cross-runtime import. No `any`. No em
 * dashes.
 */

import type {
  ExpenseCategorizeWritePayload,
  ExpenseCategorizeWriteResult,
  ExpenseRow,
} from './expenseCategorize.io.ts';

/** The injectable port. The skill depends only on this interface. */
export interface ExpenseCategorizePort {
  /**
   * Read the gate columns for this org + transaction, plus the four display columns
   * a proposal card needs. Null when absent or foreign-org: the org filter is on the
   * VERIFIED nonprofit id, never on anything the caller asserted about the row, so a
   * transaction id from another org reads as `missing` and the skill abstains.
   */
  loadTransaction(nonprofitId: string, transactionId: string): Promise<ExpenseRow | null>;
  /**
   * Run the SINGLE gated `UPDATE financial_transactions SET function_type` with the
   * org scope re-asserted in SQL (`WHERE id AND nonprofit_id`), then write EXACTLY ONE
   * audit row on a successful update. Audit-after-successful-write. Only
   * `function_type` is mutated; no amount, program, or donor column is touched.
   */
  categorizeExpense(payload: ExpenseCategorizeWritePayload): Promise<ExpenseCategorizeWriteResult>;
}

/**
 * Typed port failure. Carries a FIXED, non-sensitive message only; never the raw DB
 * error string, SQL, or any secret. The skill's `commit()` propagates it so the
 * action fails cleanly without a phantom categorized result.
 */
export class ExpenseCategorizePortError extends Error {
  constructor(stage: 'read' | 'write') {
    super(`expense_categorize ${stage} failed`);
    this.name = 'ExpenseCategorizePortError';
  }
}
