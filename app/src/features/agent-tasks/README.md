---
purpose: Governed ledger of Phil work items and jobs with inline and 1-tap mobile sign-off
audience: operator
status: shipped
authority: Server-enforced via work-item-approve, work-item-run, and phil_work_items RLS; UI never authorizes alone
information_budget:
  primary: Pending agent proposals awaiting human approval
  secondary:
    - Focused 1-tap mobile review sheet for workItem deep links
    - Currently running server jobs and drafts
    - Recently resolved work items and failure notes
upstream:
  - phil
---

# Agent Tasks

The workspace Tasks/Approvals surface plus the homepage-only agent orb layer:
a workspace-level ledger of what Phil's agents are doing (running / needs
approval / done / failed) so nobody has to read chat history to know the
state of the work. Chat stays an input method; this ledger is the record.

## Data sources (real records only)

- `phil_work_items` (the governance approval spine) and `phil_jobs`
  (server-orchestrated runs), read through `agentTaskFeed` in `@api`.
  There is deliberately no demo, placeholder, or simulated path: with no
  rows, the surface says so plainly and the orb layer renders nothing.
- Live updates ride the workspace realtime bus
  (`src/lib/realtime/workspaceTables.ts`); a 15s tab-visible refetch is the
  resilience backstop. `phil_jobs` joins the realtime publication via
  `supabase/migrations/20260722191100_realtime_phil_jobs.sql` (additive,
  idempotent; applying it to prod is a human step at landing).

## Approvals stay server-enforced

Approve/Decline call the existing governed
`assistantActions.executeWorkItem` / `rejectWorkItem` paths. The Edge
`work-item-approve` action re-runs the approver gate and stamps
`approved_by` server-side; this UI is never the gate, and rows update only
after the server confirms.

## 1-tap mobile sign-off sheet (`FocusedWorkItemSheet`)

Staged writes announced over iMessage and SMS emit a direct deep link
(`https://mindlight.studio/dashboard?tab=home&workItem=<uuid>`) and are never
approved inside text messages. When `?workItem=<uuid>` is present, `TasksSurface`
opens `FocusedWorkItemSheet` on the shared `GlassSheet` dialog contract:

- **Pending decidable items** render the proposal title, summary/record details,
  domain review mini-app cards (eligibility verification, proof-locked
  disbursements, case actions, and standing monitor proposals), proposer
  provenance, and thumb-friendly **Approve & Run**, **Edit with Phil**, and
  **Decline** controls wired to `assistantActions.executeWorkItem` /
  `rejectWorkItem`. Disbursement proposals flagged `proofValid === false` keep
  Approve disabled in UI in addition to server-side proof-lock enforcement.
- **Already-decided or missing items** render an explicit receipt or
  not-found state instead of failing silently.
- **Close** strips `workItem` from the URL query via `window.history.replaceState`.

## Edit and Not now

A decidable pending row, from Phil or an outside agent, offers Approve,
Decline, **Edit** and **Not now**.

- **Edit** never rewrites a governed draft in place. It declines the proposal
  with `EDIT_RESOLUTION_NOTE` and hands Phil a prompt (`editPromptFor`) to build
  the edited version, which returns through Needs your approval. Same order as
  Re-draft, so the queue never holds two versions of one change.
- **Not now** sets the row aside for this viewer only, until 8am the next day,
  in browser storage (`setAside.ts`). The record is untouched and every other
  approver still sees it. Set-aside rows leave the attention count and sit
  behind "Set aside for you (n)", where each one can be brought back.

## Orbs

`AgentOrbLayer` mounts in `HomeView` ONLY (homepage-only by construction).
Each running task renders a CSS pseudo-3D sphere tinted via `accentForTab`
from `@features/phil` (never hardcoded hex). Done orbs linger ~4s with a
check; failed orbs persist with a red ring until clicked so failures get
seen. `prefers-reduced-motion` disables the bounce and collapses many orbs
into a static count badge.

## Supersession note

`src/features/home/HomePendingActionsInbox.tsx` was superseded by
`TasksSurface` when the Today briefing replaced the old Home centre column
(2026-07-20), export-stripped by the dead-code sweep the next day, and
lint-suppressed as an orphan on 2026-08-26. **Deleted 2026-08-27.**

It is recorded here because it cost something before it went. A plan written
from a stale note scoped "build the approval queue on Home" as real work, and
the next step after that would have been to mount this component beside
`TasksSurface`, giving Home two approval surfaces over the same
`phil_work_items` rows. The note above ("do not mount both") is what stopped
it. A superseded component that survives its replacement does not sit there
inertly; it reads as the thing to use.
