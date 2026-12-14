/**
 * The seven expanded stencils. A card module declares `expanded: { kind, shape, useModel }`
 * and the page draws `ExpandedStencilSurface` in place over the dimmed grid. Import through
 * `@features/widgets`, never by file from outside the feature.
 */
export { EXPANDED_STENCIL_KINDS } from './expandedTypes';
export type {
  ActionQueueModel,
  CalendarMatrixModel,
  CreatorStudioModel,
  DossierSplitModel,
  ExpandedAction,
  ExpandedActionConfirm,
  ExpandedActionEvent,
  ExpandedActionTone,
  ExpandedCardStencil,
  ExpandedChip,
  ExpandedChipEvent,
  ExpandedChipGroup,
  ExpandedGraph,
  ExpandedMetric,
  ExpandedModelBase,
  ExpandedStencilContext,
  ExpandedStencilHandlers,
  ExpandedStencilKind,
  ExpandedStencilModels,
  ExpandedStencilShape,
  ExpandedStencilView,
  GraphExplorerModel,
  KanbanBoardModel,
  MediaGalleryModel,
} from './expandedTypes';
export { ExpandedStencilSurface } from './ExpandedStencilSurface';
export type { ExpandedMotionMode, ExpandedStencilSurfaceProps } from './ExpandedStencilSurface';
