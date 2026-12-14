---
surface: grants-card-page
purpose: See what is due next on grants, and open the one piece of grant work that needs you.
audience: staff
status: stub
# Declared by migrations, not introspected by this cell. The page adds no read path of its
# own: every read is one the Grants workspace already makes through @api, under the same
# row-level security. Card visibility by role is a later cell (workspace-card-grid/access.md).
authority: RLS membership in public.nonprofit_team for the row's nonprofit_id, on every table read below
reads:
  - '@api/domains/grants (listApplicationsEnriched, listKnowledgeBase)'
  - '@api/domains/grantMilestones (listForNonprofit)'
  - 'public.nonprofit_grant_applications'
  - 'public.grant_opportunities'
  - 'public.nonprofit_team'
  - 'public.nonprofit_member_tasks'
  - 'public.grant_application_milestones'
  - 'public.nonprofit_knowledge_base'
writes:
  - '@api/domains/grants (updateApplication, createOpportunity, upsertApplication)'
  - '@api/domains/grantMilestones (update)'
  - '@api/domains/grantApprovals (recordEvent)'
upstream: [phil, widgets]
downstream: [home, programs]
information_budget:
  primary: Days until the nearest grant deadline.
  secondary:
    - What waits on a person, the drafts held for sign-off
    - What is being written and what was found, the application in progress, the pipeline, saved matches and reusable answers
    - What was won and what it obliges
  deferred:
    - Each card's inline operator action workbench, full portfolio/grant body, and Side Portal live drafting
    - Arranging the page, moving, resizing, adding and removing cards
    - Grant Guide, reports, declines and the audit log, from the gallery
proven_by:
  - 'src/features/grants/grid/data/GrantsPageDataProvider.test.tsx'
  - 'src/features/grants/grid/deepLinks.test.ts'
  - 'src/features/grants/grid/cards/deadlines/faceModels.test.ts'
  - 'src/features/grants/grid/workbench/grantSidePortalBridge.test.ts'
  - 'src/features/grants/grid/workbench/DeadlinesWorkbench.test.tsx'
  - 'src/features/grants/grid/workbench/ApprovalsWorkbench.test.tsx'
  - 'src/features/grants/grid/workbench/ApplicationsWorkbench.test.tsx'
  - 'src/features/grants/grid/workbench/MatchesWorkbench.test.tsx'
  - 'src/features/grants/grid/workbench/DraftSectionWorkbench.test.tsx'
---

# Grants card page

The Grants working page as one grid of cards, dark behind the `grants.card_grid` flag
(`.claude/plans/workspace-card-grid/`). With the flag off the page is exactly today's.

- `data/` reads once for every card. Cards call `useGrantsPageData()` and never the hooks
  behind it, so a page of cards makes the reads the Grants tab makes today.
- `deepLinks.ts` maps today's addresses (`grants:library`, `grants:<id>:<stage>`) to the
  card whose pop-up opens them. Phil's navigation catalog does not change.
- `cards/<group>/` is owned by one card cell each: `deadlines` (deadlines, approvals),
  `pipeline` (applications, matches, draft), `awards` (awards, declines, reports),
  `library` (library, playbooks, audit).

Every face shows only what the record holds. A figure it does not hold is absent, never a
placeholder or an estimate, and the face says so in one plain sentence. Summary faces wait
for server-side summaries, so until then the flag is turned on only for organizations whose
members may all see every card.

## Open questions

Each answer below is the default the cards ship with until the founder decides.

1. Do award amounts belong to "Money totals" or to Grants? Default: the money-totals
   group, until reviewed.
2. No grant names its approver. Default: the card is titled "Waiting for sign-off", counts
   every draft awaiting sign-off, and its pop-up uses today's approval flow and permission
   checks unchanged.
3. Which application does "Application in progress" show? Default: the most recently edited
   one, labeled "Last edited".
4. May the Awards face read reporting obligations one award at a time? Default: the face
   shows only what the portfolio read holds, and obligations are read one award at a time
   inside the pop-up.
5. What does `matches` count, with no record of what a person has seen? Default: every saved
   match, labeled "Saved matches", not "New".
