/**
 * The finance specialists as in-turn tools (Phil Auditor groundwork, 2026-09-22).
 *
 * Before this file the finance skills were reachable ONLY by the keyword router
 * (`phil/lib/deps.ts`): a turn that landed in `assist` could not call them, so
 * a sub-agent (which only ever gets tools the parent turn already holds) could not
 * name them either. These specs are spread into `SPECIALIST_TOOL_SPECS` and
 * `STAGED_SPECIALIST_TOOL_SPECS` with one line each, so the wrappers, flags and
 * fail-soft behaviour are exactly the existing ones.
 *
 * WHICH SKILLS, AND WHY (keyed by skill contract name):
 *   - finance_health, functional_expense, grant_spend, finance_coding_queue:
 *     `read_only`, deterministic (no model call), org-scoped by the verified
 *     nonprofit id, and every figure they state is cited to a transaction or
 *     grant_allocation row. They ignore the request text, so a model cannot steer
 *     them anywhere the router could not.
 *   - expense_categorize (STAGED): commits_on_approve. The target transaction is
 *     the ingress-resolved pointer on `ctx.extra.transactionId`, never the model's
 *     text, and a chat turn only ever stages a proposal card whose commit refuses
 *     without a human-chosen class. The staged wrapper runs `run()`, never
 *     `commit()`.
 *
 * LEFT KEYWORD-ROUTED, deliberately:
 *   - transaction_match: a chat turn can never carry the confirmed target (it
 *     arrives only on the governed action), so as a tool it would always abstain,
 *     and the client has no staged card for its kind.
 *   - payroll_split: states a payroll total with NO citation (its surface says so)
 *     over staff compensation rows. A tool would hand the model an uncited figure.
 *
 * The spec shapes are structural so this file imports nothing from the wrappers.
 * No `any`, no em dashes.
 */

interface FinanceSpecialistToolSpec {
  toolName: string;
  description: string;
}

/** Read-only finance specialists, spread into `SPECIALIST_TOOL_SPECS`. */
export const FINANCE_SPECIALIST_TOOL_SPECS: Readonly<Record<string, FinanceSpecialistToolSpec>> = {
  finance_health: {
    toolName: 'get_finance_health',
    description:
      "Read this organization's spending picture from its own transaction records: " +
      'total spend over the LAST 90 DAYS (a rolling window, not fiscal-year-to-date), ' +
      'the program versus overhead split, and the largest program buckets, each figure ' +
      'cited to transaction rows. Use for "how are our finances", spending mix, or ' +
      'overhead questions. It does not compute cash on hand or runway; pair it with ' +
      'get_burn_summary for burn. With no expense records it says so: relay that, never ' +
      'a zero. Pass the question in `request`.',
  },
  functional_expense: {
    toolName: 'get_functional_expense_split',
    description:
      "Split this organization's expenses into program, management and general, and " +
      'fundraising (the functional view Form 990 Part IX asks for), computed ONLY from ' +
      'transactions that carry a function tag, with the tagged coverage stated. When ' +
      'coverage is too low it returns that honest state instead of a split, and it never ' +
      'applies a default percentage heuristic. Use for 990 readiness, functional ' +
      'allocation, or overhead ratio questions. Pass the question in `request`.',
  },
  grant_spend: {
    toolName: 'get_grant_spend',
    description:
      'Report where grant funding is going: each grant allocation on file with its ' +
      'spend to date, every dollar figure traced to a grant allocation row (a figure it ' +
      'cannot trace is dropped, never estimated). Use for grant spend, drawdown, or ' +
      '"how much of this grant have we spent" questions. With no allocations on file it ' +
      'says so. NOT for finding new grants. Pass the grant or question in `request`.',
  },
  finance_coding_queue: {
    toolName: 'list_uncoded_transactions',
    description:
      'List the expense transactions still waiting in the Spending Inbox for a function ' +
      'code (program, management, fundraising), each cited to its transaction row, with ' +
      'a link to the inbox. Use for "what needs coding", uncategorized spending, or ' +
      'month-end cleanup questions. Read only; it codes nothing. Pass the question in ' +
      '`request`.',
  },
};

/** commits_on_approve finance specialists, spread into `STAGED_SPECIALIST_TOOL_SPECS`. */
export const FINANCE_STAGED_SPECIALIST_TOOL_SPECS: Readonly<
  Record<string, FinanceSpecialistToolSpec>
> = {
  expense_categorize: {
    toolName: 'stage_expense_category',
    description:
      'STAGE a function-code proposal (program, management, or fundraising) for the ONE ' +
      'transaction this conversation was opened on, as a card the user must approve; it ' +
      'applies NOTHING now. The transaction is fixed by the page the user asked from: ' +
      'you cannot choose a different one, and with no transaction in context it ' +
      'declines. Use when the user asks to code or categorize this expense. Pass what ' +
      'they said about the expense in `request`. After it stages, tell the user the ' +
      'proposal awaits their approval; NEVER say it was categorized or saved.',
  },
};
