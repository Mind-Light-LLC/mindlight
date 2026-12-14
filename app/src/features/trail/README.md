# Trail

The signature read-only workspace surface that shows one nonprofit as a single
connected record. Three swim-lanes (Development, Finances, Programs) sit on a
shared horizontal time axis, with Finances as the middle, connective lane.

## What it is

- Read-only. Data comes from the Wave 0 structured query path via the `@api`
  barrel (`queryPrograms`, `queryWorkspaceGrants`, `queryDonationsSummary`).
  Aggregates only, no PII, no writes.
- Honest partial trail. The only real cross-lane linkage in the data today is
  donations to program (`DonationsSummary.byProgram`). Grants carry no program
  FK yet, so grant nodes render visibly UNLINKED and no funder to program thread
  is fabricated.
- Trust badges from `@components/ui/trust` render on any node that has a
  verification level.
- The command bar dispatches questions through `fetchPhilStructuredGrounding`
  from `@/features/phil` (consume, do not reimplement Phil retrieval).

## Layout and interaction

- Sticky time axis with adaptive tick density (quarters or months).
- Hover or focus a node lifts its full lineage and dims the rest.
- A follow-the-dollar toggle animates the lifted paths; instant under
  `prefers-reduced-motion`.
- Mobile (under 768px) degrades to a stacked, time-ordered list per lane with a
  lineage detail rail, since the SVG thread canvas is not usable at that width.
- Nodes are capped per lane (default 60) with a "+N more" affordance.

## Boundaries

- Import only via `@/features/trail`.
- Aesthetic comes from `@styles/tokens` and the existing `@components/workspace`
  chrome. The discovery map glass token set is deliberately NOT imported.
- A restricted vs unrestricted fund filter is intentionally omitted: the Wave 0
  query exposes no restriction field, so it is hidden behind a TODO rather than
  fabricated.

## Files

- `TrailView.tsx`: top-level view, workspace chrome, layout, responsive logic.
- `components/`: `TrailTimeAxis`, `TrailLane`, `TrailNode`, `TrailThreads`,
  `TrailCommandBar`, `TrailLineageRail`.
- `hooks/useTrailModel.ts`: loads aggregates, owns filters and interaction state.
- `utils/trailGraph.ts`: pure mapping from aggregates to lanes and real threads.
- `trailTokens.ts`: lane accents and layout constants derived from the tokens.
- `types.ts`: explicit models.
