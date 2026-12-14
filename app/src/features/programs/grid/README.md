---
surface: programs-card-page
purpose: See who each program serves against the room it has, and open the one piece of program work that needs you.
audience: staff
status: built_dark
# Declared by migrations, not introspected by this cell. The page adds no read path of its
# own: every read is one the Programs tab already makes through @api and the manage-programs
# and field-proposal-review doors, under the caller's session and the same row-level
# security. Card visibility by role is a later cell (workspace-card-grid/access.md).
authority: RLS membership in public.nonprofit_team for the row's nonprofit_id, on every read below
reads:
  - '@api/domains/programs (list, peopleServed, listPeople, manage-programs list_beneficiaries)'
  - '@api/domains/campaigns (listOrdered)'
  - '@api (teamApi.list, nonprofitLocationsApi.list, fieldProposalReviewApi.listPending, api.query)'
  - 'public.nonprofit_programs'
  - 'public.campaigns'
  - 'public.nonprofit_team'
  - 'public.nonprofit_locations'
  - 'public.people_served_count'
  - 'public.program_field_proposals'
  - 'public.financial_transactions'
  - 'public.v_grant_allocation_coverage'
  - '@api (workspaceCardLayoutApi.load)'
  - 'public.workspace_workflow_placements'
writes:
  - '@api/domains/programs (create, update, enrollPerson, recordService)'
  - '@api/domains/nonprofits (managePrograms add_beneficiary, update_beneficiary)'
  - '@api/domains/fieldProposalReview (accept)'
  - '@api (workspaceCardLayoutApi.arrange, workspaceWorkflowPlacementApi)'
upstream: [widgets, phil]
downstream: [home]
information_budget:
  primary: People enrolled in a program right now, against the room each program has.
  secondary:
    - The programs themselves, each with its status and lead
    - How each program is funded and what it spends
    - Who is waiting and who needs placing
  deferred:
    - Each card's action workbench in its pop-up (enrolled roster, directory status, 30-day service ledger, waitlist promotion desk, and intake triage desk)
    - Arranging the page, moving, resizing, adding and removing cards
    - Outcomes and attendance beyond recorded service sessions
proven_by:
  - 'src/features/programs/grid/data/programsPageData.test.ts'
  - 'src/features/programs/grid/data/ProgramsPageDataProvider.test.tsx'
  - 'src/features/programs/grid/data/programsPageFixture.test.ts'
  - 'src/features/programs/grid/deepLinks.test.ts'
  - 'src/features/programs/grid/cards/faceModel.test.ts'
  - 'src/features/programs/grid/cards/core/enrolledFace.test.ts'
  - 'src/features/programs/grid/cards/core/directoryFace.test.ts'
  - 'src/features/programs/grid/cards/core/coreCards.test.tsx'
  - 'src/features/programs/grid/cards/core/EnrolledRosterWorkbench.test.tsx'
  - 'src/features/programs/grid/cards/core/DirectoryStatusWorkbench.test.tsx'
  - 'src/features/programs/grid/cards/core/QuickCreateProgramBar.test.tsx'
  - 'src/features/programs/grid/cards/people/peopleCards.test.tsx'
  - 'src/features/programs/grid/cards/people/ServiceLedgerWorkbench.test.tsx'
  - 'src/features/programs/grid/cards/people/WaitlistDeskWorkbench.test.tsx'
  - 'src/features/programs/grid/cards/people/IntakeTriageWorkbench.test.tsx'
  - 'src/features/programs/grid/cards/people/FieldProposalTriageList.test.tsx'
  - 'src/features/programs/grid/workbench/programSidePortalBridge.test.ts'
  - 'src/features/programs/grid/workbench/programWorkbenchData.test.ts'
  - 'src/features/programs/grid/workbench/programWorkbenchDrafts.test.ts'
  - 'src/features/programs/grid/workbench/programWorkbenchStyles.test.ts'
  - 'src/features/programs/grid/workbench/QuickParticipantForm.test.tsx'
  - 'src/features/programs/grid/workbench/ProgramCapacityBars.test.tsx'
  - 'src/features/programs/grid/workbench/ProgramsPhilBrief.test.tsx'
  - 'src/features/programs/grid/workbench/useProgramsCustomWorkspace.test.ts'
  - 'src/features/programs/grid/workbench/customWorkspaceStarterCards.test.ts'
  - 'src/features/programs/grid/workbench/CustomWorkspaceRecommendedStrip.test.tsx'
  - 'src/features/programs/grid/workbench/workspacePageCardLayoutStore.test.ts'
  - 'src/features/programs/grid/ProgramsCardPage.test.tsx'
  - 'src/features/programs/grid/borrowed.test.tsx'
  - 'src/features/programs/ProgramsView.test.tsx'
---

# Programs card page

The Programs working page as one grid of cards, dark behind the `programs.card_grid` flag
(`.claude/plans/workspace-card-grid/`). With the flag off the page is exactly today's.

- `data/` reads once for every card. Cards call `useProgramsPageData()` and never the hooks
  behind it. Pop-ups that reuse today's tab bodies read `bodies` from the same value, so the
  page makes the reads the Programs tab makes today and no more.
- `deepLinks.ts` maps today's tab ids (`programs:enrolled`, `programs:timeline`) to the card
  whose pop-up opens them. Phil's navigation catalog does not change.
- `cards/faceModel.ts` is the face shape every card group shares, and `cards/CardFace.tsx`
  draws it: the number in the page colour (`AnimatedNumber`, still under reduced motion),
  the line, the list and how many it leaves out. `cards/core/` holds `enrolled` and
  `directory` as card modules; `people`, `funding` and `workspaces` belong to later cells.
- `registry.ts` lists every module and the page's default layout (`PROGRAMS_SEEDS`, from
  pages.md). `ProgramsCardPage.tsx` is the page: today's title block, the provider, the
  generic card page and the program sheet. `ProgramsView.tsx` shows it when
  `programs.card_grid` is on and today's tab page otherwise.
- `borrowed.tsx` is what Home reaches through `loadProgramsBorrowedCards` in the feature
  barrel: the `enrolled` module, a provider over one narrow read of the programs, and that
  read as a hook. Borrowed, a pop-up offers the door to the Programs page.

## Adding a card

A card cell writes its module in its own group folder and pushes it onto that folder's
list (`PEOPLE_CARDS`, `FUNDING_CARDS` or `WORKSPACE_CARDS` in `cards/<group>/index.ts`),
touching nothing else: `defineCard` with page `programs` and the group access.md gives it,
`useCardState` from `useProgramsPageData()` through `faceState`, a `Face` that draws its
model at `slot.sizeClass` through `ProgramsFace`, and a `Popup` that reads `bodies` and
shows `OpenProgramsNotice` when it is null. A read the page does not expose is the card's
own, inside its folder. `PROGRAMS_SEEDS` already names the default cards, so a landed card
takes its place on the page without a change here.

Every face shows only what the record holds. A figure it does not hold is absent, never a
placeholder or an estimate, and the face says so in one plain sentence.

## What the record does not hold

- People with an active enrollment right now. The server does not count it yet; another
  cell adds it. Until then `activeEnrollment` is null and People enrolled says "Active count
  not available yet." It never shows the 30-day served count or a count made in the browser
  from the capped list of names in its place.
- Capacity. `nonprofit_programs` has no capacity column, so counts stand alone.
- Outcomes and attendance (PG-03, PG-04), places filled, and a weekly note per program.

## Reads that cannot say they failed

Today's hooks drop a failed team, map or people-served read without a word. So `roster` and
`mappedProgramIds` arrive empty and fill in, and an empty one claims nothing: a face never
says a program has no lead, or is off the map, from an empty list. `peopleServed` is null
both while it loads and when it fails. `retry` reads programs and campaigns again, which
also reruns the money read; the field report read has no retry until its hook gets one.

## Field reports are not sign-ups

`fieldReports` is the queue `useOrgFieldProposals` reads: what a field worker texted in,
staged as a proposed outcome (`kind: 'outcome_report'`), which a reviewer accepts into the
program's outcomes. Today's code calls it "pending intakes" and the directory's Needs you row
counts it as intake forms waiting for a program. It is not a list of people to place, so the
`intake` card must not count it as sign-ups.

## Open questions

Each answer below is the default the cards ship with until the founder decides.

1. Should each program record a capacity, since "enrolled against the room" has nothing to
   compare against? Default: no capacity field yet, so `enrolled` shows counts alone and
   says capacity is not recorded.
2. Does People enrolled mean active right now, or served in the last 30 days? Answered by
   Dishant, 2026-11-09: active right now, as above.
3. Should Openings mean programs with no lead named, since open places and roles are not
   recorded? Default: `openings` is built later as "Programs without a lead", labeled exactly
   so, and kept in the gallery until reviewed.
4. Which budget should Programs show, the program record's own or Finances' budget lines?
   Default: Programs shows the borrowed Finances budgets card with Finances' figures, and a
   program's own budget stays in its existing detail view.
5. Should the flag turn on before the Grants awards card exists? Default: "Funder reports"
   stays in the gallery until the Grants awards card has landed.
