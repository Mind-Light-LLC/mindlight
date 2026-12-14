/**
 * Memory-graph rebuild port (Edge / Deno runtime). Build-plan 4.3 + Governed-REALM
 * persistence slice. Reads durable org records, normalizes concrete provenance,
 * derives structural edges via `deriveMemoryGraphEdges`, reconciles live REALM
 * learned edges and reconsolidated structural weights via `reconcileRebuildEdges`,
 * and replaces the org's `phil_memory_graph_edges` set cleanly.
 * Tenant-scoped by `nonprofit_id`, fail-soft on reads, bounded error strings on
 * writes. No cross-runtime import. No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  DEFAULT_GRAPH_DERIVE_CAPS,
  deriveMemoryGraphEdges,
  isGenericPipelineSource,
  reconcileRebuildEdges,
} from './deriver.ts';
import type { DerivedMemoryEdge, MemoryGraphDeriveCaps, MemoryGraphNode } from './types.ts';
import { readString } from '../skills/assist.io.ts';

const REBUILD_READ_CAPS = { memoryEntries: 500, fieldFacts: 500, existingEdges: 2000 } as const;
const SUBJECT_ID_KEYS = ['program_id', 'grant_id', 'opportunity_id', 'campaign_id'] as const;
const RETIRED_MEMORY_STATUSES: ReadonlySet<string> = new Set(['forgotten', 'superseded']);

export interface RebuildGraphResult {
  ok: boolean;
  edgeCount: number;
  reason: string | null;
  skipped?: boolean;
}

export const REBUILD_DEBOUNCE_MS = 5 * 60_000;

function rowsOf(result: { data: unknown; error: unknown }): Array<Record<string, unknown>> {
  return !result.error && Array.isArray(result.data)
    ? (result.data as Array<Record<string, unknown>>)
    : [];
}

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function strOrNull(obj: Record<string, unknown>, key: string): string | null {
  const v = obj[key];
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t.length > 0 ? t : null;
}

function subjectIdsFrom(payload: Record<string, unknown>): string[] {
  const seen = new Set<string>();
  for (const key of SUBJECT_ID_KEYS) {
    const id = strOrNull(payload, key);
    if (id !== null) seen.add(id);
  }
  return [...seen];
}

function resolveMemoryEntrySourceKey(
  row: Record<string, unknown>,
  payload: Record<string, unknown>,
): string | null {
  const assetId = readString(row, 'source_asset_id') || strOrNull(payload, 'source_asset_id');
  if (assetId && !isGenericPipelineSource(assetId)) return `asset:${assetId}`;
  const recordId = strOrNull(payload, 'source_record_id');
  if (recordId && !isGenericPipelineSource(recordId)) return `record:${recordId}`;
  const convId =
    strOrNull(payload, 'conversation_id') ?? (readString(row, 'conversation_id') || null);
  if (convId && !isGenericPipelineSource(convId)) return `conv:${convId}`;
  if (Array.isArray(payload.trail_event_ids) && payload.trail_event_ids.length === 1) {
    const trailId =
      typeof payload.trail_event_ids[0] === 'string' ? payload.trail_event_ids[0].trim() : '';
    if (trailId.length > 0 && !isGenericPipelineSource(trailId)) return `trail:${trailId}`;
  }
  return null;
}

function isLiveMemoryEntryRow(row: Record<string, unknown>, nowMs: number): boolean {
  if (row.valid_to !== undefined && row.valid_to !== null) return false;
  const status = strOrNull(row, 'status');
  if (status !== null && RETIRED_MEMORY_STATUSES.has(status)) return false;
  const expiresAt = strOrNull(row, 'expires_at');
  const expMs = expiresAt !== null ? Date.parse(expiresAt) : NaN;
  return !(Number.isFinite(expMs) && expMs <= nowMs);
}

function memoryEntryToNode(row: Record<string, unknown>): MemoryGraphNode | null {
  const id = readString(row, 'id');
  if (id.length === 0) return null;
  const payload = asObject(row.structured_payload);
  return {
    kind: 'memory_entry',
    id,
    fieldKey: strOrNull(payload, 'field') ?? strOrNull(payload, 'field_key'),
    supersedesId: readString(row, 'supersedes_id') || null,
    sourceKey: resolveMemoryEntrySourceKey(row, payload),
    subjectIds: subjectIdsFrom(payload),
  };
}

function fieldFactToNode(row: Record<string, unknown>): MemoryGraphNode | null {
  const id = readString(row, 'id');
  if (id.length === 0) return null;
  const rawProvSource = strOrNull(asObject(row.provenance), 'source');
  const provSource =
    rawProvSource && !isGenericPipelineSource(rawProvSource) ? rawProvSource : null;
  const recId = readString(row, 'source_record_id');
  return {
    kind: 'field_fact',
    id,
    fieldKey: readString(row, 'field_key') || null,
    supersedesId: null,
    sourceKey: provSource ?? (recId.length > 0 && !isGenericPipelineSource(recId) ? recId : null),
    subjectIds: subjectIdsFrom(asObject(row.value_structured)),
  };
}

function linkFieldFactSupersession(
  fieldFactRows: ReadonlyArray<Record<string, unknown>>,
  nodesById: Map<string, MemoryGraphNode>,
): void {
  for (const row of fieldFactRows) {
    const olderId = readString(row, 'id');
    const newerId = readString(row, 'superseded_by');
    const newer = olderId && newerId ? nodesById.get(newerId) : undefined;
    if (newer && newer.kind === 'field_fact') {
      nodesById.set(newerId, { ...newer, supersedesId: olderId });
    }
  }
}

function edgeToRow(nonprofitId: string, e: DerivedMemoryEdge): Record<string, unknown> {
  return {
    nonprofit_id: nonprofitId,
    src_kind: e.srcKind,
    src_id: e.srcId,
    dst_kind: e.dstKind,
    dst_id: e.dstId,
    edge_type: e.edgeType,
    weight: e.weight,
    metadata: e.metadata,
  };
}

export function createMemoryGraphPort(
  client: SupabaseClient,
  caps: MemoryGraphDeriveCaps = DEFAULT_GRAPH_DERIVE_CAPS,
): { rebuildGraph(nonprofitId: string, opts?: { force?: boolean }): Promise<RebuildGraphResult> } {
  async function newestEdgeMs(nonprofitId: string): Promise<number | null> {
    try {
      const res = await client
        .from('phil_memory_graph_edges')
        .select('created_at')
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(1);
      const raw = rowsOf(res)[0]?.created_at;
      const ms = typeof raw === 'string' ? Date.parse(raw) : NaN;
      return Number.isFinite(ms) ? ms : null;
    } catch {
      return null;
    }
  }

  async function loadExistingEdges(nonprofitId: string): Promise<Array<Record<string, unknown>>> {
    try {
      const res = await client
        .from('phil_memory_graph_edges')
        .select('src_kind, src_id, dst_kind, dst_id, edge_type, weight, metadata, deleted_at')
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(REBUILD_READ_CAPS.existingEdges);
      return rowsOf(res).filter((r) => r.deleted_at === undefined || r.deleted_at === null);
    } catch {
      return [];
    }
  }

  async function loadNodes(nonprofitId: string) {
    const nowMs = Date.now();
    const [memResult, factResult] = await Promise.all([
      client
        .from('phil_memory_entries')
        .select(
          'id, status, expires_at, source_asset_id, conversation_id, structured_payload, supersedes_id, valid_to',
        )
        .eq('nonprofit_id', nonprofitId)
        .is('valid_to', null)
        .order('created_at', { ascending: false })
        .limit(REBUILD_READ_CAPS.memoryEntries),
      client
        .from('nonprofit_field_facts')
        .select(
          'id, field_key, provenance, value_structured, superseded_by, source_record_id, valid_to, deleted_at',
        )
        .eq('nonprofit_id', nonprofitId)
        .is('valid_to', null)
        .order('recorded_at', { ascending: false })
        .limit(REBUILD_READ_CAPS.fieldFacts),
    ]);

    const nodesById = new Map<string, MemoryGraphNode>();
    const liveLearnedKeys = new Set<string>();
    for (const row of rowsOf(memResult)) {
      if (!isLiveMemoryEntryRow(row, nowMs)) continue;
      const node = memoryEntryToNode(row);
      if (node) {
        nodesById.set(node.id, node);
        liveLearnedKeys.add(`memory_entry:${node.id}`);
      }
    }
    const factRows = rowsOf(factResult).filter(
      (r) =>
        (r.valid_to === undefined || r.valid_to === null) &&
        (r.deleted_at === undefined || r.deleted_at === null),
    );
    for (const row of factRows) {
      const node = fieldFactToNode(row);
      if (node) {
        nodesById.set(node.id, node);
        if (readString(row, 'superseded_by').length === 0) {
          liveLearnedKeys.add(`field_fact:${node.id}`);
        }
      }
    }
    linkFieldFactSupersession(factRows, nodesById);
    return { nodes: [...nodesById.values()], liveLearnedKeys };
  }

  async function rebuildGraph(
    nonprofitId: string,
    opts?: { force?: boolean },
  ): Promise<RebuildGraphResult> {
    const id = nonprofitId.trim();
    if (id.length === 0) return { ok: false, edgeCount: 0, reason: 'missing nonprofitId' };

    if (opts?.force !== true) {
      const newest = await newestEdgeMs(id);
      if (newest !== null && Date.now() - newest < REBUILD_DEBOUNCE_MS) {
        return { ok: true, edgeCount: 0, reason: null, skipped: true };
      }
    }

    const [{ nodes, liveLearnedKeys }, existingRows] = await Promise.all([
      loadNodes(id),
      loadExistingEdges(id),
    ]);
    const edges = reconcileRebuildEdges(
      deriveMemoryGraphEdges(nodes, caps),
      existingRows,
      liveLearnedKeys,
    );

    const deleteResult = await client
      .from('phil_memory_graph_edges')
      .delete()
      .eq('nonprofit_id', id);
    if (deleteResult.error) return { ok: false, edgeCount: 0, reason: 'edge clear failed' };
    if (edges.length === 0) return { ok: true, edgeCount: 0, reason: null };

    const insertResult = await client
      .from('phil_memory_graph_edges')
      .insert(edges.map((e) => edgeToRow(id, e)));
    if (insertResult.error) return { ok: false, edgeCount: 0, reason: 'edge insert failed' };
    return { ok: true, edgeCount: edges.length, reason: null };
  }

  return { rebuildGraph };
}
