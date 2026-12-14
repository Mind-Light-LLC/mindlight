---
name: strategize
label: 'Strategize'
goal: 'Surface the next actions and predictions from your data'
version: 1.0.0
tier: balanced
workspace: phil
slash: strategize
approvalClass: read_only
inputs: a strategic-suggestion message (what should I focus on / what do you suggest / how are we doing)
outputs: >-
  the world-model top suggested next-actions + key predictions, each grounded to a snapshot field,
  or an abstain when the snapshot is too empty
sources:
  - table: nonprofits
    access: read
  - table: nonprofit_programs
    access: read
  - table: financial_transactions
    access: read
  - table: nonprofit_grant_applications
    access: read
  - table: nonprofit_mission
    access: read
  - table: nonprofit_pillars
    access: read
  - table: nonprofit_aspirations
    access: read
  - table: nonprofit_program_outcomes
    access: read
factualClaims:
  - strategic_suggestion
allowedCitationKinds:
  - ledger
  - program
  - outcome
sideEffects: []
abstainWhen:
  - 'the snapshot is too empty to suggest (no org, no programs, no mission ledger)'
  - no suggestion survives cite-or-strip
  - the perceive or cognize read failed
---

Phil strategize skill (Edge / Deno runtime).

The first PROACTIVE skill: a `read_only` skill that turns Phil from a reactive
answerer into a proposer. On a strategic-suggestion intent ("what should I
focus on", "what do you suggest", "how are we doing") it perceives the org's
world-model snapshot, cognizes a BOUNDED strategic outlook (the shipped
`planning.generatePlan` + `dynamics.predictAll` via the cognize port), and
returns the top suggested next-actions plus key predictions, each GROUNDED to
the snapshot field(s) that drove it via cite-or-strip. It abstains when the
snapshot is too empty to suggest.

`match()` is the strategic-suggestion predicate with a negative guard so a pure
grant or mission verb does NOT capture (that routes to its own skill).
Registered BEFORE `assist`, so a strategic intent is captured here and every
OTHER general question still falls through to the reactive `assist` fallback;
every specific grant / mission skill (registered earlier) still wins.

`run()` orchestration (pure logic lives in `strategize.io.ts`):

1. Perceive the snapshot + Mission Ledger snippets, and cognize the outlook,
   both behind injected ports. A perceive / cognize failure abstains with
   fixed copy (no leaked DB text).
2. Empty-snapshot abstain BEFORE any provider call: no org, no programs, no
   ledger, or an outlook with no groundable suggestion -> abstain.
3. Assemble a BOUNDED, id-tagged strategy context (`buildStrategyContext`):
   every CITABLE suggestion line carries its live driver handle(s);
   predictions are honestly framed (sector baseline vs personalized) and
   non-citable.
4. OPTIONAL provider call (Anthropic via the seam) to rephrase the already
   grounded suggestion lines. A failed / errored call falls back to the
   deterministic serialized outlook text (it does NOT abstain, because the
   suggestions are deterministic from the world model), so the skill stays
   answerable with no live LLM in CI.
5. Cite-or-strip: keep only suggestion sentences whose `[kind:ref]` marker
   resolves to an in-context, live driver handle; build the surviving
   `PhilCitation[]`.
6. No surviving cited suggestion -> abstain (the anti-fabrication guard).
   Otherwise a `SkillDraft` asserting `strategic_suggestion` with the
   surviving citations; `read_only` `commit()` is a no-op.

The loop's validator then enforces that `strategic_suggestion` carries at least
one allowed-kind (`ledger | program | outcome`) citation; a suggestion with
zero surviving citations is BLOCKED by the loop, never emitted as a fabricated
`completed`. SECTOR PRIORS ONLY: cognize passes no outcomes, so the learned
posterior is out of scope. read_only: writes NOTHING. Anthropic-only via the
seam; the provider only optionally phrases. No Gemini.

Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No
em dashes.
