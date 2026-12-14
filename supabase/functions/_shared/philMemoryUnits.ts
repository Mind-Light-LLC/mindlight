/**
 * Multi-granularity cognitive unit extraction and initial neighborhood graph edges
 * (REALM Section 3.2: entity, event, episode, fact + Algorithm 1 bounded neighborhood).
 * Pure helpers never throw; `writeExtractedMemoryEdges` is fail-soft. No `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { normalizeSubject } from './philMemoryConflict.ts';
import { cosineRelevance } from './philV3/agent/memoryScore.ts';

export type MemoryNodeKind = 'entity' | 'event' | 'episode' | 'fact';
export type ExtractedEdgeLayer = 'associative' | 'causal' | 'logical';
export type ExtractedEdgePredicate = 'contextualizes' | 'precedes' | 'correlates';
export type ExtractedEdgeMeta = {
  origin: 'extracted';
  layer: ExtractedEdgeLayer;
  predicate: ExtractedEdgePredicate;
  description: string;
};

export const MAX_ANCHOR_KEYWORDS = 5;
export const MAX_INITIAL_BATCH_EDGES = 4;
export const EXTRACTED_EDGE_WEIGHT = 0.6;
export const NEIGHBOR_SIM_MIN = 0.72;
export const NEIGHBOR_SIM_MAX = 0.92;

const NODE_KINDS = new Set<MemoryNodeKind>(['entity', 'event', 'episode', 'fact']);
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DT_RE =
  /^(\d{4}-\d{2}-\d{2})[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:?\d{2})?$/i;
const EXPLICIT_DATE_RE =
  /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4})\b/i;
const DATE_SPAN_RE =
  /\b(?:from\s+\S+[\s\S]{0,40}\bto\b|between\s+\S+[\s\S]{0,40}\band\b|\d{4}-\d{2}-\d{2}\s*(?:to|through)\s*\d{4}-\d{2}-\d{2})\b/i;
const EVENT_VERB_RE =
  /\b(?:met|hosted|submitted|filed|launched|completed|attended|conducted|held|signed|awarded|disbursed|convened|visited|opened|closed|happened|occurred|ran|delivered|executed)\b/i;
const CAUSAL_CUE_RE =
  /\b(?:because|therefore|after|following|triggered|resulted\s+in|led\s+to|so\s+that|consequently)\b/i;
const STOP_WORDS =
  'the and for from with that this into over under below above weekly monthly every staff board team user assistant none program organization when where their have been';
const STOPWORDS = new Set(STOP_WORDS.split(' '));
const ANCHOR_PATTERNS = [
  /\$\d[\d,]*(?:\.\d{1,2})?[kmb]?|\b\d{1,3}(?:\.\d+)?%\s*(?:ami|fpl)\b|\b\d{1,3}(?:\.\d+)?%/gi,
  /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}|fy\s?\d{2,4})\b/gi,
  /\b[A-Z]{2,8}\d*\b/g,
  /\b[A-Z][a-zA-Z0-9]+(?:\s+[A-Z][a-zA-Z0-9]+)+\b/g,
];

export interface CapturedFact {
  text: string;
  importance: number;
  confidence: number;
  subject?: string | null;
  nodeKind?: MemoryNodeKind;
  keywords?: string[];
  eventTimeStart?: string | null;
  eventTimeEnd?: string | null;
}
export interface RecentMemoryNeighbor {
  id: string;
  subject?: string | null;
  keywords?: readonly string[];
  embedding?: readonly number[] | null;
}
export interface BatchMemoryNode extends RecentMemoryNeighbor {
  text: string;
  nodeKind: MemoryNodeKind;
  keywords: readonly string[];
  eventTimeStart?: string | null;
  eventTimeEnd?: string | null;
  conversationId?: string | null;
}
export interface ExtractedMemoryEdge {
  srcKind: 'memory_entry';
  srcId: string;
  dstKind: 'memory_entry';
  dstId: string;
  edgeType: 'co_subject';
  weight: number;
  metadata: ExtractedEdgeMeta;
}
export interface DeriveEdgesOpts {
  recentNeighbors?: readonly RecentMemoryNeighbor[];
  supersededIds?: ReadonlySet<string>;
  maxEdges?: number;
  maxSim?: number;
}
type EdgeTuple = [string, string, ExtractedEdgeLayer, ExtractedEdgePredicate, string];
type NodeKindInput = Pick<CapturedFact, 'text' | 'nodeKind' | 'eventTimeStart' | 'eventTimeEnd'>;

const isKind = (v: unknown): v is MemoryNodeKind =>
  typeof v === 'string' && NODE_KINDS.has(v as MemoryNodeKind);
const clampImp = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(10, Math.max(1, Math.round(v))) : 5;
const clampConf = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.55;
const sharedKw = (a: readonly string[], b: readonly string[] = []): string | null => {
  const setB = new Set(b.map((k) => k.toLowerCase()));
  return a.find((kw) => setB.has(kw.toLowerCase()))?.toLowerCase() ?? null;
};

function isValidCalendarDate(datePart: string): boolean {
  if (!DATE_ONLY_RE.test(datePart)) return false;
  const d = new Date(`${datePart}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === datePart;
}
export function parseEventTimeBound(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  if (isValidCalendarDate(t)) return t;
  const m = ISO_DT_RE.exec(t);
  const norm = t.replace(' ', 'T');
  return m && isValidCalendarDate(m[1]) && Number.isFinite(Date.parse(norm)) ? norm : null;
}
export const memoryTypeForNodeKind = (kind: MemoryNodeKind): 'episodic' | 'semantic' =>
  kind === 'event' || kind === 'episode' ? 'episodic' : 'semantic';

export function inferMemoryNodeKind(fact: NodeKindInput): MemoryNodeKind {
  if (isKind(fact.nodeKind)) return fact.nodeKind;
  const s = parseEventTimeBound(fact.eventTimeStart);
  const e = parseEventTimeBound(fact.eventTimeEnd);
  if (s && e && s !== e) return 'episode';
  if (s || e) return 'event';
  if (EXPLICIT_DATE_RE.test(fact.text) && EVENT_VERB_RE.test(fact.text)) {
    return DATE_SPAN_RE.test(fact.text) ? 'episode' : 'event';
  }
  return 'fact';
}

function collectTokens(rawKeywords: unknown, text?: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (raw: string): void => {
    const s = raw.trim().replace(/^[^A-Za-z0-9$#]+|[^A-Za-z0-9%]+$/g, '');
    const noPrep = s.replace(/^(?:the|in|on|at|from|for|by|to)\s+/i, '');
    const c = noPrep.replace(/\s+/g, ' ').toLowerCase();
    if (out.length >= MAX_ANCHOR_KEYWORDS || c.length < 2 || c.length > 64) return;
    if (!STOPWORDS.has(c) && !seen.has(c)) (seen.add(c), out.push(c));
  };
  if (Array.isArray(rawKeywords)) for (const k of rawKeywords) if (typeof k === 'string') push(k);
  if (text) for (const re of ANCHOR_PATTERNS) for (const m of text.matchAll(re)) push(m[0]);
  return out;
}
export const extractAnchorKeywords = (text: string, rawKeywords?: unknown): string[] =>
  collectTokens(rawKeywords, text);

export function resolveMemoryUnitFields(fact: CapturedFact) {
  const nodeKind = inferMemoryNodeKind(fact);
  const episodic = nodeKind === 'event' || nodeKind === 'episode';
  const iso = episodic ? (fact.text.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? []) : [];
  const eventTimeStart = parseEventTimeBound(fact.eventTimeStart) ?? parseEventTimeBound(iso[0]);
  const fallbackEnd = nodeKind === 'episode' ? parseEventTimeBound(iso[1]) : null;
  const eventTimeEnd = parseEventTimeBound(fact.eventTimeEnd) ?? fallbackEnd;
  const keywords = extractAnchorKeywords(fact.text, fact.keywords);
  const memoryType = memoryTypeForNodeKind(nodeKind);
  return { memoryType, nodeKind, keywords, eventTimeStart, eventTimeEnd };
}

export function parseExtractedFacts(raw: string, maxFacts = 3): CapturedFact[] {
  const cleaned = raw.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, '').trim();
  let parsed: { facts?: unknown };
  try {
    parsed = JSON.parse(cleaned) as { facts?: unknown };
  } catch {
    return [];
  }
  if (!Array.isArray(parsed?.facts)) return [];
  const cap = Math.max(1, Math.floor(maxFacts));
  const out: CapturedFact[] = [];
  for (const item of parsed.facts) {
    if (out.length >= cap) break;
    if (typeof item === 'string') {
      if (item.trim()) out.push({ text: item.trim(), importance: 5, confidence: 0.55 });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const text = typeof obj.text === 'string' ? obj.text.trim() : '';
    if (!text) continue;
    const importance = clampImp(obj.importance);
    const fact: CapturedFact = { text, importance, confidence: clampConf(obj.confidence) };
    const subject = typeof obj.subject === 'string' ? obj.subject.trim().slice(0, 160) : '';
    const rawKind = obj.node_kind ?? obj.nodeKind;
    const keywords = Array.isArray(obj.keywords) ? collectTokens(obj.keywords) : undefined;
    const start = parseEventTimeBound(obj.event_time_start ?? obj.eventTimeStart);
    const end = parseEventTimeBound(obj.event_time_end ?? obj.eventTimeEnd);
    if (subject) fact.subject = subject;
    if (isKind(rawKind)) fact.nodeKind = rawKind;
    if (keywords?.length) fact.keywords = keywords;
    if (start) fact.eventTimeStart = start;
    if (end) fact.eventTimeEnd = end;
    out.push(fact);
  }
  return out;
}

export function deriveInitialBatchEdges(
  batchNodes: readonly BatchMemoryNode[],
  opts?: DeriveEdgesOpts,
): ExtractedMemoryEdge[] {
  const maxEdges = Math.max(1, opts?.maxEdges ?? MAX_INITIAL_BATCH_EDGES);
  const maxSim = opts?.maxSim ?? NEIGHBOR_SIM_MAX;
  const seen = new Set<string>();
  const batchEdges: ExtractedMemoryEdge[] = [];
  const neighborEdges: ExtractedMemoryEdge[] = [];
  const push = (list: ExtractedMemoryEdge[], [srcId, dstId, layer, predicate, desc]: EdgeTuple) => {
    const key = `${srcId}->${dstId}`;
    if (srcId === dstId || seen.has(key)) return;
    seen.add(key);
    const description = desc.slice(0, 160);
    const metadata: ExtractedEdgeMeta = { origin: 'extracted', layer, predicate, description };
    const k = 'memory_entry' as const;
    const weight = EXTRACTED_EDGE_WEIGHT;
    list.push({ srcKind: k, srcId, dstKind: k, dstId, edgeType: 'co_subject', weight, metadata });
  };
  for (let i = 0; i < batchNodes.length; i += 1) {
    for (let j = i + 1; j < batchNodes.length; j += 1) {
      const a = batchNodes[i];
      const b = batchNodes[j];
      const sA = normalizeSubject(a.subject);
      const kw = sharedKw(a.keywords, b.keywords);
      if (a.eventTimeStart && b.eventTimeStart && a.eventTimeStart !== b.eventTimeStart) {
        const [f, s] = a.eventTimeStart <= b.eventTimeStart ? [a, b] : [b, a];
        const l = CAUSAL_CUE_RE.test(s.text) || f.nodeKind !== 'fact' ? 'causal' : 'logical';
        push(batchEdges, [f.id, s.id, l, 'precedes', `Event order (${f.eventTimeStart})`]);
      } else if (sA && sA === normalizeSubject(b.subject)) {
        push(batchEdges, [a.id, b.id, 'logical', 'contextualizes', `Subject: ${sA}`]);
      } else if (kw) {
        const mix = memoryTypeForNodeKind(a.nodeKind) !== memoryTypeForNodeKind(b.nodeKind);
        const l: ExtractedEdgeLayer = mix ? 'logical' : 'associative';
        const p: ExtractedEdgePredicate = mix ? 'contextualizes' : 'correlates';
        push(batchEdges, [a.id, b.id, l, p, `Keyword: ${kw}`]);
      } else if (a.conversationId && a.conversationId === b.conversationId) {
        push(batchEdges, [a.id, b.id, 'causal', 'precedes', 'Co-captured in turn']);
      }
    }
  }
  for (const n of batchNodes) {
    for (const nb of opts?.recentNeighbors ?? []) {
      if (!nb.id || nb.id === n.id || opts?.supersededIds?.has(nb.id)) continue;
      const sim = cosineRelevance(n.embedding ?? null, nb.embedding ?? null);
      if (sim >= maxSim) continue;
      const sA = normalizeSubject(n.subject);
      const kw = sharedKw(n.keywords, nb.keywords);
      if (sim >= NEIGHBOR_SIM_MIN)
        push(neighborEdges, [n.id, nb.id, 'associative', 'correlates', `Sim ${sim.toFixed(2)}`]);
      else if (sA && sA === normalizeSubject(nb.subject))
        push(neighborEdges, [n.id, nb.id, 'logical', 'contextualizes', `Subject: ${sA}`]);
      else if (kw)
        push(neighborEdges, [n.id, nb.id, 'associative', 'contextualizes', `Keyword: ${kw}`]);
    }
  }
  return neighborEdges.length > 0 && batchEdges.length >= maxEdges
    ? [...batchEdges.slice(0, maxEdges - 1), neighborEdges[0]]
    : [...batchEdges, ...neighborEdges].slice(0, maxEdges);
}

export async function writeExtractedMemoryEdges(
  client: SupabaseClient,
  nonprofitId: string,
  edges: readonly ExtractedMemoryEdge[],
): Promise<number> {
  const orgId = nonprofitId.trim();
  if (!orgId || edges.length === 0) return 0;
  const rows = edges.slice(0, MAX_INITIAL_BATCH_EDGES).map((e) => ({
    nonprofit_id: orgId,
    src_kind: e.srcKind,
    src_id: e.srcId,
    dst_kind: e.dstKind,
    dst_id: e.dstId,
    edge_type: e.edgeType,
    weight: e.weight,
    metadata: e.metadata,
  }));
  try {
    const t = client.from('phil_memory_graph_edges') as unknown as {
      upsert?: (r: unknown, o: { onConflict: string }) => Promise<{ error: unknown }>;
    };
    if (typeof t?.upsert !== 'function') return 0;
    const onConflict = 'nonprofit_id,src_kind,src_id,dst_kind,dst_id,edge_type';
    return (await t.upsert(rows, { onConflict }))?.error ? 0 : rows.length;
  } catch {
    return 0;
  }
}
