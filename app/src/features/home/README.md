# Home (converged workspace landing)

One Home surface replaces the old Overview/Trail split (founder amendments
2026-06-10). Three stacked zones plus the spine:

1. `HomeUpdatesStrip` - role-based updates, gated deterministically by
   `resolveWidgetAccess` (`@features/overview`); content derives from trail
   lane totals. No model calls; Phil-authored content arrives later and stays
   advisory.
2. `HomeActionCards` - thin next-step cards from `homeActions.ts`, accented per
   pillar via `TRAIL_LANE_ACCENT`.
3. `TrailCommandBar` (reused verbatim from `@features/trail`, no voice) wired
   to the ONE `useTrailModel` query Home owns.
4. The Trail spine: `TrailView` in hosted mode (`model` + `hideCommandBar`).
5. `TodayAgentRail` (`src/features/home/today/TodayAgentRail.tsx`): collapsible
   right-edge Domain Agents rail (`<nav aria-label="Agents" data-testid="agent-rail">`)
   showing the 5 domain agents operating under Phil (Finances, Donors, Grants,
   Programs, CA Compliance) with expressive 3D orbs, live status badges, and one-tap
   routing into their domain tabs or approval inbox.
6. `TodayPhilBottomBar` (`src/features/home/today/TodayPhilBottomBar.tsx`):
   floating bottom Phil composer bar (`data-testid="today-phil-bar"`) with
   quick-reply prompt chips (`Obligations due in 30d`, `Restricted fund balances`,
   `Export portable record`), expressive Phil orb, inline prompt input, and Voice
   / Send actions that stage prompt handoff (`mindlight_phil_handoff`) and open
   the Phil sheet.

`HomeSideRail` carries memory (routes to the Phil tab), files (opens the
ToolkitManagementModal via `onOpenFiles` when wired), and a usage meter that
renders only when real usage data exists (hidden until the tier-model slug
lands its read).

Empty orgs land on `ImportFirstLanding`: a glass `EmptyState` plus ranked
starters; the website-import card runs the governed scan directly
(`startWebsiteImport` -> `intelligenceApi.queueWebsiteImportProgramDrafts`),
which stages one `phil_work_items` draft per candidate program at
`pending_approval` and writes no program row. It used to fire a keyword phrase
at Phil through the global `open-phil` handoff; the detector that answered that
phrase was deleted in 36949de05 and Phil has no website-import skill, so that
path ran nothing.

Rules this feature respects:

- Barrel-only imports in and out (`index.ts`); consume trail/overview/phil via
  their barrels.
- Access varies by role + capability config and existing tier gates ONLY.
  Trust/verification signals never gate affordances; nothing here feeds any
  score or rank.
- Honest empty states: no fabricated nodes, metrics, or placeholder usage.
- Legacy tab ids (`overview`, `trail`, `about`) alias to `home` in
  `src/lib/dashboardTabs.ts`, the single normalization choke point.
