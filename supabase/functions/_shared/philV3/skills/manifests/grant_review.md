---
name: grant_review
label: 'Grant review'
goal: 'Check a grant application for readiness and evidence gaps'
version: 1.0.0
tier: balanced
workspace: grants
slash: grant-review
approvalClass: read_only
inputs: '{ applicationId }'
outputs: a readiness review with drift-checked evidence coverage
sources:
  - table: nonprofit_grant_applications
    access: read
  - table: nonprofit_mission
    access: read
  - table: nonprofit_pillars
    access: read
  - table: nonprofit_aspirations
    access: read
  - table: nonprofit_programs
    access: read
  - table: nonprofit_program_outcomes
    access: read
  - table: phil_knowledge_chunks
    access: read
factualClaims: []
allowedCitationKinds:
  - ledger
  - program
  - outcome
  - opportunity
  - chunk
sideEffects: []
abstainWhen:
  - the application row does not exist
  - the application is already submitted or in a decided status
---

Phil grant_review skill (Edge / Deno runtime).

A `read_only` readiness review: given a nonprofit + one grant-application id it
reads the row, re-resolves EVERY `cited_evidence` ref against the LIVE Ledger /
programs / outcomes / chunks (drift detection), and returns a structured
`{ readiness, blockers, suggestions, evidenceCoverage }` readout. It writes
nothing (a `read_only` skill: `commit()` is a no-op) and abstains on a missing or
already-submitted / decided row.

A readiness report asserts nothing new about the nonprofit (it is meta-commentary
on the draft), so the contract carries an EMPTY `factualClaims` list and the loop
evidence gate is a no-op for it; drift is surfaced inside the readout, not enforced
by the loop gate. The readiness + coverage core is fully DETERMINISTIC, so the
skill runs with no live LLM in CI. An OPTIONAL, bounded provider-generated
`suggestions` field is OFF by default; when enabled, a provider error falls back to
the deterministic suggestion list (never throws, mirroring slice-5 tolerance).

All I/O is behind the injected `GrantReviewPort`; the skill body is pure assembly
plus (optionally) one provider call. Consumes the spine ONLY via `../mod.ts`. No
cross-runtime import. No `any`. No em dashes.
