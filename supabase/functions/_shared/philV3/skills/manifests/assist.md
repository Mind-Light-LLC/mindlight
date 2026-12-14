---
name: assist
label: 'Ask Phil'
goal: 'Answer from your workspace, citing what it used'
version: 1.0.0
tier: balanced
workspace: phil
slash: null
approvalClass: read_only
inputs: any user message (the general fallback)
outputs: 'a grounded, evidence-cited answer, or a clarify-style reply when nothing grounds'
sources:
  - table: phil_knowledge_chunks
    access: read
    via: recency-ordered retrieval port
  - table: phil_sector_knowledge_chunks
    access: read
    via: sector knowledge port
  - table: nonprofit_mission
    access: read
  - table: nonprofit_pillars
    access: read
  - table: nonprofit_aspirations
    access: read
  - table: nonprofit_program_outcomes
    access: read
  - table: nonprofit_programs
    access: read
  - table: nonprofits
    access: read
  - table: financial_transactions
    access: read
  - table: campaigns
    access: read
  - table: program_artifacts
    access: read
    via: list_program_artifacts (titles only)
  - table: program_surface_records
    access: read
    via: 'get_program_surface_activity (counts only, never record bodies)'
  - table: phil_memory_entries
    access: read
  - table: nonprofit_field_facts
    access: read
factualClaims:
  - grounded_answer
allowedCitationKinds:
  - chunk
  - ledger
  - program
  - outcome
  - sector
  - web
  - financial
  - transaction
  - donation
  - event
  - campaign
  - team
  - nonprofit
  - opportunity
  - assertion
  - grant_allocation
  - grant
  - grant_application
  - fund
  - budget
  - aggregate
sideEffects: []
abstainWhen:
  - empty snapshot and no relevant chunks (org-factual turns only)
  - >-
    brand-new / empty workspace: no org profile or mission, no programs, no ledger, no financials
    (aware turns, pre-loop answerability gate)
  - no sentence survives cite-or-strip (org-factual / aware turns)
  - the perceive or retrieval read failed (org-factual / aware turns)
  - the provider call failed (org-factual / aware turns)
  - >-
    capability / general turns never abstain: they answer with no org claim, or fall back
    deterministically
---

Phil assist skill (Edge / Deno runtime).

The everyday "ask Phil anything" skill: a `read_only` UNIVERSAL FALLBACK that
grounds a general question in the org's world-model snapshot plus recency-read
knowledge chunks and answers with an evidence-cited, cite-or-strip reply. It
replaces the fixed-text `clarify` skill as the registered last resort, so there
is ONE grounded everyday-Phil path that degrades to a clarify-style reply when
it cannot ground.

`match()` returns true always (the fallback). Registered LAST, so every
specific `grant_*` skill still wins routing; assist only runs when nothing more
specific matched.

`run()` has TWO paths. When an `awareRunner` is wired (production, slice 2.4) the
PRIMARY path is the self-aware ReAct loop (`runAwarePath`): it perceives the cheap
baseline once, runs the loop (which fetches its own grounding IN-TURN via the P0
world-model read tools, bounded by the retrieval budget), and verifies the loop's
final text with `verifyTurn` (a turn-scoped cite-or-strip that keeps marker-free
identity / reasoning / coarse-summary sentences and drops any sentence whose
`[kind:ref]` marker does not resolve to a live, in-turn-retrieved citation). It
degrades exactly like the classifier path: a perceive failure or a loop provider
error abstains with the lookup-failed copy; an empty verified text (every sentence
dropped) abstains with the ungrounded copy.

When NO `awareRunner` is wired, `run()` delegates to the GRACEFUL FALLBACK in
`assist.fallback.ts` (`runClassifierPath`): the keyword-classifier orchestration
unchanged from before slice 2.4. It classifies the turn; a capability / general
(non-org-factual) turn answers with a prompt that forbids inventing org facts and
never abstains on a missing org; an org-factual turn perceives + recency-retrieves
behind the injected ports, assembles a bounded grounded context, calls the
provider for a cited JSON answer, and runs cite-or-strip (no surviving sentence
abstains). The behavior is byte-for-byte the prior path; it just lives in the
sibling module so this skill shell stays within the modularity cap.

Both paths feed the same loop validator: it enforces that `grounded_answer`
carries at least one allowed-kind citation, and `resolveCitation` (deps-injected)
re-confirms liveness. A factual answer with zero surviving citations is BLOCKED by
the loop, never emitted as a fabricated `completed`.

read_only: `commit()` is a no-op; the skill writes NOTHING (no `assistantActions`,
no `phil_work_item`, no governance write gate touched). The ANSWER uses the
Anthropic chat provider via `resolveProvider`; no Gemini, no embedding call.

Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.
