---
name: program_health
label: 'Program health'
goal: 'Show program completeness, targets against currents, and the gaps'
version: 1.0.0
tier: light
workspace: programs
slash: program-health
approvalClass: read_only
inputs: '{ nonprofitId; the message may name one program }'
outputs: 'a derived program pulse: spine completeness, targets vs currents, module freshness, and the gap list with its elicitations'
sources:
  - table: nonprofit_programs
    access: read
  - table: program_surface_records
    access: read
factualClaims:
  - program_pulse
allowedCitationKinds:
  - program
sideEffects: []
abstainWhen:
  - the org has no programs on record (recoverable; the copy names the next step)
  - the programs read failed
---

Phil program_health skill (Edge / Deno runtime).

The program pulse: a `read_only`, deterministic skill that answers "how is the
program doing" by DERIVING a diagnostic on every ask and storing nothing. It
lifts the program spine from `nonprofit_programs` (the `_shared/programSpineV1`
mirror), scores the seven completeness checks, reads outcome targets against
logged currents, and folds `program_surface_records` freshness in, so the
answer names both what the program is achieving and what its spec still lacks.

─────────────────────────────────────────────────────────────────────────
THE NEVER-BLANK RULE
─────────────────────────────────────────────────────────────────────────

This skill exists so Phil can ALWAYS produce the program diagnostic. A thin
program is not an abstain: it renders as a gap map whose every row carries the
question that would fill it ("What outcome targets should we track?"), which is
what makes the pulse an intake surface as well as a report. The only abstains
are an org with zero programs (recoverable, next step named) and a failed read.

Every figure is a BINDING into block data resolved from rows the port read,
never a literal in copy, and the one factual claim (`program_pulse`) is cited
with `program` citations to the row(s) the derivation consumed. It makes NO
model call, so no model spend occurs.

All I/O is behind the injected `ProgramHealthPort` (service-role reads,
org-scoped by an explicit `nonprofit_id` filter). Consumes the spine ONLY via
`../mod.ts`. No cross-runtime import. No `any`. No em dashes.
