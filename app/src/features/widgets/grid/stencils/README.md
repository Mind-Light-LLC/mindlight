---
surface: card-stencils
purpose: Give every workspace card one of ten standard faces, declared as data, so a card reads the same way on every page and at every size.
audience: staff
status: partial
authority: "None of its own. A stencil reads no table: each card module's model hook reads through its page, which keeps that page's checks, and at summary visibility the hook reads totals only."
information_budget:
  primary: The one thing the card is for, drawn by its stencil (a number, the items waiting, a chart).
  secondary:
    - The one status chip.
    - The rows that open the pop-up at an item.
    - The one button, which opens or starts.
  deferred:
    - Every write, approval and record detail, in the card's pop-up.
proven_by:
  - src/features/widgets/grid/stencils/figureStencils.test.tsx
  - src/features/widgets/grid/stencils/listStencils.test.tsx
  - src/features/widgets/grid/stencils/planStencils.test.tsx
  - src/features/widgets/grid/stencils/chartStencil.test.tsx
  - src/features/widgets/grid/stencils/StencilFace.test.tsx
  - src/features/widgets/grid/CardFrame.test.tsx
---

# Card stencils

Ten standard card faces (Dishant, 2026-12-07). A card module names one stencil and a model
hook in place of drawing its own `Face`. The stencil draws the face at every size class
(1x1, wide, tall, large) and at summary visibility. The frame draws the five other
states: loading, empty, not connected, error and stale.

```ts
export const fundsCard: CardModule = {
  card,
  icon: PiggyBank,
  popup: { size: 'wide' },
  useCardState,
  Popup: FundsPopup,
  stencil: { kind: 'chart', useModel: useFundsChart },
};
```

A module declares exactly one of `Face` or `stencil` (`FaceCardModule | StencilCardModule`).
`CardFace` draws either, and the grid, the tray and the pop-up's picture all use it. The
model hook runs inside the card's cell, once per draw. It is told the size and the
visibility (`StencilView`). At `summary` it must not read names, notes or account
detail, and the stencil draws no item rows.

## The ten

| stencil   | primary                                        | model                                |
| --------- | ---------------------------------------------- | ------------------------------------ |
| figure    | One number, unit, one chip, one line           | `FigureModel`                        |
| actions   | Things waiting; each row opens that item       | `ActionsModel`                       |
| feed      | What changed, newest first, with a time        | `FeedModel`                          |
| pipeline  | Stages with counts or amounts                  | `PipelineModel`                      |
| calendar  | A week strip, then dated rows                  | `CalendarModel`                      |
| chart     | A headline and one chart                       | `ChartModel`, variant in `ChartPlot` |
| checklist | Progress, then items done, due, to do, blocked | `ChecklistModel`                     |
| roster    | Named parties, each with a status chip         | `RosterModel`                        |
| goal      | A progress ring against a target               | `GoalModel`                          |
| setup     | A card whose job is to start something         | `SetupModel`, the one solid button   |

Chart variants cover every chart a face draws today, each from its `V8*` part: `bars`
(stacked, with a `series` legend), `area`, `spark`, `donut` (up to three rings), `meters`,
`strip`, `sankey` and `gantt`.

A `sankey` draws at two columns and two rows or more, since its middle and right labels
share one gap. A `gantt` and `meters` draw at every size but 1x1, whose headline can take
two lines when its chip wraps; a `gantt` draws as many lanes as fit. Where a plot does not
fit, the headline speaks alone.

## Rules every stencil keeps

- Every row, stage, day and legend slice is a button that opens the card's pop-up at
  it (`CardPopupFilter`: `item`, `category` or `period`); a day is not one on a phone
  (see Phone). Pop-up bodies get it as `initialFilter`.
- A row never approves, sends or writes. Governed writes stay in the pop-up.
- Rows are 44px and buttons 36px (44px on a phone), with a visible focus ring inside the
  control. Text is never under 0.75rem, and numbers use tabular figures.
- At most one solid button, at the bottom, and only `setup` has one. The workspace
  accent is only on the tile, the ring and that button. Chips are never the accent.
- A confirmed zero is said in words (`zeroLine`, `zero: true`), never hidden.
- No raw id is a title. The model hook names every item.
- Rows rest while arranging, in the tray and in a pop-up's picture. In those places the
  card is held or added whole, and no button sits inside the tray's own button.
- Colour, space, radius and type come from tokens (`--wg-*` card scope, `--space-*`,
  `--radius-*`, `--text-*`). No stencil file sets an inline style.

## Stale

`stale` is a ready state: `{ status: 'ready', stale: { updated, refresh } }`. The face
still draws, under a warning-tone line ("Last updated 3 days ago.") with a Refresh
button. Every reader that already draws a ready face keeps drawing it, including the
borrowed-card readers in Home and Programs. A separate status would leave those readers
with nothing to draw. The frame marks it `data-state="stale"`.

The stale line takes the room of one row (`StencilView.stale`), so a stale face draws one
row fewer. On a one-row card the face is tight (`data-tight="true"`): it keeps its head,
or its body when it has none, and drops the head's line, the goal ring and the setup
well's text. The number and the one button stay.

## Phone

Under 640px (`mediaBelow('sm')`, `StencilView.phone`) every button is a 44px target
(UI-A11Y-02). The frame's open button makes its header 44px there, so a face budgets
16px less room, a 44px stale line and a 44px button (`stencilLayout.ts`). A row that does
not fit is not drawn: a 1x1 card on a phone keeps its headline and draws no row under it.
The calendar's days are narrower than a 44px target there, so they are drawn still and
the rows open. A stale 1x1 face has 36px under its stale line, so the week drops its day
names, the checklist its bar and the goal its target line.

## Decisions from the map

- **New chart variant `strip`:** share of a whole as one flat strip, with a legend row per
  part. It comes from `allocation-bases`; the same strip also sits beside the payroll,
  statements, tax and waiting faces.
- **`bars` stacks:** several values per column, with `series` drawing the legend
  (`income`, and the stakeholder grouped bars).
- **No eleventh stencil.** Each face that fit none of the ten moves onto one of them:
  - `up-next` (Finances): calendar. Its pop-up already lists the dated rows.
  - `deadlines` (Grants): calendar. The ten-week dot timeline gives way to the week strip.
  - `who` (Knowledge hub): checklist of profile facts on file or missing.
  - `rules` (Knowledge hub): figure, with the rule count leading.
  - `yearly` (Knowledge hub): figure, with the lead figure first and the other two in its line.
  - `next` (Events): figure. The days until the event are the number.
  - `timeline` (Campaigns): checklist, with phases done, current (due) and upcoming. This is a
    loose fit, because phases are periods, not tasks.
  - `awards` (Grants): roster of each award's funder with a status chip.
  - `library` (Grants): figure. The answer count leads; the table stays in the pop-up.
  - `auction` (Events): pipeline of draft, listed and sold lots.
  - `where-you-operate` (Verification): figure. The count leads and names go in the line,
    never raw jurisdiction codes.
  - `program-rule-packs` (Verification): checklist of each program's rule pack, set or not.
- **Roster is widened** to any named party a card tracks with a status: people,
  organisations, programs and connected services (`directory` and `portfolio` in
  Programs, `bank-and-books`).
- **One chart per face.** `runway` folds its battery into the headline (months left) and
  keeps the area. Home `waiting` drops its split bar. `enrolled` at 1x1 drops its mini
  bars and draws the number alone.

## Before a card converts

- `home/grid/cards/borrowed/borrowCard.tsx` and
  `programs/grid/workbench/borrowedCrossDomainCards.tsx` read `module.Face` directly. They
  switch to `CardFace` before any card they borrow declares a stencil.
- Pop-up bodies read `initialFilter.period` and `category` today, not `item`. A card's
  pop-up learns `item` when the card converts.
- Faces with a write on them today: `verification-queue` (Approve, Resend) and `confirm`
  (Save, Skip). Those writes move into the pop-up.
- Raw ids that reach a face today, which the model hook must name instead: `draft`
  ("Section N (key)"), Grants `audit` (event type, short ids), Home `since` (action keys),
  `approval-trail` (initials from a user id), Finances `audit` (table name) and
  `payroll` (`employee_ref`).

## The map

Files are under `src/features/`. Sizes read min..max (default), or fixed. Borrowed
placements draw their source's stencil and are not counted twice.

### Finances (32)

| card key                     | file                                                        | sizes          | stencil       | notes                                                  |
| ---------------------------- | ----------------------------------------------------------- | -------------- | ------------- | ------------------------------------------------------ |
| funds                        | financials/grid/cards/funds/fundsCard.tsx                   | 1x1..2x2 (1x2) | chart: meters | 1x1 draws the figure alone                             |
| spend-down                   | financials/grid/cards/funds/fundsCard.tsx                   | fixed          | figure        |                                                        |
| budgets                      | financials/grid/cards/funds/budgetsCard.tsx                 | 1x1..2x2 (1x2) | chart: meters | pace tick per program; Programs borrows it             |
| income                       | financials/grid/cards/money/incomeCard.tsx                  | 1x1..4x2 (2x2) | chart: bars   | stacked by channel, legend from `series`               |
| money-flow                   | financials/grid/cards/money/moneyFlowCard.tsx               | 2x2..4x2 (3x2) | chart: sankey | draws its own SVG today; moves to `V8Sankey`           |
| payouts                      | financials/grid/cards/money/payoutsCard.tsx                 | fixed          | figure        | unlinked is the frame's not connected                  |
| pledges                      | financials/grid/cards/money/pledgesCard.tsx                 | fixed          | figure        |                                                        |
| overview                     | financials/grid/cards/money/overviewCard.tsx                | fixed          | chart: donut  | gains a headline; its caption is fixed text today      |
| runway                       | financials/grid/cards/page/runwayCard.tsx                   | 1x1..4x2 (2x2) | chart: area   | battery folds into the headline; Home, Programs borrow |
| waiting                      | financials/grid/cards/page/waitingCard.tsx                  | fixed          | figure        | the count is the point; items open in the pop-up       |
| up-next                      | financials/grid/cards/reporting/upNextCard.tsx              | fixed          | calendar      | fits none today (a 1 of 3 carousel)                    |
| board-packet                 | financials/grid/cards/reporting/boardPacketCard.tsx         | fixed          | checklist     | the gaps become items                                  |
| tax                          | financials/grid/cards/reporting/taxCard.tsx                 | fixed          | checklist     | the Part IX strip goes to the pop-up                   |
| statements                   | financials/grid/cards/reporting/statementsCard.tsx          | fixed          | figure        | its cap is 0.66rem today                               |
| donor-giving                 | financials/grid/cards/reporting/donorGivingCard.tsx         | fixed          | figure        |                                                        |
| audit                        | financials/grid/cards/reporting/auditCard.tsx               | fixed          | feed          | newest changes with times                              |
| spending                     | financials/grid/cards/spending/spendingCard.tsx             | 1x1..2x2 (1x2) | actions       | each charge opens in the pop-up                        |
| bills                        | financials/grid/cards/spending/billsCard.tsx                | fixed          | calendar      | already draws a week strip                             |
| recurring-expenses           | financials/grid/cards/spending/recurringExpensesCard.tsx    | 1x1..2x2 (1x2) | chart: meters |                                                        |
| payroll                      | financials/grid/cards/spending/payrollCard.tsx              | 1x1..2x2 (1x1) | figure        |                                                        |
| allocation-bases             | financials/grid/cards/spending/allocationBasesCard.tsx      | 1x1..2x2 (1x1) | chart: strip  | new variant; its "Show all" button goes                |
| requests                     | financials/grid/cards/spending/requestsCard.tsx             | fixed          | figure        | approval stays in the pop-up                           |
| client-disbursement-requests | financials/disbursements/cards/disbursementRequestCards.tsx | 2x1..4x2 (2x2) | actions       | release stays in the pop-up                            |
| proof-backed-funds           | financials/disbursements/cards/disbursementRequestCards.tsx | 2x1..4x1 (2x1) | chart: meters | gains a headline                                       |
| at-clawback-risk             | financials/disbursements/cards/disbursementRequestCards.tsx | 1x1..2x1 (1x1) | figure        |                                                        |
| fund-burn                    | financials/disbursements/cards/disbursementRequestCards.tsx | 1x1..2x1 (1x1) | figure        |                                                        |
| waiting-on-you               | financials/disbursements/cards/disbursementRequestCards.tsx | 1x1..2x1 (1x1) | figure        | same title as `waiting`                                |
| payees                       | financials/disbursements/cards/disbursementLedgerCards.tsx  | 1x1..2x1 (1x1) | figure        |                                                        |
| bank-and-books               | financials/disbursements/cards/disbursementLedgerCards.tsx  | 1x1..2x1 (1x1) | roster        | connected services, status as a chip                   |
| disbursement-runway          | financials/disbursements/cards/disbursementLedgerCards.tsx  | 1x1..2x1 (1x1) | figure        | same title as `runway`                                 |
| approval-trail               | financials/disbursements/cards/disbursementLedgerCards.tsx  | 2x1..4x1 (2x1) | feed          |                                                        |
| next-drawdown                | financials/disbursements/cards/disbursementLedgerCards.tsx  | 2x1..4x1 (2x1) | figure        | the packet button becomes the one button               |

### Grants (11)

| card key     | file                                            | sizes          | stencil   | notes                                        |
| ------------ | ----------------------------------------------- | -------------- | --------- | -------------------------------------------- |
| applications | grants/grid/cards/pipeline/applicationsCard.tsx | 2x1..4x2 (4x1) | pipeline  | rows open the application                    |
| matches      | grants/grid/cards/pipeline/matchesCard.tsx      | 1x1..2x2 (1x1) | actions   | its sub line is 11.5px today                 |
| draft        | grants/grid/cards/pipeline/draftCard.tsx        | 1x1..2x2 (1x2) | checklist |                                              |
| deadlines    | grants/grid/cards/deadlines/deadlinesCard.tsx   | 1x1..4x2 (2x2) | calendar  | fits none today; Home and Programs borrow it |
| approvals    | grants/grid/cards/deadlines/approvalsCard.tsx   | fixed          | figure    |                                              |
| awards       | grants/grid/cards/awards/awardsCard.tsx         | 2x1..4x2 (2x2) | roster    | funders with a status chip; the total leads  |
| declines     | grants/grid/cards/awards/declinesCard.tsx       | fixed          | figure    | its pill holds a sentence today              |
| reports      | grants/grid/cards/awards/reportsCard.tsx        | fixed          | figure    |                                              |
| library      | grants/grid/cards/library/libraryCard.tsx       | 2x1..2x2 (2x2) | figure    | the table stays in the pop-up                |
| audit        | grants/grid/cards/library/auditCard.tsx         | fixed          | feed      | the latest event and its date are the point  |
| playbooks    | grants/grid/cards/library/playbooksCard.tsx     | fixed          | figure    |                                              |

### Donors (14)

| card key    | file                                 | sizes          | stencil      | notes                                         |
| ----------- | ------------------------------------ | -------------- | ------------ | --------------------------------------------- |
| giving      | donors/grid/cards/giving/cards.tsx   | 1x1..4x2 (2x1) | chart: bars  | months against last year                      |
| retention   | donors/grid/cards/giving/cards.tsx   | 1x1..2x1 (1x1) | chart: donut | a rate, not a target                          |
| gift-sizes  | donors/grid/cards/giving/cards.tsx   | 1x1..2x2 (1x2) | chart: bars  | horizontal bands today                        |
| reports     | donors/grid/cards/giving/cards.tsx   | 1x1..2x1 (1x1) | figure       | its caveat is 0.72rem today                   |
| statements  | donors/grid/cards/giving/cards.tsx   | fixed          | figure       |                                               |
| today       | donors/grid/cards/today/cards.tsx    | 1x1..2x2 (2x2) | actions      | rows open the donor; Home, Programs borrow it |
| lapsed      | donors/grid/cards/today/cards.tsx    | fixed          | figure       |                                               |
| commitments | donors/grid/cards/people/cards.tsx   | 1x1..2x1 (1x1) | chart: bars  | due by month                                  |
| directory   | donors/grid/cards/people/cards.tsx   | 1x1..2x2 (1x1) | roster       |                                               |
| segments    | donors/grid/cards/people/cards.tsx   | 1x1..2x1 (1x1) | figure       |                                               |
| new-donors  | donors/grid/cards/people/cards.tsx   | 1x1..2x2 (1x1) | actions      |                                               |
| outreach    | donors/grid/cards/outreach/cards.tsx | 2x1..2x2 (2x2) | actions      | Approve stays a word, never a button          |
| thanks      | donors/grid/cards/outreach/cards.tsx | fixed          | figure       |                                               |
| automations | donors/grid/cards/outreach/cards.tsx | 1x1..2x1 (1x1) | actions      |                                               |

### Campaigns (5)

| card key    | file                                    | sizes          | stencil       | notes                             |
| ----------- | --------------------------------------- | -------------- | ------------- | --------------------------------- |
| raised      | campaigns/grid/cards/campaignsCards.tsx | 1x1..4x2 (2x2) | goal          |                                   |
| gift-range  | campaigns/grid/cards/campaignsCards.tsx | 1x1..4x2 (2x1) | chart: meters | only the lead level has a target  |
| case        | campaigns/grid/cards/campaignsCards.tsx | 1x1..4x2 (1x1) | figure        |                                   |
| quiet-phase | campaigns/grid/cards/campaignsCards.tsx | 1x1..4x2 (1x1) | figure        |                                   |
| timeline    | campaigns/grid/cards/campaignsCards.tsx | 2x1..4x2 (4x1) | checklist     | fits none today (a phase stepper) |

### Events (6)

| card key   | file                                  | sizes          | stencil  | notes                               |
| ---------- | ------------------------------------- | -------------- | -------- | ----------------------------------- |
| next       | events/grid/cards/primaryCards.tsx    | 1x1..4x2 (2x2) | figure   | fits none today (one event's title) |
| calendar   | events/grid/cards/primaryCards.tsx    | 1x1..4x2 (2x2) | calendar | gains the week strip                |
| ticketing  | events/grid/cards/primaryCards.tsx    | 1x1..4x2 (2x2) | figure   |                                     |
| auction    | events/grid/cards/operationsCards.tsx | 1x1..4x2 (2x2) | pipeline | fits none today (a table of lots)   |
| attendance | events/grid/cards/operationsCards.tsx | 1x1..4x2 (2x1) | figure   |                                     |
| collateral | events/grid/cards/operationsCards.tsx | 1x1..4x2 (2x1) | setup    | its pieces are a fixed list today   |

### Team (7)

| card key      | file                                       | sizes          | stencil  | notes                          |
| ------------- | ------------------------------------------ | -------------- | -------- | ------------------------------ |
| board         | team/grid/cards/coreCards.tsx              | 1x1..4x2 (2x2) | pipeline | stages are meters today        |
| routing       | team/grid/cards/coreCards.tsx              | 1x1..4x2 (2x2) | roster   | a vacant seat becomes a chip   |
| staff         | team/grid/cards/coreCards.tsx              | 1x1..4x2 (2x1) | figure   |                                |
| leadership    | team/grid/cards/coreCards.tsx              | 1x1..4x2 (2x1) | roster   |                                |
| volunteers    | team/grid/cards/volunteerAndFieldCards.tsx | 1x1..4x2 (2x1) | figure   | fixed text today, no count yet |
| opportunities | team/grid/cards/volunteerAndFieldCards.tsx | 1x1..4x2 (1x1) | setup    | fixed text today               |
| field-reports | team/grid/cards/volunteerAndFieldCards.tsx | 1x1..4x2 (1x1) | actions  | fixed text today               |

### Knowledge hub (9)

| card key | file                                                    | sizes     | stencil   | notes                            |
| -------- | ------------------------------------------------------- | --------- | --------- | -------------------------------- |
| who      | knowledge-hub/grid/cards/core/coreCards.tsx             | fixed 2x1 | checklist | fits none today (mission text)   |
| yearly   | knowledge-hub/grid/cards/core/coreCards.tsx             | fixed 2x1 | figure    | three figures side by side today |
| programs | knowledge-hub/grid/cards/core/coreCards.tsx             | fixed 1x1 | figure    |                                  |
| team     | knowledge-hub/grid/cards/core/coreCards.tsx             | fixed 1x1 | figure    |                                  |
| funding  | knowledge-hub/grid/cards/evidence/evidenceCards.tsx     | fixed 1x1 | figure    |                                  |
| files    | knowledge-hub/grid/cards/evidence/evidenceCards.tsx     | fixed 1x1 | figure    |                                  |
| stories  | knowledge-hub/grid/cards/evidence/evidenceCards.tsx     | fixed 1x1 | figure    |                                  |
| confirm  | knowledge-hub/grid/cards/governance/governanceCards.tsx | fixed 2x1 | actions   | Save and Skip move to the pop-up |
| rules    | knowledge-hub/grid/cards/governance/governanceCards.tsx | fixed 1x1 | figure    | fits none today (a quoted rule)  |

### Programs (11, and 4 borrowed)

| card key                 | file                                                 | sizes          | stencil       | notes                              |
| ------------------------ | ---------------------------------------------------- | -------------- | ------------- | ---------------------------------- |
| directory                | programs/grid/cards/core/directoryCard.tsx           | 2x1..4x2 (2x2) | roster        | programs as named parties          |
| enrolled                 | programs/grid/cards/core/enrolledCard.tsx            | 1x1..2x2 (2x2) | chart: meters | Home borrows it                    |
| funding                  | programs/grid/cards/funding/fundingCard.tsx          | 2x1..4x2 (2x2) | chart: gantt  | its sub label is 11px today        |
| portfolio                | programs/grid/cards/funding/fundingCard.tsx          | 2x1..4x2 (2x2) | roster        | health becomes a chip              |
| reports                  | programs/grid/cards/funding/reportsCard.tsx          | fixed          | figure        |                                    |
| people                   | programs/grid/cards/people/peopleCard.tsx            | 1x1..2x1 (1x1) | figure        |                                    |
| waitlist                 | programs/grid/cards/people/statusCards.tsx           | fixed          | figure        |                                    |
| intake                   | programs/grid/cards/people/statusCards.tsx           | 2x1..2x2 (2x1) | actions       | counts per program; names withheld |
| openings                 | programs/grid/cards/workspaces/openingsCard.tsx      | fixed          | figure        |                                    |
| stories                  | programs/grid/cards/workspaces/storiesCard.tsx       | 1x1..2x2 (1x1) | checklist     | written or not, per program        |
| templates                | programs/grid/cards/workspaces/templatesCard.tsx     | 1x1..2x2 (1x1) | setup         |                                    |
| budgets                  | programs/grid/cards/funding/borrowedBudgetsCard.tsx  | borrowed       | chart: meters | Finances' `budgets`                |
| runway, deadlines, today | programs/grid/workbench/borrowedCrossDomainCards.tsx | borrowed       | as the source | Finances, Grants and Donors        |

### Home (4, and 4 borrowed)

| card key                           | file                                      | sizes          | stencil       | notes                            |
| ---------------------------------- | ----------------------------------------- | -------------- | ------------- | -------------------------------- |
| waiting                            | home/grid/cards/attention/waitingCard.tsx | 2x1..4x2 (2x2) | actions       | the split bar over the rows goes |
| phil                               | home/grid/cards/attention/philCard.tsx    | 2x1..2x2 (2x1) | feed          | gains the times it already has   |
| since                              | home/grid/cards/record/sinceCard.tsx      | 1x2..2x2 (2x2) | feed          |                                  |
| week                               | home/grid/cards/record/weekCard.tsx       | 2x1..4x1 (2x1) | calendar      | gains its dated rows             |
| runway, deadlines, today, enrolled | home/grid/cards/borrowed/index.ts         | borrowed       | as the source |                                  |

### Verification (9)

| card key             | file                                                     | sizes          | stencil      | notes                                   |
| -------------------- | -------------------------------------------------------- | -------------- | ------------ | --------------------------------------- |
| obligations          | verification/grid/cards/postureCards.tsx                 | 1x1..4x2 (4x2) | checklist    | rows are groups with counts             |
| where-you-operate    | verification/grid/cards/postureCards.tsx                 | 1x1..4x2 (1x1) | figure       | fits none today (codes as the headline) |
| verification         | verification/grid/cards/trustAndRecordCards.tsx          | 1x1..4x2 (1x1) | checklist    |                                         |
| go-live              | verification/grid/cards/trustAndRecordCards.tsx          | 1x1..4x2 (1x1) | checklist    |                                         |
| organization         | verification/grid/cards/trustAndRecordCards.tsx          | 1x1..4x2 (2x1) | checklist    | "Not recorded" is the to do             |
| verification-queue   | verification/eligibility-grid/queueAndAssuranceCards.tsx | 1x1..4x2 (2x2) | actions      | ignores summary today                   |
| waiting-for-approval | verification/eligibility-grid/queueAndAssuranceCards.tsx | 1x1..4x2 (1x1) | figure       |                                         |
| assurance-tiers      | verification/eligibility-grid/queueAndAssuranceCards.tsx | 1x1..4x2 (1x1) | chart: donut | shares drawn as text today              |
| program-rule-packs   | verification/eligibility-grid/queueAndAssuranceCards.tsx | 1x1..4x2 (2x1) | checklist    | fits none today (a settings table)      |

### Cards Phil and the Store build

`V8ViewCard` marks (`WIDGET_VIEW_MARKS`) and blueprint faces (`BLUEPRINT_FACES`):

| mark or face         | stencil                                             |
| -------------------- | --------------------------------------------------- |
| gantt                | chart: gantt                                        |
| bars                 | chart: bars                                         |
| rings                | chart: donut                                        |
| sankey               | chart: sankey                                       |
| funnel               | pipeline                                            |
| battery              | chart: meters, one row (figure at 1x1)              |
| area                 | chart: area                                         |
| meters               | chart: meters                                       |
| table                | actions, feed or roster, by what its rows are       |
| cantshow (blueprint) | none: the frame's empty state (`philCantShowState`) |

Stakeholder chart kinds (`widgets/stakeholderGrid/StakeholderCardCharts.tsx`): `donut`
is chart: donut, grouped `bars` is chart: bars, `sparkline` is chart: spark and
`allocation` is chart: meters.

### Demo and preview cards

The landing demos in `simple-landing/v8-landing/` are not grid card modules. Each draws a
stat, a pill and one part, so many fake rows with full meters. They map by the job their
copy describes:

| file                                | stencils                                                                                                                                                                      |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| communityCenterHomeFinances.tsx     | waiting actions; runway, deadlines, today, enrolled figure; week calendar; phil feed                                                                                          |
| communityCenterFinances.tsx         | runway, funds, budgets chart: meters; income chart: bars; waiting, spending figure                                                                                            |
| communityCenterGrantsDonors.tsx     | applications pipeline; deadlines calendar; draft checklist; awards chart: gantt; today actions; giving goal; approvals, library, thanks, retention, lapsed figure             |
| communityCenterProgramsOps.tsx      | enrolled chart: bars; directory, pantry-stock chart: meters; intake chart: area; waitlist, openings figure                                                                    |
| communityCenterEventsCompliance.tsx | supper-rsvps, volunteer-shifts chart: meters; room-schedule chart: gantt; rsvp-followups figure; audit-trail feed; filings, clause-checks checklist; connected-sources roster |
| stakeholderBoardProfile.tsx         | board-cash, board-restricted chart: meters; board-ratio chart: donut; board-packet actions; board-audit checklist                                                             |
| stakeholderCorporateProfile.tsx     | corp-match-pool, corp-shifts, corp-partner-impact chart: meters; corp-receipts, corp-compliance checklist                                                                     |
| stakeholderDonorsProfile.tsx        | dv-giving feed; dv-shifts calendar; dv-hours chart: donut; dv-wallet setup; dv-impact chart: meters                                                                           |
| stakeholderFoundationsProfile.tsx   | fnd-award, fnd-portfolio, fnd-packets chart: meters; fnd-standing, fnd-tranche checklist                                                                                      |
| stakeholderBeneficiariesProfile.tsx | bn-pantry, bn-appointments, bn-family calendar; bn-utility figure; bn-privacy checklist                                                                                       |
| subRooms\*.ts (60 seeds)            | chart: meters by shape; the schedule seeds (bp-slot, bf-lab, ba-case) read as calendar                                                                                        |
| EmbeddedActualWorkspace.tsx         | custom-phil-N setup (a card Phil composed, staged for sign-off)                                                                                                               |

## Count by stencil

The 108 card modules in the map, each counted once:

| stencil   | faces | chart variants                                                |
| --------- | ----- | ------------------------------------------------------------- |
| figure    | 44    |                                                               |
| chart     | 17    | meters 6, bars 4, donut 3, area 1, sankey 1, strip 1, gantt 1 |
| actions   | 12    |                                                               |
| checklist | 11    |                                                               |
| roster    | 7     |                                                               |
| calendar  | 5     |                                                               |
| feed      | 5     |                                                               |
| pipeline  | 3     |                                                               |
| setup     | 3     |                                                               |
| goal      | 1     |                                                               |
