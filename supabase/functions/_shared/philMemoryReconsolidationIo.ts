/**
 * Supabase I/O and sovereign LLM adapter for REALM memory reconsolidation.
 * Fail-soft by design: database, RPC, or optional sovereign LLM errors increment
 * `reconsolidationErrors` and never fail `phil-grader-worker`. Zero `any`, zero em dashes.
 */
import {
  type MemoryVisibility,
  planSubgraphReconsolidation,
  type ReconsolidationDecision,
  type ReconsolidationEdgeInput,
  type ReconsolidationEdgeType,
  type ReconsolidationMemoryNode,
  updateEdgeWeight,
} from './philMemoryReconsolidation.ts';
import { sovereignChatCompletion } from './sovereignAiTransport.ts';
import { scrubTextForExternalTelemetry } from '../phil-grader-worker/lib/piiScrub.ts';

const TOUCH_ACCESS_MAX_IDS = 50;
const EDGE_CONFLICT_COLUMNS = 'nonprofit_id,src_kind,src_id,dst_kind,dst_id,edge_type';
const VALID_EDGE_TYPES = new Set('same_field|supersedes|same_source|co_subject'.split('|'));
const VALID_ORIGINS = new Set(['structural', 'extracted', 'reconsolidated']);

export type ReconsolidationDbError = { message: string; code?: string };
export type ReconsolidationQueryResult = { data: unknown; error: ReconsolidationDbError | null };

type QRes = PromiseLike<ReconsolidationQueryResult>;
type WRes = PromiseLike<{ error: ReconsolidationDbError | null }>;
type InTail = { in(col: string, vals: readonly string[]): QRes };
type InPair = { in(col: string, vals: readonly string[]): InTail };
type IsNullTail = { is(col: string, val: null): InTail };
type EqBranch = {
  is(col: string, val: null): InPair;
  eq(col: string, val: string): { eq(col: string, val: string): IsNullTail };
};

export interface ReconsolidationDbClient {
  rpc(fn: string, args: Record<string, unknown>): QRes;
  from(table: string): {
    select(cols: string): {
      in(col: string, vals: readonly string[]): QRes;
      eq?(col: string, val: string): EqBranch;
    };
    update?(vals: Record<string, unknown>): {
      eq(col: string, val: string): { eq(col: string, val: string): WRes };
    };
    upsert?(
      vals: Record<string, unknown>[],
      opts: { onConflict: string; ignoreDuplicates?: boolean },
    ): WRes;
  };
}
export type SovereignLlmEndpointConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
};
export type GradedTurnOutcome = {
  turnId: string;
  nonprofitId: string;
  passed: boolean;
  overall: number;
};
export interface ReconsolidationBatchSummary {
  turnsConsidered: number;
  turnsReconsolidated: number;
  edgesAdded: number;
  edgesStrengthened: number;
  edgesWeakened: number;
  memoriesTouched: number;
  reconsolidationErrors: number;
}
export interface ReconsolidateGradedTurnsArgs {
  client: ReconsolidationDbClient;
  gradedTurns: readonly GradedTurnOutcome[];
  completeTopologyAudit?: (prompt: string) => Promise<string | null>;
  llmConfig?: SovereignLlmEndpointConfig;
  llmEnabled?: boolean;
  now?: Date;
}

const asRec = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const toCount = (v: unknown): number =>
  Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : 0;
const normVis = (v: unknown): MemoryVisibility =>
  v === 'team' || v === 'admins' || v === 'private' ? v : 'private';

function parseIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.filter((v): v is string => {
    const ok = typeof v === 'string' && Boolean(v.trim()) && !seen.has(v);
    if (ok) seen.add(v);
    return ok;
  });
}

/** Optional OpenAI-compatible sovereign topology audit call (Gemma 4 stack). */
export function createSovereignTopologyAuditor(
  cfg: SovereignLlmEndpointConfig,
): (prompt: string) => Promise<string | null> {
  return async (prompt: string): Promise<string | null> => {
    try {
      const sys = 'Audit recalled nonprofit memory subgraphs; output strict REALM JSON only.';
      const usr = scrubTextForExternalTelemetry(prompt).text;
      const env = (k: string): string | undefined =>
        k === 'PHIL_OPENAI_BASE_URL' ? cfg.baseUrl : Deno.env.get(k);
      const res = await sovereignChatCompletion({
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: usr },
        ],
        modelId: cfg.model,
        temperature: 0,
        maxOutputTokens: 1024,
        jsonMode: true,
        hipaaOrConfidentialMode: true,
        apiKey: cfg.apiKey,
        timeoutMs: cfg.timeoutMs,
        env,
      });
      return res.text || null;
    } catch {
      return null;
    }
  };
}

function buildUpdatedMeta(
  prevMeta: Record<string, unknown> | null | undefined,
  d: ReconsolidationDecision,
  nowIso: string,
): Record<string, unknown> {
  const prev = prevMeta ?? {};
  const o = prev.origin;
  const origin = typeof o === 'string' && VALID_ORIGINS.has(o) ? o : 'reconsolidated';
  const desc =
    typeof prev.description === 'string' && prev.description ? prev.description : d.description;
  return {
    ...prev,
    origin,
    layer: typeof prev.layer === 'string' ? prev.layer : d.layer,
    predicate: typeof prev.predicate === 'string' ? prev.predicate : d.predicate,
    description: desc.slice(0, 240),
    visibility_floor: d.visibilityFloor,
    co_activation_count: toCount(prev.co_activation_count) + (d.action === 'strengthen' ? 1 : 0),
    noise_count: toCount(prev.noise_count) + (d.action === 'weaken' ? 1 : 0),
    last_reconsolidated_at: nowIso,
  };
}

function buildAddedRow(
  nonprofitId: string,
  d: ReconsolidationDecision,
  nowIso: string,
): Record<string, unknown> {
  return {
    nonprofit_id: nonprofitId,
    src_kind: 'memory_entry',
    src_id: d.srcId,
    dst_kind: 'memory_entry',
    dst_id: d.dstId,
    edge_type: 'co_subject',
    weight: updateEdgeWeight('add', 0, d.confidence),
    deleted_at: null,
    metadata: {
      origin: 'reconsolidated',
      layer: d.layer,
      predicate: d.predicate,
      description: d.description.slice(0, 240),
      visibility_floor: d.visibilityFloor,
      co_activation_count: 1,
      noise_count: 0,
      last_reconsolidated_at: nowIso,
    },
  };
}

function parseMemoryNodes(
  raw: unknown,
  nonprofitId: string,
  recalledSet: Set<string>,
): ReconsolidationMemoryNode[] {
  const nodes: ReconsolidationMemoryNode[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const er = asRec(item);
    if (!er || typeof er.id !== 'string' || typeof er.content !== 'string') continue;
    if (er.nonprofit_id !== nonprofitId || !recalledSet.has(er.id) || er.valid_to != null) continue;
    if (er.status !== 'active' && er.status !== 'approved') continue;
    const profileId = typeof er.profile_id === 'string' ? er.profile_id : null;
    nodes.push({ id: er.id, content: er.content, visibility: normVis(er.visibility), profileId });
  }
  return nodes;
}

function parseGraphEdges(raw: unknown, loadedSet: Set<string>): ReconsolidationEdgeInput[] {
  const edges: ReconsolidationEdgeInput[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const gr = asRec(item);
    const [id, srcId, dstId] = [gr?.id, gr?.src_id, gr?.dst_id];
    const et = typeof gr?.edge_type === 'string' ? gr.edge_type : '';
    if (!gr || typeof id !== 'string' || typeof srcId !== 'string' || typeof dstId !== 'string')
      continue;
    if (!loadedSet.has(srcId) || !loadedSet.has(dstId) || !VALID_EDGE_TYPES.has(et)) continue;
    const weight = Number.isFinite(Number(gr.weight)) ? Number(gr.weight) : 0.5;
    const edgeType = et as ReconsolidationEdgeType;
    const metadata = asRec(gr.metadata);
    edges.push({ id, srcId, dstId, edgeType, weight, metadata });
  }
  return edges;
}

export async function reconsolidateGradedTurns(
  args: ReconsolidateGradedTurnsArgs,
): Promise<ReconsolidationBatchSummary> {
  const s: ReconsolidationBatchSummary = {
    turnsConsidered: 0,
    turnsReconsolidated: 0,
    edgesAdded: 0,
    edgesStrengthened: 0,
    edgesWeakened: 0,
    memoriesTouched: 0,
    reconsolidationErrors: 0,
  };
  const outcomeById = new Map(args.gradedTurns.map((g) => [g.turnId, g]));
  const turnIds = [...outcomeById.keys()].filter(Boolean);
  if (turnIds.length === 0) return s;

  const nowIso = (args.now ?? new Date()).toISOString();
  const llmAud =
    args.llmEnabled === true && args.llmConfig?.apiKey
      ? createSovereignTopologyAuditor(args.llmConfig)
      : undefined;
  const auditor = args.completeTopologyAudit ?? llmAud;

  let rawTurns: unknown[] = [];
  try {
    const res = await args.client
      .from('phil_turns')
      .select('id, nonprofit_id, question, answer, verify_stats, turn_metrics')
      .in('id', turnIds);
    if (res.error) {
      s.reconsolidationErrors += 1;
      return s;
    }
    rawTurns = Array.isArray(res.data) ? res.data : [];
  } catch {
    s.reconsolidationErrors += 1;
    return s;
  }

  for (const rawTurn of rawTurns) {
    const row = asRec(rawTurn);
    const out = typeof row?.id === 'string' ? outcomeById.get(row.id) : undefined;
    if (!row || !out || row.nonprofit_id !== out.nonprofitId) continue;
    const metrics = asRec(row.turn_metrics);
    const recalledIds = parseIds(metrics?.recalledMemoryIds);
    if (recalledIds.length === 0) continue;
    s.turnsConsidered += 1;

    try {
      const memSel = args.client
        .from('phil_memory_entries')
        .select('id, nonprofit_id, content, visibility, profile_id, status, valid_to');
      const edgeSel = args.client
        .from('phil_memory_graph_edges')
        .select('id, src_kind, src_id, dst_kind, dst_id, edge_type, weight, metadata');
      if (typeof memSel.eq !== 'function' || typeof edgeSel.eq !== 'function') continue;

      const entriesRes = await memSel
        .eq('nonprofit_id', out.nonprofitId)
        .is('valid_to', null)
        .in('status', ['active', 'approved'])
        .in('id', recalledIds);
      if (entriesRes.error) {
        s.reconsolidationErrors += 1;
        continue;
      }
      const nodes = parseMemoryNodes(entriesRes.data, out.nonprofitId, new Set(recalledIds));
      if (nodes.length === 0) continue;

      const loadedIds = nodes.map((n) => n.id);
      const edgesRes = await edgeSel
        .eq('nonprofit_id', out.nonprofitId)
        .eq('src_kind', 'memory_entry')
        .eq('dst_kind', 'memory_entry')
        .is('deleted_at', null)
        .in('src_id', loadedIds);
      if (edgesRes.error) {
        s.reconsolidationErrors += 1;
        continue;
      }

      const edges = parseGraphEdges(edgesRes.data, new Set(loadedIds));
      const vs = asRec(row.verify_stats);
      const rawSr = vs?.stripRatio;
      const stripRatio = typeof rawSr === 'number' && Number.isFinite(rawSr) ? rawSr : null;
      const question = typeof row.question === 'string' ? row.question : null;
      const answer = typeof row.answer === 'string' ? row.answer : null;
      const activatedEdgeIds = parseIds(metrics?.activatedEdgeIds);
      const plan = await planSubgraphReconsolidation({
        question,
        answer,
        passed: out.passed,
        overallScore: out.overall,
        stripRatio,
        activatedEdgeIds,
        nodes,
        edges,
        completeTopologyAudit: auditor,
      });

      const edgeById = new Map(edges.map((e) => [e.id, e]));
      const edgesTable = args.client.from('phil_memory_graph_edges');
      const addRows: Record<string, unknown>[] = [];
      for (const d of plan.decisions) {
        if (d.action === 'add') {
          addRows.push(buildAddedRow(out.nonprofitId, d, nowIso));
          continue;
        }
        const t = d.edgeId ? edgeById.get(d.edgeId) : undefined;
        if (!t || t.edgeType === 'supersedes' || typeof edgesTable.update !== 'function') continue;
        const body = {
          weight: updateEdgeWeight(d.action, t.weight, d.confidence),
          metadata: buildUpdatedMeta(t.metadata, d, nowIso),
        };
        const uq = edgesTable.update(body).eq('nonprofit_id', out.nonprofitId);
        const updRes = await uq.eq('id', t.id);
        if (updRes.error) s.reconsolidationErrors += 1;
        else if (d.action === 'strengthen') s.edgesStrengthened += 1;
        else s.edgesWeakened += 1;
      }

      if (addRows.length > 0 && typeof edgesTable.upsert === 'function') {
        const addRes = await edgesTable.upsert(addRows, { onConflict: EDGE_CONFLICT_COLUMNS });
        if (addRes.error) s.reconsolidationErrors += 1;
        else s.edgesAdded += addRows.length;
      }

      const utilizedIds = plan.utilizedIds.slice(0, TOUCH_ACCESS_MAX_IDS);
      if (utilizedIds.length > 0) {
        const p = { p_nonprofit_id: out.nonprofitId, p_ids: utilizedIds };
        const touchRes = await args.client.rpc('phil_memory_touch_access', p);
        const n = typeof touchRes.data === 'number' ? touchRes.data : utilizedIds.length;
        if (touchRes.error) s.reconsolidationErrors += 1;
        else s.memoriesTouched += n;
      }
      s.turnsReconsolidated += 1;
    } catch {
      s.reconsolidationErrors += 1;
    }
  }
  return s;
}
