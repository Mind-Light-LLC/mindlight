import { lazy } from 'react';

export { default as PhilView } from './PhilView';
export { default as PhilConversationsPanel } from './components/chat-sidebar/SidebarConversationsPanel';
// The one sanctioned way to hand a prompt to the NEXT PhilView mount (the
// bootstrap consumes it). The program workspace uses it to keep program-scoped
// asks inside its own dock instead of bouncing to the global Phil tab.
export { storePhilHandoff, type PhilStoredHandoff } from './hooks/philHandoff';

export { PhilViewContent } from './PhilViewContent';
export { PhilStateProvider } from './contexts/PhilStateContext';
export { PhilBrandMark } from './components/PhilBrandMark';
export { AmbientPhilBar } from './components/AmbientPhilBar';
export {
  WorkspacePhilChatDock,
  type WorkspacePhilChatDockProps,
} from './components/workspace-chat-dock/WorkspacePhilChatDock';
export {
  usePhilWorkspaceAiMode,
  type WorkspaceAiModeRuntimeState,
} from './hooks/usePhilWorkspaceAiMode';
export { PhilIslandDock, type PhilIslandDockProps } from './components/island-dock/PhilIslandDock';
export { PhilPillBar, type PhilPillBarProps } from './components/pill-bar/PhilPillBar';
export { pillBarPlaceholder } from './components/pill-bar/pillBarCopy';
export type { PhilFirstTurnPayload } from './contexts/PhilFirstTurnContext';
export {
  WORKSPACE_CHAT_DOCK_TAB_IDS,
  isWorkspaceChatDockTab,
  workspaceChatDockLabelForTab,
} from './components/workspace-chat-dock/workspaceChatDockModel';
export { PhilUiActionBar } from './components/PhilUiActionBar';
/** The chat thread itself; the design previews render canonical answers through it. */
export { PhilChatMessages } from './components/PhilChatMessages';
export { LoiStagedCard } from './components/LoiStagedCard';
export type {
  LoiStagedCardProps,
  LoiStagedResult,
  LoiFolderResult,
  LoiDocxResult,
  LoiStagedSections,
  LoiExportInputView,
} from './components/LoiStagedCard';
export {
  PhilStagedCommitCard,
  type PhilStagedCommitCardProps,
} from './components/PhilStagedCommitCard';
export {
  PhilExpenseClassPicker,
  PHIL_FUNCTION_TYPES,
  type PhilExpenseClassPickerProps,
} from './components/PhilExpenseClassPicker';
export {
  parseStagedCommitAction,
  describeStagedCommit,
  type StagedCommitAction,
  type StagedCommitApprovalInput,
  type StagedCommitDescription,
} from './runtime/stagedCommitAction';
export {
  usePhilStagedCommitApproval,
  type PhilStagedCommitApprover,
} from './hooks/usePhilStagedCommitApproval';
export {
  PhilArtifactApprovalStrip,
  type PhilArtifactApprovalStripProps,
} from './components/PhilArtifactApprovalStrip';
export { PhilSettingsIntegrations } from './components/PhilSettingsIntegrations';
export { DataHonestySetting } from './components/PhilSettings';
/** Agent and context API keys, mounted by Settings > Agents and AI. */
export { PhilSettingsAgentAccess } from './components/PhilSettingsAgentAccess';
export { PhilMcpQuickConnect } from './components/PhilMcpQuickConnect';
export { useMessageQueue } from './hooks/useMessageQueue';
export {
  usePhilOnboardingProgress,
  type PhilConnectorTransition,
  type UsePhilOnboardingProgressOptions,
} from './hooks/usePhilOnboardingProgress';
export {
  fetchPhilStructuredGrounding,
  withStructuredGroundingSourceContext,
  PHIL_STRUCTURED_GROUNDING_SOURCE_KEY,
  PHIL_STRUCTURED_GROUNDING_DEFAULT_LIMIT,
  type PhilStructuredGrounding,
  type PhilStructuredGroundingPartialError,
  type StructuredGroundingReader,
  type FetchPhilStructuredGroundingOptions,
} from './runtime/structuredRecordRetrieval';
export { runPhilDashboardTacticalTurn } from './hooks/philDashboardTacticalTurn';
export { normalizePhilEnvelope, type PhilResponseEnvelope } from './runtime/philEnvelope';
export {
  PHIL_ARTIFACT_MESSAGE_KEYS,
  listPresentArtifactKinds,
  assistantRowHasStructuredArtifacts,
  type PhilArtifactKind,
} from './runtime/philArtifactRegistry';
export {
  consumePhilUiActionHandoff,
  dispatchDashboardSettingsNavigation,
  dispatchDashboardFinancialsNavigation,
  dispatchDashboardTabNavigation,
  dispatchIntegrationConnectLaunch,
  executePhilUiAction,
  getPhilUiActionTargetTab,
  normalizeIntegrationProviderAlias,
  PHIL_LAUNCH_INTEGRATION_EVENT,
  PHIL_OPEN_FILE_UPLOAD_EVENT,
  PHIL_UI_ACTION_EVENT,
  resolveIntegrationLauncherKey,
} from './runtime/philUiActionBus';
export type {
  DashboardFinancialsSpendingPill,
  DashboardSettingsPanel,
  PhilIntegrationProviderKey,
  PhilLaunchIntegrationDetail,
  PhilOpenFileUploadDetail,
} from './runtime/philUiActionBus';
export { buildCompletedUiJobs } from './runtime/philJobs';
export { UNIFIED_PHIL_ASSISTANT_KEY, getPhilModeLabel } from './runtime/philModes';
export { getPhilAccess, philCanWrite, philWriteLevel } from './runtime/philFeatureAccess';
export type { PhilFeatureAccess, PhilWriteLevel } from './runtime/philFeatureAccess';
export {
  accentForTab,
  DASHBOARD_TAB_ACCENTS,
  DASHBOARD_TAB_ACCENT_FALLBACK,
  FEATURED_SERVICES,
  NAV_ITEMS,
  WORKSPACE_NAV_ITEMS,
  WORKSPACE_NAV_PILLS,
} from './shell/navigation';
export { workspaceAccentVars, EVENING_INK_ACCENT_PCT } from './shell/workspaceAccentVars';
export type { WorkspaceAccentVars } from './shell/workspaceAccentVars';

/**
 * Reversibility tiers as declared truth (read, draft, ledger, never), derived
 * from the manifest and rendered beside the autonomy control in Settings.
 */
export { PhilReversibilityTiers } from './components/settings/PhilReversibilityTiers';
export {
  buildPhilReversibilityTable,
  type PhilReversibilityEntry,
  type PhilReversibilityTier,
} from './runtime/philReversibilityTiers';
/**
 * Generated client mirror of the world-model capability catalog. Consumed by
 * the skills command palette (`@/features/skills`) so it derives the skill list
 * from the registry instead of hardcoding one. Regenerate with `npm run phil:manifest`.
 *
 * The full rows load on demand (usePhilCapabilityCatalog /
 * loadPhilCapabilityCatalog) so they stay out of the shared eager chunk. Do not
 * re-export PHIL_CAPABILITY_CATALOG here: a static re-export pulls it back in.
 */
export {
  usePhilCapabilityCatalog,
  type PhilCapabilityCatalogState,
} from './runtime/philCapabilityCatalogLoader';
export {
  PHIL_SKILL_CATALOG,
  type PhilManifestSkill,
  PHIL_NAVIGABLE_SURFACES,
  PHIL_SURFACE_WRITES,
  type PhilManifestCapability,
  type PhilManifestInput,
  type PhilSurfaceWrite,
} from './runtime/philManifest.generated';
/**
 * The built-in recipe wave (document skills + the skill builder) as composer
 * slash entries, plus the org-skill catalog refresh (used by Settings after a
 * lifecycle change so the composer reflects it immediately).
 */
export {
  PHIL_RECIPE_SLASH_SKILLS,
  type PhilRecipeSlashSkill,
} from './runtime/philRecipeSlashSkills';
export { refreshOrgSlashSkills } from './runtime/philOrgSkillsCatalog';
export {
  PHIL_ACTIVE_CONVERSATION_LIMIT,
  conversationIdsToArchiveForActiveLimit,
  mergeConversationListWithOptimisticArchive,
} from './components/chat-sidebar/chatSidebarUtils';

/** Runtime & hooks used outside the feature (API, intelligence UI, grants, settings). */
export {
  buildPhilGreeting,
  getLocalDayStamp,
  shouldUseDailyGreeting,
} from './runtime/personalization';
export {
  PHIL_JOB_PACK_OVERVIEW,
  PHIL_JOB_STARTERS,
  type PhilJobStarter,
} from './runtime/philJobCatalog';
export { getSettings, updatePhilSettings } from './hooks/philSettings';
export {
  extractPhilErrorMessage,
  mapPhilSendErrorToUserMessage,
} from './hooks/philSendErrorRecovery';
export {
  WorkspacePhilSignalsProvider,
  useWorkspacePhilSignals,
} from './contexts/WorkspacePhilSignalsContext';
export {
  dispatchWorkspaceBackgroundAction,
  useBackgroundActionRunner,
  type BackgroundActionJob,
  type BackgroundActionRequest,
  type BackgroundActionRunnerState,
  type BackgroundActionStatus,
} from './hooks/useBackgroundActionRunner';
export const BackgroundActionsPill = lazy(
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so BackgroundActionsPill stays out of the eager shell chunk
  () => import('./components/BackgroundActionsPill'),
);
export type { BackgroundActionsPillProps } from './components/BackgroundActionsPill';
export const FloatingActivityRail = lazy(
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so FloatingActivityRail stays out of the eager shell chunk
  () => import('./components/FloatingActivityRail'),
);
export type { FloatingActivityRailProps } from './components/FloatingActivityRail';
// Server-truth sibling of the signals context above: that one is a per-browser
// sessionStorage nudge, this one is the pending-approval count the rail badges.
export { usePhilApprovalBadge, philApprovalBadgeTitle } from './hooks/usePhilApprovalBadge';
export type { PhilApprovalBadgeState } from './hooks/usePhilApprovalBadge';
export { getPhilDomainRegistryEntry } from './domain/philDomainRegistry';
export type { PhilDomainKey, PhilDomainRegistryEntry } from './domain/philDomainRegistry';
export {
  philMessageShouldUseTypewriter,
  philAssistantMessageShouldUseTypewriter,
  PHIL_TYPEWRITER_MAX_MESSAGE_CHARS,
} from './constants/philTypewriter';
export type { PhilTypewriterArtifactGuard } from './constants/philTypewriter';
export {
  mergePhilTacticalResponseFields,
  type PhilTacticalTraceMerge,
} from './runtime/mergePhilTacticalResponseFields';
export {
  TASK_ACTION_SCHEMA_VERSION,
  validateTaskAction,
  validateTaskActionBatch,
  LAM_ACTION_KINDS,
  LAM_NAVIGATE_MODE_KEYS,
  LAM_NAVIGATE_TARGETS,
  LAM_OPEN_MODAL_TARGETS,
  LAM_FORM_PATCH_TARGETS,
  LAM_FETCH_CONTEXT_TARGETS,
  isLamActionKind,
  isValidNavigateTarget,
  navigateTargetRoot,
  isValidOpenModalTarget,
  expectedRiskForTaskAction,
  riskIsAcceptable,
  type LamActionKind,
  type LamRiskClass,
  type TaskActionV1,
  type ValidateTaskActionResult,
  type ValidateTaskActionBatchResult,
  mergeLamClientValidation,
  type LamClientTelemetryV1,
  type PhilEnvelopeLike,
  isAutoSafeTaskAction,
  executeTaskActions,
  type TaskActionExecutionReceiptV1,
  runTaskActionsLive,
  type RunTaskActionsLiveMode,
  type RunTaskActionsLiveOpts,
  LAM_AUTO_EXEC_ASSISTANT_ACTIONS,
  isLamAutoExecAssistantAction,
  type TaskActionRunnerDeps,
  type LamExecutionReceiptV2,
  type LamStepReceiptV2,
  type LamStepReceiptStatus,
} from './lam';
export {
  validateGrantApprovalPayload,
  type ValidateGrantApprovalPayloadResult,
  type GrantApprovalActionPayload,
  type GrantApprovalDraftAction,
  type GrantApprovalReviewerRole,
  type GrantApprovalDecision,
} from './lam';
export {
  isPhilLamClientValidationEnabled,
  isPhilLamClientValidationStrict,
  isPhilLamExecuteEnabled,
  isPhilLamExecuteAutoSafeEnabled,
} from './constants/philLamFlags';
export { useLamTaskActionRunner } from './hooks/useLamTaskActionRunner';
export { usePhilLamAutoExecute } from './hooks/usePhilLamAutoExecute';
export {
  type PhilSpreadsheetUploadCardProps,
  type SpreadsheetUploadResult,
} from './components/PhilSpreadsheetUploadCard';

/**
 * The sanitized markdown renderer Phil's own chat uses (DOMPurify, headers,
 * pipe tables). Exported so TEAM chat can render Phil's replies the same way
 * instead of showing raw markup: team chat rendered every message through
 * `renderTeamMessageContent`, which only highlights @mentions, so Phil's
 * asterisks, hyphens and pipe tables reached users as literal characters.
 *
 * Exported through this barrel rather than deep-imported, per the feature
 * boundary rule in AGENTS.md.
 */
export { renderText } from './components/phil-chat-messages/renderText';
export {
  navTargetForCitation,
  citationSourceGroup,
} from './components/phil-chat-messages/citationNavigation';
export { PhilCardRenderer, type PhilCardRendererProps } from './components/PhilCardRenderer';
export {
  ALWAYS_ON_AGENT_CAPABILITIES,
  ALWAYS_ON_TOOL_SURFACE_LABELS,
  classifyClientToolNecessityTier,
  resolveAlwaysOnCapabilityForTool,
  resolveAlwaysOnSurfaceLabel,
  type AlwaysOnCapabilityId,
  type AlwaysOnCapabilitySpec,
  type AlwaysOnNecessityTier,
} from './runtime/alwaysOnCapabilities';
export const PhilVaultLoginModal = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so vault modal stays out of the eager header chunk
  import('./components/PhilVaultLoginCard').then((m) => ({ default: m.PhilVaultLoginModal })),
);
export {
  PHIL_LAUNCH_VAULT_LOGIN_EVENT,
  parseStagedVaultLogin,
  type PhilLaunchVaultLoginDetail,
  type StagedVaultLoginAction,
} from './runtime/stagedCommitAction';
export const WorkspaceSidePortal = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so Side Portal stays out of the eager shell chunk
  import('./side-portal/WorkspaceSidePortal').then((m) => ({ default: m.WorkspaceSidePortal })),
);
export type { WorkspaceSidePortalProps } from './side-portal/WorkspaceSidePortal';
export {
  OPEN_SIDE_PORTAL_EVENT,
  openSidePortal,
  type OpenSidePortalDetail,
  type PhilGoalDraftV1,
  type SidePortalArtifactItem,
  type SidePortalCardWorkbenchSpec,
  type SidePortalLiveDraftPayload,
  type SidePortalLiveDraftRecipient,
  type SidePortalSetupKind,
  type SidePortalTab,
  type SidePortalTabKind,
} from './side-portal/sidePortalTypes';
export * from './phase2SurfaceExports';
export * from './stakeholderBridge';
