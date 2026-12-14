---
name: finance_coding_queue
label: 'Coding queue'
goal: 'List the transactions still waiting to be coded'
version: 1.0.0
tier: light
workspace: financials
slash: coding-queue
approvalClass: read_only
inputs: '{ nonprofitId }'
outputs: 'Inbox rows that still need coding or matching, as a Finance-green surface'
sources:
  - table: financial_transactions
    access: read
factualClaims:
  - coding_queue
allowedCitationKinds:
  - transaction
sideEffects: []
abstainWhen:
  - the coding queue read failed
---

Phil finance_coding_queue skill (Edge / Deno runtime).

A `read_only`, deterministic skill that answers "What needs coding?" with the
Spending › Inbox queue: unmatched / uncoded expense rows. Emits a surface block
with `accent: financials` and stages a navigate TaskAction to
`financials:spending:inbox`. Never invents rows. Never moves cash.
