/**
 * @module features/home
 *
 * Home: the converged workspace landing (Overview + Trail merged). Import only
 * via this barrel (`@/features/home`). No deep imports into feature internals.
 */
export { HomeView, type HomeViewProps } from './HomeView';
export { deriveHomeLanding, type HomeLanding } from './homeLanding';
export {
  // Re-exported from `@lib/needsYou`, where the derivations moved on 2026-09-04
  // so Phil could share them without pulling HomeView into its chunk. Kept here
  // so Home's own public surface is unchanged for existing callers. Phil imports
  // the leaf directly and needs nothing added to this list.
  deriveNeedsYouItems,
  type NeedsYouItem,
  type DeadlineItem,
  type SuggestedEditItem,
  type PhilTaskInboxRow,
  type TeammateTaskItem,
} from '@lib/needsYou';
export { deriveHomeBrief, type HomeBrief } from '@lib/needsYou';
export { deriveHomeDeadlines } from './homeDeadlines';
export { type HomeInboxSources } from './useHomeInboxSources';
