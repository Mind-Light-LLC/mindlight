/**
 * The ten card stencils (README.md here has the map of today's faces to them). A card
 * module declares `stencil: { kind, useModel }` in place of `Face`; `CardFace` draws
 * either. Import through `@features/widgets`, never by file from outside the feature.
 * Only the kinds, the two face components and the model types leave the feature: each
 * stencil draws through `StencilFace`, so the ten components stay inside it.
 */
export { CHART_VARIANTS, STENCIL_KINDS } from './stencilTypes';
export type {
  ActionsModel,
  CalendarModel,
  CardStencil,
  ChartModel,
  ChartPlot,
  ChartSlice,
  ChartVariant,
  ChecklistModel,
  ChecklistState,
  FeedActor,
  FeedModel,
  FeedSplitSegment,
  FigureModel,
  GoalModel,
  PipelineModel,
  RosterModel,
  SetupModel,
  StencilAction,
  StencilItem,
  StencilKind,
  StencilModels,
  StencilNumber,
  StencilOpen,
  StencilProps,
  StencilStatus,
  StencilTarget,
  StencilTone,
  StencilView,
} from './stencilTypes';
export { CardFace, StencilFace } from './StencilFace';
export type { CardFaceDrawProps, StencilFaceProps } from './StencilFace';
