---
surface: workspace-page-shell
purpose: Let staff complete the existing work of the selected workspace from Overview or a saved working page.
audience: operator
status: partial
authority: 'The parent must enforce authenticated active-seat workspace_pages_select and task_installs page policies; each opened workflow keeps its existing server and RLS checks, verified before wiring.'
information_budget:
  primary: The next action needing a staff decision in this workspace.
  secondary:
    - The record evidence and Phil status explaining that action.
    - Widgets the team kept for repeat work.
    - Saved pages and the current selection.
  deferred:
    - Every other currently reachable workflow, opened from the library without first installing it.
    - Full editors and records, opened in an in-place work panel.
    - Page controls, placement, removal, builder review, and sharing.
---

# Workspace page shell

This cell owns presentation and callbacks only. The page API and widget library
cells supply records and permissions in a later integration cell. Overview renders
the widget grid as its sole primary surface while individual workflows open in place.
No sample record or generated UI code is rendered as live data.
