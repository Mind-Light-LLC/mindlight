---
surface: financials-card-grid
purpose: See how long the organization can keep running, and open the one piece of money work that needs you.
audience: operator
status: stub
authority: "No new table, read path or policy. Every figure comes through the Finance tab view's existing @api finance reads under their RLS (see ../README.md). The page shows only while the org flag finances.card_grid is on, and that flag goes on only where every member may see full finance data (.claude/plans/workspace-card-grid/access.md). Not re-proven live by this cell."
reads:
  - '@api/domains/financials'
  - '@api/domains/donorPledges'
  - '@api/domains/orgReportArtifacts'
writes:
  - '@api/domains/financials'
  - '@api/domains/donorPledges'
upstream: [widgets]
downstream: [home, programs]
information_budget:
  primary: Runway, in months of costs covered by money that is free to spend.
  secondary:
    - What is waiting on a person
    - Money in, and where it went
    - What is set aside, and when it must be spent
  deferred:
    - Each card's full work, in its pop-up
    - Arranging, resizing and the card gallery
    - Reports and filings
proven_by:
  - 'src/features/financials/grid/financeCardData.test.tsx'
  - 'src/features/financials/grid/deepLinks.test.ts'
  - 'src/features/financials/grid/philSentence.test.ts'
  - 'src/features/financials/grid/cards/page/runwayFace.test.ts'
  - 'src/features/financials/grid/cards/page/waitingFace.test.ts'
  - 'src/features/financials/grid/cards/page/runwayCard.test.tsx'
  - 'src/features/financials/grid/cards/page/RunwayScenarioWorkbench.test.tsx'
  - 'src/features/financials/grid/cards/page/waitingCard.test.tsx'
  - 'src/features/financials/grid/cards/page/WaitingWorkbench.test.tsx'
  - 'src/features/financials/grid/cards/money/IncomeDepositWorkbench.test.tsx'
  - 'src/features/financials/grid/cards/money/incomeDepositModel.test.ts'
  - 'src/features/financials/grid/cards/money/MoneyFlowWorkbench.test.tsx'
  - 'src/features/financials/grid/cards/money/moneyFlowWorkbenchModel.test.ts'
  - 'src/features/financials/grid/cards/money/PledgesWorkbench.test.tsx'
  - 'src/features/financials/grid/cards/money/PayoutsWorkbench.test.tsx'
  - 'src/features/financials/grid/workbench/financeSidePortalBridge.test.ts'
  - 'src/features/financials/grid/workbench/financeWorkbenchStyles.test.ts'
  - 'src/features/financials/grid/financeCards.test.tsx'
  - 'src/features/financials/grid/FinanceCardPage.test.tsx'
  - 'src/features/financials/FinancialsView.test.tsx'
---

# Finances card page

The Finances page as one grid of cards, behind the org flag `finances.card_grid`
(plan: `.claude/plans/workspace-card-grid/`). With the flag off, the tab view in
`../FinancialsView.tsx` renders exactly as before. With it on, the card page
replaces the whole tab view, including the widgets grid on Overview, because
both write the same `workspace_workflow_placements` rows.

`writes` is empty because this folder writes nothing itself. Each first-pass
pop-up is an existing tab body, which keeps its own writes and approvals.

## What lives here

- `financeCardData.tsx`: the page's data. One `useFinancialsLogic` call, the
  cached hooks it is built on, card reads that run only while a card naming them
  is on the page, and `renderTab` for first-pass pop-ups. Cards read it through
  `useFinanceCardData`.
- `deepLinks.ts`: old links (`financials:spending:vendors`) to the card whose
  pop-up opens. No card means the page itself.
- `philSentence.ts`: the sentence under the title, built by code from the runway
  and waiting faces. Not a model call.
- `cards/page/`: the page cell's own cards, `runway` (Cash on hand) and `waiting`
  (Waiting on you): a pure face model each (`runwayFace.ts`, `waitingFace.ts`)
  and the card module that draws it (`runwayCard.tsx`, `waitingCard.tsx`).
- `financeCards.tsx`: the registry, the default layout (`FINANCE_SEEDS`), the
  reads the placed cards switch on, and the entry another page borrows a card
  through (`borrowFinanceCards`, `FinanceBorrowedData`, lazy from the barrel as
  `loadFinanceCards`).
- `FinanceCardPage.tsx`: the page. Phil's sentence, then the generic card page
  from `@features/widgets` under the data provider. The open card is `?card=`.
- `workbench/`: shared Side Portal artifact bridge (`financeSidePortalBridge.ts`)
  and scene-safe workbench styles (`financeWorkbenchStyles.ts`) so card pop-ups
  and `Ask Phil about this` stream grounded memos and stewardship notes into
  `WorkspaceSidePortal`.
- `cards/money`, `cards/funds`, `cards/spending`, `cards/reporting`: one folder
  per card cell. Each adds its cards to its own `index.ts` (`MONEY_CARDS` and so
  on, typed `FinanceCardModule`) and edits nothing outside the folder.

## Adding a card

Write a `FinanceCardModule` (the shell's `CardModule` plus `reads`, the data its
face needs) in your group's folder and add it to that folder's `index.ts` list.
The registry picks it up, `FINANCE_SEEDS` places it, and old links open it through
`deepLinks.ts`. Every face has four states and never a number the record does not hold.

## Rules every face follows

- A face is a pure function of `useFinanceCardData` fields and a size class
  (`1x1`, `wide`, `tall`, `large`). It is in one of four states: loading, could
  not load, nothing recorded, ready.
- A figure the record does not hold is absent, never a placeholder or an
  estimate, and the face says so in one plain sentence.
- A read that failed is never drawn as an empty one.

## Open questions

Each was put to the founder; the page ships with the conservative default
beside it until he answers.

1. Until server-side summaries exist, should `finances.card_grid` go on only for
   organizations where every member may see full finance data? Default: yes.
2. With the flag on, should the page drop the widgets grid on Overview (it uses
   the same placement rows), or keep it below the cards? Default: the card page
   replaces the whole tab view, widgets grid included.
3. Should Up next order only items with a recorded date until a board meeting
   date and a 990 due date are recorded somewhere? Default: yes. The board
   packet and the 990 say "no date recorded" rather than a guessed date.
4. Should Waiting ship as today's "Needs you" counts, with "only what you may
   approve" waiting for a batch approval read? Default: yes.
5. Which card group does the finance audit log belong to, since none of the five
   in access.md fits? Default: `accounts-and-payroll` (Bank accounts and
   payroll), until reviewed.
