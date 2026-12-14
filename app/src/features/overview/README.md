# Overview

The nonprofit dashboard landing surface: a draggable widget grid of KPIs, quick actions, and live ops signals shown when an operator first opens the workspace.

## Entry points

- `OverviewView.tsx` (route: dashboard tab `overview`, also aliased as `about`)

## Internal structure

- `components/`: dashboard chrome (`DashboardHeader`, `EditModeBanner`, `DashboardEmptyState`), the `DraggableWidgetGrid`, individual widgets (`StatCard`, `QuickLaunchWidget`, `FundingGoalWidget`, `GrantRadarWidget`, `ActiveOpsWidget`, etc.), and the `useDashboardData` / `useOverviewState` hooks colocated with their consumers.
- `components/EnterpriseDataMigrator/`: bulk donor and historical-data import flow surfaced from the dashboard.

## Imports

Use the barrel: `import { X } from '@features/overview'`. Do not import deeper than the feature root from other features.
