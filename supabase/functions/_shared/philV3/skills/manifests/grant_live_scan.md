---
name: grant_live_scan
label: 'Find grants'
goal: 'Search the live web for open grants that fit your work'
version: 1.0.0
tier: balanced
workspace: grants
slash: find-grants
approvalClass: draft
inputs: '{ nonprofitId }'
outputs: >-
  a ranked recommendation over currently open, web-verified opportunities that are NOT yet in the
  tracked corpus: one primary pick with a thesis traceable to stated overlaps, the ones worth filing
  in parallel, and the eligibility exclusions stated with their disqualifier
sources:
  - table: nonprofit_mission
    access: read
    via: grant_search port loader
  - table: nonprofit_pillars
    access: read
    via: grant_search port loader
  - table: grant_opportunities
    access: read
    via: dedupe live finds against the corpus
  - table: 'web:openrouter_grounded_search'
    access: read
    via: OpenRouter web plugin; row-level cite-or-strip on url citations
  - table: 'web:irs_990pf_via_propublica'
    access: read
    via: each fresh funder's latest 990-PF, name to EIN through ProPublica search, Part XV grants parsed; cited as web (the filing URL); off with PHIL_GRANT_FOUNDATION_PROOF_ENABLED=false
  - table: grant_sync_queue
    access: write
    via: commit() enqueues verified survivors (system_ingest) behind PHIL_GRANT_LIVE_SCAN_WRITE_ENABLED
factualClaims:
  - live_grant_candidate
allowedCitationKinds:
  - web
  - ledger
sideEffects:
  - >-
    INSERT public.grant_sync_queue (type=system_ingest, source=phil_live_scan): one row per
    web-verified discovery, gated by PHIL_GRANT_LIVE_SCAN_WRITE_ENABLED, drained by grant-worker for
    enrichment
abstainWhen:
  - the flag is off (the skill never routes)
  - no Mission Ledger row to ground the search query
  - the grounded web search failed
  - zero candidates survive url-citation verification
  - >-
    every verified candidate is ruled out on eligibility (the exclusions are returned as the answer,
    with no factual claim asserted)
---

Phil grant_live_scan skill (Edge / Deno runtime).

The LIVE lane of grant discovery: given an explicit live-web ask ("scan the
web for new grants for us"), it grounds a web search in the org's Mission
Ledger, runs ONE grounded OpenRouter web-search call (the `web` plugin, url
citations back), then applies row-level cite-or-strip: a candidate survives
ONLY when its application URL's host is backed by a returned web citation
and its deadline is not already past. Survivors are deduped against the
tracked `grant_opportunities` corpus so the answer is precisely "open
opportunities NOT already in your system".

Survivors are then RANKED into a ladder (`grantDiscoveryLadder.io.ts`): one
primary pick whose thesis names the specific overlaps that produced it, the
ones worth filing in parallel, and an explicit "ruled out" list carrying each
disqualifier. The flat table this used to emit left the reader to work out
which of eight rows deserved a month, and buried the two facts that most often
waste one (invitation-only, and a lead-applicant type that is not a nonprofit)
in a drop count. Every pick keeps its `web` citation plus the `ledger` driver.

FLAG-DARK by default: `match()` returns false unless
`PHIL_GRANT_LIVE_SCAN_ENABLED` is on, so registering the skill changes
nothing in production until the operator flips the env. The predicate also
requires an explicit live-web cue, so the corpus `grant_search` skill keeps
every ordinary discovery ask.

GOVERNED write-back (Engine 2): the skill is `draft` (the repo's governed
write class the loop's `commit()` runs, exactly like `grant_draft`), NOT
`read_only`. A SECOND flag `PHIL_GRANT_LIVE_SCAN_WRITE_ENABLED` (DEFAULT OFF)
gates ONLY the write-back: `run()` stages the web-verified survivors on the
draft's `draftAction` and `commit()` ENQUEUES them into `grant_sync_queue` as
`system_ingest` items the `grant-worker` drains for full NOFO enrichment,
labeled `source: 'phil_live_scan'` and tagged with the discovering
nonprofit. With the write flag OFF, `run()` stages nothing and `commit()` is
a byte-identical no-op (the scan still returns its read answer). Any enqueue
error is caught (fail-soft) so a write failure never breaks the turn. The
model call lives behind the injected port (`args.provider` is unused), so the
suite tests the whole skill with a fake port and zero network.

All I/O is behind `GrantLiveScanPort`. Consumes the spine ONLY via
`../mod.ts` types. No cross-runtime import. No `any`. No em dashes.
