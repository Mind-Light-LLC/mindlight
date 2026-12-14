---
surface: grants
purpose: Let a nonprofit team write and submit one grant application from the organization's own record, with every claim traceable to a source.
audience: operator
status: partial
# Declared by the migration "Team can read grant sections" (20260622170000):
# SELECT / INSERT / UPDATE / DELETE on grant_application_sections are gated on
# membership in `nonprofit_team` for the row's nonprofit_id, at ANY tier. This is
# the MIGRATION text, not a live introspection; treat as declared, not proven.
authority: membership in public.nonprofit_team for the row's nonprofit_id (any tier)
reads:
  - '@api/domains/grants'
  - '@api/domains/programs'
  - '@api/domains/missionLedger'
  - 'public.nonprofit_grant_applications'
  - 'public.grant_application_sections'
  - 'public.grant_opportunities'
  - 'public.nonprofit_knowledge_base'
  - 'public.phil_grant_playbooks (active platform guidance, existing read API)'
writes:
  - 'public.grant_application_sections (draft_content, approved_by, approved_at)'
  - 'public.nonprofit_grant_applications (question_answers)'
  - 'supabase/functions/phil-chat (grant_draft skill, governed write)'
upstream: [feature-flags, funder-report, phil, widgets]
downstream: [dashboard, home]
information_budget:
  primary: The section the writer has open, and what the funder asks for in it.
  secondary:
    - Where this section stands against its length budget and the outline
    - What Phil is doing to the open section right now, and what it grounded the draft in
    - The organization's own record to write from (the Data Library)
  deferred:
    - The full application outline with every section's status
    - Funder clarification questions
    - Approval history and the audit trail
proven_by:
  - 'src/features/grants/components/PhilSectionDrafter/index.test.tsx'
  - 'src/features/grants/hooks/usePhilSectionDraft.test.ts'
  - 'src/features/grants/hooks/philDraftSession.test.ts'
  - 'src/features/grants/components/DataLibraryRail/index.test.tsx'
  - 'src/features/grants/components/NarrativeSectionEditor/index.test.tsx'
  - 'src/features/grants/workspace-v2/portfolio/playbooks/PlaybooksPanel.test.tsx'
  - 'src/features/grants/workspace-v2/portfolio/playbooks/grantGuideModel.test.ts'
---

# Grants

End-to-end grant lifecycle for nonprofit teams: finding an opportunity, tracking it on the Timeline, AI-assisted application writing against the org's answer library, and the auditable eligibility trail.

**Discovery is live retrieval, not a local corpus.** There is no Discovery tab and no opportunity table to browse. The workspace's discovery door is `FindGrantsBar`, which hands off to Phil's `grant_live_scan`: a grounded web search that returns an opportunity only when it can cite a real source for it. The corpus-backed Discovery tab that used to live here was removed, and `grant_search` was retired from the Phil router on 2026-08-13, because a scraped opportunity table cannot hold the answer (private foundations publish no structured NOFOs) and the stale rows it did hold were being shown to real orgs as matches. See `workspace-v2/openPhilGrantDiscovery.ts`, whose header carries the routing constraints on that prompt.

## Entry points

- `workspace-v2/GrantWorkspaceV2.tsx` (dashboard tab: `grants` under `/dashboard/:id`, gated behind the `pro` tier). This is the live Grants surface, re-exported from the feature-root barrel AS `GrantsView` (see Cutover below).
- `editor/AddGrantModal.tsx`, `editor/GrantWriterModal/` (workspace modals re-exported for embedding). `GrantDiscoveryModal.tsx` was deleted with the corpus Discovery surface and has no replacement modal: discovery happens in Phil.

## v2 workspace (`workspace-v2/`)

The Paper and Ink grant workspace with three levels of information architecture:

- Portfolio workspace (`portfolio/`): **Overview**, **Answer Library**, and **Grant Guide** (see `portfolio/portfolioNavModel.ts`). Approvals and the org audit log remain reachable through `GovernanceLinks`, per-grant stages, and existing deep links. The route keys `applications`, `library`, and `playbooks` are unchanged.
- Grant Guide (`portfolio/playbooks/`): published platform guidance, separate from organization memory. Its primary information is the selected chapter's original guidance; secondary information is the six-question map (Fit, Need, Approach, Results, Budget, Review). The complete source, version, and additional documents are deferred. Recognized headings in the grant-writing source map to chapters without rewriting or persisting content; unrecognized content remains available, and other documents render in full. The map is navigation, never an application readiness score. Existing `listActiveGrantPlaybooks` reads remain unchanged; there are no writes. Loading, failed reads, cached guidance after a failed refresh, and no published guidance are distinct states.
- People lens (`people/`): who is working on what across all grants, joining the roster (`nonprofit_team`) with application-level owners (`assignee_id`) and section-level member tasks (`nonprofit_member_tasks`).
- Single-grant workspace (`grant/`): a three-stage container (Timeline, Answer Studio, Attachments and Export). Timeline (`grant/timeline/`) is a data-backed, team-editable milestone list (see below); Answer Studio reads the application's existing `question_answers`; Export is an honest placeholder that says its data and AI arrive in a later step.

Data is read through `@api` only (`grantsApi`, `teamApi`, `memberTasksApi`, `grantMilestonesApi`); no component imports `@lib/supabaseClient`. The hook `hooks/usePortfolioData.ts` reads applications, roster, and member tasks via React Query; `hooks/useGrantMilestones.ts` reads and mutates one application's milestones. The Portfolio surfaces (lenses, cards) remain read-only. Org-wide milestones are read once in `GrantWorkspaceV2` and passed down.

### Timeline milestones (`grant/timeline/`)

The Timeline stage is backed by the `grant_application_milestones` table (migration `20260622232118_grant_application_milestones.sql`). Each milestone has a title, an optional description and `due_date`, an optional `owner_profile_id`, a `status` (`pending` | `in_progress` | `done` | `skipped`), a `source` (`human` | `phil`), an optional `work_item_id`, and a `sort_order`. It is org-scoped by `nonprofit_id` and cascades from its parent application (FK `ON DELETE CASCADE`).

- Access path: `grantMilestonesApi` in `src/api/domains/grantMilestones.ts` (`listForApplication`, `create`, `update`, `remove`). All reads and writes run as the signed-in user under RLS (read/insert/update/delete policies, all gated by `nonprofit_team` membership); there is no service-role path. `create` sets `created_by` to the current `auth.uid()` (so the insert policy passes) and always writes `source: 'human'`. The reserved `'phil'` source is for a later governed back-timing proposal and is not produced by this code.
- UI: `TimelinePanel.tsx` drives `useGrantMilestones(applicationId, nonprofitId)`; rows render via `MilestoneRow.tsx` with the shared `deadlineCountdown` helper from `portfolio/statusModel.ts`. The owner dropdown is populated from the same roster (`nonprofit_team`) that the People lens reads (threaded in from `usePortfolioData`, no extra fetch). An owner whose id is not in the current roster renders in an honest "former member" state. Loading, error, and "No milestones yet" empty states are explicit.

Note: the generated `src/types/supabase.ts` does not yet include this table. `grantMilestonesApi` defines a local interim `GrantApplicationMilestone` type (mirroring the existing interim-type pattern in `memberTasks.ts`) pending a `npm run types:supabase` regeneration in a Supabase-linked environment; applying the migration and the `types:supabase` regen are deferred to that environment.

Status mapping lives in one typed module (`portfolio/statusModel.ts`). The real `nonprofit_grant_applications.status` values (a free text column, no CHECK constraint, defaulting to `discovered`) map onto the display labels: `discovered`/`saved` to Researching; `in_progress`/`drafting`/`extracted`/`processing` to Drafting; `pending` to In review; `submitted` to Submitted; `awarded` to Awarded; `declined`/`rejected`/`failed`/`dismissed` to Declined; any unmapped value falls back to a neutral "In progress" chip. No new status value is introduced; `trigger_grant_status_change` still drives transitions.

Deadline semantics live beside it in `portfolio/deadlineModel.ts`. An application carries two different dates: `nonprofit_grant_applications.reminder_date` is one the org set for itself, `grant_opportunities.deadline` is the funder's submission window. `resolveApplicationDeadline` picks the org's own date first, falls back to the funder's, and then says what a passed date actually means for that row. You can only be late on work you started, so a passed date at trail stage 0 (nothing drafted, nothing answered) is a CLOSED WINDOW - stated as "Closed N days ago" in the muted token, with "Look for the next cycle" as the next move. A passed date at Write or Green light is genuinely LATE and keeps the `URGENT` red. A passed date on something already submitted or decided is history, not an alarm. `late` is the only field a caller should colour urgently; `overdue` remains the literal fact that the date is behind us. The Timeline board reuses the same resolver for lane tone and ordering, so a closed window never reads in the urgent red.

### Cutover

The feature-root `index.ts` re-points the `GrantsView` symbol at the v2 workspace:
`export { GrantWorkspaceV2 as GrantsView } from './workspace-v2';`. The dashboard mount in `DashboardViewManager.tsx` (`case 'grants'`) is unchanged: it still imports `GrantsView` from `@features/grants` and renders `<GrantsView nonprofit={nonprofit} />` wrapped in `ViewErrorBoundary` and `FeatureGate tier="pro"`. To roll back, swap the re-export back to `./GrantsView` (one line).

### Icon recolor mapping

The old grants-view iconography (gold, blue, green from `grants-view/constants.ts`) is replaced by the Paper and Ink scheme bound in `workspace-v2/grantWorkspaceTokens.ts`:

- Icon at rest: ink `#1a1a17` (`ICON_INK`).
- Icon active or selected: bronze `#8b6c2f` (`ICON_BRONZE`).

These two constants are the only literal hex in the v2 tree. Every other surface binds to the warm-paper CSS variables (`--ml-color-bg-app`, `--ml-color-bg-surface`, `--ml-color-border-subtle`, `--ml-color-text-primary`, `--ml-color-text-muted`, `--ml-color-accent-gold`, `--ml-shadow-soft`) via `GRANT_WORKSPACE_TOKENS`, with literal fallbacks so the workspace renders correctly outside the themed scope. The root sets `data-dashboard-warm-paper="true"` so the tokens resolve even without a themed ancestor.

## Internal structure

- `components/` (`GrantCard`, `GrantDetailModal`, `GrantApplicationWizard`, `GrantApplicationWorkspace/`, eligibility banners and checklists, filter UI, foundation modal, `PipelineCard`)

  `GrantRfpIntakeWizard/` was deleted 2026-08-25. It was the Add-grant door's own
  intake: it parsed a NOFO and then showed four read-only summary steps, while
  the scaffold, eligibility, requirements, decisions and audit steps that the
  empty-state dropzone ran never ran there at all. Both doors now feed one
  intake through `workspace-v2/portfolio/GrantIntakeDoor`.

- `editor/` (application editing surface: `AddGrantModal`, `GrantWriterModal/`, `GrantDocumentEditor/`, `BoilerplateVault`, `KnowledgeBaseModal`, extraction editors, folder browser)
- `hooks/` (`useGrantsLogic`, `useGrantsData`, `useGrantFitRanking` for server-side multi-signal fit scoring)
- `utils/` (`extractGrantPdfText`, `mergeGrantStructurePack` and helpers)
- `grantsApi.ts`, `useGrants.ts` (Supabase access and the cascade-mutation data hook)

## Imports

Use the barrel: `import { GrantsView, useGrants, grantsApi } from '@features/grants'`. Do not import deeper than the feature root from other features.

## Related docs

- [`docs/engineering/GRANTS_WORKSPACE.md`](../../../docs/engineering/GRANTS_WORKSPACE.md)
- [`docs/engineering/_archive/GRANT_INGESTION_BUILD_PLAN.md`](../../../docs/engineering/_archive/GRANT_INGESTION_BUILD_PLAN.md)
