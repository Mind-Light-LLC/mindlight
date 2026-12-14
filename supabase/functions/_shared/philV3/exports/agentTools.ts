/**
 * Phil public surface: agent tools and policy (org-knowledge, passage, web research and
 * browse read tools, scored memory recall, governed action and LOI tools, the retrieval budget
 * and the assist tier policy). Split out of `../mod.ts`, which re-exports it in place; the
 * lists and comments are verbatim and the module specifiers only gained a `../`.
 */

// The ORG-SCOPED in-turn org-knowledge read tool (activate-phil-org-memory-runtime
// story 3): surfaces the org's own phil_knowledge_chunks corpus to the aware loop.
// Every hit carries the SAME typed `chunk` citation the assist RAG uses, so the
// turn verifier resolves [chunk:<id>] markers. The REAL retrieval port
// (createOrgKnowledgePort) lives under phil/lib/, so it is NOT re-exported here.
export {
  createOrgKnowledgeReadTool,
  ORG_KNOWLEDGE_READ_TOOL_NAME,
} from '../agent/orgKnowledgeReadTool.ts';
export {
  boundOrgSnippet,
  clampOrgScore,
  clampOrgTopK,
  clampPassageWindow,
  locatorFromChunkRow,
  ORG_KNOWLEDGE_CAPS,
  orgChunkCitation,
} from '../agent/orgKnowledge.io.ts';
export type {
  OrgChunkHit,
  OrgKnowledgePort,
  OrgPassageArgs,
  OrgRetrievalArgs,
} from '../agent/orgKnowledge.io.ts';
// Progressive disclosure (MF3): the anchor chunk plus its neighbors in the same
// document, as an in-turn read tool over the org-knowledge port's optional
// `neighbors` read. Absent on a port without it, so fakes are unchanged.
export {
  createOpenPassageReadTool,
  OPEN_PASSAGE_READ_TOOL_NAME,
} from '../agent/openPassageReadTool.ts';
// The LIVE PUBLIC-WEB in-turn research read tool: lets the aware loop discover
// funders, RFPs, deadlines, and current public facts none of the workspace reads
// or curated corpora hold. Read-only and COARSE (web findings carry citation:null),
// so the closed typed-citation set and the evidence contract are untouched. The
// REAL OpenRouter-backed web-research port (createWebResearchPort) lives under phil/lib/,
// so it is NOT re-exported here.
export {
  createWebResearchReadTool,
  WEB_RESEARCH_READ_TOOL_NAME,
} from '../agent/webResearchTool.ts';
export {
  boundWebQuery,
  boundWebSnippet,
  clampWebTopK,
  normalizeWebUrl,
  WEB_RESEARCH_CAPS,
  webPublisherFromUrl,
} from '../skills/webResearch.io.ts';
export type {
  PhilWebResearchPort,
  WebResearchArgs,
  WebSourceHit,
} from '../skills/webResearch.io.ts';
// The READ-ONLY computer-use in-turn browse read tool: opens a public url in a real
// headless browser (self-hosted Node service `api/phil-browse.js`) and READS the
// rendered title + text, for pages a plain fetch cannot render. Read-only and COARSE
// (page reads carry citation:null); it never clicks, types, or submits. The REAL
// authenticated client port (createBrowsePort) lives under phil/lib/, so it is
// NOT re-exported here.
export { BROWSE_READ_TOOL_NAME, createBrowseReadTool } from '../agent/browseTool.ts';
export { boundBrowseText, BROWSE_CAPS } from '../skills/browse.io.ts';
export type { BrowseResult, PhilBrowsePort } from '../skills/browse.io.ts';
// Scored memory-recall math (story 2): pure recency/importance/relevance ranking
// the phil memory port consumes behind the recall-ranking flag. No I/O here.
export {
  cosineRelevance,
  DEFAULT_MEMORY_SCORE_WEIGHTS,
  MEMORY_WEIGHT_ENV_KEYS,
  normalizeImportance,
  normalizeRecency,
  orderMemoryCandidates,
  resolveMemoryScoreWeights,
  scoreMemory,
} from '../agent/memoryScore.ts';
export type {
  MemoryEnvGetter,
  MemoryScoreCandidate,
  MemoryScoreWeights,
} from '../agent/memoryScore.ts';
// Governed in-turn ACTION tools (slice 2.4 / A3): the write analog of the read tools.
// `createActionTools` wraps governed write capabilities as stage-only tools (build a
// commits_on_approve TaskActionV1, never execute). `createBoundedActionTools` selects the
// reviewed `PHIL_ACTION_CAPABILITY_NAMES` subset the production runner offers (B7). The
// first vertical on the substrate.
export {
  buildStagedTaskAction,
  createActionTools,
  createBoundedActionTools,
  PHIL_ACTION_CAPABILITY_NAMES,
} from '../agent/actionTools.ts';
// LOI action vertical (2026-06-25-phil-loi-actions): the two governed LOI tools (folder +
// grounded LOI .docx) and the pure grounded-vs-placeholder composition. STAGING ONLY; no
// handler is invoked from the loop, no .docx bytes are assembled in Edge. Consumes the
// action substrate (`createActionTools` / `buildStagedTaskAction` / `AgentActionTool`),
// which the sibling 2026-06-25-phil-action-loop slug re-exports from the public mod.ts barrel.
export { createLoiActionTools } from '../agent/loiActionTools.ts';
export {
  composeLoiSections,
  LOI_PACK_CAPS,
  LOI_PLACEHOLDERS,
  LOI_SECTION_ORDER,
  loiSectionsToExportInput,
  stripLoiEmDash,
} from '../skills/loiCompose.io.ts';
export type {
  LoiChunkSource,
  LoiComposePort,
  LoiComposition,
  LoiExportInput,
  LoiFunderPrioritySource,
  LoiLedgerSource,
  LoiProgramSource,
  LoiSections,
  LoiSourcePack,
} from '../skills/loiCompose.io.ts';
export {
  createRetrievalBudget,
  DEFAULT_ACTION_STAGES,
  DEFAULT_RETRIEVAL_READS,
  HARD_LOOP_CAP,
  hasActionsLeft,
  hasReadsLeft,
  spendAction,
  spendRead,
  TURN_WALL_CLOCK_MS,
} from '../agent/budget.ts';
// Assist reasoning-tier policy (slice 1): flag-driven model tier for the aware
// loop. Default 'auto' escalates hard turns to strong; 'balanced'/'strong' pin.
export {
  type AssistTierTurn,
  isComplexTurn,
  PHIL_V3_ASSIST_TIER_FLAG,
  resolveAssistTier,
} from '../agent/tierPolicy.ts';
