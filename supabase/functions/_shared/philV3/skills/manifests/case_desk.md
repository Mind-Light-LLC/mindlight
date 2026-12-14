---
name: case_desk
label: 'Case desk'
goal: 'Show who on the caseload needs you now and what is waiting in verification'
version: 1.0.0
tier: light
workspace: programs
slash: null
approvalClass: read_only
inputs: '{ nonprofitId, userId }'
outputs: 'A ranked list of residents and households that need attention, or the verification queue'
sources:
  - table: program_enrollments
    access: read
  - table: people
    access: read
  - table: nonprofit_programs
    access: read
  - table: households
    access: read
  - table: household_members
    access: read
  - table: case_messages
    access: read
  - table: case_checklist_items
    access: read
  - table: eligibility_receipts
    access: read
  - table: assistance_requests
    access: read
factualClaims:
  - case_desk
allowedCitationKinds:
  - aggregate
sideEffects: []
abstainWhen:
  - the case desk read failed
  - the case tables do not exist in this workspace
---

Phil case_desk skill (Edge / Deno runtime).

A `read_only`, deterministic skill for the four-room product (orgs with
`cases.card_grid` on). It answers "who needs me this morning" from the caller's
own caseload (`program_enrollments.owner_profile_id`), or the whole agency when
they own no cases, and "what is waiting in verification" from pending and
expiring eligibility receipts. Reasons are fixed domain rules: an unanswered
resident text, an overdue or due-soon checklist item, a payment waiting for
Finance, a proof waiting for approval or about to expire. Reads go through the
caller's RLS-scoped client when there is one; otherwise restricted people,
confidential programs and restricted households are left out. Never invents rows.
