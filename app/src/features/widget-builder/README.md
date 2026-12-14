---
surface: widget-builder
purpose: Let an operator review a proposed tool, Phil task, or multi-tab starter kit before confirming workspace placement.
audience: operator
status: partial
authority: The host supplies an authenticated org context; widget-compose verifies caller JWT, active nonprofit membership, and widgets flag before proposing; layout persistence writes through @api under public.workspace_workflow_placements RLS only after explicit confirmation.
reads:
  - '@api (workspaceCardLayoutApi.load)'
  - public.workspace_workflow_placements
writes:
  - '@api (workspaceCardLayoutApi.arrange, workspaceWorkflowPlacementApi.keep)'
  - public.workspace_workflow_placements
upstream: []
downstream: [widgets]
information_budget:
  primary: Review the proposed tool, governed task, or starter kit before installing anything.
  secondary:
    - Free record-tool badge versus Approve or Suggest task allowance rules
    - Concrete workflow benefit per workspace tab and destination page
    - Model provenance and explicit confirmation notice
  deferred:
    - Full widget library
    - Cross-org template sharing and listing options
    - Record-level row detail
proven_by:
  - src/features/widget-builder/WidgetBuilderDrawer.test.tsx
  - .claude/plans/widget-builder-live/security-attestation.md
---

# widget-builder

Governed confirmation drawer and proposal review surface (`WidgetBuilderDrawer`, `ProposalReview`) for custom widgets and bundled multi-tab Starter Kits ([widget model](../../../docs/product/task-rail/widget-model.md)).

- **Single tools (`kind: 'tool'`)**: Displays a `"Free"` badge (`"Record tool, never uses Phil allowance"`), concrete workflow benefit for its workspace tab, and program binding selection before confirmation.
- **Single tasks (`kind: 'task'`)**: Displays its governance badge (`"Approve"` or `"Suggest"`, `"Uses allowance only when delivered"`), trigger/schedule controls, allowed reads/actions, blocked actions, and tab workflow benefit.
- **Starter Kits (`kind: 'kit'`)**: Reviews bundled tools and tasks across `Grants`, `Donors`, `Finances`, and `Programs` with per-tab workflow benefits, `"Free"` / `"Approve"` / `"Suggest"` badges, model provenance, and `"Nothing is installed until you confirm"`.
- **Governed persistence**: Preserves callback confirmation (`onSave`, `onConfirmKit`) and, when `nonprofitId` is provided, persists card placements via `@api` (`workspaceCardLayoutApi.load`, `workspaceCardLayoutApi.arrange`, `workspaceWorkflowPlacementApi.keep`), surfacing any `{ error }` inline via `role="alert"` without closing or faking success.
