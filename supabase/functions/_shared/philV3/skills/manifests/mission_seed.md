---
name: mission_seed
label: 'Set up your mission'
goal: 'Draft a starter mission, pillars, aspirations, and voice'
version: 1.0.0
tier: balanced
workspace: phil
slash: mission-setup
approvalClass: commits_on_approve
inputs: '{ nonprofitId, userContext? }'
outputs: 'a drafted starter Mission Ledger (mission, pillars, aspirations, voice), each field cited'
sources:
  - table: foundation_profiles
    access: read
  - table: nonprofits
    access: read
    via: the org-record seed source (mission_statement / description / tagline)
  - table: nonprofit_mission
    access: write
    via: missionLedgerPort (fires revision trigger)
  - table: nonprofit_pillars
    access: write
    via: missionLedgerPort (fires revision trigger)
  - table: nonprofit_aspirations
    access: write
    via: missionLedgerPort (fires revision trigger)
  - table: nonprofit_voice_profile
    access: write
    via: missionLedgerPort (fires revision trigger)
factualClaims:
  - mission
  - pillars
  - aspirations
  - voice
allowedCitationKinds:
  - foundation
  - user
  - nonprofit
sideEffects:
  - >-
    UPSERT/INSERT nonprofit_mission|pillars|aspirations|voice_profile via missionLedgerPort (fires
    mission_ledger_revisions trigger), one audit_logs row
abstainWhen:
  - no foundation_profiles row for the EIN AND no user-supplied context (including the statement typed alongside the seed command) AND no org-record text to seed from
  - no drafted field survives cite-or-strip
  - the source read failed
---

Phil mission_seed skill (Edge / Deno runtime).

A `commits_on_approve` skill that DRAFTS a starter Mission Ledger (mission, pillars,
aspirations, voice) for a human to confirm, each field cited to its source, and
ABSTAINS when there is no source to seed from. The source is a `foundation_profiles`
990-PF row (a `foundation` citation) or an explicit user statement in the transcript
(a `user` citation); seeding an empty Ledger can never cite the Ledger itself.

Flow:

- `run()` loads the foundation source via the port, resolves the user context,
  and runs the pure `evaluateSeedSource` gate. No source -> ABSTAIN (route the
  human to manual entry; no write, no model call beyond the cheap gate).
- With a source, it builds the cited draft. On the chat turn the provider MAY
  phrase the draft (Anthropic via the seam); on the confirm action a no-op
  provider is injected and the human-confirmed draft rides `ctx.extra.confirmedDraft`,
  so the confirm path re-asserts the source gate WITHOUT re-calling the model.
- cite-or-strip drops any field with no surviving citation; if NOTHING survives,
  the skill abstains. Otherwise it STAGES the draft on `draftAction`, so the loop
  emits a `completed` envelope carrying the staged draft and writes nothing
  (core.ts stages `commits_on_approve` skills, it does NOT auto-call `commit()`).

The actual audited write happens in `commit()`, which the dedicated entrypoint
`mission_seed` ACTION invokes after re-running `run()`. The port writes the four
Ledger CONTENT tables (the `applyStarterLedger` upsert / insert pattern, setting
`source_system='phil'` + `updated_by=<JWT actor>`) so the SECURITY DEFINER
`log_mission_ledger_revision()` trigger appends the revisions. There is NEVER a
direct `mission_ledger_revisions` INSERT.

Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em
dashes.
