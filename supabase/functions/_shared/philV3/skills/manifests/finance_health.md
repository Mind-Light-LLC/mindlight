---
name: finance_health
label: 'Finance health'
goal: 'Show spend, the program versus overhead split, and top buckets'
version: 1.0.0
tier: light
workspace: financials
slash: finance-health
approvalClass: read_only
inputs: '{ nonprofitId, windowDays? }'
outputs: 'a cited finances snapshot: total spend, program vs overhead split, top program buckets'
sources:
  - table: financial_transactions
    access: read
factualClaims:
  - finance_snapshot
allowedCitationKinds:
  - transaction
sideEffects: []
abstainWhen:
  - the workspace has no expense transactions in the window
  - the finances read failed
---

Phil finance_health skill (Edge / Deno runtime).

A `read_only`, deterministic skill that answers "how are our finances" with a
server-side replica of the dashboard `programCostSnapshot`: total spend in a
rolling window, the program vs overhead split, and the top program buckets, all
over `financial_transactions` scoped to the org. It makes NO model call (the
summary is deterministic structured text), so no model spend occurs.

Empty-state discipline (the fix for the silent-empty finance bug): with no expense
data the skill abstains (recoverable) with a clear "connect / no data yet" message,
NEVER a fabricated or zero-implied-as-real figure.

Every stated figure is grounded: the single factual claim (`finance_snapshot`) is
cited with `transaction` citations to representative rows the aggregation rolled
up. The result exposes the confidence-cascade signals (`schemaValid`,
`provenanceCoverage`, `rowsConsidered`) on the draftAction mirror; this wave builds
NO routing on them.

All I/O is behind the injected `FinanceHealthPort`; the body is pure mapping.
Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em
dashes. Copy uses "finances / spending", never "money".
