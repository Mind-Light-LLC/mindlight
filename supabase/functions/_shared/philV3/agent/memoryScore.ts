/**
 * Phil memory recall scoring math (Edge / Deno runtime).
 *
 * PURE ranking helpers for scored memory retrieval (activate-phil-org-memory-runtime
 * story 2, the Stanford Generative Agents shape): each candidate memory row scores
 *
 *   score = w_recency * recency + w_importance * importance + w_relevance * relevance
 *
 * with every component normalized into [0, 1]:
 *   - recency    : rank-normalized time decay over THIS candidate set (newest 1,
 *     oldest 0; a single row or a zero time range is neutral 0.5, no divide-by-zero).
 *   - importance : the 1..10 write-time durability score mapped to [0, 1]; a NULL
 *     (un-scored legacy row) maps to the neutral 0.5.
 *   - relevance  : cosine similarity of the query embedding vs the row embedding,
 *     clamped to [0, 1] (max(0, cos)). A row with no embedding contributes 0 (it can
 *     still surface on recency + importance); it is never dropped for lacking a vector.
 *
 * Pinned rows keep their pinned-first precedence ABOVE the score (a tie-break the
 * ranking never overrides), matching today's recall contract.
 *
 * Weight resolution: env-first (`PHIL_MEMORY_W_RECENCY` / `_IMPORTANCE` / `_RELEVANCE`)
 * with ~equal defaults, defensively re-normalized to sum to 1 so a partial or
 * inconsistent override can never skew the scale.
 *
 * This module has NO I/O, NO DB, NO provider. The fail-soft "recency-only when no
 * query embedding" branch lives in the CALLER (the port short-circuits to today's
 * ordering rather than calling into scoring at all); `orderMemoryCandidates` itself
 * also degrades per-row (missing embedding = relevance 0). No `any`. No em dashes.
 */

/** The three component weights (resolved to sum to 1). */
export interface MemoryScoreWeights {
  recency: number;
  importance: number;
  relevance: number;
}

/** Roughly equal defaults (spec resolved decision e). */
export const DEFAULT_MEMORY_SCORE_WEIGHTS: MemoryScoreWeights = {
  recency: 0.34,
  importance: 0.33,
  relevance: 0.33,
} as const;

/** Env var names for the weight overrides (server-side, never VITE_-prefixed). */
export const MEMORY_WEIGHT_ENV_KEYS = {
  recency: 'PHIL_MEMORY_W_RECENCY',
  importance: 'PHIL_MEMORY_W_IMPORTANCE',
  relevance: 'PHIL_MEMORY_W_RELEVANCE',
} as const;

/** Env reader seam (tests inject a fake). Mirrors awareRunnerPort's EnvGetter. */
export type MemoryEnvGetter = (key: string) => string | undefined;

/**
 * One scorable candidate row, already scope-filtered by the caller. `observedAtMs`
 * is the recency instant (observed_at, falling back to created_at) in epoch ms, or
 * null when neither parses; `importance` is the raw 1..10 column (null = un-scored);
 * `embedding` is the row vector or null (pre-backfill / capped rows).
 */
export interface MemoryScoreCandidate {
  pinned: boolean;
  observedAtMs: number | null;
  importance: number | null;
  embedding: readonly number[] | null;
}

/** Neutral component value for a missing / degenerate signal. */
const NEUTRAL = 0.5;

/**
 * Normalize one recency instant against the candidate set's [oldest, newest] range.
 * Newest maps to 1, oldest to 0; a zero range (single row, identical stamps) or a
 * null instant is the neutral 0.5. Pure; never throws.
 */
export function normalizeRecency(
  observedAtMs: number | null,
  oldestMs: number,
  newestMs: number,
): number {
  if (observedAtMs === null || !Number.isFinite(observedAtMs)) return NEUTRAL;
  const range = newestMs - oldestMs;
  if (!Number.isFinite(range) || range <= 0) return NEUTRAL;
  const normalized = (observedAtMs - oldestMs) / range;
  if (normalized < 0) return 0;
  if (normalized > 1) return 1;
  return normalized;
}

/** Map the 1..10 importance to [0, 1]; NULL (un-scored) is the neutral 0.5. */
export function normalizeImportance(importance: number | null): number {
  if (importance === null || !Number.isFinite(importance)) return NEUTRAL;
  const clamped = Math.min(10, Math.max(1, importance));
  return (clamped - 1) / 9;
}

/**
 * Cosine similarity of two vectors, clamped to [0, 1] (max(0, cos)). A missing,
 * empty, or length-mismatched pair contributes 0 (no relevance signal, never an
 * error). Pure; never throws.
 */
export function cosineRelevance(
  query: readonly number[] | null,
  row: readonly number[] | null,
): number {
  if (!query || !row || query.length === 0 || query.length !== row.length) return 0;
  let dot = 0;
  let qNorm = 0;
  let rNorm = 0;
  for (let i = 0; i < query.length; i += 1) {
    const q = query[i];
    const r = row[i];
    if (!Number.isFinite(q) || !Number.isFinite(r)) return 0;
    dot += q * r;
    qNorm += q * q;
    rNorm += r * r;
  }
  if (qNorm <= 0 || rNorm <= 0) return 0;
  const cos = dot / (Math.sqrt(qNorm) * Math.sqrt(rNorm));
  if (!Number.isFinite(cos) || cos <= 0) return 0;
  return cos > 1 ? 1 : cos;
}

/** The weighted sum over pre-normalized [0, 1] components. Pure. */
export function scoreMemory(
  components: { recency: number; importance: number; relevance: number },
  weights: MemoryScoreWeights,
): number {
  return (
    weights.recency * components.recency +
    weights.importance * components.importance +
    weights.relevance * components.relevance
  );
}

/** Parse one weight env value; null when absent / non-numeric / negative. */
function parseWeight(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const value = Number(raw.trim());
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

/**
 * Resolve the score weights from env with the ~equal defaults, then defensively
 * normalize the trio to sum to 1 (a partial override can never skew the scale; an
 * all-zero override falls back to the defaults). Pure given the injected reader.
 */
export function resolveMemoryScoreWeights(env: MemoryEnvGetter): MemoryScoreWeights {
  const resolved: MemoryScoreWeights = {
    recency:
      parseWeight(env(MEMORY_WEIGHT_ENV_KEYS.recency)) ?? DEFAULT_MEMORY_SCORE_WEIGHTS.recency,
    importance:
      parseWeight(env(MEMORY_WEIGHT_ENV_KEYS.importance)) ??
      DEFAULT_MEMORY_SCORE_WEIGHTS.importance,
    relevance:
      parseWeight(env(MEMORY_WEIGHT_ENV_KEYS.relevance)) ?? DEFAULT_MEMORY_SCORE_WEIGHTS.relevance,
  };
  const sum = resolved.recency + resolved.importance + resolved.relevance;
  if (!Number.isFinite(sum) || sum <= 0) return { ...DEFAULT_MEMORY_SCORE_WEIGHTS };
  return {
    recency: resolved.recency / sum,
    importance: resolved.importance / sum,
    relevance: resolved.relevance / sum,
  };
}

/**
 * Order the candidate indexes by `pinned DESC` then weighted `score DESC` (ties keep
 * the incoming order, which the caller seeds as today's recency order, so equal-score
 * rows degrade to the proven behavior). Returns the indexes into `candidates` in
 * selection order; the caller slices its own limit. Pure; never throws.
 */
export function orderMemoryCandidates(
  candidates: readonly MemoryScoreCandidate[],
  queryEmbedding: readonly number[],
  weights: MemoryScoreWeights,
): number[] {
  const instants = candidates
    .map((c) => c.observedAtMs)
    .filter((ms): ms is number => ms !== null && Number.isFinite(ms));
  const oldestMs = instants.length > 0 ? Math.min(...instants) : 0;
  const newestMs = instants.length > 0 ? Math.max(...instants) : 0;

  const scored = candidates.map((candidate, index) => ({
    index,
    pinned: candidate.pinned,
    score: scoreMemory(
      {
        recency: normalizeRecency(candidate.observedAtMs, oldestMs, newestMs),
        importance: normalizeImportance(candidate.importance),
        relevance: cosineRelevance(queryEmbedding, candidate.embedding),
      },
      weights,
    ),
  }));

  scored.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.score !== b.score) return b.score - a.score;
    return a.index - b.index;
  });
  return scored.map((s) => s.index);
}
