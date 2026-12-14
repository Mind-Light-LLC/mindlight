// Envelope (the one emit shape). `PhilCard` / `PhilCardField` are declared in
// the envelope mirror region (so `artifacts.cards` can reference them and the drift
// guard compares one block); they are RE-EXPORTED from `cards.io.ts` below as the
// public card surface.
export {
  buildCompletedEnvelope,
  buildTerminalEnvelope,
  ENVELOPE_FIELD_MAP,
  PHIL_V3_ENVELOPE_VERSION,
  type PhilV3Artifacts,
  type PhilV3Block,
  type PhilV3BlockKind,
  type PhilV3CalloutBlock,
  type PhilV3Card,
  type PhilV3CardBlock,
  type PhilV3CardField,
  type PhilV3ClarifyOption,
  type PhilV3ClarifyQuestion,
  type PhilV3Envelope,
  type PhilV3EvidenceVerdict,
  type PhilV3Message,
  type PhilV3Meta,
  type PhilV3MetricBlock,
  type PhilV3MonetaryFidelity,
  type PhilV3ProseBlock,
  type PhilV3SkillRef,
  type PhilV3Status,
  type PhilV3TableBlock,
  type PhilV3ValueFidelityVerdict,
} from '../envelope.ts';

// Card framework (pure caps + validators, and the construct/validate/bound builder).
export {
  boundCard,
  boundCitations,
  boundField,
  CARD_CAPS,
  CARD_FIELD_TYPES,
  cardAssertsFactualClaim,
  validateCard,
} from '../cards.io.ts';
export { buildCards, type CardBuildContext, type CardProposal } from '../cardBuilder.ts';

// Citations (first-class evidence).
export {
  isPhilV3Citation,
  PHIL_V3_CITATION_KINDS,
  type PhilSourceClass,
  type PhilChunkLocator,
  type PhilV3Citation,
  type PhilV3CitationKind,
  type PhilV3LedgerTable,
} from '../citation.ts';

// Skill contract + registry.
export {
  createSkillRegistry,
  DuplicateSkillError,
  type SkillRegistry,
} from '../skills/registry.ts';
export type {
  Skill,
  SkillApprovalClass,
  SkillCommit,
  SkillContext,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
  SkillSource,
  SkillTier,
} from '../skills/types.ts';

// Domain skills (read-only; injectable DB ports).
export {
  createGrantSearchSkill,
  extractBlockers,
  mapRowToFit,
  matchesGrantSearchIntent,
  reRankFitsByLearning,
} from '../skills/grantSearch.ts';
// Shape rule separating "our own records" from "find me something new". Guards
// grant_search from capturing workspace-pipeline questions; reusable by any
// other skill with the same over-capture risk.
export {
  matchesOwnedRecordsIntent,
  namesExistingRecordNoun,
  spansMultipleRecords,
} from '../skills/ownedRecordsIntent.ts';
export { MAX_NAMED_BLOCKERS, namedBlockerLabels } from '../skills/grantSearch.io.ts';
export { renderFitsText } from '../skills/grantSearch.ts';
export type {
  GrantBlocker,
  GrantSearchFilters,
  GrantSearchFit,
  GrantSearchInput,
  GrantSearchResult,
} from '../skills/grantSearch.io.ts';
export {
  clampMatchCount,
  createGrantSearchPort,
  GrantSearchPortError,
  normalizeRpcRow,
} from '../skills/grantSearch.port.ts';
export type {
  GrantMatchRow,
  GrantSearchPort,
  LedgerSnapshot,
  MatchGrantsArgs,
  OrgRecordSnapshot,
} from '../skills/grantSearch.port.ts';

// Grant learn-read-back (READ half of the grants continual loop; FLAG-OFF by
// default). Pure summarizer + non-citable strategy note + re-rank helpers.
export {
  coerceVerdict,
  EMPTY_GRANT_LEARNING_SUMMARY,
  funderPatternFor,
  GRANT_LEARNING_CAPS,
  GRANT_LEARNING_FLAG,
  isEmptyGrantLearning,
  isGrantLearningEnabled,
  learningRankTier,
  learningRationaleClause,
  MIN_LEARNING_WEIGHT,
  normalizeFunderKey,
  renderGrantStrategyNote,
  summarizeGrantLearning,
} from '../skills/grantLearning.io.ts';
export type {
  FunderWinPattern,
  GrantDecisionVerdict,
  GrantLearningEnvGetter,
  GrantLearningInputRow,
  GrantLearningSummary,
} from '../skills/grantLearning.io.ts';

// Domain skill (read-only LIVE web grant scan; FLAG-DARK by default; injectable port).
export {
  buildLiveScanQuery,
  createGrantLiveScanSkill,
  LIVE_SCAN_SYSTEM_INSTRUCTION,
} from '../skills/grantLiveScan.ts';
export {
  GRANT_LIVE_SCAN_FLAG,
  isGrantLiveScanEnabled,
  matchesGrantLiveScanIntent,
} from '../skills/grantLiveScan.io.ts';
export type { CorpusKeyRow, LiveScanEnvGetter } from '../skills/grantLiveScan.io.ts';
export {
  createGrantLiveScanPort,
  DEFAULT_LIVE_SCAN_MODEL,
  GrantLiveScanPortError,
  resolveLiveScanModel,
} from '../skills/grantLiveScan.port.ts';
export type {
  DiscoveryEnqueueResult,
  GrantLiveScanPort,
  LiveScanWebResult,
} from '../skills/grantLiveScan.port.ts';
// Live-scan GOVERNED write-back (Engine 2): the second, default-OFF write flag
// and the pure enqueue-payload builders (scan-only vs scan-and-write stage
// independently). The `commit()` enqueue lands via the port above.
export {
  buildDiscoveryDraftAction,
  buildDiscoveryItems,
  GRANT_LIVE_SCAN_INGEST_KIND,
  GRANT_LIVE_SCAN_WRITE_FLAG,
  isGrantLiveScanWriteEnabled,
  MAX_ENQUEUE_ITEMS,
  parseDiscoveryDraftAction,
  PHIL_LIVE_SCAN_SOURCE,
} from '../skills/grantLiveScanWriteback.io.ts';
export type {
  DiscoveryDraftAction,
  DiscoveryEnqueueItem,
  WritebackEnvGetter,
} from '../skills/grantLiveScanWriteback.io.ts';

// Domain skills (read-only donor brief; injectable DB port). The real port
// (createDonorBriefPort) lives under phil/lib/ (like grantReviewPort.ts), so it
// is NOT re-exported here; deps.ts imports it from the lib directly.
export { buildBriefText, createDonorBriefSkill, extractDonorQuery } from '../skills/donorBrief.ts';
export type {
  DonorBriefResult,
  DonorLedger,
  DonorLedgerGift,
  DonorMatch,
} from '../skills/donorBrief.io.ts';
export {
  type DonorBriefPort,
  DonorBriefPortError,
  type LoadDonorLedgerArgs,
  type ResolveDonorsArgs,
} from '../skills/donorBrief.port.ts';

// Domain skills (read-only stewardship draft; injectable DB port). The action
// sibling of donor_brief: same resolution + giving read, but it STAGES a short
// cited stewardship message (thank_you | check_in | welcome) the human approves +
// sends. The real port (createStewardshipDraftPort) lives under phil/lib/
// (like donorBriefPort.ts); deps.ts imports it from the lib directly.
export {
  buildStewardshipDraftCard,
  emitStewardshipDraftCards,
} from '../skills/stewardshipDraft.card.ts';
export {
  createStewardshipDraftSkill,
  extractStewardshipSubject,
  resolveStewardshipKind,
  buildStewardshipMessage,
} from '../skills/stewardshipDraft.ts';
export {
  STEWARDSHIP_KINDS,
  isStewardshipKind,
  type StewardshipKind,
  type StewardshipDraftResult,
} from '../skills/stewardshipDraft.io.ts';
export {
  StewardshipDraftPortError,
  type StewardshipDraftPort,
} from '../skills/stewardshipDraft.port.ts';

// flag_draft (WRITE; commits_on_approve; the Flag it card Phil drafts, T425):
// STAGES the flag, ONE bug_reports insert after approval. Real port under phil/lib/.
export { createFlagDraftSkill, FLAG_DRAFT_CONTRACT } from '../skills/flagDraft.ts';
export {
  emitFlagDraftCards,
  emitFlagReceiptCards,
  FLAG_APPROVE_TARGET,
  FLAG_CARD_FIELD_KEYS,
} from '../skills/flagDraft.card.ts';
export {
  draftActionToFlagPayload,
  FLAG_APPROVE_LABEL,
  FLAG_DRAFT_KIND,
  FLAG_LINE_MAX,
  FLAG_RECEIPT_TEXT,
  FLAG_REJECT_LABEL,
  FLAG_SEVERITIES,
  FLAG_SEVERITY_LABELS,
  isFlagSeverity,
  matchesFlagIntent,
  readConfirmedFlag,
  type FlagDraftConfirmedInput,
  type FlagDraftWritePayload,
  type FlagEvidence,
  type FlagSeverity,
} from '../skills/flagDraft.io.ts';
export {
  FlagDraftPortError,
  type FlagDraftPort,
  type FlagDraftWriteResult,
} from '../skills/flagDraft.port.ts';

export {
  ALWAYS_ON_NEW_TOOL_NAMES,
  ALWAYS_ON_TOOLBOX_REGISTRY,
  type AlwaysOnBoxId,
  type AlwaysOnBoxSpec,
  buildAlwaysOnAgentDirective,
  classifyToolNecessityTier,
  createAlwaysOnAgentReadTools,
  RUN_COMPUTER_SANDBOX_TOOL_NAME,
  type ToolNecessityDecision,
  type ToolNecessityTier,
} from '../agent/alwaysOnTools.io.ts';
export { isPhilRuntimeEnabled, PHIL_RUNTIME_FLAG } from '../flag.ts';
export { PHIL_PROVIDER_FLAG } from '../providers/routing.ts';
export { PHIL_OPENAI_BASE_URL_ENV } from '../providers/openaiCompat.ts';
