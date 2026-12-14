/**
 * Phil memory embedding sweep (`_shared/philMemoryEmbeddingSweep.ts`).
 *
 * Every recall-eligible `phil_memory_entries` row must carry a vector from the ONE
 * embedding model the query side uses, or the REALM hybrid scorer, the ANN RPC and the
 * graph beam cannot see it. Several writers insert without a vector (trail projector,
 * dossier and web research writers, procedural deriver) and the embedded writers drop
 * the vector fail-soft when the endpoint is cold. This sweep is the single retry point:
 * it finds live rows (`active`, `approved`, `candidate`; not `working`) whose vector is
 * missing or was written by a different model, embeds their content with the current
 * model, and writes `embedding` + `embedding_model` back.
 *
 * Safety:
 *   - Optimistic: each update matches `id` AND the `entity_version` it read, so a row
 *     edited between read and write is left for the next run, never overwritten.
 *   - Embedding-only update: `content`, `structured_payload` and `status` never change,
 *     so the quota and content-bytes triggers do not fire.
 *   - Bounded by `limit` rows and a wall-clock `budgetMs`; a batch whose vectors come
 *     back short or the wrong width is skipped whole.
 *   - `dryRun` reads and counts only.
 *
 * Strict Deno TypeScript. No `any`. No em dashes.
 */
import {
  DEFAULT_SOVEREIGN_EMBED_DIMENSION,
  embedTextSovereignBatch,
  resolveSovereignEmbedModel,
} from './sovereignTextEmbedding.ts';

/** The table the sweep repairs. */
const MEMORY_TABLE = 'phil_memory_entries' as const;

/** Statuses recall or capture conflict checks read vectors from. */
const SWEEP_STATUSES: readonly string[] = ['active', 'approved', 'candidate'] as const;

/** Per-conversation scratch state; excluded from recall, so never embedded. */
const EXCLUDED_MEMORY_TYPE = 'working' as const;

/** Default and hard caps. */
const DEFAULT_SWEEP_LIMIT = 200;
const MAX_SWEEP_LIMIT = 1000;
const DEFAULT_SWEEP_BATCH = 16;
const DEFAULT_SWEEP_BUDGET_MS = 90_000;

/** One row the sweep read. */
export interface SweepRow {
  id: string;
  nonprofit_id: string;
  content: string;
  entity_version: number | null;
  embedding_model: string | null;
  has_embedding: boolean;
}

/** The narrow storage surface the sweep needs (tests inject a fake). */
export interface EmbeddingSweepStore {
  /** Rows needing a vector from `model`, oldest first, at most `limit`. */
  listRowsNeedingEmbedding(args: {
    model: string;
    limit: number;
    nonprofitId: string | null;
  }): Promise<SweepRow[]>;
  /** Write the vector; true when exactly the read version was updated. */
  writeEmbedding(args: {
    id: string;
    nonprofitId: string;
    entityVersion: number | null;
    embedding: number[];
    model: string;
  }): Promise<boolean>;
}

interface EmbeddingSweepOptions {
  store: EmbeddingSweepStore;
  /** Document embedder (tests inject a fake). Default: the sovereign batch path. */
  embedTexts?: (texts: string[]) => Promise<number[][]>;
  /** The model id stamped on rows. Default: `resolveSovereignEmbedModel()`. */
  model?: string;
  /** Expected vector width. Default: the sovereign default (1024). */
  dimension?: number;
  nonprofitId?: string | null;
  limit?: number;
  batchSize?: number;
  budgetMs?: number;
  dryRun?: boolean;
  /** Clock seam (tests pin it). */
  now?: () => number;
}

interface EmbeddingSweepResult {
  model: string;
  dryRun: boolean;
  scanned: number;
  missing: number;
  wrongModel: number;
  embedded: number;
  conflicted: number;
  failed: number;
  skippedEmpty: number;
  outOfBudget: number;
  errors: string[];
}

const MAX_REPORTED_ERRORS = 20;

function clampInt(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function isUsableVector(vec: unknown, dimension: number): vec is number[] {
  return (
    Array.isArray(vec) &&
    vec.length === dimension &&
    vec.every((v) => typeof v === 'number' && Number.isFinite(v))
  );
}

function errorText(err: unknown): string {
  if (err instanceof Error && err.message) return err.message.slice(0, 200);
  if (typeof err === 'string') return err.slice(0, 200);
  if (typeof err === 'object' && err !== null) {
    const message = (err as { message?: unknown }).message;
    if (typeof message === 'string') return message.slice(0, 200);
  }
  return 'unknown error';
}

function pushError(result: EmbeddingSweepResult, message: string): void {
  if (result.errors.length < MAX_REPORTED_ERRORS) result.errors.push(message);
}

/** Run one bounded sweep. Never throws; failures are counted and reported. */
export async function runMemoryEmbeddingSweep(
  opts: EmbeddingSweepOptions,
): Promise<EmbeddingSweepResult> {
  const model = (opts.model ?? resolveSovereignEmbedModel()).trim();
  const dimension = opts.dimension ?? DEFAULT_SOVEREIGN_EMBED_DIMENSION;
  const limit = clampInt(opts.limit, 1, MAX_SWEEP_LIMIT, DEFAULT_SWEEP_LIMIT);
  const batchSize = clampInt(opts.batchSize, 1, 64, DEFAULT_SWEEP_BATCH);
  const budgetMs = clampInt(opts.budgetMs, 1_000, 600_000, DEFAULT_SWEEP_BUDGET_MS);
  const now = opts.now ?? (() => Date.now());
  const embedTexts =
    opts.embedTexts ??
    ((texts: string[]) => embedTextSovereignBatch(texts, { model, inputType: 'document' }));
  const dryRun = opts.dryRun === true;

  const result: EmbeddingSweepResult = {
    model,
    dryRun,
    scanned: 0,
    missing: 0,
    wrongModel: 0,
    embedded: 0,
    conflicted: 0,
    failed: 0,
    skippedEmpty: 0,
    outOfBudget: 0,
    errors: [],
  };
  if (model.length === 0) {
    pushError(result, 'no embedding model resolved');
    return result;
  }

  let rows: SweepRow[];
  try {
    rows = await opts.store.listRowsNeedingEmbedding({
      model,
      limit,
      nonprofitId: opts.nonprofitId ?? null,
    });
  } catch (err) {
    pushError(result, `list: ${errorText(err)}`);
    return result;
  }

  result.scanned = rows.length;
  const work: SweepRow[] = [];
  for (const row of rows) {
    if (row.has_embedding) result.wrongModel += 1;
    else result.missing += 1;
    if (row.content.trim().length === 0) {
      result.skippedEmpty += 1;
      continue;
    }
    work.push(row);
  }
  if (dryRun) return result;

  const startedAt = now();
  for (let i = 0; i < work.length; i += batchSize) {
    if (now() - startedAt > budgetMs) {
      result.outOfBudget += work.length - i;
      break;
    }
    const batch = work.slice(i, i + batchSize);
    let vectors: number[][];
    try {
      vectors = await embedTexts(batch.map((row) => row.content));
    } catch (err) {
      result.failed += batch.length;
      pushError(result, `embed: ${errorText(err)}`);
      continue;
    }
    if (
      !Array.isArray(vectors) ||
      vectors.length !== batch.length ||
      !vectors.every((vec) => isUsableVector(vec, dimension))
    ) {
      result.failed += batch.length;
      pushError(result, `embed: expected ${batch.length} vectors of width ${dimension}`);
      continue;
    }
    for (let j = 0; j < batch.length; j += 1) {
      const row = batch[j];
      try {
        const wrote = await opts.store.writeEmbedding({
          id: row.id,
          nonprofitId: row.nonprofit_id,
          entityVersion: row.entity_version,
          embedding: vectors[j],
          model,
        });
        if (wrote) result.embedded += 1;
        else result.conflicted += 1;
      } catch (err) {
        result.failed += 1;
        pushError(result, `write ${row.id}: ${errorText(err)}`);
      }
    }
  }
  return result;
}

/** The structural slice of a supabase-js filter builder the live store calls. */
export interface SweepFilterChain extends PromiseLike<{ data: unknown; error: unknown }> {
  eq(column: string, value: unknown): SweepFilterChain;
  neq(column: string, value: unknown): SweepFilterChain;
  is(column: string, value: null): SweepFilterChain;
  in(column: string, values: readonly unknown[]): SweepFilterChain;
  or(filter: string): SweepFilterChain;
  order(column: string, opts: { ascending: boolean }): SweepFilterChain;
  limit(count: number): SweepFilterChain;
  select(columns: string): SweepFilterChain;
}

/** The structural slice of a supabase-js client the live store calls. */
export interface SweepDbClient {
  from(table: string): {
    select(columns: string): SweepFilterChain;
    update(values: Record<string, unknown>): SweepFilterChain;
  };
}

/** Quote a value for a PostgREST `or()` filter. */
function postgrestQuoted(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** The PostgREST `or()` filter for "no vector, or a vector from another model". */
export function needsEmbeddingFilter(model: string): string {
  return `embedding.is.null,embedding_model.is.null,embedding_model.neq.${postgrestQuoted(model)}`;
}

/** The live store over a service-role client. */
export function createLiveEmbeddingSweepStore(client: SweepDbClient): EmbeddingSweepStore {
  return {
    async listRowsNeedingEmbedding({ model, limit, nonprofitId }) {
      let query = client
        .from(MEMORY_TABLE)
        .select('id, nonprofit_id, content, entity_version, embedding_model, has_vec:embedding')
        .is('valid_to', null)
        .in('status', SWEEP_STATUSES)
        .neq('memory_type', EXCLUDED_MEMORY_TYPE)
        .or(needsEmbeddingFilter(model));
      if (nonprofitId) query = query.eq('nonprofit_id', nonprofitId);
      const { data, error } = await query.order('created_at', { ascending: true }).limit(limit);
      if (error) throw new Error(errorText(error));
      const raw = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
      return raw.flatMap((r): SweepRow[] =>
        typeof r.id === 'string' && typeof r.nonprofit_id === 'string'
          ? [
              {
                id: r.id,
                nonprofit_id: r.nonprofit_id,
                content: typeof r.content === 'string' ? r.content : '',
                entity_version: typeof r.entity_version === 'number' ? r.entity_version : null,
                embedding_model: typeof r.embedding_model === 'string' ? r.embedding_model : null,
                has_embedding: r.has_vec !== null && r.has_vec !== undefined,
              },
            ]
          : [],
      );
    },
    async writeEmbedding({ id, nonprofitId, entityVersion, embedding, model }) {
      let query = client
        .from(MEMORY_TABLE)
        .update({ embedding: JSON.stringify(embedding), embedding_model: model })
        .eq('id', id)
        .eq('nonprofit_id', nonprofitId);
      query =
        entityVersion === null
          ? query.is('entity_version', null)
          : query.eq('entity_version', entityVersion);
      const { data, error } = await query.select('id');
      if (error) throw new Error(errorText(error));
      return Array.isArray(data) && data.length === 1;
    },
  };
}
