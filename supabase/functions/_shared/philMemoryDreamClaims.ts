/**
 * Persist Dreamer `stagedHardClaims` into `phil_memory_entries` as unverified `candidate` rows,
 * plus shared system-candidate builders for `philMemoryConsolidation.ts`.
 * Keeps `philMemoryCurrents.ts` untouched. No `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { sha256Hex } from './auditLogWrite.ts';
import { normalizeSubject } from './philMemoryConflict.ts';
import type { ConsolidateOrgArgs } from './philMemoryConsolidation.ts';
import {
  dreamOrgMemoryCurrents,
  type ConsolidationDreamStats,
  type DreamCompactionLlm,
  type HardClaimCandidate,
  type HardClaimKind,
} from './philMemoryCurrents.ts';
import {
  extractAnchorKeywords,
  memoryTypeForNodeKind,
  parseEventTimeBound,
  resolveMemoryUnitFields,
  type CapturedFact,
  type MemoryNodeKind,
  type RecentMemoryNeighbor,
} from './philMemoryUnits.ts';
import { embedTextSovereignBatch, resolveSovereignEmbedModel } from './sovereignTextEmbedding.ts';

const VALID_CLAIM_KINDS = new Set<HardClaimKind>(['amount', 'date', 'eligibility_band', 'award']);
const normalizeFp = (t: string): string => t.replace(/\s+/g, ' ').trim().toLowerCase();

export interface DreamHardClaimStats extends ConsolidationDreamStats {
  dreamHardClaimsStaged?: number;
}
export interface PersistDreamClaimsArgs {
  client: SupabaseClient;
  nonprofitId: string;
  claims: readonly HardClaimCandidate[];
  nowIso: string;
  embedFacts?: (texts: string[]) => Promise<number[][]>;
  embeddingModel?: string;
}

function baseRow(org: string, t: 'episodic' | 'semantic', text: string, hash: string, now: string) {
  return {
    nonprofit_id: org,
    assistant_key: 'phil',
    conversation_id: null,
    profile_id: null,
    team_member_id: null,
    memory_type: t,
    scope: 'nonprofit',
    status: 'candidate',
    content: text,
    visibility: 'team',
    provided_or_inferred: 'inferred',
    pinned: false,
    domain_tags: [],
    observed_at: now,
    valid_from: now,
    recorded_at: now,
    content_hash: hash,
  };
}

async function loadExistingHashes(
  client: SupabaseClient,
  nonprofitId: string,
  hashes: readonly string[],
): Promise<Set<string>> {
  const found = new Set<string>();
  try {
    const q = client.from('phil_memory_entries').select('content_hash, content');
    const statuses = ['candidate', 'active', 'approved'];
    const res = await q
      .eq('nonprofit_id', nonprofitId)
      .in('status', statuses)
      .in('content_hash', [...hashes]);
    const rows =
      res.error || !Array.isArray(res.data) ? [] : (res.data as Array<Record<string, unknown>>);
    for (const row of rows) {
      if (typeof row.content_hash === 'string') found.add(row.content_hash);
      if (typeof row.content === 'string') found.add(normalizeFp(row.content));
    }
  } catch {
    // Minimal test fakes without select on phil_memory_entries fall through to insert dedup.
  }
  return found;
}

export async function persistDreamHardClaims(args: PersistDreamClaimsArgs): Promise<number> {
  if (!args.nonprofitId.trim() || args.claims.length === 0) return 0;
  type Item = {
    claim: HardClaimCandidate;
    nodeKind: MemoryNodeKind;
    memoryType: 'episodic' | 'semantic';
    hash: string;
    fp: string;
  };
  const unique: Item[] = [];
  const seen = new Set<string>();
  for (const claim of args.claims) {
    const text = typeof claim.text === 'string' ? claim.text.trim() : '';
    if (text.length < 8 || !VALID_CLAIM_KINDS.has(claim.claimKind)) continue;
    const nodeKind: MemoryNodeKind = claim.claimKind === 'date' ? 'event' : 'fact';
    const memoryType = memoryTypeForNodeKind(nodeKind);
    const fp = normalizeFp(text);
    const hash = await sha256Hex(text);
    if (seen.has(hash) || seen.has(`${memoryType}:${fp}`)) continue;
    seen.add(hash);
    seen.add(`${memoryType}:${fp}`);
    unique.push({ claim: { ...claim, text }, nodeKind, memoryType, hash, fp });
  }
  if (unique.length === 0) return 0;

  const existing = await loadExistingHashes(
    args.client,
    args.nonprofitId,
    unique.map((u) => u.hash),
  );
  const toInsert = unique.filter((u) => !existing.has(u.hash) && !existing.has(u.fp));
  if (toInsert.length === 0) return 0;

  const embed =
    args.embedFacts ?? ((t: string[]) => embedTextSovereignBatch(t, { inputType: 'document' }));
  let vectors: number[][] = [];
  try {
    vectors = await embed(toInsert.map((u) => u.claim.text));
  } catch {
    vectors = [];
  }
  const model = args.embeddingModel ?? resolveSovereignEmbedModel();

  let staged = 0;
  for (let i = 0; i < toInsert.length; i += 1) {
    const { claim, nodeKind, memoryType, hash } = toInsert[i];
    const vec = Array.isArray(vectors[i]) && vectors[i].length > 0 ? vectors[i] : null;
    const isoMatch = claim.text.match(/\b\d{4}-\d{2}-\d{2}\b/);
    const start = isoMatch ? parseEventTimeBound(isoMatch[0]) : null;
    const refExtra = claim.sourceRef ? { source_ref: claim.sourceRef } : {};
    const row: Record<string, unknown> = {
      ...baseRow(args.nonprofitId, memoryType, claim.text, hash, args.nowIso),
      confidence: 0.6,
      importance: 7,
      ...(vec ? { embedding: JSON.stringify(vec), embedding_model: model } : {}),
      source_refs: [
        {
          source: 'dreamer_currents',
          claim_kind: claim.claimKind,
          source_seq: claim.sourceSeq,
          ...refExtra,
        },
      ],
      structured_payload: {
        source_class: 'dream_hard_claim',
        source: 'dreamer_currents',
        claim_kind: claim.claimKind,
        record_verified: false,
        source_seq: claim.sourceSeq,
        ...refExtra,
        node_kind: nodeKind,
        keywords: extractAnchorKeywords(claim.text),
        ...(start ? { event_time_start: start } : {}),
        approval_state: 'candidate',
        staged_at: args.nowIso,
      },
    };
    try {
      const ins = await args.client.from('phil_memory_entries').insert(row).select('id').single();
      if (!ins.error) staged += 1;
    } catch {
      // Fail-soft per row.
    }
  }
  return staged;
}

type DreamSeamInput = Pick<
  ConsolidateOrgArgs,
  'client' | 'nonprofitId' | 'currentsStore' | 'llm' | 'modelId' | 'embedFacts' | 'embeddingModel'
>;

export async function runConsolidationDreamSeam(
  a: DreamSeamInput,
  nowIso: string,
): Promise<DreamHardClaimStats> {
  if (!a.currentsStore) return {};
  try {
    const adapter: DreamCompactionLlm = {
      completeCompaction: (r) =>
        a.llm.completeGeminiContents({
          contents: [{ role: 'user', parts: [{ text: r.prompt }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: r.maxOutputTokens },
          modelId: a.modelId,
        }),
    };
    const d = await dreamOrgMemoryCurrents({
      nonprofitId: a.nonprofitId,
      store: a.currentsStore,
      llm: adapter,
      nowIso,
    });
    const dreamHardClaimsStaged = await persistDreamHardClaims({
      client: a.client,
      nonprofitId: a.nonprofitId,
      claims: d.stagedHardClaims,
      nowIso,
      embedFacts: a.embedFacts,
      embeddingModel: a.embeddingModel,
    });
    return {
      currentsUpdated: d.currentsUpdated,
      currentsUnchanged: d.currentsUnchanged,
      quarantinedConfidentialLogs: d.quarantinedConfidential,
      dreamHardClaimsStaged,
    };
  } catch {
    return { currentsError: 'currents compaction failed' };
  }
}

export async function buildConsolidationCandidateRow(a: {
  nonprofitId: string;
  fact: CapturedFact;
  sourceName: string;
  conversationIds: string[];
  trailEventIds: string[];
  windowHours: number;
  embedding: number[] | null;
  embeddingModel: string;
  nowIso: string;
}) {
  const unit = resolveMemoryUnitFields(a.fact);
  const subject = normalizeSubject(a.fact.subject);
  const trailRef = a.trailEventIds.length > 0 ? { trail_event_ids: a.trailEventIds } : {};
  const hash = await sha256Hex(a.fact.text);
  const row: Record<string, unknown> = {
    ...baseRow(a.nonprofitId, unit.memoryType, a.fact.text, hash, a.nowIso),
    confidence: a.fact.confidence,
    importance: a.fact.importance,
    ...(a.embedding
      ? { embedding: JSON.stringify(a.embedding), embedding_model: a.embeddingModel }
      : {}),
    source_refs: [{ source: a.sourceName, window_hours: a.windowHours, ...trailRef }],
    structured_payload: {
      source_class: a.trailEventIds.length > 0 ? 'trail_derived' : 'system_consolidation',
      source: 'nightly_consolidation',
      conversation_ids: a.conversationIds,
      trail_event_ids: a.trailEventIds,
      window_hours: a.windowHours,
      confidence: a.fact.confidence,
      approval_state: 'candidate',
      consolidated_at: a.nowIso,
      ...(subject ? { subject } : {}),
      node_kind: unit.nodeKind,
      keywords: unit.keywords,
      ...(unit.eventTimeStart ? { event_time_start: unit.eventTimeStart } : {}),
      ...(unit.eventTimeEnd ? { event_time_end: unit.eventTimeEnd } : {}),
    },
  };
  return { row, unit };
}

function parseVec(raw: unknown): number[] | null {
  if (Array.isArray(raw)) return raw as number[];
  if (typeof raw !== 'string' || !raw.startsWith('[')) return null;
  try {
    const p = JSON.parse(raw) as unknown;
    return Array.isArray(p) && p.every((v) => typeof v === 'number') ? (p as number[]) : null;
  } catch {
    return null;
  }
}

export async function loadConsolidationRecentNeighbors(
  client: SupabaseClient,
  nonprofitId: string,
): Promise<RecentMemoryNeighbor[]> {
  try {
    const q = client.from('phil_memory_entries').select('id, embedding, structured_payload');
    const res = await q
      .eq('nonprofit_id', nonprofitId)
      .is('valid_to', null)
      .order('observed_at', { ascending: false })
      .limit(25);
    if (res.error || !Array.isArray(res.data)) return [];
    return (res.data as Array<Record<string, unknown>>).flatMap((r) => {
      if (typeof r.id !== 'string' || !r.id) return [];
      const sp = (r.structured_payload ?? {}) as Record<string, unknown>;
      const keywords = Array.isArray(sp.keywords)
        ? sp.keywords.filter((k): k is string => typeof k === 'string')
        : [];
      const subject = normalizeSubject(sp.subject);
      return [{ id: r.id, subject, keywords, embedding: parseVec(r.embedding) }];
    });
  } catch {
    return [];
  }
}
