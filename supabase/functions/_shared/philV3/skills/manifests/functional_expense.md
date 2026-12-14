---
name: functional_expense
label: 'Functional expense split'
goal: 'Split spending across program, management, and fundraising'
version: 1.0.0
tier: balanced
workspace: financials
slash: functional-expense
approvalClass: read_only
inputs: '{ nonprofitId }'
outputs: a cited program / management / fundraising split with tagged coverage
sources:
  - table: financial_transactions
    access: read
    via: function_type split
factualClaims:
  - functional_split
allowedCitationKinds:
  - transaction
sideEffects: []
abstainWhen:
  - the workspace has no expenses to classify
  - tagged coverage is below the reporting threshold
  - the functional expense read failed
---

Phil functional_expense skill (Edge / Deno runtime).

A `read_only`, deterministic skill that answers "are we ready for the 990" by
splitting expense spending into program / management / fundraising from the
`function_type` tag on `financial_transactions`. It makes NO model call.

Honesty invariants:

- the split is computed from TAGGED rows only; it NEVER applies the src 75/15/10
  heuristic (that would fabricate a split),
- tagged coverage is a first-class number; below `COVERAGE_THRESHOLD` the skill
  returns the honest low-coverage state instead of a misleading split,
- with no expense data at all it abstains (recoverable) with a "no data yet"
  message, never a fabricated zero.

The single factual claim (`functional_split`) is cited with `transaction` citations
to representative TAGGED rows. The result exposes the confidence-cascade signals on
the draftAction mirror; this wave builds NO routing on them.

All I/O is behind the injected `FunctionalExpensePort`; the body is pure mapping.
Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em
dashes. Copy uses "finances / spending", never "money".
