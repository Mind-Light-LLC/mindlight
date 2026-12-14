---
name: grant_draft
label: 'Grant draft'
goal: 'Draft a cited grant application from your workspace'
version: 1.0.0
tier: strong
workspace: grants
slash: grant-draft
approvalClass: draft
inputs: '{ opportunityId, requestedSections?, inlineSections?, revise? }'
outputs: a cited grant-application draft written into nonprofit_grant_applications
sources:
  - table: grant_opportunities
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
  - table: nonprofit_grant_applications
    access: write
factualClaims:
  - grant_draft_grounded
allowedCitationKinds:
  - ledger
  - program
  - outcome
  - opportunity
  - chunk
  - sector
  - past_answer
sideEffects:
  - UPDATE nonprofit_grant_applications.question_answers/cited_evidence/phil_drafted_at
abstainWhen:
  - no grant opportunity is in context for the turn
  - no section was supplied and the opportunity has no parsed NOFO questions
  - the org has no citable Mission Ledger / program / outcome source
  - a dealbreaker NOFO requirement maps to a section with zero groundable sources
---

Phil grant_draft skill (Edge / Deno runtime).

The first v3 WRITE skill and the proof of the governed, evidence-bound write
path. Given a nonprofit + an opportunity it drafts a grant application grounded
in the org's Mission Ledger, programs, outcomes, and knowledge chunks, then
(on `commit()`) writes the cited draft into the EXISTING
`public.nonprofit_grant_applications` row via the injected `GrantDraftPort`.

The provider drafts per-section answers (`provider.generate`, whole-section, no
streaming this slice). A bounded cite-or-strip loop enforces that every factual
sentence cites a real source from the bounded source pack: each returned
citation is shape-checked (`isPhilCitation`) and resolved via
`port.resolveCitation`; surviving citations are kept and the sentences they
back stay, uncited sentences are stripped, and the section is re-prompted up to
`maxRepromptAttempts`. After exhaustion a section with some cited content is
KEPT (degraded); a section with zero cited content is DROPPED and noted; a
`dealbreaker` NOFO requirement that cannot be grounded ABSTAINS the whole draft
(no write). The write lands as a Phil-authored DRAFT (`phil_drafted_at = now()`,
`approved_*` NULL, status unchanged) so a later approval gate controls submission.

Anthropic-only via the seam (slice 3): the skill calls `provider.generate` and
never names a model or vendor. `read_only` skills no-op `commit`; this is a
`draft`-class skill, so `commit()` performs the governed write. All I/O is
behind the injected port; the skill body is pure assembly. Consumes the spine
ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.
