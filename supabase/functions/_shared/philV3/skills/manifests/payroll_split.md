---
name: payroll_split
label: 'Payroll split'
goal: 'Show how payroll is allocated across functions'
version: 1.0.0
tier: light
workspace: financials
slash: payroll-split
approvalClass: read_only
inputs: '{ nonprofitId }'
outputs: 'Payroll allocation rows as a Finance-green surface (period × share × function)'
sources:
  - table: payroll_allocations
    access: read
factualClaims: []
allowedCitationKinds: []
sideEffects: []
abstainWhen:
  - the payroll allocation read failed
---

Phil payroll_split skill (Edge / Deno runtime).

A `read_only`, deterministic skill that answers "Show payroll split" from
`payroll_allocations`. Emits a surface with `accent: financials` and stages a
navigate TaskAction to `financials:spending:overhead`. Phil never cuts paychecks
or moves cash; allocation edits stage as approve writes elsewhere.
