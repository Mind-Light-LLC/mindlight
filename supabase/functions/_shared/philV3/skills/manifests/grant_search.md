---
name: grant_search
label: 'Grant search'
goal: 'Rank tracked grant opportunities against your mission'
version: 1.0.0
tier: light
workspace: grants
slash: null
approvalClass: read_only
inputs: '{ nonprofitId, filters? }'
outputs: a ranked list of grant fits with cited rationales and blockers
sources:
  - table: grant_opportunities
    access: read
    via: match_grant_opportunities_for_nonprofit RPC
  - table: nonprofit_mission
    access: read
  - table: nonprofit_pillars
    access: read
  - table: nonprofit_aspirations
    access: read
  - table: nonprofit_voice_profile
    access: read
  - table: nonprofits
    access: read
    via: the org-record fallback driver (empty-ledger grounding)
factualClaims:
  - grant_fit
allowedCitationKinds:
  - ledger
  - opportunity
  - nonprofit
sideEffects: []
abstainWhen:
  - no opportunity at or above the fit floor
  - no Mission Ledger row AND no org-record text (mission_statement, description, tagline) to cite as the fit driver
  - the grant-match read failed
---

Phil grant_search skill (Edge / Deno runtime).

The first v3 DOMAIN skill: a `read_only` retrieval skill that proves the skill
pattern end to end on real data. Given a nonprofit and optional filters it
queries the hardened, jurisdiction-aware RPC (grounded in the org's STORED
mission embedding, read server-side by the RPC) and returns a ranked list of
`{ opportunityId, fitScore, fitRationale, blockers[] }`.

Evidence is first-class: every fit rationale cites its grounding driver plus the
`opportunity` it is about. The driver is Ledger-first (a `ledger` citation); with
an empty Ledger it falls back to the org's own `nonprofits` record (a `nonprofit`
citation on mission_statement / description / tagline), because the match RPC
reads the stored org embedding and never the Ledger. When the RPC returns
nothing at/above the fit floor, OR neither a Ledger row nor org-record text
exists to cite, the skill ABSTAINS rather than emit an uncited or empty fit.

NO model loop: `run()` NEVER calls `args.provider.generate` (the fit rationale
is deterministic structured text), so `meta.modelId` stays null and no model
spend occurs. NO embedding-API call (the RPC reads the stored embedding). NO
Gemini. `read_only`: `commit()` is a no-op; nothing is written.

All I/O is behind the injected `GrantSearchPort`; the skill body is pure
mapping. Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No
`any`. No em dashes.
