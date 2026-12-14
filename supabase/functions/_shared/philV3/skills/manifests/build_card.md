---
name: build_card
label: 'Build a card'
goal: 'Build a card for your workspace'
version: 1.0.0
tier: balanced
workspace: phil
slash: build-card
approvalClass: read_only
inputs: a card-building message (create an intake form / build a form / make a card for ...)
outputs: >-
  one or more validated, bounded PhilV3Cards on artifacts.cards, or an abstain when nothing valid is
  produced
sources: []
factualClaims: []
allowedCitationKinds: []
sideEffects: []
abstainWhen:
  - the request is not a card-building intent
  - the provider yields no parseable proposal and the fallback produces nothing valid
  - every proposed card is dropped by validation / cite-or-strip
---

Phil build_card skill (Edge / Deno runtime).

The "card developer": a `read_only` skill that turns a card-building request
("create an intake form", "build a form to collect ...", "make a card for ...")
into one or more validated, bounded `PhilCard`s on `artifacts.cards`. It
replaces v2's hardcoded intakeForm / workBuilder / workflow CTA with one
extensible, generative structure.

`match()` is the card-building predicate with a negative guard so a grant /
mission / strategic phrase does NOT capture (those route to their own skills,
registered earlier). Registered BEFORE `assist`, so a card request is captured
here and every OTHER general question still falls through to the reactive
`assist` fallback.

`run()` orchestration (pure logic lives in `buildCard.io.ts` + `cardBuilder.ts`):

1. Build a prompt + the `CARD_PROPOSAL_SCHEMA` and call `provider.generate`
   with `jsonMode: true` + `responseSchema` (Anthropic via the seam). A failed
   / errored / empty call falls back to a DETERMINISTIC structural intake-form
   proposal (a blank form asserts no fact, so it survives with no citation),
   keeping the skill answerable with no live LLM in CI.
2. `parseCardProposals` parses the strict JSON into raw proposals.
3. `buildCards` constructs + validates + bounds + cite-or-strips each card
   (factual-claim cards need >= 1 live citation; structural cards need none;
   counts / lengths bounded by CARD_CAPS; an invalid card is dropped).
4. > = 1 surviving card -> a `completed` draft carrying `cards`; else abstain.

read_only: `commit()` is a no-op; the skill writes NOTHING (no `assistantActions`,
no `phil_work_item`, no governance write gate touched). A card is a PROPOSAL the
UI renders; any embedded `actions` are governed LAM `TaskActionV1` executed
through the existing approval path, NOT by emitting the card. No money path. The
skill declares NO factual message claims (the per-card evidence discipline lives
in the card-builder), so the loop validator is a no-op for the message text.
Anthropic-only via the seam. No Gemini.

Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No
em dashes.
