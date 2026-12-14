// Domain skills (write; governed + audited through the injectable DB port).
export { createGrantDraftSkill, type CreateGrantDraftSkillOptions } from '../skills/grantDraft.ts';
export { buildGrantDraftCard, emitGrantDraftCards } from '../skills/grantDraft.card.ts';
export {
  boundSnippet,
  buildSectionPrompt,
  citationKey,
  citationRefId,
  citationToEvidenceRef,
  countWords,
  hasCitableSource,
  INLINE_SECTIONS_MAX,
  isDealbreaker,
  matchesGrantDraftIntent,
  normalizeInlineSections,
  renderGuidanceBlock,
  resolveSections,
  serializeSourcePack,
  SOURCE_PACK_CAPS,
  splitSentences,
  stripEmDash,
} from '../skills/grantDraft.io.ts';
export type {
  ChunkSource,
  GrantDraftAnswerValue,
  GrantDraftEvidenceRef,
  GrantDraftGuidanceFacets,
  GrantDraftInlineSection,
  GrantDraftInput,
  GrantDraftPort,
  GrantDraftSourcePack,
  GrantDraftWritePayload,
  GrantDraftWriteResult,
  HiddenRequirement,
  LedgerSource,
  NofoQuestion,
  OpportunitySource,
  OutcomeSource,
  ProgramSource,
  SectorSource,
  VoiceFacet,
  WorkspaceSections,
} from '../skills/grantDraft.io.ts';

// loi_draft (read-only; the model-driven Letter of Inquiry composer, the payoff of
// grant discovery). Distinct from the deterministic loiCompose mockup below.
export { buildLoiDraftCard, emitLoiDraftCards } from '../skills/loiDraft.card.ts';
export { createLoiDraftSkill, type CreateLoiDraftSkillOptions } from '../skills/loiDraft.ts';
export {
  assembleLoiLetter,
  buildLoiSectionPrompt,
  indexLoiPackCitations,
  loiHasCitableSource,
  LOI_SECTIONS,
  LOI_SOURCE_PACK_CAPS,
  matchesLoiIntent,
  renderLoiText,
  serializeLoiSourcePack,
} from '../skills/loiDraft.io.ts';
export type {
  LoiDraftChunkSource,
  LoiDraftFunderSource,
  LoiDraftInput,
  LoiDraftLedgerSource,
  LoiDraftOutcomeSource,
  LoiDraftProgramSource,
  LoiDraftSectorSource,
  LoiDraftSourcePack,
  LoiResolvedSection,
  LoiSectionKey,
  LoiSectionSpec,
} from '../skills/loiDraft.io.ts';
export {
  LoiDraftPortError,
  type LoiDraftPort,
  type LoiFunderRef,
} from '../skills/loiDraft.port.ts';

// Domain skills (read-only general assistant; injectable perceive + retrieval ports).
export { createAssistSkill, type CreateAssistSkillOptions } from '../skills/assist.ts';
export {
  ASSIST_CAPS,
  ASSIST_QUESTION_MAX,
  boundContextSnippet,
  buildAssistPrompt,
  buildGroundedContext,
  clampTopK,
  clipQuestion,
  indexContextCitations,
  parseAssistReply,
  readString,
  serializeContext,
  stripUncitedSentences,
} from '../skills/assist.io.ts';
export type {
  AssistAnswer,
  AssistChunkHit,
  AssistChunkLine,
  AssistContext,
  AssistContextEntry,
  AssistLedgerLine,
  AssistLedgerSnippets,
  AssistOutcomeLine,
  AssistPerceivePort,
  AssistProgramLine,
  AssistRetrievalArgs,
  AssistRetrievalPort,
  AssistSectorLine,
  PerceivePort,
  PerceiveSnapshot,
} from '../skills/assist.io.ts';
// GLOBAL sector-knowledge corpus (the cross-org curated counterpart of the
// org-chunk RAG). The pure type surface + label/citation helpers; the REAL
// retrieval port (createSectorKnowledgePort) lives under phil/lib/ (like
// perceivePort.ts), so it is NOT re-exported here. Consumed by the assist
// classifier context, the grant_draft source pack, and the aware read tool.
export {
  boundSectorSnippet,
  clampSectorScore,
  clampSectorTopK,
  normalizeSectorCategories,
  SECTOR_CATEGORIES,
  SECTOR_KNOWLEDGE_CAPS,
  sectorCitation,
  sectorSourceLabel,
} from '../skills/sectorKnowledge.io.ts';
export type {
  SectorChunkHit,
  SectorKnowledgePort,
  SectorRetrievalArgs,
} from '../skills/sectorKnowledge.io.ts';

export {
  abstainOnEmptyContext,
  answerCapabilityQuestion,
  answerFromSnapshotAndChunks,
  answerGeneralQuestion,
  ASSIST_GOLDEN_CASES,
  type AssistGoldenCase,
} from '../skills/assistGoldenCases.ts';

// Assist answerability (pure: the non-org-factual classification + capability-answer
// surface). The assist skill body imports these from the spine, not the file directly.
export {
  ASSIST_ANSWERABILITY_CAPS,
  type AssistTurnClass,
  boundNonFactualAnswer,
  buildCapabilityPrompt,
  buildGeneralPrompt,
  CAPABILITY_DESCRIPTION,
  capabilityFallbackReply,
  classifyAssistTurn,
  generalFallbackReply,
  parseNonFactualReply,
} from '../skills/assistAnswerability.io.ts';

// Ambient identity (the one self-aware persona threaded into every skill system
// prompt). The skills import it directly from `./identity.ts` (a pure leaf, no
// cycle); the entrypoint and tests consume it from the spine barrel here.
export { composeSystemPrompt, PHIL_IDENTITY } from '../identity.ts';

// Instruction-provenance fencing (the trust-level axis the purpose labels never
// carried). A pure leaf like `identity.ts`; skills import it directly, the
// entrypoint and tests consume it here. Mitigation, not a fix: see the module header.
export {
  fenceUntrusted,
  neutralizeFenceMarkers,
  ORG_AUTHORED_SUBORDINATION,
  PROVENANCE_DIRECTIVE,
  PROVENANCE_FENCE_CLOSE,
  PROVENANCE_FENCE_OPEN,
} from '../provenance.ts';
export type { ProvenanceKind } from '../provenance.ts';

// Workspace atlas (the visible-workspace map + the page-context directive + the
// static product-geography guide). Ingress sanitizes the `pageContext` body field
// with `parsePageContext`; the aware loop and the org-factual prompt append the
// directive; the guide rides the aware task rules.
export {
  buildPageContextDirective,
  buildWorkspaceGuide,
  parsePageContext,
  parsePageEntityId,
  WORKSPACE_ATLAS,
  withPageContextDirective,
} from '../workspaceAtlas.ts';

// Tool -> dashboard surface label map (Slice D, provenance UX): labels each
// live read-tool frame with the atlas surface it consulted (Donors, Finance,
// ...), at ~zero output tokens. Closed over the P0 read verbs; see
// `toolSurfaceMap.ts` for the drift-guarded label sourcing.
export { surfaceForTool, TOOL_SURFACE_MAP } from '../toolSurfaceMap.ts';

// Navigate-user ACTION tool (spatial program Rung 4): stages a read-only
// dashboard navigation the existing client rail executes. Offered by the
// aware runner port behind its default-on kill switch.
export {
  createNavigateUserTool,
  NAVIGATE_USER_TARGETS,
  NAVIGATE_USER_TOOL_NAME,
} from '../agent/navigateTool.ts';

// Open-record ACTION tool: the same read-only navigation for the other half of
// the address space, a specific record rather than a window. Offered by the
// aware runner port behind the SAME kill switch as navigate_user.
export {
  createOpenRecordTool,
  OPENABLE_RECORD_KINDS,
  OPENABLE_RECORDS,
  OPEN_RECORD_TOOL_NAME,
} from '../agent/openRecordTool.ts';
