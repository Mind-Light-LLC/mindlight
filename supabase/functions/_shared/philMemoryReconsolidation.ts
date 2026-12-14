/**
 * Governed REALM Section 3.4 (arXiv:2609.16053) closed-loop local topology
 * reconsolidation engine for Phil organizational memory subgraphs.
 * Pure module: zero I/O, zero network, zero `any`, zero em dashes.
 */
import { scrubTextForExternalTelemetry } from '../phil-grader-worker/lib/piiScrub.ts';

export const W_MIN = 0.1;
const MAX_DESC_CHARS = 240;
const MAX_ADDED_EDGES = 6;

export type ReconsolidationAction = 'add' | 'strengthen' | 'weaken';
export type MemoryVisibility = 'team' | 'admins' | 'private';
export type ReconsolidationEdgeType = 'same_field' | 'supersedes' | 'same_source' | 'co_subject';
export type ReconsolidationEdgeLayer =
  'structural' | 'logical' | 'causal' | 'taxonomic' | 'associative';
export type ReconsolidationEdgePredicate =
  | 'supersedes'
  | 'same_field'
  | 'co_subject'
  | 'same_source'
  | 'constrains'
  | 'verifies'
  | 'implies'
  | 'contradicts'
  | 'enables'
  | 'triggers'
  | 'results_in'
  | 'precedes'
  | 'comprises'
  | 'summarizes'
  | 'contextualizes'
  | 'correlates';

export type ReconsolidationMemoryNode = {
  id: string;
  content: string;
  visibility: MemoryVisibility;
  profileId: string | null;
};
export type ReconsolidationEdgeInput = {
  id: string;
  srcId: string;
  dstId: string;
  edgeType: ReconsolidationEdgeType;
  weight: number;
  metadata?: Record<string, unknown> | null;
};
export interface ReconsolidationDecision {
  srcId: string;
  dstId: string;
  action: ReconsolidationAction;
  edgeId?: string;
  layer: ReconsolidationEdgeLayer;
  predicate: ReconsolidationEdgePredicate;
  description: string;
  confidence: number;
  visibilityFloor: MemoryVisibility;
}
export interface ReconsolidationPlan {
  topic: string;
  mode: 'llm' | 'deterministic';
  goldSupportingIds: string[];
  supportingAssociatedIds: string[];
  misleadingIds: string[];
  utilizedIds: string[];
  decisions: ReconsolidationDecision[];
}
export interface SubgraphReconsolidationInput {
  question: string | null;
  answer: string | null;
  passed: boolean;
  overallScore?: number | null;
  stripRatio?: number | null;
  activatedEdgeIds?: readonly string[] | null;
  nodes: readonly ReconsolidationMemoryNode[];
  edges: readonly ReconsolidationEdgeInput[];
  completeTopologyAudit?: (prompt: string) => Promise<string | null>;
}

type LayerPred = [ReconsolidationEdgeLayer, ReconsolidationEdgePredicate];
type NodePair = [ReconsolidationMemoryNode, ReconsolidationMemoryNode];
type DecArgs = [NodePair, ReconsolidationAction, number, string, LayerPred, string?];

const VALID_LAYERS = new Set('structural|logical|causal|taxonomic|associative'.split('|'));
const P1 = 'supersedes|same_field|co_subject|same_source|constrains|verifies|implies|contradicts';
const P2 = 'enables|triggers|results_in|precedes|comprises|summarizes|contextualizes|correlates';
const VALID_PREDS = new Set(`${P1}|${P2}`.split('|'));
const VIS_RANK: Record<MemoryVisibility, number> = { team: 0, admins: 1, private: 2 };
const SW1 = 'the and for with that this from what when where which who whom whose why how are was';
const SW2 = 'were been being have has had does did will would could should shall may might must';
const SW3 = 'can our your their into about over under after before between through during also';
const SW4 =
  'just only very more most some such than then them they there here these those please right now';
const STOPWORDS = new Set(`${SW1} ${SW2} ${SW3} ${SW4}`.split(' '));

const normVis = (v: string): MemoryVisibility =>
  v === 'team' || v === 'admins' || v === 'private' ? v : 'private';
const pairKey = (a: string, b: string): string => (a < b ? `${a}:${b}` : `${b}:${a}`);
const scrub = (s: string | null | undefined, cap: number): string =>
  scrubTextForExternalTelemetry(s).text.trim().slice(0, cap);
const isNeg = (passed: boolean, sr?: number | null): boolean =>
  passed === false || (typeof sr === 'number' && sr > 0.5);
const countOverlap = (a: Set<string>, b: Set<string>): number =>
  [...a].filter((t) => b.has(t)).length;

export function resolveEdgeVisibilityFloor(
  a: Pick<ReconsolidationMemoryNode, 'visibility'>,
  b: Pick<ReconsolidationMemoryNode, 'visibility'>,
): MemoryVisibility {
  const [va, vb] = [normVis(a.visibility), normVis(b.visibility)];
  return VIS_RANK[va] >= VIS_RANK[vb] ? va : vb;
}

export function canLinkMemoryNodes(
  a: Pick<ReconsolidationMemoryNode, 'visibility' | 'profileId'> & { id?: string },
  b: Pick<ReconsolidationMemoryNode, 'visibility' | 'profileId'> & { id?: string },
): boolean {
  if (a.id !== undefined && b.id !== undefined && a.id === b.id) return false;
  const bothPriv = normVis(a.visibility) === 'private' && normVis(b.visibility) === 'private';
  return !(bothPriv && a.profileId !== null && b.profileId !== null && a.profileId !== b.profileId);
}

/** REALM Section 3.4 bounded weight update rounded to 4 decimal places. */
export function updateEdgeWeight(
  action: ReconsolidationAction,
  currentWeight: number,
  confidence: number,
): number {
  const wb = Math.max(W_MIN, Math.min(1, Number.isFinite(currentWeight) ? currentWeight : W_MIN));
  const c = Math.max(0, Math.min(1, Number.isFinite(confidence) ? confidence : 0));
  const delta = action === 'strengthen' ? (1 - wb) * c : -(wb - W_MIN) * c;
  const raw = action === 'add' ? 0.8 * c : wb + delta;
  return Math.round(Math.max(W_MIN, Math.min(1, raw)) * 10_000) / 10_000;
}

function extractTokens(text: string | null | undefined): Set<string> {
  const out = new Set<string>();
  for (const w of String(text ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)) {
    if (!w || STOPWORDS.has(w) || (w.length < 3 && !/^\d{2,}$/.test(w))) continue;
    const ies = w.length > 5 && w.endsWith('ies');
    const plural = !ies && w.length > 4 && w.endsWith('s') && !/(?:ss|us|is)$/.test(w);
    out.add(ies ? `${w.slice(0, -3)}y` : plural ? w.slice(0, -1) : w);
  }
  return out;
}

const asLp = (l: unknown, p: unknown): LayerPred => [
  typeof l === 'string' && VALID_LAYERS.has(l) ? (l as ReconsolidationEdgeLayer) : 'associative',
  typeof p === 'string' && p !== 'supersedes' && VALID_PREDS.has(p)
    ? (p as ReconsolidationEdgePredicate)
    : 'contextualizes',
];

function mkDec(args: DecArgs): ReconsolidationDecision {
  const [[src, dst], action, confidence, desc, [layer, predicate], edgeId] = args;
  const visibilityFloor = resolveEdgeVisibilityFloor(src, dst);
  const description = scrub(desc, MAX_DESC_CHARS);
  return {
    srcId: src.id,
    dstId: dst.id,
    action,
    ...(edgeId ? { edgeId } : {}),
    layer,
    predicate,
    description,
    confidence,
    visibilityFloor,
  };
}

function mkPlan(
  rawTopic: string,
  mode: 'llm' | 'deterministic',
  [goldSupportingIds, supportingAssociatedIds, misleadingIds]: [string[], string[], string[]],
  decisions: ReconsolidationDecision[],
): ReconsolidationPlan {
  const topic = scrub(rawTopic, MAX_DESC_CHARS) || 'turn_reconsolidation';
  const utilizedIds = [...goldSupportingIds, ...supportingAssociatedIds];
  return {
    topic,
    mode,
    goldSupportingIds,
    supportingAssociatedIds,
    misleadingIds,
    utilizedIds,
    decisions,
  };
}

export function buildTopologyAuditPrompt(input: SubgraphReconsolidationInput): string {
  const nodes = input.nodes.map((n) => `- ${n.id} [${n.visibility}]: ${scrub(n.content, 320)}`);
  const edges = input.edges
    .filter((e) => e.edgeType !== 'supersedes')
    .map((e) => `- ${e.id}: ${e.srcId} -> ${e.dstId} (${e.edgeType}, w=${e.weight})`);
  return [
    'Audit the recalled organizational memory subgraph for this turn (REALM Prompt D.7).',
    `Turn status: passed=${input.passed}, stripRatio=${input.stripRatio ?? 'null'}.`,
    'Never mutate node text. Never touch supersedes edges. Return ONLY compact JSON:',
    '{"topic":"...","gold_supporting_node_ids":[],"supporting_associated_node_ids":[],"misleading_node_ids":[],"decisions":[{"src_id":"","dst_id":"","action":"add|strengthen|weaken","edge_id":"","layer":"logical|causal|taxonomic|associative","predicate":"contextualizes|verifies|correlates","description":"","confidence":0.75}]}',
    `QUESTION:\n${scrub(input.question, 2000)}`,
    `ANSWER:\n${scrub(input.answer, 4000)}`,
    `NODES:\n${nodes.join('\n')}`,
    `EDGES:\n${edges.join('\n') || '(none)'}`,
  ].join('\n\n');
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : raw;
  const [s, e] = [body.indexOf('{'), body.lastIndexOf('}')];
  if (s === -1 || e <= s) return null;
  try {
    const p: unknown = JSON.parse(body.slice(s, e + 1));
    return p && typeof p === 'object' && !Array.isArray(p) ? (p as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function parseTopologyAuditResponse(
  rawText: string,
  ctx: Pick<SubgraphReconsolidationInput, 'passed' | 'stripRatio' | 'nodes' | 'edges'>,
): ReconsolidationPlan | null {
  const json = extractJsonObject(rawText);
  if (!json) return null;
  const nodeById = new Map(ctx.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const takeIds = (val: unknown): string[] =>
    !Array.isArray(val)
      ? []
      : val.filter((v): v is string => {
          const ok = typeof v === 'string' && nodeById.has(v) && !seen.has(v);
          if (ok) seen.add(v);
          return ok;
        });
  const gold = takeIds(json.gold_supporting_node_ids ?? json.goldSupportingIds);
  const assoc = takeIds(json.supporting_associated_node_ids ?? json.supportingAssociatedIds);
  const misleading = takeIds(json.misleading_node_ids ?? json.misleadingIds);
  const neg = isNeg(ctx.passed, ctx.stripRatio);
  const decisions: ReconsolidationDecision[] = [];
  for (const item of Array.isArray(json.decisions) ? json.decisions : []) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const src = nodeById.get(typeof rec.src_id === 'string' ? rec.src_id : String(rec.srcId ?? ''));
    const dst = nodeById.get(typeof rec.dst_id === 'string' ? rec.dst_id : String(rec.dstId ?? ''));
    const act = rec.action;
    if (act !== 'add' && act !== 'strengthen' && act !== 'weaken') continue;
    if ((neg && act !== 'weaken') || !src || !dst || !canLinkMemoryNodes(src, dst)) continue;
    const rawEid = rec.edge_id ?? rec.edgeId;
    const eid = typeof rawEid === 'string' ? rawEid : undefined;
    const edge = ctx.edges.find(
      (e) => (eid && e.id === eid) || (e.srcId === src.id && e.dstId === dst.id),
    );
    if (edge?.edgeType === 'supersedes' || (act !== 'add' && !edge) || (act === 'add' && edge))
      continue;
    const rawConf = Number(rec.confidence);
    const conf = Math.max(0, Math.min(1, Number.isFinite(rawConf) ? rawConf : 0.6));
    const desc = typeof rec.description === 'string' ? rec.description : 'Reconsolidated link';
    decisions.push(mkDec([[src, dst], act, conf, desc, asLp(rec.layer, rec.predicate), edge?.id]));
  }
  const topic = typeof json.topic === 'string' ? json.topic : 'turn_reconsolidation';
  const buckets: [string[], string[], string[]] = neg
    ? [[], [...gold, ...assoc], misleading]
    : [gold, assoc, misleading];
  return mkPlan(topic, 'llm', buckets, decisions);
}

export function deriveDeterministicReconsolidation(
  input: SubgraphReconsolidationInput,
): ReconsolidationPlan {
  const nodeById = new Map(input.nodes.map((n) => [n.id, n]));
  const [qTokens, aTokens] = [extractTokens(input.question), extractTokens(input.answer)];
  const neg = isNeg(input.passed, input.stripRatio);
  const pos = input.passed === true && (input.stripRatio == null || input.stripRatio <= 0.25);
  const [gold, assoc, misleading]: [string[], string[], string[]] = [[], [], []];
  const aRatioById = new Map<string, number>();
  for (const n of input.nodes) {
    const tokens = extractTokens(n.content);
    const denom = Math.max(1, tokens.size);
    const [aHits, qHits] = [countOverlap(tokens, aTokens), countOverlap(tokens, qTokens)];
    const [aRatio, qRatio] = [aHits / denom, qHits / denom];
    aRatioById.set(n.id, aRatio);
    const isGold = pos && (aHits >= 2 || aRatio >= 0.25 || (tokens.size <= 3 && aHits >= 1));
    const isAssoc =
      qHits >= 2 || qRatio >= 0.25 || aHits >= 2 || (aHits + qHits >= 1 && aRatio + qRatio >= 0.2);
    if (isGold) gold.push(n.id);
    else if (isAssoc) assoc.push(n.id);
    else misleading.push(n.id);
  }
  const [goldSet, assocSet, misSet] = [new Set(gold), new Set(assoc), new Set(misleading)];
  const actSet = new Set(input.activatedEdgeIds ?? []);
  const decisions: ReconsolidationDecision[] = [];
  const linked = new Set<string>();
  for (const e of input.edges) {
    linked.add(pairKey(e.srcId, e.dstId));
    const [src, dst] = [nodeById.get(e.srcId), nodeById.get(e.dstId)];
    if (e.edgeType === 'supersedes' || !src || !dst || !canLinkMemoryNodes(src, dst)) continue;
    const lp = asLp(e.metadata?.layer, e.metadata?.predicate);
    const touchesMis = misSet.has(src.id) || misSet.has(dst.id);
    const minAns = Math.min(aRatioById.get(src.id) ?? 0, aRatioById.get(dst.id) ?? 0);
    const coUsed =
      (goldSet.has(src.id) && (goldSet.has(dst.id) || assocSet.has(dst.id))) ||
      (goldSet.has(dst.id) && assocSet.has(src.id));
    if (neg && (touchesMis || (actSet.has(e.id) && minAns < 0.35))) {
      decisions.push(mkDec([[src, dst], 'weaken', 0.4, 'Weakened low-overlap edge.', lp, e.id]));
    } else if (!neg && touchesMis) {
      decisions.push(mkDec([[src, dst], 'weaken', pos ? 0.6 : 0.45, 'Weakened link.', lp, e.id]));
    } else if (pos && coUsed) {
      const conf = goldSet.has(src.id) && goldSet.has(dst.id) ? 0.75 : 0.55;
      decisions.push(mkDec([[src, dst], 'strengthen', conf, 'Strengthened link.', lp, e.id]));
    }
  }
  if (pos && gold.length >= 2) {
    const top = gold.slice(0, 4);
    const addLp: LayerPred =
      input.stripRatio === 0 ? ['logical', 'verifies'] : ['associative', 'contextualizes'];
    let added = 0;
    for (let i = 0; i < top.length && added < MAX_ADDED_EDGES; i += 1) {
      for (let j = i + 1; j < top.length && added < MAX_ADDED_EDGES; j += 1) {
        const src = nodeById.get(top[i]);
        const dst = nodeById.get(top[j]);
        const key = pairKey(top[i], top[j]);
        if (!src || !dst || linked.has(key) || !canLinkMemoryNodes(src, dst)) continue;
        linked.add(key);
        added += 1;
        decisions.push(mkDec([[src, dst], 'add', 0.75, 'Verified co-supporting link.', addLp]));
      }
    }
  }
  const t = input.question ?? 'turn_reconsolidation';
  return mkPlan(t, 'deterministic', [gold, assoc, misleading], decisions);
}

export async function planSubgraphReconsolidation(
  input: SubgraphReconsolidationInput,
): Promise<ReconsolidationPlan> {
  if (input.nodes.length === 0) return mkPlan('empty_subgraph', 'deterministic', [[], [], []], []);
  if (input.completeTopologyAudit) {
    try {
      const raw = await input.completeTopologyAudit(buildTopologyAuditPrompt(input));
      const parsed =
        typeof raw === 'string' && raw.trim() ? parseTopologyAuditResponse(raw, input) : null;
      if (parsed !== null) return parsed;
    } catch {
      // Deterministic fallback on audit error.
    }
  }
  return deriveDeterministicReconsolidation(input);
}
