/**
 * Phil org-knowledge typed io + pure helpers (Edge / Deno runtime).
 *
 * The ORG-SCOPED counterpart of `../skills/sectorKnowledge.io.ts`: the type surface
 * for surfacing THIS organization's own indexed corpus (`phil_knowledge_chunks`,
 * matched via the `match_phil_knowledge_chunks` RPC) to the aware ReAct loop as an
 * in-turn READ tool (activate-phil-org-memory-runtime story 3). Per the `.io.ts`
 * pattern this module is pure: no I/O, no provider, no DB, no `any`. It declares:
 *   - the hit shape (`OrgChunkHit`),
 *   - the injectable port interface (`OrgKnowledgePort`) and its args, so tests
 *     inject fakes and the real impl lives in `phil/lib/orgKnowledgePort.ts`
 *     (the house port split),
 *   - the caps (the single edit point) including the retrieval-time
 *     `minSimilarity` floor the RPC enforces server-side, and
 *   - the pure helpers: `orgChunkCitation` (the typed `chunk` citation, the SAME
 *     row-addressable kind the assist RAG path uses, so `[chunk:<id>]` markers
 *     resolve through the existing `markerToKey`), snippet / score / top-k bounds.
 *
 * Unlike recalled memory (`citation: null`, framing only), org-knowledge hits ARE
 * citable: each carries a resolvable `chunk` citation, so cite-or-strip keeps a
 * marker only for a chunk actually fetched this turn.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { PhilChunkLocator, PhilV3Citation } from '../citation.ts';

/** Bounds that keep org-knowledge retrieval bounded regardless of corpus size. */
export const ORG_KNOWLEDGE_CAPS = {
  /** Max org hits one retrieval returns (clamped in the port). */
  topK: 8,
  /** Hard ceiling on any requested k (the RPC also clamps server-side). */
  topKMax: 8,
  /** Preserve multi-schedule financial tables and audit note excerpts per chunk. */
  snippetMax: 1800,
  /** Bound on the query text the port forwards (the Voyage helper also clips). */
  queryMax: 4000,
  /**
   * Retrieval-time cosine-similarity floor passed to the match RPC so low-relevance
   * chunks are dropped at the source, not merely downstream by cite-or-strip. Zero
   * hits above the floor is an answer (the tool returns a bounded no-results note).
   */
  minSimilarity: 0.3,
  /**
   * How many neighboring chunks `open_passage` may pull on each side of an
   * anchor. Six each way is thirteen chunks, up to 23,400 characters within the
   * 24,000-character passage window ceiling, covering multi-schedule audits.
   */
  passageWindowMax: 6,
  /** Maximum total character budget across an opened passage window. */
  passageCharsMax: 24_000,
} as const;

/**
 * One retrieved org chunk hit. `score` is the real cosine similarity
 * (`1 - cosine_distance`) clamped into the citation's [0.01, 1] band; `sourceKind`
 * is the corpus source label (`mission_ledger`, `program_rows`, ...) for honest
 * payload framing.
 */
export interface OrgChunkHit {
  /** `phil_knowledge_chunks.id`. */
  chunkId: string;
  /** `phil_knowledge_chunks.content_text` (snippet, bounded by the port). */
  contentText: string;
  /** `phil_knowledge_chunks.source_kind`. */
  sourceKind: string;
  /** Real cosine similarity in [0.01, 1]. */
  score: number;
  /** Where the evidence sits (uploaded files), from chunk metadata; absent otherwise. */
  locator?: PhilChunkLocator;
}

/**
 * The locator a chunk row carries, or undefined when it carries none. Reads
 * the columns and metadata keys the indexer writes (`factChunks.ts`): the
 * workspace file id from `source_id` when the kind is `workspace_file`, and
 * `page` / `cell` / `sheet` / `source_revision` from `metadata`. Pure.
 */
export function locatorFromChunkRow(row: Record<string, unknown>): PhilChunkLocator | undefined {
  const out: PhilChunkLocator = {};
  const sourceKind = typeof row.source_kind === 'string' ? row.source_kind : '';
  const sourceId = typeof row.source_id === 'string' ? row.source_id : '';
  if (sourceKind === 'workspace_file' && sourceId.length > 0) out.fileId = sourceId;
  const meta =
    row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : {};
  if (Number.isSafeInteger(meta.page) && Number(meta.page) > 0) out.page = Number(meta.page);
  if (typeof meta.cell === 'string' && meta.cell.length > 0) out.cell = meta.cell;
  if (typeof meta.sheet === 'string' && meta.sheet.length > 0) out.sheet = meta.sheet;
  if (
    typeof meta.source_revision === 'string' &&
    /^sha256:[a-f0-9]{64}$/.test(meta.source_revision)
  )
    out.revision = meta.source_revision;
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Args to the org port's top-k read. The tenant scope is CONSTRUCTION-TIME. */
export interface OrgRetrievalArgs {
  /** The text to ground (the model's plain-language lookup). */
  query: string;
  /** Requested hit count; clamped into [1, ORG_KNOWLEDGE_CAPS.topKMax]. */
  k: number;
}

/**
 * The org-knowledge retrieval seam. FAIL-SOFT BY CONTRACT: any failure (embed, RPC,
 * shape) returns `[]`, NEVER throws into the turn. TENANT-SCOPED BY CONSTRUCTION:
 * the real port closes over the membership-verified nonprofitId (the load-bearing
 * isolation seam, since the service-role client bypasses RLS); no caller-supplied
 * org id exists on this surface.
 */
/** Args to the port's passage read: an anchor chunk and a window on each side. */
export interface OrgPassageArgs {
  /** A `phil_knowledge_chunks.id` the turn already retrieved (the anchor). */
  chunkId: string;
  /** Chunks before the anchor in the same document, 0 to `passageWindowMax`. */
  before: number;
  /** Chunks after the anchor in the same document, 0 to `passageWindowMax`. */
  after: number;
}

export interface OrgKnowledgePort {
  topK(args: OrgRetrievalArgs): Promise<OrgChunkHit[]>;
  /**
   * OPTIONAL progressive disclosure (MF3): the anchor chunk plus its neighbors
   * in the same document, in chunk order, scoped to the port's tenant. The
   * deployable port implements it; a fake that omits it simply offers no
   * `open_passage` tool. Fail-soft: an unknown anchor yields [].
   */
  neighbors?(args: OrgPassageArgs): Promise<OrgChunkHit[]>;
}

/** Clamp a passage window into `[0, passageWindowMax]`; non-finite falls back to 1. */
export function clampPassageWindow(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(ORG_KNOWLEDGE_CAPS.passageWindowMax, Math.max(0, Math.floor(n)));
}

/** The typed `chunk` citation for one hit (the row-addressable reference). */
export function orgChunkCitation(hit: OrgChunkHit): Extract<PhilV3Citation, { kind: 'chunk' }> {
  return {
    kind: 'chunk',
    chunkId: hit.chunkId,
    score: hit.score,
    ...(hit.locator ? { locator: hit.locator } : {}),
  };
}

/** Bound an org snippet to the context cap without an ellipsis character. */
export function boundOrgSnippet(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > ORG_KNOWLEDGE_CAPS.snippetMax
    ? trimmed.slice(0, ORG_KNOWLEDGE_CAPS.snippetMax)
    : trimmed;
}

/** Clamp a similarity into the citation's [0.01, 1] band; non-finite falls back to 0.01. */
export function clampOrgScore(score: number): number {
  if (!Number.isFinite(score)) return 0.01;
  if (score < 0.01) return 0.01;
  if (score > 1) return 1;
  return score;
}

/** Clamp the requested k into `[1, ORG_KNOWLEDGE_CAPS.topKMax]`; non-finite falls back to the default. */
export function clampOrgTopK(requested: number | undefined): number {
  if (requested === undefined || !Number.isFinite(requested)) return ORG_KNOWLEDGE_CAPS.topK;
  const floored = Math.floor(requested);
  if (floored < 1) return 1;
  if (floored > ORG_KNOWLEDGE_CAPS.topKMax) return ORG_KNOWLEDGE_CAPS.topKMax;
  return floored;
}
