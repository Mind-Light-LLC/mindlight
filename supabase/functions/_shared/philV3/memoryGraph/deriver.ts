/**
 * Phil memory-graph PURE deriver and Governed-REALM edge reconciliation
 * (Edge / Deno runtime). Build-plan 4.3.
 *
 * Deterministic over normalized `MemoryGraphNode` records with NO LLM, NO I/O,
 * NO DB, NO clock, NO randomness, NO `any`, NO em dashes. Structural edges stamp
 * `origin: 'structural'`, `layer: 'structural'`, `predicate: edgeType`.
 */

import type {
  DerivedMemoryEdge,
  MemoryEdgeMetadataValue,
  MemoryEdgeType,
  MemoryGraphDeriveCaps,
  MemoryGraphNode,
  MemoryNodeKind,
} from './types.ts';

/** Default derivation caps. The single tunable edit point for the graph blast radius. */
export const DEFAULT_GRAPH_DERIVE_CAPS: MemoryGraphDeriveCaps = {
  maxEdgesPerNode: 8,
  maxEdgesTotal: 500,
} as const;

/** Fixed structural weight per edge type. Constants ONLY; never tier/payment/partner. */
export const EDGE_TYPE_WEIGHT: Readonly<Record<MemoryEdgeType, number>> = {
  supersedes: 1,
  same_field: 0.7,
  co_subject: 0.6,
  same_source: 0.5,
} as const;

const GENERIC_PIPELINE_SOURCES: ReadonlySet<string> = new Set(
  [
    'conversation_turn_capture nightly_consolidation system_consolidation trail_derived',
    'trail_projector trail_projection trail_procedure procedural_deriver phil',
    'phil-memory-consolidation scout inferred extracted admin_edit user manual',
    'model_turn_capture turn_capture',
  ]
    .join(' ')
    .split(' '),
);
const VALID_NODE_KINDS: ReadonlySet<string> = new Set(['memory_entry', 'field_fact']);
const VALID_EDGE_TYPES: ReadonlySet<string> = new Set(Object.keys(EDGE_TYPE_WEIGHT));
const VISIBILITY_FLOORS: ReadonlySet<string> = new Set(['team', 'admins', 'private']);

/** True when `raw` names a generic pipeline/system writer rather than concrete provenance. */
export function isGenericPipelineSource(raw: string): boolean {
  const normalized = raw.trim().toLowerCase();
  if (normalized.length === 0 || GENERIC_PIPELINE_SOURCES.has(normalized)) return true;
  return (
    normalized.startsWith('phil-ops.') ||
    normalized.startsWith('phil.') ||
    normalized.startsWith(`phil-${'v3'}.`)
  );
}

const EDGE_TYPE_RANK: Readonly<Record<MemoryEdgeType, number>> = {
  supersedes: 0,
  same_field: 1,
  co_subject: 2,
  same_source: 3,
} as const;

const nodeKey = (kind: MemoryNodeKind, id: string): string => `${kind}:${id}`;
const edgeKey = (e: DerivedMemoryEdge): string =>
  `${e.srcKind}:${e.srcId}|${e.dstKind}:${e.dstId}|${e.edgeType}`;
const cleanKey = (value: string | null | undefined): string | null => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
};
const cleanSourceKey = (value: string | null | undefined): string | null => {
  const cleaned = cleanKey(value);
  return cleaned !== null && !isGenericPipelineSource(cleaned) ? cleaned : null;
};

function compareEdges(a: DerivedMemoryEdge, b: DerivedMemoryEdge): number {
  const ra = EDGE_TYPE_RANK[a.edgeType];
  const rb = EDGE_TYPE_RANK[b.edgeType];
  if (ra !== rb) return ra - rb;
  const sa = nodeKey(a.srcKind, a.srcId);
  const sb = nodeKey(b.srcKind, b.srcId);
  if (sa !== sb) return sa < sb ? -1 : 1;
  const da = nodeKey(a.dstKind, a.dstId);
  const db = nodeKey(b.dstKind, b.dstId);
  if (da !== db) return da < db ? -1 : 1;
  return a.edgeType < b.edgeType ? -1 : a.edgeType > b.edgeType ? 1 : 0;
}

function makeEdge(
  src: MemoryGraphNode,
  dst: MemoryGraphNode,
  edgeType: MemoryEdgeType,
  detail: Record<string, MemoryEdgeMetadataValue>,
): DerivedMemoryEdge {
  return {
    srcKind: src.kind,
    srcId: src.id,
    dstKind: dst.kind,
    dstId: dst.id,
    edgeType,
    weight: EDGE_TYPE_WEIGHT[edgeType],
    metadata: { origin: 'structural', layer: 'structural', predicate: edgeType, ...detail },
  };
}

function pushSymmetric(
  out: DerivedMemoryEdge[],
  a: MemoryGraphNode,
  b: MemoryGraphNode,
  edgeType: MemoryEdgeType,
  detail: Record<string, MemoryEdgeMetadataValue>,
): void {
  if (nodeKey(a.kind, a.id) === nodeKey(b.kind, b.id)) return;
  out.push(makeEdge(a, b, edgeType, detail));
  out.push(makeEdge(b, a, edgeType, detail));
}

function groupByKey(
  nodes: readonly MemoryGraphNode[],
  keyOf: (n: MemoryGraphNode) => string | null,
): Map<string, MemoryGraphNode[]> {
  const buckets = new Map<string, MemoryGraphNode[]>();
  for (const n of nodes) {
    const k = keyOf(n);
    if (k === null) continue;
    const bucket = buckets.get(k);
    if (bucket) bucket.push(n);
    else buckets.set(k, [n]);
  }
  return buckets;
}

function pairBucket(
  out: DerivedMemoryEdge[],
  bucket: readonly MemoryGraphNode[],
  edgeType: MemoryEdgeType,
  metadataKey: string,
  metadataValue: string,
): void {
  for (let i = 0; i < bucket.length; i += 1) {
    for (let j = i + 1; j < bucket.length; j += 1) {
      pushSymmetric(out, bucket[i], bucket[j], edgeType, { [metadataKey]: metadataValue });
    }
  }
}

function deriveSameField(nodes: readonly MemoryGraphNode[], out: DerivedMemoryEdge[]): void {
  for (const [fieldKey, bucket] of groupByKey(nodes, (n) => cleanKey(n.fieldKey))) {
    if (bucket.length >= 2) pairBucket(out, bucket, 'same_field', 'field_key', fieldKey);
  }
}

function deriveSameSource(nodes: readonly MemoryGraphNode[], out: DerivedMemoryEdge[]): void {
  for (const [sourceKey, bucket] of groupByKey(nodes, (n) => cleanSourceKey(n.sourceKey))) {
    if (bucket.length >= 2) pairBucket(out, bucket, 'same_source', 'source', sourceKey);
  }
}

function deriveCoSubject(nodes: readonly MemoryGraphNode[], out: DerivedMemoryEdge[]): void {
  const buckets = new Map<string, MemoryGraphNode[]>();
  for (const n of nodes) {
    const seen = new Set<string>();
    for (const raw of n.subjectIds ?? []) {
      const id = cleanKey(raw);
      if (id === null || seen.has(id)) continue;
      seen.add(id);
      const bucket = buckets.get(id);
      if (bucket) bucket.push(n);
      else buckets.set(id, [n]);
    }
  }
  for (const [subjectId, bucket] of buckets) {
    if (bucket.length >= 2) pairBucket(out, bucket, 'co_subject', 'subject_id', subjectId);
  }
}

function deriveSupersedes(nodes: readonly MemoryGraphNode[], out: DerivedMemoryEdge[]): void {
  const byId = new Map<string, MemoryGraphNode>();
  for (const n of nodes) byId.set(n.id, n);
  for (const n of nodes) {
    const target = cleanKey(n.supersedesId);
    const older = target && target !== n.id ? byId.get(target) : undefined;
    if (older && target) out.push(makeEdge(n, older, 'supersedes', { supersedes_id: target }));
  }
}

function dedupEdges(edges: readonly DerivedMemoryEdge[]): DerivedMemoryEdge[] {
  const seen = new Set<string>();
  const out: DerivedMemoryEdge[] = [];
  for (const e of edges) {
    const k = edgeKey(e);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(e);
    }
  }
  return out;
}

function applyCaps(
  edges: readonly DerivedMemoryEdge[],
  caps: MemoryGraphDeriveCaps,
): DerivedMemoryEdge[] {
  const sorted = [...edges].sort(compareEdges);
  const perNode = new Map<string, number>();
  const capped: DerivedMemoryEdge[] = [];
  for (const e of sorted) {
    if (capped.length >= caps.maxEdgesTotal) break;
    const src = nodeKey(e.srcKind, e.srcId);
    const count = perNode.get(src) ?? 0;
    if (count >= caps.maxEdgesPerNode) continue;
    perNode.set(src, count + 1);
    capped.push(e);
  }
  return capped;
}

/** PURE derivation of deterministic structural memory-graph edges. */
export function deriveMemoryGraphEdges(
  nodes: readonly MemoryGraphNode[],
  caps: MemoryGraphDeriveCaps = DEFAULT_GRAPH_DERIVE_CAPS,
): DerivedMemoryEdge[] {
  if (nodes.length < 2) return [];
  const raw: DerivedMemoryEdge[] = [];
  deriveSupersedes(nodes, raw);
  deriveSameField(nodes, raw);
  deriveCoSubject(nodes, raw);
  deriveSameSource(nodes, raw);
  return applyCaps(dedupEdges(raw), caps);
}

function finiteNumber(raw: unknown): number | null {
  const n =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim().length > 0
        ? Number(raw)
        : NaN;
  return Number.isFinite(n) ? n : null;
}

function clampWeight(raw: unknown, fallback: number): number {
  const n = finiteNumber(raw);
  return n !== null ? Math.min(1, Math.max(0, n)) : fallback;
}

function scalarMetadataOf(raw: Record<string, unknown>): Record<string, MemoryEdgeMetadataValue> {
  const out: Record<string, MemoryEdgeMetadataValue> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' || typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

function copyReconsolidationFields(
  base: Record<string, MemoryEdgeMetadataValue>,
  prior: Record<string, unknown>,
): Record<string, MemoryEdgeMetadataValue> {
  const next: Record<string, MemoryEdgeMetadataValue> = { ...base };
  for (const k of ['co_activation_count', 'noise_count'] as const) {
    const v = prior[k];
    if (typeof v === 'number' && Number.isFinite(v)) next[k] = v;
    else if (typeof v === 'string' && v.trim().length > 0) next[k] = v.trim();
  }
  const reconAt = cleanKey(prior.last_reconsolidated_at as string | undefined);
  if (reconAt !== null) next.last_reconsolidated_at = reconAt;
  const desc = cleanKey(prior.description as string | undefined);
  if (desc !== null) next.description = desc;
  const floor = cleanKey(prior.visibility_floor as string | undefined);
  if (floor !== null && VISIBILITY_FLOORS.has(floor)) next.visibility_floor = floor;
  return next;
}

/**
 * Pure Governed-REALM reconciliation across a rebuild: keeps `extracted` and
 * `reconsolidated` edges whose endpoints remain live, carries forward reconsolidated
 * structural weights/counters, and lets learned edges win on duplicate unique keys.
 */
export function reconcileRebuildEdges(
  derived: readonly DerivedMemoryEdge[],
  existingRows: ReadonlyArray<Record<string, unknown>>,
  liveLearnedKeys: ReadonlySet<string>,
): DerivedMemoryEdge[] {
  const learnedByKey = new Map<string, DerivedMemoryEdge>();
  const reconByKey = new Map<string, { weight: number; meta: Record<string, unknown> }>();

  for (const row of existingRows) {
    const srcKind = cleanKey(row.src_kind as string | undefined) ?? '';
    const srcId = cleanKey(row.src_id as string | undefined) ?? '';
    const dstKind = cleanKey(row.dst_kind as string | undefined) ?? '';
    const dstId = cleanKey(row.dst_id as string | undefined) ?? '';
    const edgeType = cleanKey(row.edge_type as string | undefined) ?? '';
    const srcKey = `${srcKind}:${srcId}`;
    const dstKey = `${dstKind}:${dstId}`;
    if (
      !VALID_NODE_KINDS.has(srcKind) ||
      !VALID_NODE_KINDS.has(dstKind) ||
      !VALID_EDGE_TYPES.has(edgeType) ||
      !srcId ||
      !dstId ||
      srcKey === dstKey
    ) {
      continue;
    }
    const typedType = edgeType as MemoryEdgeType;
    const key = `${srcKey}|${dstKey}|${edgeType}`;
    const meta =
      typeof row.metadata === 'object' && row.metadata !== null && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {};
    const origin = cleanKey(meta.origin as string | undefined);
    const hasRecon =
      cleanKey(meta.last_reconsolidated_at as string | undefined) !== null ||
      (finiteNumber(meta.co_activation_count) ?? 0) > 0 ||
      (finiteNumber(meta.noise_count) ?? 0) > 0;

    if (origin === 'extracted' || origin === 'reconsolidated') {
      if (liveLearnedKeys.has(srcKey) && liveLearnedKeys.has(dstKey) && !learnedByKey.has(key)) {
        learnedByKey.set(key, {
          srcKind: srcKind as MemoryNodeKind,
          srcId,
          dstKind: dstKind as MemoryNodeKind,
          dstId,
          edgeType: typedType,
          weight: clampWeight(row.weight, EDGE_TYPE_WEIGHT[typedType]),
          metadata: scalarMetadataOf(meta),
        });
      }
    } else if (!reconByKey.has(key) && hasRecon) {
      reconByKey.set(key, { weight: clampWeight(row.weight, EDGE_TYPE_WEIGHT[typedType]), meta });
    }
  }

  const keptStructural: DerivedMemoryEdge[] = [];
  for (const d of derived) {
    const key = edgeKey(d);
    if (learnedByKey.has(key)) continue;
    const prior = reconByKey.get(key);
    keptStructural.push(
      prior
        ? {
            ...d,
            weight: prior.weight,
            metadata: copyReconsolidationFields(d.metadata, prior.meta),
          }
        : d,
    );
  }
  return [...learnedByKey.values(), ...keptStructural];
}
