---
surface: learn-more
purpose: Show a visitor what working with Phil looks like before they sign up, with every number labelled as an example.
audience: public
status: shipped
authority: >-
  Public route, no authentication (src/app/routes/homeMapWorkRoutes.tsx, /how-we-work).
  The page reads and writes no data; every number on it is a labelled example from
  learnMoreContent.ts.
reads: []
writes: []
upstream: []
downstream: []
information_budget:
  primary: 'The promise in one line, with Try it beside it: your data in one place, Phil does the work, you approve it.'
  secondary:
    - Explore the giving map, the second way in
  # Each section below the hero is one scroll away and holds one idea, so the page
  # is read in sequence rather than taken in at once.
  deferred:
    - 'Meet Phil: one scripted run through example records that stops with a draft to approve'
    - 'One workspace: Finances, Donors and Programs, each opening on a role'
    - 'Your call: Suggest, Approve or Auto, chosen per task'
    - 'Sources: every figure links back to the record it came from'
    - The closing invitation to see it with your own data
proven_by:
  - 'src/features/learn-more/LearnMorePage.test.tsx'
  - 'src/features/learn-more/WorkspaceRoles.test.tsx'
---

# learn-more

The public Learn more page about Phil and the workspace, served at `/how-we-work`.

It continues the homepage's night scene: a hero, a scripted Phil run, a role
switcher over example numbers, a Suggest / Approve / Auto switch per task, a
sourced answer with a citation chip, and a closing call to action.

- `LearnMorePage.tsx`: the page and its sections.
- `MeetPhil.tsx`, `WorkspaceRoles.tsx`, `AutonomyTasks.tsx`, `SourcedAnswer.tsx`: the interactive pieces.
- `learnMoreContent.ts`: all scripted copy and example numbers. Every number is an example and is labelled as one on the page.
- `learnMore.module.css`: the page's tokens and styles.

Motion uses framer-motion and stands still under `prefers-reduced-motion`.
Public entrypoint: `index.ts`.
