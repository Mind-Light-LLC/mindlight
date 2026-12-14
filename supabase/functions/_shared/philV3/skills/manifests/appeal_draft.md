---
name: appeal_draft
label: 'Fundraising appeal'
goal: 'Compose a cited fundraising appeal for review'
version: 1.0.0
tier: strong
workspace: donors
slash: appeal
approvalClass: read_only
inputs: '{ nonprofitId }'
outputs: 'a cited, grounded fundraising appeal draft the human reviews and sends'
sources:
  - table: nonprofit_mission
    access: read
  - table: nonprofit_pillars
    access: read
  - table: nonprofit_program_outcomes
    access: read
factualClaims:
  - org_appeal
allowedCitationKinds:
  - ledger
  - outcome
sideEffects: []
abstainWhen:
  - the org has no mission / pillars / outcomes to cite
  - the provider errored or returned an empty completion
  - no grounded org claim survived cite-or-strip
---

Phil appeal_draft skill (Edge / Deno runtime).

A `read_only`, strong-tier, GENERATIVE skill that composes a warm general
fundraising appeal grounded in the org's cited mission / pillars / outcomes. It
reads NO donor PII and NO giving totals in this wave; it composes, it never sends.

Cite-or-strip: the provider is instructed to make only org claims backed by a
provided source and to declare the source keys it used; the skill then keeps only
citations whose key resolved, and if NOTHING grounded survives it abstains rather
than emit an unsupported org claim. Empty grounding, a provider error, or an empty
completion each abstain cleanly (never a fabricated draft).

The composed appeal is STAGED on `draftAction` (a draft the human reviews and
sends); `commit()` is a no-op that carries the citations through. No nonprofit row
is written. All I/O is behind the injected `AppealDraftPort` (grounding) and the
provider. Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No
`any`. No em dashes. Copy uses "giving / support / gift", never "money".
