---
name: loi_draft
label: 'Letter of inquiry'
goal: 'Compose a letter of inquiry before a full application'
version: 1.0.0
tier: strong
workspace: grants
slash: loi
approvalClass: read_only
inputs: '{ opportunityId? | foundationId? }'
outputs: 'a cited, structured Letter of Inquiry draft (returned as text; never written or sent)'
sources:
  - table: grant_opportunities
    access: read
  - table: foundation_profiles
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
  - table: phil_sector_knowledge_chunks
    access: read
factualClaims:
  - loi_grounded
allowedCitationKinds:
  - ledger
  - program
  - outcome
  - opportunity
  - foundation
  - chunk
  - sector
sideEffects: []
abstainWhen:
  - no grant opportunity or foundation anchor is present in the turn
  - the org has no citable Mission Ledger / program / outcome / chunk source
  - no LOI section could be grounded in a cited source
---

Phil loi_draft skill (Edge / Deno runtime).

The payoff of grant discovery. From a discovered grant `opportunityId` OR a
matched `foundationId` (resolved from the turn ctx) plus the org context, it
drafts a cited, structured, 1-2 page Letter of Inquiry: fit-with-funder, the
community need, the program summary, the request, and org credibility/capacity.

Modeled on `grant_draft` (structure, port injection, per-section provider call,
cite-or-strip, honest abstain) with ONE deliberate difference: it WRITES NOTHING
and SENDS NOTHING. An LOI goes to the funder, not through the org's own comms,
so this is `read_only`: the skill returns the cited letter as text for the human
to review, edit, copy, and send themselves. There is no write payload, no
`draftAction`, and no send path by construction, which is the strongest possible
guarantee that a model loop never emits a nonprofit-facing side effect here.

The provider drafts each fixed LOI section (`provider.generate`, whole-section).
A bounded cite-or-strip loop (REUSED verbatim from grant_draft via
`buildCitedAnswer`) keeps ONLY sentences whose inline `[kind:id]` marker resolves
to a live pack row through the injected `resolveCitation`; uncited sentences are
stripped and the section is re-prompted up to `maxRepromptAttempts`. A section
that grounds nothing is DROPPED; if NO section grounds, the whole draft ABSTAINS
(recoverable) rather than emit ungrounded prose. Deterministic where grant_draft
is: same pack + same scripted replies produce the same letter.

Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.
