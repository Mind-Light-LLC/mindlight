---
surface: events-card-page
purpose: See the next event and what it still needs, and open the one piece of event work that needs you.
audience: staff
status: built_dark
# Declared by migrations, not introspected by this cell. Every read is one the Events tabs or
# the public event page already make through @api, under the same row-level security.
authority: RLS membership in public.nonprofit_team for the row's nonprofit_id, on every read below
reads:
  - 'WorkspaceDataContext (events, rsvps, tickets, nonprofit: the dashboard payload)'
  - '@api eventsApi (listAuctionItems, listTicketTypes)'
  - '@api grantsApi.listApplicationsEnriched, grantMilestonesApi.listForNonprofit'
  - '@api fiscalPeriodsApi.list, financialsApi (listRecurringExpenses, listInvoices)'
writes: []
information_budget:
  primary: The next event, how far off it is, and its counts against what each is out of.
  secondary:
    - This month's events and grant deadlines
    - Tickets sold against seats, and the ticket types on offer
proven_by:
  - 'src/features/events/grid/data/eventsPageData.test.ts'
  - 'src/features/events/grid/data/EventsPageDataProvider.test.tsx'
  - 'src/features/events/grid/cards/nextFace.test.ts'
  - 'src/features/events/grid/cards/calendarFace.test.ts'
  - 'src/features/events/grid/cards/ticketingFace.test.ts'
  - 'src/features/events/grid/cards/auctionFace.test.ts'
  - 'src/features/events/grid/cards/attendanceFace.test.ts'
  - 'src/features/events/grid/cards/collateralFace.test.ts'
  - 'src/features/events/grid/deepLinks.test.ts'
  - 'src/features/events/grid/EventsCardPage.test.tsx'
  - 'src/features/events/EventsView.test.tsx'
  - 'src/features/events/EventsView.routing.test.tsx'
---

# Events card page

Mounted behind `events.card_grid` in `EventsView.tsx` when no single event is selected
(`.claude/plans/workspace-card-grid/`). With the flag off, Events renders today's tab page.

- `data/` is the page's one read. `EventsPageDataProvider` takes events, RSVPs and tickets
  from the workspace payload and makes the other reads once; cards read `useEventsPageData()`
  and never the calls behind it. A pop-up that reuses the Calendar tab body hands it
  `calendar` with no `nonprofitId`, so the body reads nothing again.
- `cards/` holds pure face models (`nextFace`, `calendarFace`, `ticketingFace`): data in, a
  plain view model out, no React. Each is loading, failed, empty or ready.
- `deepLinks.ts` maps today's tab ids (`events:overview` and the rest) to the card whose
  pop-up will hold that tab, and lists the six card keys the page will register.

## What the record does not hold

Volunteer shifts: `nonprofit_volunteers` has no event or shift column, so `volunteerShifts`
is null and Next event says "Volunteer shifts are not recorded yet", never "0 of 8". When
check-in opens, and a published auction catalog, are not stored either.

## Reads that cannot say they failed

The dashboard payload hands events, RSVPs and tickets over as plain lists and turns a failed
table read into an empty list. So `reads.workspace` is ready unless the page passes its own
loading or error flag, and an empty RSVP or ticket list may be a read that failed. The model
already carries the honest state (`rsvps` and `tickets` are null when no list is held); the
payload has to learn to say so. Every other read reports loading, failed and ready itself.

## Mounted cards

All six cards (`next`, `calendar`, `ticketing`, `auction`, `attendance`, `collateral`) are
registered under `page: 'events'` in `EventsCardPage.tsx` with the Events vermilion accent,
resizable V8 presets (`1x1`, `2x1`, `2x2` up to `4x2`), the `Events synced` freshness pill,
live `Arrange` mode backed by `createSavedCardLayoutStore` (persisted quietly on this device
until the shared placement table adds an `events` tab check), and interactive pop-up bodies.
