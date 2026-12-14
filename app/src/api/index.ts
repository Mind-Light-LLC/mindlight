export { api } from './client';

export { looksLikeRawLeak } from './client/invokeHelpers';

export * from './domains/grants';
export * from './domains/phil';
export { campaignsApi } from './domains/campaigns';
export * from './domains/programs';
export { programOutcomesApi } from './domains/programOutcomes';

export { impactApi } from './domains/impact';
export { teamApi } from './domains/team';
export {
  memberTasksApi,
  listMemberTasksAssignedToMe,
  listMemberTasksPostedByMe,
  listMemberTaskDeadlinesForMe,
  listMemberTasksForNonprofit,
  isOpenMemberTask,
  type NonprofitMemberTaskRow,
} from './domains/memberTasks';
export {
  listRecordsForModule,
  listRecordsForProgram,
  createRecord,
  updateRecord,
  removeRecord,
  type ProgramSurfaceRecord,
  type CreateProgramSurfaceRecordInput,
  type UpdateProgramSurfaceRecordPatch,
} from './domains/programSurfaceRecords';
export { programFieldChannelsApi, normalizeFieldPhone } from './domains/programFieldChannels';
export * from './domains/orgDocuments';
export {
  evidenceApi,
  EVIDENCE_KINDS,
  EVIDENCE_DESCRIPTORS,
  descriptorColumns,
  formatEvidenceRef,
  groupRefsByKind,
  isEvidenceKind,
  parseEvidenceRef,
  toEvidenceRecord,
  unresolvedRecord,
  type EvidenceDescriptor,
  type EvidenceKind,
  type EvidenceRecord,
  type EvidenceRef,
} from './domains/evidence';

export * from './domains/donorGiving';
export * from './domains/donorSegments';
export * from './domains/donorAutomations';
export * from './domains/donorPledges';
export * from './domains/donorHouseholds';
export * from './domains/donorActivity';
export {
  fetchOrgUnderstanding,
  requestBlueprintDraft,
  type BlueprintDraftRequest,
  type BlueprintDraftResponse,
  type BlueprintUnderstandingResponse,
} from './domains/blueprintDraft';
export * from './domains/crmContacts';
export * from './domains/donors/crmUniversalApi';
export {
  listLibraryItems,
  groupLibraryItems,
  addWorkspaceFile,
  type LibraryItem,
  type LibraryItemKind,
  type LibraryItemsResult,
  type GroupedLibrary,
  type LibraryDisciplineGroup,
  type LibraryFolderGroup,
  type AddWorkspaceFileInput,
  type AddWorkspaceFileResult,
} from './domains/workspaceLibrary';
export {
  uploadWorkspaceFile,
  isPublicMediaDoor,
  PUBLIC_MEDIA_BUCKET,
  type UploadWorkspaceFileInput,
  type UploadSource,
} from './domains/workspaceLibraryUpload';
export {
  listOrgFilms,
  addOrgFilmLink,
  updateOrgFilm,
  removeOrgFilm,
  type OrgFilm,
  type OrgFilmsResult,
} from './domains/nonprofitFilms';
export {
  listImageLibrary,
  type LibraryImage,
  type ImageLibraryResult,
} from './domains/imageLibrary';
export {
  listOrgMedia,
  groupMediaByShelf,
  shelfForDoor,
  mediaShelfSpec,
  MEDIA_SHELVES,
  type MediaItem,
  type MediaShelf,
  type MediaShelfSpec,
  type MediaLibraryResult,
} from './domains/mediaLibrary';
export * from './domains/mediaCapture';
export {
  applyDerivedFiling,
  subscribeToIngestResults,
  toIngestSummary,
  type IngestSummary,
} from './domains/workspaceFileIngest';
export {
  uploadNonprofitLogo,
  MAX_LOGO_SIZE,
  type UploadNonprofitLogoInput,
  type UploadNonprofitLogoResult,
} from './domains/nonprofitLogoUpload';
export {
  listMarketingMaterials,
  filterMarketingMaterials,
  MARKETING_MATERIALS_FOLDER,
  MARKETING_MATERIALS_DISCIPLINE,
} from './domains/workspaceLibraryMarketing';
export { eventsApi } from './domains/events';
export * from './domains/volunteers';
export * from './domains/approvals';
export { volunteerEnquiryApi } from './domains/volunteerEnquiry';
export * from './domains/taskBank';
export * from './domains/widgets';
export * from './domains/widgetLibrary';
export * from './domains/workspacePageVisits';
export { coordinationLoopsApi } from './domains/coordinationLoops';
export { FLAG_LINE_MAX, flagsApi, type FlagSeverity } from './domains/flags';
export { capabilityRoutesApi } from './domains/capabilityRoutes';
export type {
  CapabilityRoutingState,
  OrgCapabilityRouteRow,
  OrgPositionAssignmentRow,
  OrgPositionRow,
} from './domains/capabilityRoutes';
export { boardItemsApi, BOARD_TASK_MOVES } from './domains/boardItems';
export type { BoardItems, BoardTaskRow, BoardWorkItemRow } from './domains/boardItems';
export { orgAssertionsApi } from './domains/orgAssertions';
export type {
  CloseOrgRecordAssertionInput,
  OrgAssertionRow,
  OrgRecordAssertionInput,
  OrgRecordEntityDomain,
  OrgRecordSupersessionReason,
} from './domains/orgAssertions';
export type {
  CoordinationLoopOutcome,
  CoordinationLoopRow,
  CoordinationLoopStatus,
  CoordinationReceipt,
  CoordinationReceiptStep,
} from './domains/coordinationLoops';
export type {
  DecideVolunteerEnquiryParams,
  SubmitVolunteerEnquiryParams,
  VolunteerEnquiryReceipt,
  VolunteerEnquiryRow,
  VolunteerEnquiryStatus,
} from './domains/volunteerEnquiry';
export { financialsApi } from './domains/financials';
export { fiscalPeriodsApi } from './domains/fiscalPeriods';
export { manualFinancialAccountsApi } from './domains/manualFinancialAccounts';
export { financeAuditApi, FINANCE_AUDITED_TABLES } from './domains/financeAudit';
export type { FinanceAuditReceipt, FinanceAuditedTable } from './domains/financeAudit';
export type { FiscalPeriod, FinancialTrialBalanceLine } from './domains/fiscalPeriods';
export { costAllocationBasesApi } from './domains/costAllocationBases';

export { missionLedger } from './domains/missionLedger';

export * from './domains/missionLedgerBootstrap';
export { publicGivingApi } from './domains/publicGiving';
export { publicMapApi } from './domains/publicMap';
export { nonprofitNetworksApi } from './domains/nonprofitNetworks';

export { nonprofitLocationsApi } from './domains/nonprofitLocations';
export { programFormsApi } from './domains/programForms';

export { nonprofitIntakeApi } from './domains/nonprofitIntake';

export { verificationPublicApi } from './domains/verificationPublic';
export { verificationSelfApi } from './domains/verificationSelf';
// Both modules export only their API, its defaults and their types.
export * from './domains/philUserSettings';
export * from './domains/philNotifications';
export { workspaceSetupApi } from './domains/workspaceSetup';
export {
  isSettled,
  selectNextSetupStep,
  selectWaitingSteps,
  setupProgress,
  setupStepKeyForConnector,
  type WorkspaceSetupCost,
  type WorkspaceSetupRow,
  type WorkspaceSetupStatus,
} from './domains/workspaceSetupTypes';
export {
  matchingOperationsPrograms,
  orgIdentitySignalsPhysicalGoods,
  orgMovesPhysicalGoods,
  programSignalsPhysicalGoods,
  resolveOperationsAnswer,
  OPERATIONS_BROAD_SIGNALS,
  OPERATIONS_ORG_NAME_SIGNALS,
  OPERATIONS_ORG_PROSE_SIGNALS,
  OPERATIONS_PHRASE_SIGNALS,
  OPERATIONS_SORT_INDEX,
  OPERATIONS_STEP_KEY,
  type OperationsAnswer,
  type OperationsDetail,
  type OperationsExit,
  type OperationsOrgSignal,
  type OperationsProgramSignal,
  type OperationsResolution,
} from './domains/workspaceSetupOperations';
export { integrationsApi } from './domains/integrations';
export { toolkitApi } from './domains/toolkit';
export { adminApi } from './domains/admin';

export { emailApi } from './domains/email';
export { analyticsApi, track } from './domains/analytics';
export { dashboardApi } from './domains/dashboard';
export { profileApi } from './domains/profile';
export {
  storageApi,
  nonprofitAssetPathFromUrl,
  resolveNonprofitAssetUrl,
  resolveNonprofitAssetUrls,
  validatePhilAttachmentFile,
} from './domains/storage';

export { teamAssignmentsApi } from './domains/teamAssignments';
export { localizationApi } from './domains/localization';
export { socialApi } from './domains/social';
export {
  assistantActions,
  type AssistantActionPayload,
  type AssistantActionResult,
} from './domains/assistantActions';

export {
  agentTaskFeed,
  AGENT_WORK_ITEM_STATUSES,
  loadViewerTeamMemberId,
  type AgentTaskFeedResult,
  type PhilJobRow,
  type PhilWorkItemRow,
} from './domains/intelligence/agentTaskFeed';
export {
  loopHeartbeatApi,
  LOOP_HEARTBEAT_LIMIT,
  type LoopHeartbeatResult,
  type LoopHeartbeatRow,
} from './domains/loopHeartbeat';
export {
  taskDraftFeed,
  type TaskDraftFeedResult,
  type TaskDraftRow,
} from './domains/intelligence/taskDraftFeed';
export {
  normalizeWebsiteImportUrl,
  parseWebsiteImportQueueResponse,
  parseWebsiteImportSuggestion,
  type WebsiteImportQueuedDrafts,
  type WebsiteImportQueueResult,
  type WebsiteImportSiteSource,
  type WebsiteImportSiteSuggestion,
} from './domains/intelligence/websiteImportQueue';
export {
  DONOR_PHIL_LIVE_CAPABILITY,
  hasDonorPhilLiveCapability,
  philDonorTurn,
  requestPhilDonorTurn,
  type PhilDonorTurnParams,
} from './domains/intelligence/philDonorTurn';
export { entityResolutionApi } from './domains/entityResolution';

export { verifiedDataApi } from './domains/verifiedData';

export { orgActivityApi } from './domains/orgActivity';

export { memoryExportApi, MEMORY_BUNDLE_CONTEXT, orgDid } from './domains/memoryExport';
export { accountErasureApi } from './domains/accountErasure';
export { legalAssentApi } from './domains/legalAssent';

export { CanonicalActions, executeAction } from './domains/actions';
export { onboardingApi, onboardingRecoveryApi } from './domains/onboarding';
export { onboardingDayOneApi } from './domains/onboardingDayOne';
export type { DayOneGrantMatch, KeptGrant } from './domains/onboardingDayOne';
export * from './domains/enterpriseIdentity';
export { joinWaitlist } from './domains/waitlist';

export * from './domains/films';
export { applyForDesignPartnership } from './domains/designPartner';
export * from './domains/scheduling';

export { recordSignupAttribution } from './domains/signupAttribution';

export { nonprofitEnrichmentApi } from './domains/nonprofitEnrichment';
export { nonprofitOfficersApi } from './domains/nonprofitOfficers';

export { contentAiApi } from './domains/contentAi';

export {
  listNonprofits,
  fetchNonprofitMapPage,
  NONPROFIT_MAP_PAGE_SIZE,
  listCuratedHomepageNonprofits,
  hasCachedNonprofits,
  getCachedNonprofits,
  getNonprofitById,
  getNonprofit,
  updateNonprofit,
  updateNonprofitWhere,
  upsertNonprofit,
  fetchTotalNonprofitCount,
  fetchPublicDataStats,
  resolveNonprofitId,
  queryNonprofits,
  queryTeam,
  listCustomFeatures,
  managePrograms,
} from './domains/nonprofits';
export {
  getNonprofitByPublicId,
  isNonprofitPublicId,
  resolveDoorNonprofitId,
  type NonprofitDoorAlias,
  type NonprofitDoorAliasResult,
} from './domains/nonprofitsPublicId';

export { mindlightApi } from './mindlightApi';
export {
  developerApi,
  type ApiPlanTier,
  type ApiRequestLogEntry,
  type ApiRequestLogPage,
  type ApiUsageDay,
  type DeveloperApiAccess,
  type DeveloperApiKey,
  type DeveloperApiKeySecret,
  type DeveloperApiResult,
  type DeveloperApiUsage,
  type ListApiRequestsInput,
  type RotatedDeveloperApiKey,
} from './domains/developerApi';

export { workspaceGenesisApi, type GenesisProposeOutcome } from './domains/workspaceGenesis';
export * from './domains/documentExport';
export * from './domains/stakeholderOrchestration';
export type * from './domainTypes';
