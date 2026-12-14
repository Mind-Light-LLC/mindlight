---
name: grant_outcome
label: 'Record an outcome'
goal: 'Record whether a grant was funded or declined'
version: 1.0.0
tier: light
workspace: grants
slash: grant-outcome
approvalClass: commits_on_approve
inputs: '{ applicationId, confirmed: { outcome, awardedAmount?, decisionNotes?, programOutcomes?[] } }'
outputs: >-
  a submitted grant application with its funded/declined decision recorded plus measured program
  outcomes
sources:
  - table: nonprofit_grant_applications
    access: read
  - table: nonprofit_grant_applications
    access: write
  - table: nonprofit_program_outcomes
    access: write
factualClaims: []
allowedCitationKinds:
  - program
sideEffects:
  - >-
    UPDATE nonprofit_grant_applications decision_date, amount_awarded, notes; declined sets
    status=declined; funded leaves status unchanged at submitted (gate re-asserted in SQL); the
    money trigger can never fire
  - 'INSERT nonprofit_program_outcomes rows with source_attribution=phil:grant_outcome:<run_id>'
abstainWhen:
  - the application row does not exist
  - the application is not in submitted status
  - the application already has a recorded decision (a terminal status)
---

Phil grant_outcome skill (Edge / Deno runtime).

A `commits_on_approve` skill that RECORDS a grant decision (funded or declined)
plus the measured program outcomes, WITHOUT ever moving money. It makes no model
call on the decision / amount path: the gate is deterministic and the verdict and
amount are pure HUMAN inputs threaded through the entrypoint. `run()` loads the
gate columns, runs the pure `evaluateOutcomeGate`, and:

- on a not-submitted / already-decided / missing decision, ABSTAINS (no write),
- on a `recordable` (submitted) row, STAGES the decision payload assembled from
  the human-confirmed input on `draftAction` with NO factual claim, so the loop
  emits a `completed` envelope describing the pending decision and writes nothing
  (core.ts stages `commits_on_approve` skills, it does NOT auto-call `commit()`).

The actual audited write happens in `commit()`, which the dedicated entrypoint
`grant_outcome` ACTION invokes after re-running the gate with the human-confirmed
input. The port re-asserts the gate in SQL (`status='submitted'`), so the money
trigger (`status='awarded'`, `baseline.sql:1799`) can never fire from this path.

THE MONEY-SAFETY INVARIANT: the staged payload's `decisionStatus` is the
`'declined' | 'submitted'` union (`'awarded'` is unrepresentable). FUNDED leaves
the status at `submitted` and records the fact in `decision_date`,
`amount_awarded` and `notes`; DECLINED sets `status='declined'`. Neither sets
`'awarded'`, so no `financial_transactions` row and no fund movement is possible.

Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em
dashes.
