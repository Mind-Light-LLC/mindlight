export type { WorkspacePipelineStepDef } from './workspacePipelineTypes';
// Workspace frame lives per-view (view-descriptor chrome), not a shared shell wrapper.
// Lives in ui/ (structure rule: new shared components), surfaced here with the
// rest of the workspace chrome kit so views keep one import site.
export {
  // Tab transition wrapper
  WorkspaceTabTransition,
} from '../WorkspaceTabTransition';
export { WorkspaceChromeHeader } from './WorkspaceChromeHeader';
export { WorkspacePhilAccentBar } from './WorkspacePhilAccentBar';
