---
surface: widgets
purpose: Let staff run and manage workspace operations as individual tools, Phil tasks, and kits on the primary Overview grid.
audience: staff
status: partial
authority: 'public.task_templates.task_templates_select and public.task_installs.task_installs_insert/task_installs_update were verified on production 2026-11-05; each built-in workflow must retain its own server and RLS checks, verified before wiring.'
reads:
  - public.task_templates
  - public.task_installs
  - public.task_runs
  - public.workspace_pages
writes:
  - public.task_installs
  - public.workspace_pages
upstream:
  [beneficiary-verify, financials, network, phil, program-surfaces, widget-builder, workspace-pages]
downstream: [donors, financials, grants, programs]
information_budget:
  primary: Start the selected tool or Phil task from the workspace widget grid.
  secondary:
    - What record it uses and what action it offers.
    - Whether the action needs a named approval or uses the task allowance.
    - Whether the widget is kept on this page and who made it.
  deferred:
    - Full workflow editor and record detail in an in-place work panel.
    - Move, pin, remove, run history, and source detail.
    - Phil creation, provenance review, and template sharing.
proven_by:
  - src/features/widgets/WidgetGrid.test.tsx
  - src/features/widgets/WorkspaceWidgets.test.tsx
  - src/features/widgets/WidgetLibrary.test.tsx
---

# widgets

"Your widgets": the grid of tools, tasks and kits on Finances, Donors, Programs and Grants
working pages ([spec](../../../docs/product/task-rail/spec.md), "The tab body";
[widget model](../../../docs/product/task-rail/widget-model.md)).

- `WorkspaceWidgets` is implemented for `financials`, `donors`, `programs`, and `grants`,
  and mounts by default as the sole primary UI on each workspace's Overview tab. Individual
  workspace workflows open in an in-place work panel without stacking legacy overview content
  below the grid.
- Reads `widgetLayoutApi.listForTab`, `taskRunsApi.latestForInstalls` and
  `taskRunsApi.monthlyCountedUnits` through `@api`. `widgetAdapter.ts` is the only file that
  knows those row shapes; every card renders a `WidgetView` (`widgetTypes.ts`).
- `WidgetLibrary` reads private team templates and reviewed shared listings through
  `widgetLibraryApi`. It loads when opened, distinguishes incomplete setups, and
  installs onto the current overview page through `widgetLayoutApi.install`.
- The grid removes an install only after confirmation. The API retires it so task
  runs and audit references remain intact.
- Cards by kind: a task (`TaskWidgetCard`) shows its latest result with citations linked, a
  three-way level radiogroup ("How much Phil does"), a status line and Run now; a tool
  (`ToolWidgetCard`) is drawn by the `program-surfaces` registry; a kit (`KitWidgetCard`)
  names its children as chips.
- Every sentence is in `widgetCopy.ts`. A task that never ran says "Phil has not run this
  yet". Nothing is filled in with placeholder data.

Owed, in order:

1. Done 2026-10-11: Run now calls the `task-run-now` Edge function through
   `taskRunNowApi` (`@api`). The function checks the caller's seat and the `widgets` flag,
   queues one run for the person who added the widget, and starts the org's schedule.
2. Done 2026-10-23: The level control is a three-way radiogroup (`Suggest`, `Approve`, `Auto`)
   labelled "How much Phil does", writing through `widgetLayoutApi.setLevel`.
3. Done 2026-10-23: `WorkspaceWidgets` and `useWorkspaceWidgets` accept `includedUnits` and
   `planName` so the allowance line reads "9 of 15 tasks left this month on Plus · tools are
   free" when plan metadata is provided.
4. Who built it: a template shared by another nonprofit reads "Shared by another
   nonprofit" until the install row carries the author org's name; starters are seeded in
   the org's own name and read "Built by your team".
5. Done 2026-10-23: `navTargetForCitation` is exported from `@features/phil` and wired in
   `widgetCitations.ts` so citations resolve to their exact validated target (`financials:funds`,
   `grants:library`, `team:directory`).
