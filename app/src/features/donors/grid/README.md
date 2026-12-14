---
surface: donors-card-grid
purpose: See who is worth a note today, and open the one piece of donor work that needs you.
audience: operator
status: stub
# Declared, not proven live by this cell. The page adds no read, write, table or
# endpoint: every figure comes from a read the Donors tabs already make.
authority: 'The reads the Donors tabs already make, each under its own nonprofit membership RLS (donations through the workspace payload, crm_contacts, pending phil_work_items, org activity, pledges and pledge_installments); production policy readback is UNVERIFIED by this cell. Card visibility by role tier (access.md) is not enforced until the card visibility cell lands, so donors.card_grid stays off except for organizations whose members may all see everything here.'
reads:
  - 'WorkspaceDataContext donations (public.donations, completed, one unpaged read)'
  - '@api listCrmContacts (public.crm_contacts, paged)'
  - '@api intelligenceApi.listWorkItems (pending comms sends, newest 50)'
  - '@api orgActivityApi.listOrgActivity (newest 50 rows)'
  - '@api listDonorPledges (public.pledges, public.pledge_installments)'
writes: [] # each pop-up reuses a tab body, which keeps its own governed writes
upstream: [widgets]
downstream: [dashboard, home]
information_budget:
  primary: The people worth a note today.
  secondary:
    - Who gave last year and not yet this year, and the thank-yous still owed
    - What is waiting on approval to send, and what is promised
    - Giving this year, gift sizes, and who came back
  deferred:
    - Each card's full work, one click away in its pop-up
    - Arranging the page, and adding or removing cards
    - Directory, segments, new donors, statements, automations and reports (gallery)
proven_by:
  - 'src/features/donors/grid/data/DonorCardData.test.tsx'
  - 'src/features/donors/grid/deepLinks.test.ts'
  - 'src/features/donors/grid/cards/today/faces.test.ts'
  - 'src/features/donors/grid/cards/today/cards.test.tsx'
  - 'src/features/donors/grid/cards/giving/cards.test.tsx'
  - 'src/features/donors/grid/cards/giving/GivingYearPopup.test.tsx'
  - 'src/features/donors/grid/cards/giving/GiftSizesPopup.test.tsx'
  - 'src/features/donors/grid/DonorsCardPage.test.tsx'
  - 'src/features/donors/DonorsView.test.tsx'
---

# Donors card page (`src/features/donors/grid/`)

The Donors page as one grid of cards, dark behind `donors.card_grid`
(`.claude/plans/workspace-card-grid/`). Only the main Donors page switches
(`DonorsView` with `primaryMount`); the Finances embed keeps today's tab body.

- `data/DonorCardData.tsx`: the one provider. It calls `useDonorList` once, plus
  the outreach and pledge reads, and folds them as the tab bodies do, so a face
  and its pop-up never disagree. Cards read it through `useDonorCardData()` and
  never call a donor hook. A card that needs a new field adds it in its own cell.
- `deepLinks.ts`: every live and retired Donors tab id to the card it opens.
  `today` is the page itself, since the page is Today's home.
- `DonorsCardPage.tsx`: the provider around the shared `WorkspaceCardPage`, `SEEDS`
  from pages.md, and the open card in the URL's `card` parameter.
- `registry.ts`: every card the page can show. A card cell adds its module to its
  own group's `index.ts` (`GIVING_CARDS`, `OUTREACH_CARDS`, `PEOPLE_CARDS`).
- `cards/today/`: the page's own cards, `today` and `lapsed`, and their face models.
- `cards/giving/`: dedicated operational pop-ups for `giving` (`GivingYearPopup`,
  chronological YTD gift ledger with inline grounded thank-you preview and Side
  Workspace handoff) and `gift-sizes` (`GiftSizesPopup`, interactive tier tabs,
  band cohort update, pre-call brief, and stewardship note preview), plus
  `retention` (`ReportsView` on Retention), `reports`, and `statements`.
- `donor-reports/reportSidePortalBridge.ts`: shared Side Portal wire contract
  (`ml-open-side-portal`, `ml-close-donor-card-popup`) used by `GivingYearPopup`,
  `GiftSizesPopup`, `LapsedReport`, `StatementsReport`, `SegmentResultsTable`,
  and `NewDonorsPopup` to stage or open grounded drafts and briefs in the Side
  Workspace.
- `data/cardHost.tsx`: the narrow people read a borrowing page wraps Today in, and
  the page's doors. `@features/donors` exports `loadDonorsTodayCard`,
  `DonorPeopleProvider` and `useDonorPeople` for Home.

## Face rules

- `today` counts each person once across the three lists its pop-up shows (To
  thank, Gone quiet, Becoming major). The week strip's headline (new donors plus
  gone quiet) is a different count and is not used. A failed contacts read shows
  the failed state, as the week strip does, never a short count.
- `lapsed` counts LYBUNT on the calendar year, from `buildLapsed`. Its pop-up is
  `LapsedReport` on LYBUNT, the body the Reports tab shows, so the list matches.
- A figure the record does not hold is left off the face and named in one plain
  sentence. Never a zero standing in for it, never an estimate.

## Known limits

- Donations arrive in one unpaged read, so past about 1,000 gift rows every total
  comes up short with no warning. Not fixed here.
- The provider holds full rows in the browser, as the tabs do today. A summary
  face drawn from it is a presentation, not a protection (access.md).
- Waiting counts read the 50 newest pending work items; sent counts read the
  last 50 activity rows, so neither is an all-time figure.

## Open questions

1. Which "gone quiet" does `lapsed` count? Answered by Dishant, 2026-11-09:
   LYBUNT on the calendar year (gave last calendar year, nothing yet this one).
   The segment builder's LYBUNT preset is fiscal-year, so it is not used.
2. Is "Giving this year" a calendar or a fiscal year? Default until reviewed: the
   calendar year the Donors reports use, labeled "January 1 through today".
3. What cut points does Gift sizes use? Default until reviewed: under $100, $100
   to $999, and $1,000 and up, labeled on the card.
4. Do giving totals follow Donor names and notes, or Money totals? Default until
   reviewed: the `money-totals` group.
5. Can a person mark a gift thanked by hand? Default: not built. The Thank-you
   card counts only thank-yous recorded in the app, worded "thanked in Mind Light".
6. Today's pop-up has a "Gone quiet" list (past the usual gap between gifts) and
   the `lapsed` card is titled "Gone quiet" (LYBUNT). Rename one of them?
