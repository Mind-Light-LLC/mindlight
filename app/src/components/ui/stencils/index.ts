/**
 * Canonical Workspace UI Stencil Kit (`@components/ui/stencils`).
 *
 * Six composable structural layout primitives built on top of `WorkspaceChromeHeader`,
 * `StatTile`, `SurfaceState`, `EmptyState`, `GlassCard`, and `GlassSheet`.
 *
 * Every stencil encodes the design constitution (`DR-001` through `DR-010`) and
 * `00-foundation.md` by construction:
 *   - Scene-native `--ml-color-*` and `--ml-glass-*` tokens only
 *   - Distinct `loading`, `empty`, `error`, and `not-connected` states (DR-006)
 *   - Shared `Modal` / `GlassSheet` dialog contract for drawers (DR-008)
 *   - Five-step breakpoint scale `360 | 640 | 768 | 1024 | 1280` (DR-009)
 */

export {
  // Primary page header stencil
  WorkspacePageHeader,
} from './WorkspacePageHeader';
export {
  // Metric strip stencil
  WorkspaceMetricStrip,
} from './WorkspaceMetricStrip';
export { WorkspaceEmptyState } from './WorkspaceEmptyState';
export { WorkspaceSectionCard } from './WorkspaceSectionCard';
export { WorkspaceSplitPane } from './WorkspaceSplitPane';
export { WorkspaceDrawerShell } from './WorkspaceDrawerShell';
