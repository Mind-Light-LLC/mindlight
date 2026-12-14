/**
 * Your widgets: the grid of tools, tasks and kits below the Finances, Donors,
 * Programs and Grants headline (docs/product/task-rail/spec.md, "The tab body"). Behind the
 * per-org `widgets` flag. Import only through this barrel.
 */
export { WorkspaceWidgets } from './WorkspaceWidgets';
export type { RunNowOutcome, WorkspaceWidgetsProps } from './WorkspaceWidgets';
export { WidgetGrid } from './WidgetGrid';
export type { WidgetGridProps, WidgetGridState } from './WidgetGrid';
export { WidgetCard } from './WidgetCard';
export type { WidgetCardProps } from './WidgetCard';
export type { WidgetAllowance, WidgetView } from './widgetTypes';
export { WidgetLibrary } from './WidgetLibrary';
export type { WidgetLibraryProps, WidgetLibraryState } from './WidgetLibrary';
/**
 * The workspace card pages (.claude/plans/workspace-card-grid/spec.md). The model is imported
 * by file, not through `./grid`, whose static edges reach dnd kit and framer; those load with
 * the page, when a page first mounts it under the route's Suspense. AnimatedNumber is the one
 * drawn piece exported here, for the card faces. NumberFlow under it has its own lazy chunk
 * (`vendor-number-flow` in scripts/lib/vendorChunks.mjs), never the eager vendor-core, so it
 * loads with the lazy code that imports this barrel.
 */
import { lazy } from 'react';
import type { ViewDatasetKind, WorkspaceViewDataSnapshot } from './grid/viewNormalize';
export const WorkspaceCardPage = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- the grid's libraries load with the first card page, not with every workspace surface that imports this barrel
  import('./grid').then((grid) => ({ default: grid.WorkspaceCardPage })),
);
export { cardRegistry } from './grid/cardModule';
export { cardSize, clampCardSize, defineCard, sizeClass } from './grid/cardSizes';
export { GRID_GAP, GRID_ROW_HEIGHT } from './grid/gridTypes';
export { CardFrame } from './grid/CardFrame';
export { placementKey } from './grid/cardLayout';
export { CARD_PARAM, readCardParam, writeCardParam } from './grid/cardSearchParam';
export type {
  CardLensOverride,
  CardMarkChoice,
  CardPhilAuthority,
  CardTimeWindow,
} from './grid/cardLensStore';
export type { PhilCardCommandDetail } from './grid/usePhilCardCommands';
export { createLocalCardLayoutStore } from './grid/cardLayoutStore';
export { createSavedCardLayoutStore } from './grid/savedCardLayoutStore';
export { AnimatedNumber } from './grid/AnimatedNumber';
export type { AnimatedNumberProps } from './grid/AnimatedNumber';
export {
  V8Axis,
  V8Cap,
  V8Col,
  V8Head,
  V8List,
  V8Meters,
  V8Mini,
  V8Number,
  V8People,
  V8Pill,
  V8Prose,
  V8Ring,
  V8Strip,
  V8Sub,
  V8Table,
  V8TitleStat,
  V8Two,
  V8WaitingTools,
  v8Faces,
  v8Initials,
  v8K,
  v8Usd,
  v8Vars,
} from './grid/v8Parts';
export type { V8Fmt, V8WaitingToolChip } from './grid/v8Parts';
export {
  V8Area,
  V8Bars,
  V8Battery,
  V8Legend,
  V8Sankey,
  V8Timeline,
  V8WeekBars,
  V8YearRings,
} from './grid/v8Charts';
export type { V8BarData, V8DueKind, V8Flow } from './grid/v8Charts';
export { V8Donut, V8Funnel, V8Gantt } from './grid/v8ExtraCharts';
export { V8Avatars, V8RowAction, V8Source, renderV8Cell } from './grid/v8ListParts';
export { V8ViewCard, createCustomViewCardModule } from './grid/V8ViewCard';
export type { CustomViewCardModuleConfig, V8ViewCardProps } from './grid/V8ViewCard';
/** The live read an installed view card uses, for Phil's in-chat widget preview (thread 7). */
export const loadCustomViewSnapshot = (
  nonprofitId: string | null | undefined,
  dataset: ViewDatasetKind,
): Promise<Partial<WorkspaceViewDataSnapshot>> =>
  // eslint-disable-next-line no-restricted-syntax -- the record readers load with the first preview, not with every importer of this barrel
  import('./grid/customViewSnapshots').then((m) => m.loadCustomViewSnapshot(nonprofitId, dataset));
export type { EvaluatedMarkModel, EvaluatedViewModel, GanttLaneDatum } from './grid/viewEvaluator';
export type {
  EvaluatedViewExtras,
  V8CannotShowSpec,
  V8Cell,
  V8DonutPaceRow,
  V8LegendItem,
  V8MeterPace,
  V8PillSpec,
  V8PillTone,
  V8TableAlign,
  V8TableModel,
  V8ViewActionHandler,
} from './grid/viewFaceModel';
export type { CardDefinition, CardPage, CardSize, CardSizeClass } from './grid';
export type { CardModule, CardRegistry } from './grid';
export type { CardPopupFilter } from './grid/cardCapture';
export type { CardPopupSize, CardPopupSpec, WorkspaceCardPageProps } from './grid';
export type {
  CrossWorkspaceCardLink,
  CrossWorkspaceHopEntry,
  WorkspaceTabNavigator,
} from './grid/crossWorkspaceHop';
export {
  clearCrossWorkspaceHops,
  defaultConnectedWorkspaceLinks,
  isCanonicalCardWorkbenchEnabled,
  navigateToConnectedWorkspaceCard,
  returnFromCrossWorkspaceHop,
} from './grid/crossWorkspaceHop';
export type { CardLayoutScope, CardLayoutStore, CardSlot, CardState, CardViewer } from './grid';
export type { CardStale, StencilCardModule } from './grid';
/** The ten card stencils, by file like the model above: a card declares one as its face. */
export * from './grid/stencils';
/** The seven expanded stencils: a card declares one as the surface it opens to in place. */
export * from './grid/stencils/expanded';
export { V8Pyramid } from './grid/v8Pyramid';
export type { V8PyramidTier } from './grid/v8Pyramid';
export { NARROW_BAR_PCT, outsideBarLabel } from './grid/v8BarLabels';
export type { OutsideBarPlacement } from './grid/v8BarLabels';
export {
  STENCIL_TEXT_BUDGETS,
  assertZeroBubbleOverflow,
  clampStencilText,
  compactSlotMoney,
  findBubbleOverflows,
  isOverStencilBudget,
} from './grid/stencils/stencilLayout';
export type {
  StencilBubbleOverflow,
  StencilMoneySlot,
  StencilTextSlot,
} from './grid/stencils/stencilLayout';
export type { CardEmptyAction, CardEmptyCopy, PhilCantShowInput } from './grid/emptyDoor';
export {
  askPhilDoor,
  emptyCardState,
  philCantShowState,
  settingsDoor,
  tabDoor,
} from './grid/emptyDoor';
export type { LayoutSeed, CardSpec, CardSizeRange } from './grid';
export {
  BLUEPRINT_FACES,
  BLUEPRINT_FIELD_KINDS,
  BLUEPRINT_OUTCOMES,
  BLUEPRINT_SENSITIVITIES,
  BLUEPRINT_SOURCE_KINDS,
} from './grid/listCards/blueprintTypes';
export type {
  BlueprintCardOutcome,
  BlueprintCardSource,
  BlueprintCardSpec,
  BlueprintFace,
  BlueprintFieldKind,
  BlueprintFieldSensitivity,
  BlueprintGridSpan,
  BlueprintLegendEntry,
  BlueprintListField,
  BlueprintListSpec,
  BlueprintModelMapper,
  BlueprintOrg,
  BlueprintSourceKind,
  BlueprintWorkspaceMeta,
  WorkspaceBlueprint,
  WorkspacePackStarterPlan,
} from './grid/listCards/blueprintTypes';
export {
  BlueprintParseError,
  parseBlueprint,
  safeParseBlueprint,
} from './grid/listCards/parseBlueprint';
export { stripToStructure } from './grid/listCards/stripToStructure';
export { renderBrief } from './grid/listCards/renderBrief';
export { packToPlan } from './grid/listCards/packToPlan';
export {
  findWorkspaceBlueprint,
  getWorkspaceBlueprintById,
  getWorkspaceBlueprintPlaceholder,
  listWorkspaceBlueprints,
} from './grid/listCards/blueprints';
export type { WorkspaceBlueprintQuery } from './grid/listCards/blueprints';
export {
  blueprintCardToSampleModel,
  createListCardModule,
} from './grid/listCards/createListCardModule';
export type { CreateListCardModuleOptions } from './grid/listCards/createListCardModule';
export { useWorkspacePackPlan } from './grid/listCards/useWorkspacePackPlan';
export type {
  ActiveWorkspaceRef,
  UseWorkspacePackPlanOptions,
  WorkspacePackPlanResult,
} from './grid/listCards/useWorkspacePackPlan';
export {
  StakeholderWorkspaceSurface,
  type StakeholderWorkspaceSurfaceProps,
} from './stakeholderGrid';
export const CanonicalMockupStudioSurface = lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- lazy-load test-org mockup studio chunk out of default widget bundle
    import('./mockupStudio/CanonicalMockupStudioSurface'),
);
export {
  CANONICAL_POPUP_STENCIL_KINDS,
  CanonicalStencilBody,
  type CanonicalPopupBudget,
  type CanonicalPopupStencilKind,
  type CanonicalStencilBodyProps,
  type CanonicalStencilSpec,
} from './mockupStudio/canonicalStencilBodies';
export type {
  MockupStudioCardEntry,
  MockupStudioPageSpec,
  RealReactMockupSpec,
} from './mockupStudio/canonicalMockupSpecAdapter';
