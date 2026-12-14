# Volunteers

Volunteer operations: roster, opportunities (the signup forms staff create),
and the value calculator. Since 2026-08-12 these surfaces render inside the
Team workspace's Volunteers group (founder direction: one people-place and a
slimmer rail); the standalone `volunteers` dashboard tab retired, and its id
aliases to `team` in `normalizeDashboardTab` and `WORKSPACE_ALIASES` so stored
member allowlists and deep links keep resolving.

## Entry points

- Mounted by `TeamView` (`@features/team`) via the barrel exports
  `VolunteersOverviewSubtab`, `VolunteersPeopleSubtab`,
  `VolunteersOpportunitiesSubtab`.
- `VolunteersView.tsx` stays exported for reversibility but has no registry
  mount.

## Internal structure

- Mounted subtabs: `OverviewSubtab` (which includes the Value Calculator line
  reading the rate via `volunteerValueSettingsApi`), `PeopleSubtab` (unified
  volunteer roster with `VolunteerImportModal` and workspace volunteer access),
  and `OpportunitiesSubtab` (with the folded `SignupPageCard` from
  `promote-subtab/`). Overview and Opportunities both open creation through
  `blueprint/OpportunityCreateSheet`.
- Unmounted on purpose, left behind with the standalone tab: `SettingsSubtab`
  (local-only toggles, nothing persisted). Mount it only once it carries real
  behavior.
- `EventsSubtab` is also unmounted, but no longer for that reason. T094 rebuilt
  it on the org's real `nonprofit_events` rows (`eventsApi.list`), split into
  Upcoming and Past by date, with loading, error and empty states. Corrected
  2026-08-25: this file said it "renders placeholder constants, not live data",
  which was true of the version that mapped over two empty arrays and read
  `event.volunteers.signed` / `.needed`, neither of which is a column.
  - What it deliberately still does not show is a volunteer count per event.
    Nothing links the two: `volunteer_signups` hangs off
    `volunteer_opportunities`, and `nonprofit_events.current_attendees` counts
    registrations. The one honest volunteer signal an event carries is the
    composer's "Volunteer Day" chip (`event_metadata.kind`), which badges a card
    and never filters the list, because most rows predate the chip.
  - It carries no create action. Events are created in the Events workspace,
    which owns that write plus its ticket tiers. The old "Create Event" button
    had no `onClick` at all.
  - Mounting it means choosing where it belongs in the Team workspace, which is
    a founder call and was not this cell's task, same as `PromoteSubtab` below.
    Mounting costs one line in `TeamView` plus a barrel export.
  - `events-subtab/volunteerEvents.ts` is PURE TS (no React, no `@api`), same
    rule as the blueprint contract, and carries the date-splitting and
    registration rules under test.
- `PromoteSubtab` is also unmounted, but no longer for that reason. T082
  rebuilt it: the address it hands out is served by
  [`@features/volunteer-public`](../volunteer-public/README.md), QR / embed /
  preview open real panels, the header action opens the same
  `OpportunityCreateSheet` as the rest of the workspace, and the four stats
  count the volunteer funnel and nothing else (`promote-subtab/usePromoteStats`
  explains what each one replaced). It is left unmounted because mounting it
  means choosing where it belongs in the Team workspace, which is a founder
  call and was not this cell's task. Mounting it now costs one line in
  `TeamView` plus a barrel export.
- `blueprint/`: the create surface. `OpportunityCreateSheet` owns the single
  write; `VolunteerOpportunityBlueprintSheet` composes the record-agnostic
  `BlueprintSheet` from `@features/creation-studio` with a typed composer, the
  Why now strip, and a live preview of the real `OpportunityCard`.
  `volunteerOpportunityDraftContract.ts` is PURE TS (no React, no `@api`, no
  browser globals), same rule as the Programs contract next door.
- `components/wizard/`: only `SpecialRequirementsTags` and its tag list are
  left. The four-step wizard it is named for retired on 2026-08-13 when
  creation moved to the side sheet.

## Creating an opportunity

Same side-panel standard as Programs, Campaigns and Events (see
[`docs/product/prototypes/README-create-screens.md`](../../../docs/product/prototypes/README-create-screens.md)):
one right-anchored glass sheet, composer left, live record card right, one
primary action, validated by a draft contract before the write rather than by a
per-step `canProceed`.

The sheet is create-only. Nothing in the product edits an opportunity yet, so
there is no `mode` prop and no `toUpdateData`; adding edit means adding both
plus an entry point on `OpportunityCard` in one change.

Provenance (`creation_context`) is deliberately NOT collected here.
`nonprofit_programs` nests it inside `workspace_config`; `volunteer_opportunities`
has no jsonb column to nest it in, and adding one is a migration, which
[`.claude/rules/schema-truth.md`](../../../.claude/rules/schema-truth.md) gates
behind a live attestation. The sheet does not show a control it could not honour.

(Corrected 2026-08-12: this file previously listed `FormBuilder`,
`FormsSubtab`, and `components/form-builder/`, none of which exist in the
tree.)

## Imports

Use the barrel: `import { X } from '@features/volunteers'`. Do not import
deeper than the feature root from other features.
