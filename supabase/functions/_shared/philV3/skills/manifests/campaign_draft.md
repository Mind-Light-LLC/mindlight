---
name: campaign_draft
label: 'Campaign draft'
goal: 'Draft a campaign from your cited work'
version: 1.0.0
tier: strong
workspace: campaigns
slash: campaign
approvalClass: read_only
inputs: '{ campaignId, style? }'
outputs: a cited campaign draft emitted as a PhilV3Card on artifacts.cards
sources:
  - table: campaigns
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
factualClaims:
  - campaign_draft_grounded
allowedCitationKinds:
  - ledger
  - program
  - outcome
  - chunk
sideEffects: []
abstainWhen:
  - no campaign row resolves for the requested campaignId
  - the org has no citable Mission Ledger / program / outcome / chunk source to ground the campaign
  - no narrative survives cite-or-strip (the card is dropped)
---

Phil campaign_draft skill (Edge / Deno runtime).

A READ-ONLY skill that drafts a fundraising campaign as a native `PhilCard`,
grounded in the org's perceived world model (mission / pillars / programs /
outcomes / knowledge chunks) plus the campaign row's own framing fields. It
mirrors `grant_draft`'s draft discipline (cite-or-strip, abstain over fabricate)
and `build_card`'s card emission (one validated, bounded card on
`artifacts.cards`), but it WRITES NOTHING: no money path, no publish, no
campaign-status change, no DB write in the chat turn. The injected
`CampaignDraftPort` has NO `writeDraft` method, so a write is structurally
impossible.

`match()` is the campaign-draft predicate with a negative guard so a grant /
funding-opportunity phrasing does NOT capture (that routes to grant_draft, which
is registered earlier). Registered AFTER the grant / mission / strategize skills
and BEFORE build_card + assist, so a campaign-draft intent is captured here, a
card intent still reaches build_card, and every other general question still
falls through to the reactive assist fallback.

`run()` orchestration (pure logic lives in `campaignDraft.io.ts` + `cardBuilder.ts`):

1. Read `campaignId` from `ctx.extra`; abstain if absent (no provider call).
2. `port.loadSourcePack` the campaign framing + ledger / program / outcome /
   chunk grounding; abstain when no citable source grounds an org claim.
3. Build the campaign prompt and call `provider.generate` once (Anthropic via
   the seam, `jsonMode: true`, `modelForTier`). A failed / errored / thrown
   call falls back to `deterministicCampaignDraft` (grounded in the framing +
   in-pack citable snippets, so it survives cite-or-strip with real citations),
   NOT abstain. Abstain is reserved for no-grounding.
4. Parse + sentence-level cite-or-strip the narrative so the summary is built
   from surviving cited sentences only; assemble the `CardProposal` with the
   narrative in `summary` (the factual gate keys off `summary`).
5. `buildCards` constructs + validates + bounds + LIVE cite-or-strips the card
   with the injected `resolveCitation`; a card with zero surviving live
   citations is DROPPED. No surviving card -> abstain.
6. Otherwise return a `SkillDraft` carrying `cards: [card]`, asserting the one
   `campaign_draft_grounded` claim with the surviving citations.

read_only: `commit()` is a no-op; it writes NOTHING and carries the card through
(the `build_card` pattern). The card asserts a factual claim (non-empty
`summary`), so the loop validator enforces >= 1 surviving allowed-kind citation;
a campaign card with no live citation is BLOCKED, never emitted as a fabricated
`completed`. Anthropic-only via the seam. No Gemini.

Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No
em dashes.
