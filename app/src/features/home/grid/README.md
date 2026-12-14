---
surface: home-card-grid
purpose: See everything waiting on you across the workspace, and open the one piece of work that needs you.
audience: operator
status: stub
# Declared, not proven live by this cell: it adds no table, endpoint or write. Card
# visibility by role tier (access.md) is a later cell.
authority: 'The reads Home and the other pages already make through @api, each under nonprofit membership RLS: phil_work_items and phil_jobs through the agent-task ledger, nonprofit_member_tasks scoped to the viewer as assignee, the phil-ops org-activity-list action, nonprofit_grant_applications with grant_opportunities, vendor_invoices, pledges with pledge_installments, and nonprofit_events. Deciding a Phil draft stays enforced on the server by work-item-approve; viewer.canApprove is advisory, exactly as on Today. Production policy readback is UNVERIFIED by this cell, so home.card_grid stays off except for organizations whose members may all see everything on it.'
reads:
  - '@features/agent-tasks useAgentTaskLedger (public.phil_work_items newest 100, public.phil_jobs newest 50)'
  - '@api listMemberTasksAssignedToMe (public.nonprofit_member_tasks, the viewer as assignee)'
  - '@api orgActivityApi.listOrgActivity (phil-ops org-activity-list, newest 50)'
  - '@api grantsApi.listApplicationsEnriched (public.nonprofit_grant_applications, public.grant_opportunities)'
  - '@api financialsApi.listInvoices (public.vendor_invoices, public.vendors)'
  - '@api listDonorPledges (public.pledges, public.pledge_installments)'
  - '@api eventsApi.listUpcomingForInbox (public.nonprofit_events, next 25)'
writes: [] # each pop-up reuses an existing body, which keeps its own governed writes
upstream: [widgets, agent-tasks]
downstream: []
information_budget:
  primary: Everything waiting on you, from every page.
  secondary:
    - What is due next, and on each day this week
    - Cash, people worth a note and enrollment, each borrowed from its own page
    - What changed since you last looked, and what Phil ran
  deferred:
    - Each card's full work, in its pop-up (today's bodies, unchanged)
    - Arranging the page, moving, resizing, adding and removing cards
    - The Org Record and the Today briefing, unchanged with the switch off
proven_by:
  - 'src/features/home/grid/data/HomePageDataProvider.test.tsx'
  - 'src/features/home/grid/data/homeWeek.test.ts'
  - 'src/features/home/grid/deepLinks.test.ts'
  - 'src/features/home/grid/homePhilSentence.test.ts'
  - 'src/features/home/grid/cards/attention/waitingFace.test.ts'
  - 'src/features/home/grid/cards/attention/philFace.test.ts'
---

# Home card page (`src/features/home/grid/`)

Home as one grid of cards, dark behind `home.card_grid` (`.claude/plans/workspace-card-grid/`).
With the switch off Home is exactly today's: the Org Record on a first session, else Today.

- `data/HomePageDataProvider.tsx`: the one provider. It reads Phil's ledger, the viewer's
  assigned tasks, the activity feed and this week's dated items once, and cards read it
  through `useHomePageData()`. `HomePageDataValue` takes a value built elsewhere, and
  `data/homePageFixture.ts` builds one with every read ready, for previews and tests.
- The viewer's last visit is the `lastVisit` prop, `absent` until the visits read from
  `card-grid-db-reads` lands. The page passes it in then, read before the new visit is
  written, so the provider does not change.
- `data/homeWeek.ts`: what is due today and in the six days after it, from every page.
- `deepLinks.ts`: `home:<card>` opens that card's pop-up. `home` and the legacy ids the
  router sends here (`overview`, `trail`, `about`, `impact`) open the page itself.
- `homePhilSentence.ts`: the sentence under the title, built by code from counts.
- `cards/attention/`: `waiting` and `phil`, each a pure face model (`*Face.ts`) and a card
  module (`*Card.tsx`) that draws it at the grid's size and names the body its pop-up reuses.
  `cards/record/` (`since`, `week`) and `cards/borrowed/` belong to their card cells. The
  borrowed four arrive through each page's own lazy entry, never through this provider.
- `HomeCardPage.tsx`: the page `HomeView` mounts while the switch is on: the title block,
  Phil's sentence, then `WorkspaceCardPage` under the provider and `homeShell.tsx`, which
  hands cards the shell navigation and the viewer's id. The open card is the shell address
  (`home:<card>`) and goes back through `setActiveTab`, so a link opens the same pop-up.
- `homeCardRegistry.ts`: the registry and `HOME_SEEDS`. It reads the three group lists.
- `cards/homeCard.tsx`: what every Home-owned card shares: the group, the frame state of a
  face model, and the figure, list and note parts, styled by `cards/faces.module.css`.

## Adding a card

A card cell works inside its own folder. It writes the face model and its test, then a
module file: `defineCard` with the sizes from pages.md, `useCardState` from the provider's
read states through `cardStateOf`, a face that draws the model at `slot.sizeClass`, and the
pop-up body. It lists the module in that folder's `index.ts` (`recordCards` or
`borrowedCards`). `HOME_SEEDS` already names `since` and `week`, so a record card takes its
place on the default page as soon as it is listed; the borrowed cell adds its four keys to
`HOME_SEEDS`, at 1x1, and imports each entry through its page's feature barrel only.

## Face rules

A face is a pure function of the page data and a size class: loading, could not load,
nothing recorded, or ready. A figure the record does not hold is absent and named in one
plain sentence; a failed read is never drawn as an empty one. `waiting` counts the drafts
this viewer may act on and open tasks from teammates, ranked by `deriveNeedsYouItems`
(`@lib/needsYou`) as Phil's resting brief ranks them; a draft only leadership may decide is
named in a note, never counted. `phil` counts what ran in seven days from the ledger its
pop-up, `TasksSurface`, lists. Faces name tabs by id; the component words them.

## Known limits

- The ledger reads Phil's 100 newest drafts and 50 newest jobs, so an older approval is
  not counted. The activity feed is one page of 50 rows; `hasOlder` says when more exist.
- Payroll has no recorded date anywhere, and grant milestones are not in the week yet.
- Applications are read on `queryKeys.grants.applications` with `listApplicationsEnriched`,
  the Grants board's own key and read, so one cache entry serves both.

## Open questions

Each answer is the founder's where he gave one, else the default the cards ship with.

1. Does "Since you last looked" store each person's last visit? Answered by Dishant,
   2026-11-09: yes, in the table `card-grid-db-reads` adds. Until it lands, `absent`.
2. May "Waiting on you, everywhere" show only Phil approvals and tasks given to the viewer?
   Default: yes, those two only.
3. Which card group governs Home's own cards? Default: each item's source page's group.
   Built, 2026-11-10: a card must name one of the five groups, and `waiting` and `phil`
   show each viewer only their own items (drafts they may decide, tasks given to them,
   runs the ledger lets them read), so no tier should see less of them. `programs` is the
   one group access.md shows in full at every tier, so both name `programs`
   (`HOME_CARD_GROUP`). It is a visibility choice, not a statement about the cards. A
   group of Home's own, "own items, full for every member", would say it better; that is
   a one-line change in `gridTypes.ts` and the visibility table, for a later cell.
   `ownProgramOnly` is not read by the page, so the choice narrows nothing for volunteers.
4. Does a first-session organization still land on the Org Record? Default: yes.
5. May each page export its primary card and a narrow data hook through its barrel?
   Default: yes, as a lazy entry, and Home borrows only through those.
