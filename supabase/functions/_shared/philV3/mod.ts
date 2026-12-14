/**
 * Phil spine. Public barrel (Edge / Deno runtime).
 *
 * The single import surface for the Phil framework spine. Edge functions that wire
 * Phil import from here, never from the individual files (parallels the
 * feature-boundary rule in CLAUDE.md). This barrel ships:
 *   - ONE emit envelope (`PhilEnvelope`) + builders + the legacy field map.
 *   - The thin loop (`PhilCore`): route -> skill -> validate -> emit.
 *   - The Skill contract + registry.
 *   - The LLM `Provider` interface plus the concrete provider routing.
 *   - The first-class evidence citation schema + the validate-phase gate.
 *   - The Phil runtime flag.
 *
 * Layout: the tool, memory and skill export lists live in `./exports/` (one barrel per
 * subsystem, re-exported below). Each barrel sits where its modules first appeared in this
 * file, so module evaluation order is unchanged; several skills import this barrel back.
 */

export * from './facade/coreAndDiscovery.ts';
export * from './facade/financeAndOperations.ts';
export * from './facade/assistContext.ts';

// Canonical Phil envelope & citation exports (direct from core defining modules).
export {
  isPhilEnvelope,
  PHIL_ENVELOPE_VERSION,
  type PhilArtifacts,
  type PhilBlock,
  type PhilBlockAccent,
  type PhilBlockKind,
  type PhilCalloutBlock,
  type PhilCard,
  type PhilCardBlock,
  type PhilCardField,
  type PhilClarifyOption,
  type PhilClarifyQuestion,
  type PhilDeliveryBeat,
  type PhilDocumentBlock,
  type PhilEnvelope,
  type PhilEvidenceVerdict,
  type PhilHandback,
  type PhilMessage,
  type PhilMeta,
  type PhilMetricBlock,
  type PhilMonetaryFidelity,
  type PhilProseBlock,
  type PhilRecordConsulted,
  type PhilSendToUserMeta,
  type PhilSetupStepBlock,
  type PhilSkillRef,
  type PhilStatus,
  type PhilSubAgent,
  type PhilSurfaceBlock,
  type PhilTableBlock,
  type PhilToolInventoryBlock,
  type PhilToolInventoryOption,
  type PhilValueFidelityVerdict,
  type PhilVerifyStats,
  type PhilWorkspaceAction,
  type PhilWorkspaceActionKind,
} from './envelope.ts';
export {
  isPhilCitation,
  normalizePhilCitation,
  PHIL_CITATION_KINDS,
  type PhilCitation,
  type PhilCitationKind,
  type PhilLedgerTable,
} from './citation.ts';
// Aware agent (slice 2.3): the ReAct tool-use loop + in-turn READ tools + the
// retrieval budget. ONE self-aware mind that grounds a turn in the baseline
// perceive snapshot, threads the identity into the system prompt, and fetches the
// P0 world-model read verbs in-turn (bounded) before answering. It may also be offered
// governed ACTION tools (slice 2.4 / A0): the model STAGES a TaskActionV1 for approval
// and the loop never executes a write. The read-tool executor wraps the EXISTING
// world-model registry `invoke` (membership-gated upstream, RLS-safe); the loop reuses
// `generateWithTools` (no new tool parsing). The entrypoint context adapter lives under
// `phil/lib/readToolContext.ts` (like perceivePort.ts), so it is NOT re-exported
// here; deps wiring imports it from the lib directly.
export {
  addTokenUsage,
  ASK_CLARIFYING_QUESTIONS_TOOL_NAME,
  buildAskClarifyingQuestionsTool,
  buildAwareSystem,
  buildClockGrounding,
  buildSpecialistGuidance,
  CLARIFY_QUESTION_CAPS,
  finalizeTokenUsage,
  HISTORY_MAX_TURNS,
  HISTORY_TURN_MAX_CHARS,
  NARRATION_GUIDANCE,
  nonprofitIdForRecall,
  parseClarifyQuestions,
  recallMemory,
  runAwareTurn,
  serializeBaseline,
  serializeRecalled,
  sourcesFromBaseline,
  specialistToolNames,
  toPriorProviderTurns,
} from './agent/loop.ts';
// The generic-clarify gate: the enforced half of "ground the options in this
// workspace". Pure, so it is exported for tests and for any future caller that wants
// to score the same property without running a turn.
export {
  GENERIC_CLARIFY_NOTE,
  isClarifyGrounded,
  namedRecordsFrom,
  recordsFromPayload,
} from './agent/clarifyGrounding.ts';
// Verify-over-turn (slice 2.5): the turn-scoped cite-or-strip the assist aware path
// runs over the loop's final text. Inverts the assist default (a marker-free
// sentence is kept; a marked sentence survives only if it resolves to an in-turn,
// live citation), so identity / coarse answers pass while a forged row-citation is
// stripped.
export { verifyTurn, type VerifyTurnArgs, type VerifyTurnResult } from './agent/verifyTurn.ts';
export {
  CITABLE_ROW_SPECS,
  createDonorPortalReadTools,
  createReadTools,
  describeToolCitationContract,
  DONOR_PORTAL_READ_CAPABILITY_NAMES,
  mapResultToSources,
  P0_READ_CAPABILITY_NAMES,
} from './agent/readTools.ts';
// The GLOBAL sector-corpus in-turn read tool (rides the same AgentReadTool
// surface as the P0 verbs; every hit carries a typed `sector` citation so the
// turn verifier can resolve it).
// Structural grounding (v4): retrieval as a STAGE that runs before the model, not a
// tool the model may elect. The pure planner and its closed capability allowlist are
// exported so eval and tests can assert what a given question grounds on without
// standing up a runner.
export {
  buildDonorPortalSources,
  DONOR_PORTAL_BUNDLES,
  DONOR_PORTAL_FLOOR,
  DONOR_PORTAL_GROUNDABLE_CAPABILITIES,
  hasInstitutionalGrantIntent,
  isDafDonorGrantPhrase,
  isDonorTurnContext,
  planDonorPortalGrounding,
  serializeDonorPortalGrounding,
  type DonorPortalAnchorSpec,
  type DonorPortalBundle,
} from './agent/donorPortalGrounding.io.ts';
export {
  GROUNDABLE_CAPABILITIES,
  GROUNDING_BUNDLES,
  GROUNDING_FLOOR,
  groundingEnabledFor,
  MAX_GROUNDING_READS,
  planGrounding,
  resolveGroundingScope,
  scoreBundle,
} from './agent/grounding.io.ts';
export type {
  GroundingBundle,
  GroundingPlan,
  GroundingPlanInput,
  GroundingScope,
} from './agent/grounding.io.ts';
export {
  EMPTY_GROUNDING,
  GROUNDING_EVENT_INDEX_BASE,
  groundTurn,
  isGroundingToolEvent,
  MAX_GROUNDING_PAYLOAD_CHARS,
  runGrounding,
  serializeGrounding,
} from './agent/grounding.ts';
export type { GroundingResult } from './agent/grounding.ts';
export { createSectorReadTool, SECTOR_READ_TOOL_NAME } from './agent/sectorReadTool.ts';
// prettier-ignore
export { createRecallMemoryReadTool, type CreateRecallMemoryReadToolOptions, RECALL_MEMORY_CAPS, RECALL_MEMORY_FRAMING, RECALL_MEMORY_READ_TOOL_NAME } from './agent/recallMemoryTool.ts';
export {
  createNonprofitAtlasReadTool,
  NONPROFIT_ATLAS_READ_TOOL_NAME,
} from './agent/nonprofitAtlasReadTool.ts';
export {
  formatPhilV4OpsVolatileRules,
  inferDeterministicBudgetTier,
  PHIL_V4_ENGINE_VERSION,
  PHIL_V4_OPS_ADAPTER_ID,
  PHIL_V4_STUDENT_MODEL_ID,
  type PhilV4EnginePort,
  type PhilV4OperationalEnvelope,
  type PhilV4OperationalInput,
  resolvePhilV4OperationalTurn,
  verifyPhilV4MonetaryClaims,
} from './skills/philV4Engine.io.ts';
export {
  buildStakeholderPortalDirective,
  DEFAULT_PUBLIC_VISIBILITY_STATE,
  getStakeholderPortalDescriptor,
  resolveStakeholderPersona,
  type GenerativePortalId,
  type NonprofitPublicVisibilityState,
  type StakeholderPersona,
  type StakeholderPortalDescriptor,
} from './agent/stakeholderPortals.io.ts';
export {
  analyzeCreationDiscovery,
  type CreationDiscoveryAnalysis,
  type CreationFacetSpec,
  type CreationHistoryTurn,
  type CreationItemKind,
} from './agent/creationDiscovery.io.ts';
export type { NonprofitAtlasPort } from './skills/nonprofitAtlas.io.ts';

// Agent tools and policy: org-knowledge, passage, web research and browse read tools, scored
// memory recall, governed action and LOI tools, the retrieval budget and the assist tier.
export * from './exports/agentTools.ts';

// Memory graph projection, owner export bundle and completeness manifest.
export * from './exports/memory.ts';

// Aware loop types (turn args and results, tools, budget) and the turn plan card.
export type {
  ActionToolResult,
  AgentActionTool,
  AgentMemoryPort,
  AgentReadTool,
  AwareHistoryTurn,
  AwareResponseLength,
  AwareRunner,
  AwareRunnerInput,
  AwareTokenUsage,
  AwareToolEvent,
  AwareGroundingTelemetry,
  AwareTurnArgs,
  AwareTurnResult,
  AwareTurnStop,
  ReadToolContext,
  ReadToolResult,
  RegistryInvoke,
  RetrievalBudget,
  RetrievedSource,
} from './agent/types.ts';
export {
  TURN_PLAN_CARD_KIND,
  buildTurnPlanCard,
  formatTurnPlanSummary,
  prependTurnPlanBlocks,
  streamTurnPlanBlock,
  validateTurnPlanCard,
} from './agent/turnPlan.card.ts';

// Strategy skills: grant playbook, strategize and the cognize-outcomes seam.
export * from './exports/strategySkills.ts';

// Generative skills: card and surface builders, campaign developer, recipe skills with draft
// hygiene, and the skill builder.
export * from './exports/generativeSkills.ts';

// Grant and mission skills: review, submit, outcome, mission seed and edit, plus the approve
// and approval entrypoint actions.
export * from './exports/grantAndMissionSkills.ts';

// Provider seam (interface).
export {
  type ContextCacheRef,
  type GenerateChunk,
  type GenerateRequest,
  type GenerateResponse,
  type GenerateUsage,
  type Provider,
  type ProviderAttachment,
  type ProviderId,
  type ProviderMessage,
  ProviderNotImplementedError,
} from './providers/types.ts';

// Provider tool-use surface (slice 2.2). The OPTIONAL `generateWithTools` shapes
// the ReAct loop (2.3) consumes; the existing text-only `generate` is unchanged.
// `GenerateToolStreamRequest` (slice 2026-06-25-phil-stream-tool-turn) adds the
// streaming sibling `generateWithToolsStream`'s request shape (the same tool
// request plus a synchronous `onTextDelta` sink); the response stays
// `GenerateToolResponse`.
export type {
  GenerateToolRequest,
  GenerateToolResponse,
  GenerateToolStreamRequest,
  ProviderTool,
  ProviderToolCall,
  ProviderToolResult,
  ProviderToolTurn,
} from './providers/types.ts';

// Provider routing (Gemma 4 31B Multi-LoRA default + explicit OpenAI table).
export {
  DEFAULT_GEMMA_31B_TIER_MODELS,
  DEFAULT_OPENAI_TIER_MODELS,
  DEFAULT_TIER_EFFORT,
  DEFAULT_TIER_MODELS,
  effortForTier,
  fallbackModelForStrongTier,
  fallbackModelForTier,
  isGemmaMultiLoraEnv,
  modelForTier,
  PHIL_PROVIDER_FLAG,
  providerIdFromEnv,
  resolveProvider,
  type TierModelTable,
} from './providers/routing.ts';

// The OpenAI-compatible provider for Mind Light's AWS Sovereign Gemma-4 31B stack
// (`PHIL_OPENAI_BASE_URL`).
export {
  chatCompletionsUrl,
  createOpenAiCompatProvider,
  DEFAULT_OPENAI_BASE_URL,
  OPENAI_API_KEY_ENV,
  OPENAI_BASE_URL_ENV,
  type CreateOpenAiCompatProviderOptions,
} from './providers/openaiCompat.ts';

// Provider RESILIENCE decorator: bounded retry + jittered backoff + conservative
// Anthropic tier fallback on TRANSIENT provider errors (network / 5xx / 429), with
// fatal errors failing fast. Wraps the concrete provider inside `resolveProvider`.
export {
  DEFAULT_BASE_DELAY_MS,
  DEFAULT_MAX_DELAY_MS,
  DEFAULT_MAX_RETRIES,
  DEFAULT_MIN_ATTEMPT_BUDGET_MS,
  isTransientProviderError,
  type ProviderResilienceOptions,
  type ResilienceClock,
  type ResilienceLogEvent,
  withProviderResilience,
} from './providers/resilient.ts';

// Validator (the validate phase). Citation-presence (axis 1) + value-fidelity
// (axis 2, PHIL_FINANCIAL_ACCURACY_SPEC): a money fact's stated value is checked
// against its cited evidence row; read_only flags, governed writes block.
export {
  describeValueFidelity,
  MONETARY_ABSOLUTE_FLOOR,
  MONETARY_TOLERANCE,
  type MonetaryClaim,
  normalizeMonetaryClaims,
  type ResolveCitation,
  type ResolveCitationValue,
  type ValidateArgs,
  validateEvidence,
  validateMonetaryFidelity,
  type ValidateResult,
} from './validator.ts';

// The thin loop.
export {
  type AuditSink,
  PHIL_CLARIFY_TEXT,
  PhilCore,
  type PhilAuditEvent,
  type PhilCoreDeps,
  type ProviderFactory,
  type TurnInput,
} from './core.ts';

// The high-risk artifact gate (core step 6b): the receipt contract, the closed
// action set, the digest, and the fail-closed staging decision. The checks stay
// internal; the loop is the only runtime caller.
export {
  ARTIFACT_EVAL_VERSION,
  ARTIFACT_EVALUATOR,
  type ArtifactEvalReason,
  type ArtifactEvalReceipt,
  type ArtifactEvalVerdict,
  artifactDigest,
  classifyHighRiskAction,
  HIGH_RISK_ACTIONS,
  type HighRiskAction,
  isArtifactEvalReceipt,
  stagingDecision,
  type StagingDecision,
} from './quality/artifactEvalGate.ts';
export { type ArtifactEvalEvent } from './quality/artifactGateStep.ts';

// Turn-scoped provider token usage metering (feeds meta.tokens / audit / rollup).
export { createTurnUsageMeter, meterProvider, type TurnUsageMeter } from './usageMeter.ts';

// NDJSON streaming-frame contract (2026-06-25-phil-edge-stream-frames): the
// progressive `model_delta` + `block_start` / `block_delta` / `block_end` frame
// shapes the chat stream relay (`phil/lib/stream.ts`) emits during a turn, their
// never-throw guards, the Edge-only `StreamedTextSink` / `StreamedBlockEvent` /
// `StreamedBlockSink` types stream.ts consumes, and the pure sink-to-frame builders.
// The frame TYPES + guards are byte-mirrored into the client at
// `src/api/domains/intelligence/philNdjsonFrames.ts`; the sinks + builders are
// Edge-only (no client counterpart, like `AwareToolEvent`).
export {
  blockEventFrame,
  evalFrame,
  isPhilBlockDeltaFrame,
  isPhilBlockEndFrame,
  isPhilBlockStartFrame,
  isPhilEvalFrame,
  isPhilModelDeltaFrame,
  isPhilPhaseFrame,
  modelDeltaFrame,
  phaseFrame,
} from './ndjsonFrames.io.ts';
export type {
  PhilActivityPhase,
  PhilBlockDeltaFrame,
  PhilBlockEndFrame,
  PhilBlockStartFrame,
  PhilEvalFrame,
  PhilEvalStatus,
  PhilModelDeltaFrame,
  PhilPhaseFrame,
  StreamedBlockEvent,
  StreamedBlockSink,
  StreamedTextSink,
} from './ndjsonFrames.io.ts';

// Runtime flag.
export { isPhilRuntimeEnabled, PHIL_RUNTIME_FLAG } from './flag.ts';

// WAVE4-COMPAT: remove in W4-C1
export { PHIL_V3_PROVIDER_FLAG } from './providers/routing.ts';
export { PHIL_V3_CLARIFY_TEXT, type PhilV3AuditEvent } from './core.ts';
export {
  isPhilV3BlockDeltaFrame,
  isPhilV3BlockEndFrame,
  isPhilV3BlockStartFrame,
  isPhilV3EvalFrame,
  isPhilV3ModelDeltaFrame,
  isPhilV3PhaseFrame,
  type PhilV3ActivityPhase,
  type PhilV3BlockDeltaFrame,
  type PhilV3BlockEndFrame,
  type PhilV3BlockStartFrame,
  type PhilV3EvalFrame,
  type PhilV3EvalStatus,
  type PhilV3ModelDeltaFrame,
  type PhilV3PhaseFrame,
} from './ndjsonFrames.io.ts';
export { isPhilV3RuntimeEnabled, PHIL_V3_RUNTIME_FLAG } from './flag.ts';

// Creation contracts (Wave 0 of the program-workspace loop). The creation-studio
// kit and the Program draft contract, mirrored VERBATIM from
// `src/features/creation-studio/{types,contractHelpers}.ts` and
// `src/features/programs/blueprint/programDraftContract.ts` (only import lines
// differ; enforced by `npm run creation:mirror:check` inside gatePlan). This is
// what the program_intake skill validates staged program drafts against, so
// Phil and the Blueprint sheet can never disagree about what a valid program is.
export {
  PROGRAM_CATEGORY_LABELS,
  PROGRAM_CATEGORY_OPTIONS,
  PROGRAM_DRAFT_CONTRACT,
  toCreateData,
  toUpdateData,
  type ProgramCategory,
  type ProgramDraftPayload,
} from './creation/programDraftContract.ts';
export {
  asRecord,
  defineDraftContract,
  isoDateOrNull,
  nonNegativeNumber,
  oneOf,
  requireNonEmpty,
} from './creation/contractHelpers.ts';
export {
  PROVENANCE_DRIVER_LABELS,
  PROVENANCE_DRIVERS,
  type CreationContext,
  type DraftContract,
  type DraftValidationIssue,
  type DraftValidationResult,
  type ProvenanceDriver,
} from './creation/types.ts';
