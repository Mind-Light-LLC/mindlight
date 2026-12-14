/**
 * Phil assist skill typed io + pure helpers (Edge / Deno runtime).
 *
 * The general grounded-assistant skill's type surface and side-effect-free
 * helpers. Per the `<skill>.io.ts` pattern this module is pure: no I/O, no
 * provider, no DB, no `any`. It declares:
 *   - the chunk-hit and answer shapes (`AssistChunkHit`, `AssistAnswer`),
 *   - the two injectable port interfaces (`PerceivePort`, `AssistRetrievalPort`)
 *     and the retrieval args, re-exported so tests inject fakes,
 *   - the grounded-context type + caps (the single edit point), and
 *   - the pure helpers the skill body and tests share: `buildGroundedContext`
 *     (bounded, honest-finance assembly + the in-context citation index),
 *     `parseAssistReply` (JSON `{answer, citations}` parse + shape-check), and
 *     `stripUncitedSentences` (cite-or-strip: keep only sentences whose inline
 *     `[kind:ref]` marker resolves to an in-context citation handle).
 *
 * The cite-or-strip marker idiom is identical to grant_draft's
 * (`serializeSourcePack` / `markerToKey` / `buildCitedAnswer`): a model marks
 * each factual sentence with `[kind:ref]` exactly as the context lists it, and a
 * sentence survives only when its marker resolves to a live, in-context handle.
 * The provider-calling step stays in `assist.ts`; everything here is pure.
 *
 * Reuses the world-model `WorldModelSnapshot` (no new snapshot shape) and the
 * grant_draft pure helpers (`splitSentences`, `stripEmDash`, `markerToKey`,
 * `citationKey`) via the spine. No cross-runtime import. No `any`. No em dashes.
 */

// prettier-ignore
import { citationKey, joinSentenceSegments, markerToKey, type SentenceSegment, splitSentences, splitSentenceSegments, stripEmDash } from './grantDraft.io.ts';
import { composeSystemPrompt, PHIL_IDENTITY } from '../identity.ts';
import { fenceUntrusted, PROVENANCE_DIRECTIVE } from '../provenance.ts';
import { withLocaleDirective } from '../localeDirective.ts';
import { withPageContextDirective } from '../workspaceAtlas.ts';
// prettier-ignore
import { buildStageContextPack, declaredStageCitationKey, type PerceiveFund, type StageContextPack } from '../agent/baselineCrossPillar.ts';
// prettier-ignore
import { type CitationEntityMeta, getCitationEntityMeta, normalizeCitationKind, normalizePhilV3Citation, type PhilV3Citation } from '../citation.ts';
import type { PerceiveDonorSummary, PerceiveGrantAward } from '../../perceiveObjectSummaries.ts';
import type { WorldModelSnapshot } from '../../world-model/domain/snapshot.ts';
// prettier-ignore
import { assessDayOneCoverage, dayOneFramingLines, type DayOneCoverage, type DayOneHints } from '../../world-model/domain/dayOneCoverage.ts';
// prettier-ignore
import { boundSectorSnippet, sectorCitation, sectorSourceLabel, type SectorChunkHit } from './sectorKnowledge.io.ts';

// Re-export the shared cite-or-strip primitives so sibling modules (the turn-scoped
// verifier `agent/verifyTurn.ts`) reuse the SAME sentence splitter, em-dash strip,
// marker resolver, and citation key, never a duplicated regex. The canonical
// definitions live in grantDraft.io.ts; this module is their assist-facing surface.
export { citationKey, getCitationEntityMeta, joinSentenceSegments, markerToKey };
export { normalizeCitationKind, normalizePhilV3Citation, splitSentences };
export { splitSentenceSegments, stripEmDash };
export type { CitationEntityMeta, PerceiveDonorSummary, PerceiveGrantAward, SentenceSegment };

/** Canonical string key for a citation after normalizing kind aliases (`financial` -> `transaction`). */
export function canonicalCitationKey(citation: PhilV3Citation): string {
  return citationKey(normalizePhilV3Citation(citation));
}

/** Resolve a `[kind:ref]` marker to its canonical citation key (`financial:<id>` -> `transaction:<id>`). */
export function canonicalMarkerToKey(marker: string): string | null {
  const trimmed = marker.trim();
  const inner = trimmed.startsWith('[') && trimmed.endsWith(']') ? trimmed.slice(1, -1) : trimmed;
  const key = markerToKey(inner);
  if (key === null) return null;
  if (key.startsWith('financial:')) {
    return `transaction:${key.slice('financial:'.length)}`;
  }
  return key;
}

// ─── Caps (the single edit point) ───────────────────────────────────────────

/** Bounds that keep the grounded context (and the answer) bounded regardless of corpus size. */
export const ASSIST_CAPS = {
  /** Max chunk hits the retrieval port returns (clamped in the port). */
  topK: 8,
  /** Max GLOBAL sector-corpus hits merged in AFTER the org chunks. */
  sectorTopK: 4,
  /** Max programs surfaced in the grounded context. */
  programs: 8,
  /** Max ledger snippets (mission + pillars + aspirations) surfaced. */
  ledger: 12,
  /** Max outcome snippets surfaced. */
  outcomes: 12,
  /** Snippet truncation length for any context line. */
  snippetMax: 480,
  /** Defensive cap on the surviving answer length. */
  answerMax: 4000,
} as const;

/** Bound on the question text the retrieval port forwards (the Voyage helper also clips). */
export const ASSIST_QUESTION_MAX = 16000;

// ─── Chunk hit + answer shapes ──────────────────────────────────────────────

/** One retrieved knowledge chunk hit (recency-ordered this slice; no embedding score). */
export interface AssistChunkHit {
  /** `phil_knowledge_chunks.id`. */
  chunkId: string;
  /** `mission | pillar | aspiration | program | financial_summary` (voice_profile excluded). */
  sourceKind: string;
  /** `phil_knowledge_chunks.content_text` (snippet, bounded by the port). */
  contentText: string;
  /** Relevance proxy in [0, 1]. Recency rank proxy this slice, not a similarity measurement. */
  score: number;
}

/** The skill's structured answer: surviving cited text + the citations that backed it. */
export interface AssistAnswer {
  text: string;
  citations: PhilV3Citation[];
}

// ─── The two injectable ports (re-exported so tests inject fakes) ────────────

/**
 * The perceive seam. Hydrates ONE nonprofit's `WorldModelSnapshot` (the EXISTING
 * world-model type) from bounded, org-scoped reads. Bounded; empty-safe; never
 * throws a raw DB error (the real impl wraps to a typed error or degrades).
 */
export interface PerceivePort {
  loadSnapshot(nonprofitId: string): Promise<WorldModelSnapshot>;
}

/**
 * What the assist skill perceives in one pass: the hydrated snapshot PLUS the
 * Mission Ledger snippets (mission / pillars / aspirations / outcomes), which are
 * NOT a world-model entity class so they ride alongside the snapshot as the
 * grounded-context + citation source. The real perceive port implements this;
 * tests inject a fake returning a scripted `PerceiveSnapshot`.
 */
export interface PerceiveSnapshot {
  snapshot: WorldModelSnapshot;
  ledgerSnippets: AssistLedgerSnippets;
  /** Compact connector status block for Phil grounding (optional). */
  connectorStatusText?: string;
  /** Day-one five-object loaded / empty / gap. Real port always sets this. */
  dayOneCoverage?: DayOneCoverage;
  /** Bounded active funds summary (optional). */
  funds?: ReadonlyArray<PerceiveFund>;
  /** Bounded non-PII donor aggregate summaries (optional). */
  donors?: ReadonlyArray<PerceiveDonorSummary>;
  /** Bounded grant awards and reporting obligations (optional). */
  grants?: ReadonlyArray<PerceiveGrantAward>;
  /** Optional count or presence flags for uploaded workspace files and indexed knowledge chunks. */
  workspaceFileCount?: number;
  hasWorkspaceFiles?: boolean;
  knowledgeChunkCount?: number;
}

/** The perceive dependency the assist skill consumes (snapshot + ledger snippets). */
export interface AssistPerceivePort {
  perceive(nonprofitId: string): Promise<PerceiveSnapshot>;
}

/** Args to the retrieval port's top-k read. */
export interface AssistRetrievalArgs {
  nonprofitId: string;
  question: string;
  k: number;
}

/**
 * The retrieval seam. Returns the top-k knowledge-chunk hits for an org. This
 * slice reads recency-ordered (NO query embedding); the same-model semantic
 * variant is a separable follow-up. Bounded; never throws raw DB text.
 */
export interface AssistRetrievalPort {
  topK(args: AssistRetrievalArgs): Promise<AssistChunkHit[]>;
}

// ─── Grounded context (id-tagged, in-context citation index) ────────────────

/** One ledger snippet carrying its resolvable ledger citation. */
export interface AssistLedgerLine {
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'ledger' }>;
}

/** One program snippet carrying its program citation. */
export interface AssistProgramLine {
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'program' }>;
}

/** One outcome snippet carrying its outcome citation. */
export interface AssistOutcomeLine {
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'outcome' }>;
}

/** One chunk snippet carrying its chunk citation (+score). */
export interface AssistChunkLine {
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'chunk' }>;
}

/** One GLOBAL sector-corpus snippet, source-labelled, carrying its sector citation. */
export interface AssistSectorLine {
  /** The human source tag ("IRS Publication 1771 (p. 5)") the context line is labelled with. */
  label: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'sector' }>;
}

/** The Mission Ledger snippets the perceive port surfaces (NOT a snapshot array). */
export interface AssistLedgerSnippets {
  ledger: AssistLedgerLine[];
  outcomes: AssistOutcomeLine[];
}

/**
 * The bounded, structured context the model answers from. `identityLines` and
 * `rollupLines` are non-citable framing (org name, mission, coverage flags, never
 * an invented dollar figure); every CITABLE source carries its typed citation so
 * the model can only cite ids that appear here and cite-or-strip resolves against
 * the same set.
 */
export interface AssistContext {
  /** Non-citable identity / rollup framing lines (no citation handle). */
  identityLines: string[];
  rollupLines: string[];
  ledger: AssistLedgerLine[];
  programs: AssistProgramLine[];
  outcomes: AssistOutcomeLine[];
  chunks: AssistChunkLine[];
  /**
   * GLOBAL sector-corpus snippets, appended AFTER the org chunks (org-specific
   * evidence outranks sector). Deliberately EXCLUDED from `hasCitableSource`:
   * sector guidance enriches a grounded org context but never rescues an empty
   * one (an org with nothing to cite still abstains).
   */
  sector: AssistSectorLine[];
  /** Stage-level inline-citable lines & citations (assertions, grants, donations, txns, funds). */
  stage?: StageContextPack;
  /** True when at least one citable source (ledger / program / outcome / chunk / stage) is present. */
  hasCitableSource: boolean;
}

/** One indexed context entry: the citation plus the snippet that backs it. */
export interface AssistContextEntry {
  citation: PhilV3Citation;
  snippet: string;
}

// ─── Pure helpers ───────────────────────────────────────────────────────────

/** Read a string field from an unknown row, defaulting to '' (never throws). */
export function readString(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  return typeof value === 'string' ? value : '';
}

/** Bound a snippet to the context snippet cap without an ellipsis character. */
export function boundContextSnippet(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > ASSIST_CAPS.snippetMax
    ? trimmed.slice(0, ASSIST_CAPS.snippetMax)
    : trimmed;
}

/**
 * The org identity line(s): name + mission (when present). Non-citable framing;
 * never asserts an unsupported fact. Pulls from the snapshot's `organization`.
 */
function buildIdentityLines(snapshot: WorldModelSnapshot): string[] {
  const org = snapshot.organization;
  if (!org) return [];
  const lines: string[] = [];
  const name = org.name.trim().length > 0 ? org.name.trim() : 'This organization';
  lines.push(`Organization: ${name}.`);
  const mission = (org.mission ?? '').trim();
  if (mission.length > 0) {
    lines.push(`Mission: ${boundContextSnippet(mission)}`);
  }
  const location = (org.location ?? '').trim();
  if (location.length > 0) {
    lines.push(`Location: ${boundContextSnippet(location)}`);
  }
  return lines;
}

/**
 * Rollup highlight lines from day-one coverage. Honest: never invents a dollar
 * figure, never prints "Active programs: 0" when a 990 listed programs.
 */
function buildRollupLines(snapshot: WorldModelSnapshot, coverage: DayOneCoverage): string[] {
  const lines = dayOneFramingLines(coverage);
  if (coverage.grants.state === 'loaded' && snapshot.orgRollup) {
    const org = snapshot.orgRollup;
    lines.push(
      `Open grant applications: ${org.openGrantApplications}. ` +
        `Awarded grant applications: ${org.awardedGrantApplications}.`,
    );
  }
  if (coverage.programs.state === 'loaded' && snapshot.crossPillarRollup?.hasBudgetData) {
    lines.push('Program budget data is available.');
  }
  return lines;
}

/**
 * Assemble the BOUNDED grounded context from a snapshot, the perceive port's
 * Mission Ledger snippets, and the retrieved chunk hits. Pure: no DB, no network.
 * Every citable source is capped (count + snippet length) and carries its typed
 * citation. Identity / rollup lines are honest framing and carry no citation.
 */
export function buildGroundedContext(args: {
  snapshot: WorldModelSnapshot;
  ledgerSnippets: AssistLedgerSnippets;
  chunks: AssistChunkHit[];
  sectorHits?: SectorChunkHit[];
  dayOneCoverage?: DayOneCoverage;
  dayOneHints?: Partial<DayOneHints>;
  funds?: ReadonlyArray<PerceiveFund>;
}): AssistContext {
  const identityLines = buildIdentityLines(args.snapshot);
  const knowledgePresent =
    args.dayOneHints?.knowledgePresent ??
    (args.ledgerSnippets.ledger.length > 0 || args.ledgerSnippets.outcomes.length > 0);
  // prettier-ignore
  const coverage = args.dayOneCoverage ?? assessDayOneCoverage({ snapshot: args.snapshot, hints: { booksConnected: args.dayOneHints?.booksConnected ?? false, knowledgePresent, publicListedPrograms: args.dayOneHints?.publicListedPrograms ?? false } });
  const rollupLines = buildRollupLines(args.snapshot, coverage);

  const ledger = args.ledgerSnippets.ledger
    .slice(0, ASSIST_CAPS.ledger)
    .map((l) => ({ snippet: boundContextSnippet(l.snippet), citation: l.citation }))
    .filter((l) => l.snippet.length > 0);

  const outcomes = args.ledgerSnippets.outcomes
    .slice(0, ASSIST_CAPS.outcomes)
    .map((o) => ({ snippet: boundContextSnippet(o.snippet), citation: o.citation }))
    .filter((o) => o.snippet.length > 0);

  const programs: AssistProgramLine[] = [];
  for (const program of args.snapshot.programs.slice(0, ASSIST_CAPS.programs)) {
    const programId = program.id;
    if (typeof programId !== 'string' || programId.length === 0) continue;
    const snippet = boundContextSnippet(
      [program.name.trim(), (program.description ?? '').trim()]
        .filter((s) => s.length > 0)
        .join('. '),
    );
    if (snippet.length > 0) programs.push({ snippet, citation: { kind: 'program', programId } });
  }

  const chunks: AssistChunkLine[] = [];
  for (const hit of args.chunks.slice(0, ASSIST_CAPS.topK)) {
    if (typeof hit.chunkId !== 'string' || hit.chunkId.length === 0) continue;
    const snippet = boundContextSnippet(hit.contentText);
    if (snippet.length === 0) continue;
    const score = Number.isFinite(hit.score) ? Math.max(0, Math.min(1, hit.score)) : 0.01;
    chunks.push({ snippet, citation: { kind: 'chunk', chunkId: hit.chunkId, score } });
  }

  const sector: AssistSectorLine[] = [];
  for (const hit of (args.sectorHits ?? []).slice(0, ASSIST_CAPS.sectorTopK)) {
    if (typeof hit.chunkId !== 'string' || hit.chunkId.length === 0) continue;
    const snippet = boundSectorSnippet(hit.contentText);
    if (snippet.length > 0) {
      sector.push({ label: sectorSourceLabel(hit), snippet, citation: sectorCitation(hit) });
    }
  }

  const stage = buildStageContextPack({ snapshot: args.snapshot, funds: args.funds });
  // prettier-ignore
  const hasCitableSource = ledger.length > 0 || programs.length > 0 || outcomes.length > 0 || chunks.length > 0 || stage.sources.length > 0;
  // prettier-ignore
  return { identityLines, rollupLines, ledger, programs, outcomes, chunks, sector, stage, hasCitableSource };
}

/**
 * Serialize the grounded context as a compact, id-tagged block the model can
 * cite from. The model is told it may ONLY cite ids that appear here, exactly
 * what `stripUncitedSentences` then verifies. Snippets are bounded upstream.
 */
export function serializeContext(context: AssistContext): string {
  const lines: string[] = [];
  for (const line of context.identityLines) lines.push(line);
  for (const line of context.rollupLines) lines.push(line);
  for (const l of context.ledger)
    lines.push(`[ledger:${l.citation.table}:${l.citation.rowId}] ${l.snippet}`);
  for (const p of context.programs) lines.push(`[program:${p.citation.programId}] ${p.snippet}`);
  for (const o of context.outcomes) lines.push(`[outcome:${o.citation.outcomeId}] ${o.snippet}`);
  for (const c of context.chunks) lines.push(`[chunk:${c.citation.chunkId}] ${c.snippet}`);
  for (const line of context.stage?.lines ?? []) lines.push(line);
  // Sector lines LAST, each labelled with its source so the model can name it.
  for (const s of context.sector)
    lines.push(`[sector:${s.citation.chunkId}] ${s.label}: ${s.snippet}`);
  return lines.join('\n');
}

/**
 * Build the org-factual `{ system, user }` prompt that instructs strict
 * cite-from-context JSON. Pure: serializes the grounded context and prepends the
 * ambient identity (`composeSystemPrompt(PHIL_IDENTITY, ...)`) ahead of the
 * cite-or-strip task rule, exactly what the classifier-path skill body fed before;
 * extracted here so the skill body stays within the modularity cap. The task rule
 * is byte-identical to the prior inline string (the system prompt the org-factual
 * golden cases pin). No em dash.
 */
export function buildAssistPrompt(
  context: AssistContext,
  question: string,
  locale?: unknown,
  pageContext?: unknown,
): { system: string; user: string } {
  const system =
    'You are Phil, a grounded assistant for one nonprofit. Answer ONLY using facts that a ' +
    'source in the provided CONTEXT supports. After every factual sentence you MUST cite the ' +
    'id of the source that backs it, in square brackets, exactly as it appears in the context ' +
    '(for example [program:abc], [ledger:nonprofit_mission:xyz], [outcome:def], [chunk:ghi], ' +
    'or [sector:jkl]). ' +
    'Do not invent sources or ids. If the context does not cover the question, reply with the ' +
    'single sentence "I do not have that information." and no citations. Use commas or periods, not dashes. ' +
    'Reply as JSON {"answer": string, "citations": [{...}]} where each citation matches a context id.' +
    // Instruction-provenance fence. The CONTEXT block is assembled from RAG chunks,
    // ledger rows and sector text, none of which this organization necessarily wrote.
    // Before this the block was labelled by PURPOSE only, so retrieved prose and the
    // operator's own words were indistinguishable once inside the window.
    // Mitigation, not a fix: it does not make the model's refusal certain.
    `\n${PROVENANCE_DIRECTIVE}`;
  const serialized = serializeContext(context);
  // The question is the operator's own turn and stays OUTSIDE the fence: it is a real
  // instruction source. Only the retrieved block is fenced.
  const user = `CONTEXT:\n${fenceUntrusted('RETRIEVED CONTEXT', serialized)}\n\nQUESTION: ${question}`;
  // The locale directive is empty for English / no locale, and the page-context
  // directive is empty for an absent / unknown page context, so the system prompt
  // the org-factual golden cases pin is byte-identical when neither is set.
  return {
    system: withPageContextDirective(
      withLocaleDirective(composeSystemPrompt(PHIL_IDENTITY, system), locale),
      pageContext,
    ),
    user,
  };
}

/** Index the context's citable sources by stable key (matching `citationKey`). */
export function indexContextCitations(context: AssistContext): Map<string, AssistContextEntry> {
  const index = new Map<string, AssistContextEntry>();
  for (const l of context.ledger)
    index.set(citationKey(l.citation), { citation: l.citation, snippet: l.snippet });
  for (const p of context.programs)
    index.set(citationKey(p.citation), { citation: p.citation, snippet: p.snippet });
  for (const o of context.outcomes)
    index.set(citationKey(o.citation), { citation: o.citation, snippet: o.snippet });
  for (const c of context.chunks)
    index.set(citationKey(c.citation), { citation: c.citation, snippet: c.snippet });
  for (const s of context.sector)
    index.set(citationKey(s.citation), { citation: s.citation, snippet: s.snippet });
  for (const entry of context.stage?.sources ?? [])
    index.set(citationKey(entry.citation), { citation: entry.citation, snippet: entry.snippet });
  return index;
}

/**
 * Parse the provider's reply into `{ content, declaredKeys }`. The model is asked
 * for JSON `{ answer, citations: [...] }`; each declared citation is shape-checked
 * by `markerToKey` resolution at strip time (the parse only extracts the raw
 * answer + the declared marker keys). A non-JSON or malformed reply yields the
 * raw text with an EMPTY declared-key set, so every sentence is then treated as
 * uncited and stripped (abstain). Pure; never throws.
 */
export function parseAssistReply(text: string): { content: string; declaredKeys: Set<string> } {
  const trimmed = text.trim();
  if (trimmed.length === 0) return { content: '', declaredKeys: new Set() };
  try {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) {
      return { content: trimmed, declaredKeys: new Set() };
    }
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    if (typeof parsed !== 'object' || parsed === null) {
      return { content: trimmed, declaredKeys: new Set() };
    }
    const obj = parsed as Record<string, unknown>;
    const content = typeof obj.answer === 'string' ? obj.answer : '';
    const declaredKeys = new Set<string>();
    const rawCitations = Array.isArray(obj.citations) ? obj.citations : [];
    for (const raw of rawCitations) {
      const key = declaredCitationKey(raw);
      if (key) declaredKeys.add(key);
    }
    return { content, declaredKeys };
  } catch {
    return { content: trimmed, declaredKeys: new Set() };
  }
}

/**
 * Reduce one declared citation entry to its stable key. Accepts either a typed
 * citation object (the JSON `citations` array) OR a `[kind:ref]` marker string.
 * Returns null for an unrecognized shape. Pure.
 */
function declaredCitationKey(raw: unknown): string | null {
  if (typeof raw === 'string') {
    const inner = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1) : raw;
    return markerToKey(inner);
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  const kind = typeof obj.kind === 'string' ? obj.kind : '';
  if (kind === 'ledger' && typeof obj.rowId === 'string') return `ledger:${obj.rowId}`;
  if (kind === 'program' && typeof obj.programId === 'string') return `program:${obj.programId}`;
  if (kind === 'outcome' && typeof obj.outcomeId === 'string') return `outcome:${obj.outcomeId}`;
  if (kind === 'chunk' && typeof obj.chunkId === 'string') return `chunk:${obj.chunkId}`;
  if (kind === 'sector' && typeof obj.chunkId === 'string') return `sector:${obj.chunkId}`;
  if (kind === 'web' && typeof obj.sourceId === 'string') return `web:${obj.sourceId}`;
  return declaredStageCitationKey(obj);
}

/**
 * Cite-or-strip over the model's answer. Keeps a sentence ONLY when its inline
 * `[kind:ref]` marker (a) was a declared citation, (b) resolves to a live source
 * present in the assembled context, AND (c) passes the injected `resolveCitation`
 * hook. Any other sentence is dropped as uncited. The surviving citations are
 * exactly those that back a kept sentence (never over-counts). Never throws.
 */
export async function stripUncitedSentences(args: {
  rawContent: string;
  declaredKeys: Set<string>;
  contextIndex: Map<string, AssistContextEntry>;
  resolveCitation: (citation: PhilV3Citation) => boolean | Promise<boolean>;
}): Promise<AssistAnswer> {
  const segments = splitSentenceSegments(stripEmDash(args.rawContent));
  const kept: SentenceSegment[] = [];
  const surviving = new Map<string, PhilV3Citation>();
  for (const segment of segments) {
    const sentence = segment.text;
    const marker = sentence.match(/\[[a-z_-]+:[^\]]+\]/i);
    if (!marker) continue;
    const resolvedKey = markerToKey(marker[0].slice(1, -1));
    const found = resolvedKey ? args.contextIndex.get(resolvedKey) : undefined;
    const declared = resolvedKey !== null && args.declaredKeys.has(resolvedKey);
    const live = found && declared ? await args.resolveCitation(found.citation) : false;
    if (found && declared && live) {
      surviving.set(resolvedKey as string, found.citation);
      kept.push({
        text: sentence.replace(/\s*\[[a-z_-]+:[^\]]+\]/gi, '').trim(),
        gap: segment.gap,
      });
    }
  }
  const text = joinSentenceSegments(kept).slice(0, ASSIST_CAPS.answerMax);
  return { text, citations: [...surviving.values()] };
}

/** Clamp the requested top-k into `[1, ASSIST_CAPS.topK]`; non-finite falls back to the cap. */
export function clampTopK(requested: number | undefined): number {
  if (requested === undefined || !Number.isFinite(requested)) return ASSIST_CAPS.topK;
  const floored = Math.floor(requested);
  if (floored < 1) return 1;
  if (floored > ASSIST_CAPS.topK) return ASSIST_CAPS.topK;
  return floored;
}

/** Clip the question text before it reaches the retrieval port. Pure. */
export function clipQuestion(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > ASSIST_QUESTION_MAX ? trimmed.slice(0, ASSIST_QUESTION_MAX) : trimmed;
}

const IMPORT_ONBOARD_STAGE_RE =
  /\b(?:import|onboard|onboarding|stage|set\s*up|setup|get\s+started|seed|upload|ingest|parse|extract|(?:log|record|add|save|register|enter|create)\s+(?:a|an|this|these|my|our))\b/i;
const RICH_FACT_RE =
  /\$\s*\d|\b\d+(?:\.\d+)?%|\bUSD\s*\d|\b\d[\d,]*\s*(?:dollars|USD)\b|\b\d{2}-\d{7}\b/i;
const STRUCTURED_LINE_PATTERNS = [
  (l: string) => l.includes('|'),
  (l: string) => l.includes(',') || l.includes('\t'),
  (l: string) => /^[A-Za-z0-9 _/#()-]{2,40}:\s+\S/.test(l),
  (l: string) => /^(?:[-*+]|\d+[.)])\s+\S/.test(l),
];

/** True when the user pasted structured tables, CSV/JSON rows, or substantive org/financial facts. */
export function hasSubstantiveUserContent(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (trimmed.length >= 160 || /^[\[{][\s\S]*[\]}]$/.test(trimmed) || RICH_FACT_RE.test(trimmed)) {
    return true;
  }
  if ((trimmed.match(/\b\d[\d,.]*\d\b/g) ?? []).length >= 2) return true;
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.length >= 2 && STRUCTURED_LINE_PATTERNS.some((fn) => lines.filter(fn).length >= 2);
}

/** True when empty-workspace short-circuit must yield to attachments, files, pasted data, or intake. */
export function shouldBypassEmptyWorkspaceGate(args: {
  messageText: string;
  extra?: Record<string, unknown>;
  baseline: PerceiveSnapshot;
}): boolean {
  const { messageText, extra, baseline } = args;
  if (Array.isArray(extra?.attachments) && extra.attachments.length > 0) return true;
  if (
    extra?.hasWorkspaceFiles === true ||
    (Array.isArray(extra?.workspaceFiles) && extra.workspaceFiles.length > 0)
  )
    return true;
  // prettier-ignore
  if (baseline.hasWorkspaceFiles === true || (baseline.workspaceFileCount ?? 0) > 0 || (baseline.knowledgeChunkCount ?? 0) > 0 || baseline.dayOneCoverage?.knowledge.state === 'loaded') return true;
  // prettier-ignore
  if ((baseline.snapshot.assertions?.length ?? 0) > 0 || baseline.snapshot.donations.length > 0 || baseline.snapshot.grantApplications.length > 0 || (baseline.funds?.length ?? 0) > 0 || (baseline.grants?.length ?? 0) > 0 || (baseline.donors?.length ?? 0) > 0) return true;
  return IMPORT_ONBOARD_STAGE_RE.test(messageText.trim()) || hasSubstantiveUserContent(messageText);
}
