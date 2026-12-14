---
surface: design-previews
purpose: Render each shared template from fixtures, so the visual loop judges it once against the UI standard instead of on every organization's screen.
# The templates drawn here are operator surfaces and keep the operator width floor.
# The people who open these routes are Mind Light's builders and the visual loop.
audience: operator
status: partial
authority: >-
  None needed. The /__previews routes are added only in a dev build
  (src/app/routes/showcaseAndUtilityRoutes.tsx), so a production bundle never holds
  them, and the pages read and write no data: every state comes from a fixture.
reads: []
writes: []
upstream: [feature-flags, financials, phil, program-surfaces, widgets]
downstream: []
information_budget:
  primary: The one template the address names, drawn from fixtures in the state and scene the address asks for.
  # Nothing secondary, on purpose: anything drawn beside the template would land in
  # the capture the visual loop judges.
  secondary: []
  deferred:
    - Arrange mode and the add-a-card gallery on the card page preview (arrange=1, or press Arrange)
proven_by:
  - 'src/features/design-previews/WidgetPreviewPage.test.tsx'
  - 'src/features/design-previews/PhilAnswerPreviewPage.test.tsx'
  - 'src/features/design-previews/CardGridPreviewPage.test.tsx'
  - 'src/features/design-previews/ConnectorFlowPreviewPage.test.tsx'
  - 'src/features/design-previews/CanonicalMockupPreviewPage.test.tsx'
  - 'tests/visual/surfaces.mjs (the widget-templates-*, phil-answer-* and card-grid-* frames)'
---

# design-previews

Dev-only pages that render shared templates from fixtures, so the visual loop can judge a
template once against the UI standard (`config/design/ui-standard.yaml`, rule UI-WID-03)
instead of judging every org's screen.

- `/__previews/widgets?state=ready|long|empty|loading|error&scene=evening|morning` renders the
  widget grid (`@features/widgets`) with every widget kind and state, the long title, long
  number and long org name, in either scene. Registered as the `widget-templates` surface in
  `tests/visual/surfaces.mjs`.
- `/__previews/phil-answers?state=figure|table|draft|no-access|unknown` renders Phil's five
  canonical answers (answer standard, 2026-10-19) through the real chat messages: one question
  and one finished answer each, from fixtures for Mind Light Demo Nonprofit
  (`philAnswerPreviewFixtures.ts`). Registered as the `phil-answer-*` surfaces in
  `tests/visual/surfaces.mjs`.
- `/__previews/card-grid?scene=evening|morning&arrange=1&card=<key>&pack=<id>` renders the
  workspace card page (`@features/widgets`, `.claude/plans/workspace-card-grid/spec.md`) from
  one page of fixture cards (`cardGridPreviewFixtures.tsx`): every size class, a fixed and a
  resizable card, every state, one view-only card and one borrowed card, with three more in
  the gallery. When `pack=<id>` is set, it renders that workspace blueprint's sample rows
  through the `EvaluatedViewModel` seam with memory storage and zero database reads.
  `arrange=1` opens it in Arrange mode; without it, press Arrange, then Add a card for the
  gallery sheet. The layout is kept in memory, so every open starts from the default.
- `/__previews/connector-flows?door=phil|drawer|vault&scene=morning|evening` renders the
  real connector surfaces (`PhilChatMessages`, `PhilConnectorCard`, `PhilConnectHost`,
  `InlineCatalogIntakeModal`, `ConnectYourToolsModal`, and `VaultTab`) from
  local memory fixtures (`connectorFlowPreviewFixtures.ts`) with zero database reads or writes.
- `/__previews/mockup?scene=morning|evening` renders the 7 canonical card pop-up stencils and
  `mindlight-mockup` JSON specs directly through production `WorkspaceCardPage`, `CardFrame`,
  `StencilFace`, and `CanonicalCardPopup` with zero database reads or writes.
- The routes are added only when `import.meta.env.DEV` is true
  (`src/app/routes/showcaseAndUtilityRoutes.tsx`), so a production build never ships it.
- Nothing here reads or writes data. Fixtures are in `widgetPreviewFixtures.ts`; a new widget
  kind or state gets a fixture in the same cell that adds it.
- Tool widgets are not previewed yet: a tool is drawn by the program-surfaces registry, which
  reads records. Previewing one needs a fixture record set for its part.
