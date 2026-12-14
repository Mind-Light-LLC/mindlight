# Mission Ledger

The source-of-truth surface for an organization's mission, pillars, aspirations, and voice profile, consumed by nonprofit admins and used as evidence by Phil.

## Entry points

- `MissionLedgerView.tsx` (read-only fixture-shaped render used by the dev harness and Phil citations into `/mission-ledger/...`)
- `MissionLedgerEditingView.tsx` (editing-enabled view wired to the `missionLedger` domain module with inline revision history)
- `MissionLedgerReviewRoute.tsx` (**the only routed surface**, at `/mission-ledger/:nonprofitId/review`) — loads the live Ledger, composes a starter from public data when it finds none, and renders `MissionLedgerReviewFlow`
- `MissionLedgerReviewFlow.tsx` ("review your starter Ledger": per-row Keep/Edit/Discard over what the bootstrapper composed)

## How a Ledger gets populated

`supabase/functions/mission-ledger-bootstrapper/` composes mission, pillars,
aspirations, and a voice profile from the org's IRS BMF row and a bounded crawl
of its own website, then upserts all four tables and writes a `pending_review`
`audit_logs` row.

It is called from two places, and only these two:

1. `startMissionLedgerBootstrap` in the create-account provisioning path, fired
   fire-and-forget once an org is provisioned.
2. `useMissionLedgerReview`, when the review route loads and finds a Ledger the
   bootstrapper has never written to. This is the backstop for a lost run.

Both go through `bootstrapMissionLedger` in `@api`. Do not invoke the edge
function directly.

## Internal structure

- `components/`: `SectionReadouts` (mission, pillars, aspirations, voice) and `RevisionHistoryPanel`.
- `editors/`: per-section editor surfaces (mission, pillars, aspirations, voice) plus form state and validation.
- `fixtures/`: `missionLedgerFixture` (empty + populated) used by tests and the dev harness.
- `hooks/`: `useMissionLedgerEditing`, the section-aware editing controller.

## Imports

Use the barrel: `import { X } from '@features/mission-ledger'`. Do not import deeper than the feature root from other features.

## Related docs

- `docs/engineering/MISSION_LEDGER.md`
