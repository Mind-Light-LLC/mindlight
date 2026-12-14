---
name: mission_edit
label: 'Edit your mission'
goal: 'Revise one field of your mission ledger'
version: 1.0.0
tier: light
workspace: phil
slash: mission-edit
approvalClass: commits_on_approve
inputs: '{ nonprofitId, section, entityId?, field, newValue, rationale, citations[], override? }'
outputs: a single revised Mission Ledger field with a cited rationale
sources:
  - table: nonprofit_mission
    access: read
  - table: mission_ledger_revisions
    access: read
  - table: nonprofit_mission
    access: write
    via: missionLedgerPort (fires revision trigger)
factualClaims:
  - field
allowedCitationKinds:
  - ledger
  - user
  - foundation
  - chunk
sideEffects:
  - >-
    UPDATE the one named field on nonprofit_<section> via missionLedgerPort (fires
    mission_ledger_revisions trigger), one audit_logs row
abstainWhen:
  - rationale is empty
  - no source citation supplied
  - the new value contradicts a recent revision and override is not set
  - the target row does not exist
---

Phil mission_edit skill (Edge / Deno runtime).

A `commits_on_approve` skill that proposes ONE Mission Ledger field revision with a
REQUIRED rationale that cites at least one source, and ABSTAINS when the new value
contradicts a recent revision without a human override. It makes NO model call: the
gate is deterministic and the field / value / rationale / source are pure human
inputs threaded through the entrypoint (the model never self-confirms a Ledger
change).

Flow:

- `run()` loads the current field value + the latest `mission_ledger_revisions`
  snapshot for the section via the port, runs the pure `evaluateEditGate`, and:
  - on missing-row / missing-rationale / missing-source / contradiction-without-
    override, ABSTAINS (no write),
  - on `editable`, STAGES the single-field write payload on `draftAction` with a
    `ledger` / `user` citation, so the loop emits a `completed` envelope and
    writes nothing (core.ts stages `commits_on_approve` skills, it does NOT
    auto-call `commit()`).

The actual audited write happens in `commit()`, which the dedicated entrypoint
`mission_edit` ACTION invokes after re-running the gate. The port UPDATEs the ONE
named field on the content table (setting `source_system='phil'` +
`updated_by=<JWT actor>`) so the SECURITY DEFINER `log_mission_ledger_revision()`
trigger appends the revision. There is NEVER a direct `mission_ledger_revisions`
INSERT, and the staged payload type forbids a second field / a forged source.

Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em
dashes.
