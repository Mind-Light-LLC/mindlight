/**
 * The card grid for the workspace card pages (.claude/plans/workspace-card-grid/spec.md):
 * the model (sizes, snap math, ordering, default against saved layout, the stores, who
 * sees which card), the grid, frame and animated number, and the card module contract,
 * the generic page and the pop-up every page is built on. Import only through this barrel.
 */
export { CARD_GROUPS, CARD_KEY_PATTERN, CARD_PAGES } from './gridTypes';
export { GRID_GAP, GRID_MAX_COLUMNS, GRID_ROW_HEIGHT } from './gridTypes';
export type { CardDefinition, CardGroup, CardPage, CardSize, CardSizeClass } from './gridTypes';
export type { CardCatalog, CardLayout, LayoutItem, SavedLayoutRow } from './gridTypes';
export { cardSize, sameSize, sizeClass } from './cardSizes';
export { clampCardSize, defineCard, nextPresetSize } from './cardSizes';
export type { CardLimits, CardSizeRange, CardSpec } from './cardSizes';
export { columnCount, columnWidth, nearestPreset, stretchBox } from './gridMetrics';
export type { GridBox } from './gridMetrics';
export { cardCatalog, defaultLayout, mergeLayout, placementKey } from './cardLayout';
export { galleryKeys, visibleItems } from './cardLayout';
export { addCard, moveCard, removeCard, reorderCard, resizeCard } from './cardLayout';
export type { LayoutSeed } from './cardLayout';
export {
  AUDITOR_READ_ONLY_CARD_POLICY,
  CASEWORKER_HOUSEHOLD_CARD_POLICY,
  DUAL_APPROVER_DISBURSEMENT_CARD_POLICY,
  INCOME_VERIFICATION_EVIDENCE_CARD_POLICY,
  cardAccessViewOnly,
  evaluateCardAccessPolicy,
  hasAssignedCaseAccess,
  inferPromptCardAccessPolicy,
  isAuditorViewer,
} from './cardAccessPolicy';
export type {
  CardAccessDecision,
  CardAccessDenialReason,
  CardAccessPolicy,
} from './cardAccessPolicy';
export {
  canOpenCard,
  cardVisibility,
  groupVisibility,
  ownProgramOnly,
  shownCards,
} from './cardVisibility';
export { ROLE_VISIBILITY_OVERRIDES } from './cardVisibility';
export type { CardViewer, CardVisibility, ShownCard } from './cardVisibility';
export type { CardVisibilityOverrides } from './cardVisibility';
export { AnimatedNumber } from './AnimatedNumber';
export type { AnimatedNumberProps } from './AnimatedNumber';
export { CardFrame } from './CardFrame';
export type {
  CardControls,
  CardEmptyAction,
  CardFrameProps,
  CardSlot,
  CardState,
} from './CardFrame';
export { askPhilDoor, emptyCardState, settingsDoor, tabDoor } from './emptyDoor';
export type { CardEmptyCopy } from './emptyDoor';
export { CardGrid } from './CardGrid';
export type { CardGridProps } from './CardGrid';
export { createLocalCardLayoutStore } from './cardLayoutStore';
export type { CardLayoutScope, CardLayoutStore } from './cardLayoutStore';
export {
  FALLBACK_NOTICE,
  createSavedCardLayoutStore,
  warmSavedCardLayout,
} from './savedCardLayoutStore';
export type { SavedCardLayoutStoreOptions, SavedLayoutApi } from './savedCardLayoutStore';
export { cardRegistry } from './cardModule';
export type { CardModule, StencilCardModule } from './cardModule';
export type { CardStale } from './CardFrame';
export * from './stencils';
export type { CardPopupSize, CardPopupSpec, CardRegistry } from './cardModule';
export type { CardCaptureAction, CardCaptureKind, CardPopupFilter } from './cardCapture';
export { CARD_PARAM, readCardParam, writeCardParam } from './cardSearchParam';
export {
  clearCardLensOverride,
  readCardLensOverride,
  useCardLensConfig,
  writeCardLensOverride,
} from './cardLensStore';
export type {
  CardLensOverride,
  CardMarkChoice,
  CardPhilAuthority,
  CardTimeWindow,
} from './cardLensStore';
export { dispatchPhilCardCommand } from './usePhilCardCommands';
export type { PhilCardCommandDetail } from './usePhilCardCommands';
export { WorkspaceCardPage } from './WorkspaceCardPage';
export type { WorkspaceCardPageProps } from './WorkspaceCardPage';
export {
  CROSS_WORKSPACE_HOP_EVENT,
  clearCrossWorkspaceHops,
  consumePendingWorkspaceArrival,
  dashboardTabForCardPage,
  defaultConnectedWorkspaceLinks,
  isCanonicalCardWorkbenchEnabled,
  navigateToConnectedWorkspaceCard,
  peekCrossWorkspaceHopForTarget,
  returnFromCrossWorkspaceHop,
  workspaceLabelForPage,
} from './crossWorkspaceHop';
export type {
  CrossWorkspaceCardLink,
  CrossWorkspaceHopEntry,
  PendingWorkspaceCardArrival,
  WorkspaceTabNavigator,
} from './crossWorkspaceHop';
