---
name: grant_submit
label: 'Record a submission'
goal: 'Record an approved application as submitted'
version: 1.0.0
tier: light
workspace: grants
slash: grant-submit
approvalClass: commits_on_approve
inputs: '{ applicationId }'
outputs: an approved grant application transitioned to status=submitted
sources:
  - table: nonprofit_grant_applications
    access: read
  - table: nonprofit_grant_applications
    access: write
factualClaims: []
allowedCitationKinds: []
sideEffects:
  - "UPDATE nonprofit_grant_applications.status='submitted', submitted_date=now() (approval-gated)"
abstainWhen:
  - the application row does not exist
  - the application is not approved (approved_by_user OR approved_at is NULL)
  - the application is already submitted or in a decided status
---

Phil grant_submit skill (Edge / Deno runtime).

A `commits_on_approve` skill that moves an APPROVED grant-application draft to
`status = 'submitted'` with `submitted_date = now()`. It makes no model call: the
gate and the status write are deterministic. `run()` loads the gate columns, runs
the pure `evaluateSubmitGate`, and:

- on a non-approved / already-submitted / missing decision, ABSTAINS (no write),
- on an `approved` decision, STAGES the submit payload on `draftAction` with NO
  factual claim, so the loop emits a `completed` envelope describing the pending
  submit and writes nothing (core.ts stages `commits_on_approve` skills, it does
  NOT auto-call `commit()`).

The actual audited UPDATE happens in `commit()`, which the dedicated entrypoint
`grant_submit` ACTION invokes after re-running the gate. The port re-asserts the
approval gate in SQL (defense in depth behind the skill gate), so a race cannot
submit an unapproved row even if the skill gate were bypassed.

The skill NEVER writes the approval columns: the staged payload type
(`GrantSubmitWritePayload`) cannot carry `approved_by_user` / `approved_at`, so
there is no model self-approval path. Consumes the spine ONLY via `../mod.ts`. No
cross-runtime import. No `any`. No em dashes.
