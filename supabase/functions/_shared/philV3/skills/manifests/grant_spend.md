---
name: grant_spend
label: 'Grant spending'
goal: 'Compare committed against spent on each grant allocation'
version: 1.0.0
tier: light
workspace: financials
slash: grant-spend
approvalClass: read_only
inputs: '{ nonprofitId }'
outputs: 'a cite-or-strip grant-spend summary: committed vs spent per allocation'
sources:
  - table: grant_allocations
    access: read
  - table: nonprofit_grant_applications
    access: read
    via: funder / title join
  - table: financial_transactions
    access: read
    via: allocation_id spend rollup
factualClaims:
  - grant_spend
allowedCitationKinds:
  - grant_allocation
sideEffects: []
abstainWhen:
  - the workspace has no grant allocations on record
  - no figure can be traced to a grant_allocations row
  - the grant-spend read failed
---

Phil grant_spend skill (Edge / Deno runtime).

A `read_only`, deterministic, CITE-OR-STRIP skill that answers "where is our grant
funding going" from `grant_allocations` joined to `nonprofit_grant_applications` with the
spend-to-date rolled from `financial_transactions`. It makes NO model call.

Cite-or-strip is MANDATORY and strict: every dollar figure the skill states must
trace to a `grant_allocations` row. A figure it cannot trace is STRIPPED, never
emitted; if nothing is traceable it abstains rather than emit an untraced total.
Contract `allowedCitationKinds: ['grant_allocation']` gates this at the loop
evidence layer.

Empty-state discipline: with no allocations the skill abstains (recoverable) with a
clear "no data yet" message, never a fabricated zero. The result exposes the
confidence-cascade signals on the draftAction mirror; this wave builds NO routing
on them.

All I/O is behind the injected `GrantSpendPort`; the body is pure mapping. Consumes
the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.
Copy uses "finances / funding / spending", never "money".
