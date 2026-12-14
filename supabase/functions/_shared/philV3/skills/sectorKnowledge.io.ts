/**
 * Phil sector-knowledge typed io + pure helpers (Edge / Deno runtime).
 *
 * The GLOBAL (platform-curated, cross-org) sector corpus's type surface: the
 * counterpart of `assist.io.ts`'s org-chunk retrieval seam, over
 * `phil_sector_knowledge_chunks` + `phil_sector_sources` instead of the
 * tenant-scoped `phil_knowledge_chunks`. Per the `<skill>.io.ts` pattern this
 * module is pure: no I/O, no provider, no DB, no `any`. It declares:
 *   - the sector hit shape (`SectorChunkHit`, carrying the joined source
 *     provenance the `match_phil_sector_chunks` RPC returns),
 *   - the injectable port interface (`SectorKnowledgePort`) and its args, so
 *     tests inject fakes and the real impl lives in
 *     `phil/lib/sectorKnowledgePort.ts` (the house port split),
 *   - the caps (the single edit point), the closed category vocabulary, and
 *   - the pure helpers shared by the assist context, the aware read tool, and
 *     the grant_draft source pack: `sectorSourceLabel` (the human source tag a
 *     snippet is labelled with, e.g. "IRS Pub 1771 (p. 5)"), `sectorCitation`
 *     (the typed `sector` citation for one hit), and the snippet / score bounds.
 *
 * ORG EVIDENCE OUTRANKS SECTOR by construction everywhere this surface is
 * consumed: sector lines are appended AFTER the org chunks in the assist
 * context and the grant_draft pack, and sector hits never rescue an empty org
 * context (they are excluded from the citable-source abstain gates).
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';

// ─── Caps + vocabulary (the single edit point) ──────────────────────────────

/** Bounds that keep sector retrieval bounded regardless of corpus size. */
export const SECTOR_KNOWLEDGE_CAPS = {
  /** Max sector hits one retrieval returns (clamped in the port). */
  topK: 4,
  /** Hard ceiling on any requested k (the RPC also clamps server-side). */
  topKMax: 6,
  /** Snippet truncation length for any sector context line. */
  snippetMax: 480,
  /** Bound on the query text the port forwards (the Voyage helper also clips). */
  queryMax: 4000,
} as const;

/**
 * The closed corpus categories, verbatim from the `phil_sector_sources.category`
 * CHECK constraint. A retrieval may filter to a subset; an empty / omitted list
 * searches the whole corpus.
 */
export const SECTOR_CATEGORIES: readonly string[] = [
  'grant_craft',
  'nofo_patterns',
  'restricted_funds',
  'governance',
  'compliance',
  'donor_relations',
  'community_center_realities',
] as const;

// ─── Hit shape + the injectable port ────────────────────────────────────────

/**
 * One retrieved sector chunk hit, provenance joined in by the RPC so a citation
 * and its display label need no second read. `score` is the real cosine
 * similarity (`1 - cosine_distance`) clamped into the citation's [0.01, 1] band.
 */
export interface SectorChunkHit {
  /** `phil_sector_knowledge_chunks.id`. */
  chunkId: string;
  /** `phil_sector_knowledge_chunks.content_text` (snippet, bounded by the port). */
  contentText: string;
  /** Corpus category (`compliance`, `restricted_funds`, ...). */
  category: string;
  /** Human locator inside the source ('p. 5', 'Subpart E, 200.403'), or ''. */
  documentRef: string;
  /** `phil_sector_sources.name` (e.g. 'IRS Publication 1771'). */
  sourceName: string;
  /** `phil_sector_sources.publisher` (e.g. 'Internal Revenue Service'). */
  sourcePublisher: string;
  /** `phil_sector_sources.url`, or ''. */
  sourceUrl: string;
  /** Real cosine similarity in [0.01, 1]. */
  score: number;
}

/** Args to the sector port's top-k read. GLOBAL corpus: no nonprofit scope. */
export interface SectorRetrievalArgs {
  /** The text to ground (a user question or a NOFO section being drafted). */
  query: string;
  /** Requested hit count; clamped into [1, SECTOR_KNOWLEDGE_CAPS.topKMax]. */
  k: number;
  /** Optional category filter (subset of SECTOR_CATEGORIES). Empty = whole corpus. */
  categories?: readonly string[];
}

/**
 * The sector retrieval seam. FAIL-SOFT BY CONTRACT: any failure (embed, RPC,
 * shape) returns `[]`, NEVER throws into the turn; sector knowledge is an
 * enrichment, so its absence degrades quality, not availability. Bounded.
 */
export interface SectorKnowledgePort {
  topK(args: SectorRetrievalArgs): Promise<SectorChunkHit[]>;
}

// ─── Pure helpers ───────────────────────────────────────────────────────────

/**
 * The human source tag a sector snippet is labelled with in model context, e.g.
 * "IRS Publication 1771 (p. 5)". Falls back to the publisher when the source
 * name is blank, and to a fixed neutral tag when both are. Pure; never throws.
 */
export function sectorSourceLabel(hit: SectorChunkHit): string {
  const name =
    hit.sourceName.trim().length > 0 ? hit.sourceName.trim() : hit.sourcePublisher.trim();
  const base = name.length > 0 ? name : 'Sector source';
  const ref = hit.documentRef.trim();
  return ref.length > 0 ? `${base} (${ref})` : base;
}

/** The typed `sector` citation for one hit (the row-addressable reference). */
export function sectorCitation(hit: SectorChunkHit): Extract<PhilV3Citation, { kind: 'sector' }> {
  const ref = hit.documentRef.trim();
  return ref.length > 0
    ? { kind: 'sector', chunkId: hit.chunkId, score: hit.score, documentRef: ref }
    : { kind: 'sector', chunkId: hit.chunkId, score: hit.score };
}

/** Bound a sector snippet to the context cap without an ellipsis character. */
export function boundSectorSnippet(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > SECTOR_KNOWLEDGE_CAPS.snippetMax
    ? trimmed.slice(0, SECTOR_KNOWLEDGE_CAPS.snippetMax)
    : trimmed;
}

/** Clamp a similarity into the citation's [0.01, 1] band; non-finite falls back to 0.01. */
export function clampSectorScore(score: number): number {
  if (!Number.isFinite(score)) return 0.01;
  if (score < 0.01) return 0.01;
  if (score > 1) return 1;
  return score;
}

/** Clamp the requested k into `[1, SECTOR_KNOWLEDGE_CAPS.topKMax]`; non-finite falls back to the default. */
export function clampSectorTopK(requested: number | undefined): number {
  if (requested === undefined || !Number.isFinite(requested)) return SECTOR_KNOWLEDGE_CAPS.topK;
  const floored = Math.floor(requested);
  if (floored < 1) return 1;
  if (floored > SECTOR_KNOWLEDGE_CAPS.topKMax) return SECTOR_KNOWLEDGE_CAPS.topKMax;
  return floored;
}

/** Keep only known categories (defensive against a free-text model arg). Pure. */
export function normalizeSectorCategories(
  categories: readonly string[] | undefined,
): readonly string[] {
  if (!categories || categories.length === 0) return [];
  return categories.filter((c) => SECTOR_CATEGORIES.includes(c));
}
