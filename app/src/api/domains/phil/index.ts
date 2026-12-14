/**
 * Phil-domain @api sub-barrel.
 *
 * The Phil / intelligence re-export blocks that used to live inline in
 * `src/api/index.ts` were extracted here (verbatim, no behavior change) to free room
 * under the 400 effective-line modularity cap — the barrel had reached exactly 400,
 * so the next domain added to it would have failed `npm run modularity:gate`.
 * `src/api/index.ts` now re-exports this whole file with `export * from './domains/phil'`,
 * so every public `@api` import path is unchanged: `import { intelligenceApi } from '@api'`
 * still resolves exactly as before. This mirrors the `./domains/grants` sub-barrel.
 *
 * The Phil domain files themselves are unchanged and stay in place at
 * `src/api/domains/phil*.ts` and `src/api/domains/intelligence/`; this file only
 * aggregates their re-exports.
 */

// ── Core intelligence domain ──────────────────────────────────────────
export { intelligenceApi } from '../intelligence';
export {
  mintPhilVoiceSession,
  type MintPhilVoiceSessionParams,
  type MintedPhilVoiceSession,
} from '../intelligence/intelligenceApiVoice';
export type {
  CommitGrantApprovalPayload,
  CommitGrantApprovalResult,
} from '../intelligence/philGrantApproval';

export {
  PHIL_OPS_ACTIONS,
  PHIL_OPS_SUPABASE_FUNCTION,
  PHIL_SUPABASE_FUNCTION,
  PHIL_V3_SUPABASE_FUNCTION,
} from '../intelligence/philSupabaseFunctionNames';

export {
  buildPhilCommitInvokeArgs,
  buildPhilV3CommitInvokeArgs,
  readPhilCommitOutcome,
  readPhilV3CommitOutcome,
} from '../intelligence/philCommitActions';
export type {
  PhilCommitKind,
  PhilCommitOutcome,
  PhilFunctionType,
  PhilGrantOutcomeVerdict,
  PhilMissionEditSection,
  PhilV3CommitKind,
  PhilV3CommitOutcome,
  PhilV3FunctionType,
  PhilV3GrantOutcomeVerdict,
  PhilV3MissionEditSection,
} from '../intelligence/philCommitActions';

export {
  DONATION_SUMMARY_COLUMNS,
  queryPrograms,
  queryWorkspaceGrants,
  queryDonationsSummary,
  queryProgramRollups,
  queryOrgRollup,
} from '../intelligence/structuredQuery';
export type {
  StructuredQueryResult,
  StructuredProgram,
  StructuredGrant,
  DonationsByProgram,
  DonationsSummary,
  StructuredProgramRollup,
  StructuredOrgRollup,
} from '../intelligence/structuredQuery';

// ── Autonomy ──────────────────────────────────────────────────────────
export {
  autonomyRequiresApproval,
  PHIL_AUTONOMY_LEVELS,
  PHIL_AUTONOMY_LABELS,
  PHIL_AUTONOMY_DESCRIPTIONS,
  type PhilAutonomyLevel,
} from '../philAutonomy';
/**
 * The DURABLE, workspace-wide autonomy level the Edge write gate honors. The
 * helpers above stay per-device (localStorage) and gate the client-side
 * approval decision; these persist to `nonprofits.team_settings` so the server
 * stops resolving every workspace to `ask`.
 */
export {
  fetchPhilAutonomyLevel,
  savePhilAutonomyLevel,
  autonomyFromTeamSettings,
  mergeAutonomyIntoTeamSettings,
  PHIL_AUTONOMY_SETTINGS_KEY,
  DEFAULT_PHIL_AUTONOMY_LEVEL,
} from '../philAutonomyStore';

/**
 * The workspace's opt-out from automated quality review of Phil conversations.
 * The writer only; the binding rule is
 * `public.phil_org_allows_quality_review(text)` in the database.
 */
export {
  fetchPhilQualityReview,
  savePhilQualityReview,
  qualityReviewFromTeamSettings,
  mergeQualityReviewIntoTeamSettings,
  PHIL_QUALITY_REVIEW_SETTINGS_KEY,
  DEFAULT_PHIL_QUALITY_REVIEW_ENABLED,
  fetchNonprofitConfidentialMode,
  setNonprofitConfidentialMode,
  parseNonprofitConfidentialModeRead,
  parseNonprofitConfidentialModeWrite,
  type NonprofitConfidentialModeWrite,
} from '../philQualityReviewStore';

/**
 * Workspace-wide Plain Mode (zero-AI) persistence and runtime provider switch.
 */
export {
  fetchPhilPlainMode,
  savePhilPlainMode,
  fetchPhilWorkspaceAiMode,
  savePhilWorkspaceAiMode,
  readCachedWorkspaceAiMode,
  plainModeFromTeamSettings,
  aiModeFromTeamSettings,
  mergePlainModeIntoTeamSettings,
  mergeAiModeIntoTeamSettings,
  resolvePhilRuntimeMode,
  isDeploymentPlainModeLocked,
  isPhilPlainModeActive,
  shouldHideInAppPhilChat,
  readLocalByokConfig,
  saveLocalByokConfig,
  clearLocalByokConfig,
  readActiveByokWirePayload,
  byokProviderDisplayLabel,
  PHIL_PLAIN_MODE_SETTINGS_KEY,
  PHIL_AI_MODE_SETTINGS_KEY,
  PHIL_AI_MODE_CHANGED_EVENT,
  DEFAULT_PHIL_PLAIN_MODE_ENABLED,
  type PhilRuntimeMode,
  type PhilWorkspaceAiMode,
  type PhilByokProviderId,
  type PhilLocalByokConfig,
} from '../philPlainModeStore';

/**
 * Organization consent to use Phil prompts and human edits to improve Phil.
 * Stored on `org_feature_flags` key `phil.training_consent`, default off.
 * The writer deletes collected preference rows when leadership turns it off.
 */
export {
  savePhilTrainingConsent,
  parsePhilTrainingConsentWrite,
  PHIL_TRAINING_CONSENT_FLAG,
} from '../philTrainingConsent';
export type { PhilTrainingConsentWrite } from '../philTrainingConsent';

// ── Operator client ───────────────────────────────────────────────────
export {
  forgetPhilMemoryEntry,
  logPhilInteraction,
  updatePhilInteractionFeedback,
} from '../philOperatorClient';

// ── Health / telemetry ────────────────────────────────────────────────
export { philLlmHealthApi } from '../philLlmHealth';
export type { PhilLlmHealthSnapshot } from '../philLlmHealth';

export { continualLoopMetricsApi } from '../continualLoopMetrics';
export type {
  ContinualLoopMetrics,
  LoopTrendPoint,
  VerificationLevelCounts,
} from '../continualLoopMetrics';

export { philUsageApi } from '../philUsage';
export type { PhilTurnAuditRow, PhilUsageResult } from '../philUsage';

/**
 * Org-admin read of `public.phil_turns`, the verbatim question/answer sink.
 * Distinct from `philUsageApi`, which reads `audit_logs` metadata and carries
 * no conversation content. See `philTranscripts.ts` for what enforces access.
 */
export {
  philTranscriptsApi,
  buildPhilTranscriptQueryPlan,
  PHIL_TRANSCRIPT_COLUMNS,
  PHIL_TRANSCRIPT_DEFAULT_LIMIT,
  PHIL_TRANSCRIPT_MAX_LIMIT,
} from '../philTranscripts';
export type {
  PhilTranscriptRow,
  PhilTranscriptQueryInput,
  PhilTranscriptQueryPlan,
  PhilTranscriptsResult,
} from '../philTranscripts';

// ── Org skills / insights / playbooks ─────────────────────────────────
export { philOrgSkillsApi, ORG_SKILLS_MAX } from '../philOrgSkills';
export type {
  PhilOrgSkillSummary,
  PhilOrgSkillStatus,
  PhilOrgRoutableSkill,
} from '../philOrgSkills';

export { philInsightsApi } from '../philInsights';

export * from '../agentTasks';

export {
  philGrantPlaybooksApi,
  getActiveGrantPlaybook,
  listGrantPlaybookVersions,
  listActiveGrantPlaybooks,
  type PhilGrantPlaybookRow,
} from '../philGrantPlaybooks';
