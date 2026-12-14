---
name: expense_categorize
label: 'Categorize expenses'
goal: 'Tag a transaction with its 990 functional class'
version: 1.0.0
tier: light
workspace: financials
slash: categorize
approvalClass: commits_on_approve
inputs: '{ transactionId, confirmed: { functionType } }'
outputs: a single financial_transactions row tagged with its 990 functional class
sources:
  - table: financial_transactions
    access: read
  - table: financial_transactions
    access: write
factualClaims: []
allowedCitationKinds: []
sideEffects:
  - >-
    UPDATE financial_transactions SET function_type WHERE id AND nonprofit_id (org scope re-asserted
    in SQL); no amount / program / donor column touched
abstainWhen:
  - the transaction row does not exist or belongs to another org
  - the requested class is not one of program / management / fundraising
  - no human-confirmed class is present (asks which class)
---

Phil expense_categorize skill (Edge / Deno runtime).

A `commits_on_approve` WRITE skill that assigns a `financial_transactions` row's
990 functional class (`program | management | fundraising`), WITHOUT ever writing
from the model loop. It makes NO model call: the gate is deterministic and the
target id + chosen class are pure HUMAN inputs threaded through the entrypoint.

`run()` loads the gate row via the port, runs the pure `evaluateExpenseGate`, and:

- on a missing / foreign-org row, ABSTAINS (no write, no draftAction),
- on an out-of-allow-list class, ABSTAINS (no write, no draftAction),
- on a chat turn with NO human-confirmed class, ABSTAINS asking which class
  (a categorize turn carries no approved verdict yet, mirroring grant_outcome),
- on a categorizable row + a confirmed class, STAGES the assignment on
  `draftAction` with ZERO factual claims. The loop stages this class and never
  calls `commit()`.

The actual audited `UPDATE financial_transactions SET function_type` happens ONLY in
`commit()`, invoked by the governed `expenseCategorizeAction.ts` after a human
approval, with the org scope re-asserted in SQL. `draftActionToExpensePayload`
rejects any class outside the three-value allow-list, so a tampered payload can
never write an arbitrary string.

Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em
dashes.
