/**
 * REALM typing for memory writers that do not go through turn capture.
 *
 * Turn capture (`philMemoryTurnCapture.ts`) stamps every row it writes as a REALM
 * cognitive unit: `structured_payload.node_kind`, `keywords`, and the event time
 * bounds when the source is dated. The trail projector, the procedural deriver,
 * the org dossier and web research wrote rows without them, so the hybrid scorer
 * and the graph beam could reach those rows only by recency. This module gives
 * every writer the same deterministic stamp, through the same helper
 * (`resolveMemoryUnitFields`), so a new row from any writer is a first-class unit.
 *
 * Inline embedding is for BACKGROUND writers only (nightly consolidation). A
 * user-facing writer must not wait on a cold embedder (45 to 48 s on SageMaker
 * `BAAI/bge-m3`); it leaves the vector to the nightly embedding sweep. Inline
 * embedding is fail-soft and bounded by a deadline, never changes the model, and
 * never writes a vector without `embedding_model`.
 *
 * Pure apart from the embed call. No `any`. No em dashes.
 */
import { type MemoryNodeKind, resolveMemoryUnitFields } from './philMemoryUnits.ts';
import { embedTextSovereignBatch, resolveSovereignEmbedModel } from './sovereignTextEmbedding.ts';

export interface RealmUnitInput {
  /** The row's `content`: the text the anchors are read from. */
  text: string;
  /** What the row IS, chosen by the writer. Never inferred by a model here. */
  nodeKind: MemoryNodeKind;
  /** Anchor terms the writer knows for certain (names, EINs, publishers). Read first. */
  keywords?: ReadonlyArray<string | null | undefined>;
  eventTimeStart?: string | null;
  eventTimeEnd?: string | null;
}

/** REALM keys to spread into `structured_payload`, the same keys turn capture writes. */
export function realmUnitPayload(input: RealmUnitInput): Record<string, unknown> {
  const raw = (input.keywords ?? []).filter(
    (k): k is string => typeof k === 'string' && k.trim().length > 0,
  );
  const unit = resolveMemoryUnitFields({
    text: input.text,
    importance: 5,
    confidence: 1,
    nodeKind: input.nodeKind,
    keywords: raw,
    eventTimeStart: input.eventTimeStart ?? null,
    eventTimeEnd: input.eventTimeEnd ?? null,
  });
  return {
    node_kind: unit.nodeKind,
    keywords: unit.keywords,
    ...(unit.eventTimeStart ? { event_time_start: unit.eventTimeStart } : {}),
    ...(unit.eventTimeEnd ? { event_time_end: unit.eventTimeEnd } : {}),
  };
}

/** A document embedder: one vector per text, same order. Tests inject a fake. */
export type DocumentEmbedder = (texts: string[]) => Promise<number[][]>;

/**
 * How long a background writer waits for vectors before writing the rows without
 * them. Warm embeds take about 100 ms; a cold one takes 45 to 48 s and would eat
 * the consolidation budget, so a miss is left to the nightly sweep.
 */
export const INLINE_EMBED_DEADLINE_MS = 15_000;

export interface InlineEmbedOptions {
  /** `null` turns inline embedding off. Default: the sovereign document embedder. */
  embed?: DocumentEmbedder | null;
  /** Model stamped next to each vector. Default: `resolveSovereignEmbedModel()`. */
  model?: string;
  deadlineMs?: number;
}

export interface InlineEmbedResult {
  rows: Record<string, unknown>[];
  embedded: number;
}

const defaultEmbedder: DocumentEmbedder = (texts) =>
  embedTextSovereignBatch(texts, { inputType: 'document' });

function isVector(v: unknown): v is number[] {
  return (
    Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'number' && Number.isFinite(x))
  );
}

async function withDeadline<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function resolveModel(explicit: string | undefined): string | null {
  if (explicit?.trim()) return explicit.trim();
  try {
    return resolveSovereignEmbedModel();
  } catch {
    return null;
  }
}

/**
 * Embed each row's `content` in one batch and stamp `embedding` plus
 * `embedding_model`. Returns new row objects; the input is not mutated.
 *
 * FAIL-SOFT: a thrown embed, a missed deadline, a count mismatch or an
 * unresolvable model id returns the rows unchanged, so the insert still happens
 * and the nightly sweep fills the vector later. A row that already carries an
 * embedding is left alone.
 */
export async function embedMemoryRowsInline(
  rows: Record<string, unknown>[],
  opts: InlineEmbedOptions = {},
): Promise<InlineEmbedResult> {
  const embed = opts.embed === undefined ? defaultEmbedder : opts.embed;
  const targets = rows
    .map((row, index) => ({ row, index }))
    .filter(
      ({ row }) =>
        typeof row.content === 'string' && row.content.trim().length > 0 && !row.embedding,
    );
  if (!embed || targets.length === 0) return { rows, embedded: 0 };

  let vectors: number[][] | null = null;
  try {
    const work = embed(targets.map(({ row }) => row.content as string));
    vectors = await withDeadline(work, opts.deadlineMs ?? INLINE_EMBED_DEADLINE_MS);
  } catch {
    vectors = null;
  }
  if (!Array.isArray(vectors) || vectors.length !== targets.length) return { rows, embedded: 0 };
  const model = resolveModel(opts.model);
  if (!model) return { rows, embedded: 0 };

  const out = [...rows];
  let embedded = 0;
  targets.forEach(({ row, index }, i) => {
    const vector = vectors?.[i];
    if (!isVector(vector)) return;
    out[index] = { ...row, embedding: vector, embedding_model: model };
    embedded += 1;
  });
  return { rows: out, embedded };
}
