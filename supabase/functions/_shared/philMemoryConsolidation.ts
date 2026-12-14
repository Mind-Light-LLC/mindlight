/**
 * Nightly memory consolidation (memory-runtime-v2 slice C + REALM typed units).
 *
 * Closes the episodic gap: reads each org's recently updated `phil_conversations`
 * and Trail events, runs the Dreamer currents seam (including staging hard factual
 * claims as `candidate` rows), distills up to a capped number of typed memory units
 * (`entity | event | episode | fact`) with the ECONOMY model tier, inserts them as
 * `status = 'candidate'` rows in `phil_memory_entries`, and fail-softly writes
 * bounded initial neighborhood edges. No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { normalizeSubject } from './philMemoryConflict.ts';
import type { ConsolidationDreamStats, MemoryCurrentsStore } from './philMemoryCurrents.ts';
import {
  buildConsolidationCandidateRow,
  loadConsolidationRecentNeighbors,
  runConsolidationDreamSeam,
} from './philMemoryDreamClaims.ts';
import {
  buildTrailNarrative,
  trailPromptSection,
  type TrailEventRow,
} from './philMemoryTrailNarrative.ts';
import { writeTrailMemories, type TrailMemoryWriteResult } from './philMemoryTrailProjector.ts';
import {
  deriveInitialBatchEdges,
  parseExtractedFacts,
  writeExtractedMemoryEdges,
  type BatchMemoryNode,
} from './philMemoryUnits.ts';
import type { ProceduralEvent } from './philV3/memoryProcedural.ts';
import { embedTextSovereignBatch, resolveSovereignEmbedModel } from './sovereignTextEmbedding.ts';

export const CONSOLIDATION_SOURCE = 'phil-memory-consolidation' as const;

/** Sweep and per-org blast-radius caps (the single edit point). */
export const CONSOLIDATION_CAPS = {
  /** Orgs handled per sweep invocation. */
  maxOrgsPerSweep: 25,
  /** Conversations read per org per window. */
  maxConversationsPerOrg: 10,
  /** Characters kept per flattened conversation. */
  maxCharsPerConversation: 2500,
  /** Characters of combined transcript handed to the model. */
  maxTranscriptChars: 12000,
  /** Candidate facts inserted per org per run. */
  maxFactsPerOrg: 5,
} as const;

/** The minimal LLM seam consolidation needs (the economy bundle satisfies it). */
export interface ConsolidationLlm {
  completeGeminiContents(args: {
    contents: Array<{ role: string; parts: Array<{ text: string }> }>;
    generationConfig: { temperature: number; maxOutputTokens: number };
    modelId: string;
  }): Promise<{ text?: string | null }>;
}

export interface ConsolidateOrgArgs {
  client: SupabaseClient;
  llm: ConsolidationLlm;
  modelId: string;
  nonprofitId: string;
  windowHours: number;
  maxFacts?: number;
  /** Optional event-sourced `memory_log` -> `phil_memory_currents` dreaming seam. */
  currentsStore?: MemoryCurrentsStore;
  /** Test seams. Defaults: the real sovereign `BAAI/bge-m3` batch path and its model id. */
  embedFacts?: (texts: string[]) => Promise<number[][]>;
  embeddingModel?: string;
  now?: Date;
}

export interface OrgConsolidationResult
  extends Partial<TrailMemoryWriteResult>, ConsolidationDreamStats {
  /** Non-confidential Dreamer hard claims staged into `phil_memory_entries` as candidates. */
  dreamHardClaimsStaged?: number;
  /** Trail events rendered into the distiller prompt for this window. */
  trailEvents?: number;
  nonprofitId: string;
  conversations: number;
  factsConsidered: number;
  inserted: number;
  skipped: number;
  reason: string | null;
}

/** One message of a stored conversation, defensively read from Json. */
function messageToLine(item: unknown): string {
  if (typeof item !== 'object' || item === null) return '';
  const rec = item as Record<string, unknown>;
  const rawRole = typeof rec.role === 'string' && rec.role.trim() ? rec.role : rec.type;
  const role = typeof rawRole === 'string' && rawRole.trim() ? rawRole.trim() : 'user';
  const rawText = typeof rec.content === 'string' ? rec.content : rec.text;
  const trimmed = typeof rawText === 'string' ? rawText.trim() : '';
  return trimmed.length === 0 ? '' : `${role.toUpperCase()}: ${trimmed}`;
}

/**
 * Flatten a stored `phil_conversations.messages` Json value into a bounded
 * plain-text transcript. Unknown shapes yield ''. Pure; never throws.
 */
export function flattenConversationMessages(
  messages: unknown,
  maxChars: number = CONSOLIDATION_CAPS.maxCharsPerConversation,
): string {
  if (!Array.isArray(messages)) return '';
  const lines: string[] = [];
  for (const item of messages) {
    const line = messageToLine(item);
    if (line.length > 0) lines.push(line);
  }
  if (lines.length === 0) return '';
  const joined = lines.join('\n');
  return joined.length <= maxChars ? joined : joined.slice(0, maxChars);
}

/**
 * The consolidation prompt. Shares the typed REALM JSON contract with per-turn
 * capture so `parseExtractedFacts` parses both (one contract, one parser).
 */
export function buildConsolidationPrompt(
  transcript: string,
  windowHours: number,
  maxFacts: number,
): string {
  return (
    `You are consolidating a nonprofit staff workspace's assistant conversations from the last ${windowHours} hours ` +
    `into durable organizational memory. Extract 0-${maxFacts} durable operational units ` +
    '(entities, dated events, multi-step episodes, or durable facts). Return ONLY compact JSON: ' +
    '{"facts":[{"text":"...","subject":"...","node_kind":"entity|event|episode|fact",' +
    '"keywords":["..."],"event_time_start":"YYYY-MM-DD","event_time_end":"YYYY-MM-DD",' +
    '"importance":N,"confidence":C}]}. Each "text" is one standalone sentence that will still ' +
    'matter next month. "node_kind" is "entity" (person, program, funder, or partner role), ' +
    '"event" (single dated occurrence), "episode" (multi-step experience over a date span), or ' +
    '"fact" (generalizable rule, figure, policy, or commitment). "keywords" holds up to 5 surface ' +
    'anchor terms (names, acronyms, amounts, dates). Include "event_time_start" and optional ' +
    '"event_time_end" as ISO YYYY-MM-DD only when explicitly dated. "importance" is an integer 1-10 ' +
    'and "confidence" is 0.0-1.0 for certainty the statement was stated. Skip greetings and vague ' +
    'opinions. If nothing concrete, return {"facts":[]}.\n\n' +
    `CONVERSATIONS:\n${transcript}`
  );
}

function emptyOrgResult(nonprofitId: string): OrgConsolidationResult {
  return {
    nonprofitId,
    conversations: 0,
    factsConsidered: 0,
    inserted: 0,
    skipped: 0,
    reason: null,
  };
}

/** Consolidate one org's recent conversations and Trail events into candidate memory rows. */
export async function consolidateOrgWindow(
  args: ConsolidateOrgArgs,
): Promise<OrgConsolidationResult> {
  const maxFacts = args.maxFacts ?? CONSOLIDATION_CAPS.maxFactsPerOrg;
  const now = args.now ?? new Date();
  const sinceIso = new Date(now.getTime() - args.windowHours * 3600_000).toISOString();
  const base: OrgConsolidationResult = {
    ...emptyOrgResult(args.nonprofitId),
    trailEvents: 0,
    projectionsWritten: 0,
    projectionsDeduped: 0,
    proceduresWritten: 0,
    proceduresDeduped: 0,
    proceduresQuotaRejected: 0,
    proceduresFailed: 0,
    procedureErrors: [],
  };

  const convResult = await args.client
    .from('phil_conversations')
    .select('id, messages, updated_at')
    .eq('nonprofit_id', args.nonprofitId)
    .gte('updated_at', sinceIso)
    .order('updated_at', { ascending: false })
    .limit(CONSOLIDATION_CAPS.maxConversationsPerOrg);
  if (convResult.error) return { ...base, reason: 'conversation read failed' };

  const rows = Array.isArray(convResult.data)
    ? (convResult.data as Array<Record<string, unknown>>)
    : [];
  const conversationIds: string[] = [];
  const chunks: string[] = [];
  let total = 0;
  for (const row of rows) {
    const flattened = flattenConversationMessages(row.messages);
    if (flattened.length === 0) continue;
    if (total + flattened.length > CONSOLIDATION_CAPS.maxTranscriptChars) break;
    total += flattened.length;
    chunks.push(flattened);
    if (typeof row.id === 'string') conversationIds.push(row.id);
  }
  base.conversations = chunks.length;

  let trailRows: TrailEventRow[] = [];
  try {
    const trailRes = await args.client.rpc('trail_list_for_org', {
      p_nonprofit_id: args.nonprofitId,
      p_before: null,
      p_limit: 200,
    });
    if (!trailRes.error && Array.isArray(trailRes.data)) {
      trailRows = (trailRes.data as TrailEventRow[]).filter(
        (r) => typeof r?.occurred_at === 'string' && r.occurred_at >= sinceIso,
      );
    }
  } catch {
    trailRows = [];
  }
  const trail = buildTrailNarrative(trailRows);
  base.trailEvents = trail.rendered;

  if (trailRows.length > 0) {
    const written = await writeTrailMemories({
      client: args.client,
      nonprofitId: args.nonprofitId,
      events: trailRows as ProceduralEvent[],
      nowIso: now.toISOString(),
    });
    Object.assign(base, written);
  }

  if (args.currentsStore) {
    Object.assign(base, await runConsolidationDreamSeam(args, now.toISOString()));
  }

  if (chunks.length === 0 && trail.rendered === 0) return base;

  let raw = '';
  try {
    const llmResult = await args.llm.completeGeminiContents({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: buildConsolidationPrompt(
                [trailPromptSection(trail), chunks.join('\n\n---\n\n')]
                  .filter((part) => part.length > 0)
                  .join('\n\n---\n\n'),
                args.windowHours,
                maxFacts,
              ),
            },
          ],
        },
      ],
      generationConfig: { temperature: 0.15, maxOutputTokens: 900 },
      modelId: args.modelId,
    });
    raw = llmResult.text ?? '';
  } catch {
    return { ...base, reason: 'llm call failed' };
  }

  const facts = parseExtractedFacts(raw, maxFacts);
  base.factsConsidered = facts.length;
  if (facts.length === 0) return base;

  const recentNeighbors = await loadConsolidationRecentNeighbors(args.client, args.nonprofitId);
  const embedFacts =
    args.embedFacts ??
    ((texts: string[]) => embedTextSovereignBatch(texts, { inputType: 'document' }));
  let vectors: number[][] = [];
  try {
    vectors = await embedFacts(facts.map((f) => f.text));
  } catch {
    vectors = [];
  }
  const embeddingModel = args.embeddingModel ?? resolveSovereignEmbedModel();
  const nowIso = now.toISOString();
  const batchNodes: BatchMemoryNode[] = [];

  for (let i = 0; i < facts.length; i += 1) {
    const embedding = Array.isArray(vectors[i]) && vectors[i].length > 0 ? vectors[i] : null;
    const { row, unit } = await buildConsolidationCandidateRow({
      nonprofitId: args.nonprofitId,
      fact: facts[i],
      sourceName: CONSOLIDATION_SOURCE,
      conversationIds,
      trailEventIds: trail.eventIds,
      windowHours: args.windowHours,
      embedding,
      embeddingModel,
      nowIso,
    });
    const inserted = await args.client
      .from('phil_memory_entries')
      .insert(row)
      .select('id')
      .single();
    if (inserted.error) {
      base.skipped += 1;
      continue;
    }
    base.inserted += 1;
    const newId = (inserted.data as { id?: string } | null)?.id;
    if (newId) {
      batchNodes.push({
        id: newId,
        text: facts[i].text,
        nodeKind: unit.nodeKind,
        subject: normalizeSubject(facts[i].subject),
        keywords: unit.keywords,
        eventTimeStart: unit.eventTimeStart,
        eventTimeEnd: unit.eventTimeEnd,
        conversationId: conversationIds[0] ?? null,
        embedding,
      });
    }
  }

  if (batchNodes.length > 0) {
    const edges = deriveInitialBatchEdges(batchNodes, { recentNeighbors });
    await writeExtractedMemoryEdges(args.client, args.nonprofitId, edges);
  }
  return base;
}

export interface SweepArgs {
  client: SupabaseClient;
  llm: ConsolidationLlm;
  modelId: string;
  /** Restrict to one org; absent sweeps every org active in the window. */
  nonprofitId?: string | null;
  windowHours?: number;
  maxFactsPerOrg?: number;
  /** Resume cursor: only orgs with an id ordered after this one are swept. */
  afterOrgId?: string | null;
  /** Wall-clock budget for this invocation's page loop (default 200s). */
  timeBudgetMs?: number;
  /** Test seam for elapsed-time measurement. */
  nowMs?: () => number;
  embedFacts?: (texts: string[]) => Promise<number[][]>;
  embeddingModel?: string;
  currentsStore?: MemoryCurrentsStore;
  now?: Date;
}

export interface SweepResult {
  ok: true;
  windowHours: number;
  orgs: OrgConsolidationResult[];
  /** Last completed org id when timeBudgetMs stopped a partial sweep; null when finished. */
  nextAfterOrgId: string | null;
}

async function activeOrgPage(
  client: SupabaseClient,
  sinceIso: string,
  afterOrgId: string | null,
): Promise<string[]> {
  const seen = new Set<string>();

  const result = await client
    .from('phil_conversations')
    .select('nonprofit_id')
    .gte('updated_at', sinceIso)
    .gt('nonprofit_id', afterOrgId ?? '')
    .order('nonprofit_id', { ascending: true })
    .limit(500);
  if (!result.error && Array.isArray(result.data)) {
    for (const row of result.data as Array<Record<string, unknown>>) {
      const id = typeof row.nonprofit_id === 'string' ? row.nonprofit_id.trim() : '';
      if (id.length > 0) seen.add(id);
      if (seen.size >= CONSOLIDATION_CAPS.maxOrgsPerSweep) break;
    }
  }

  if (seen.size < CONSOLIDATION_CAPS.maxOrgsPerSweep) {
    try {
      const trailRes = await client.rpc('trail_active_orgs_since', {
        p_since: sinceIso,
        p_after_org: afterOrgId ?? null,
        p_limit: 500,
      });
      if (!trailRes.error && Array.isArray(trailRes.data)) {
        for (const row of trailRes.data as Array<Record<string, unknown>>) {
          const id = typeof row.nonprofit_id === 'string' ? row.nonprofit_id.trim() : '';
          if (id.length > 0 && id !== '__system__') seen.add(id);
          if (seen.size >= CONSOLIDATION_CAPS.maxOrgsPerSweep) break;
        }
      }
    } catch {
      // conversation-derived set stands
    }
  }

  return [...seen].sort();
}

/** Run the nightly sweep (or a single org) with page-looping and resume cursor support. */
export async function runNightlyConsolidation(args: SweepArgs): Promise<SweepResult> {
  const windowHours = args.windowHours ?? 24;
  const now = args.now ?? new Date();
  const nowMs = args.nowMs ?? (() => Date.now());
  const timeBudgetMs = args.timeBudgetMs ?? 200_000;
  const sinceIso = new Date(now.getTime() - windowHours * 3600_000).toISOString();
  const explicit = (args.nonprofitId ?? '').trim();

  const orgs: OrgConsolidationResult[] = [];
  const runOrg = async (nonprofitId: string): Promise<void> => {
    try {
      orgs.push(
        await consolidateOrgWindow({
          client: args.client,
          llm: args.llm,
          modelId: args.modelId,
          nonprofitId,
          windowHours,
          maxFacts: args.maxFactsPerOrg,
          currentsStore: args.currentsStore,
          embedFacts: args.embedFacts,
          embeddingModel: args.embeddingModel,
          now,
        }),
      );
    } catch {
      orgs.push({ ...emptyOrgResult(nonprofitId), reason: 'org consolidation failed' });
    }
  };

  if (explicit.length > 0) {
    await runOrg(explicit);
    return { ok: true, windowHours, orgs, nextAfterOrgId: null };
  }

  const startedMs = nowMs();
  let cursor = (args.afterOrgId ?? '').trim() || null;
  for (;;) {
    const page = await activeOrgPage(args.client, sinceIso, cursor);
    if (page.length === 0) return { ok: true, windowHours, orgs, nextAfterOrgId: null };
    for (const nonprofitId of page) {
      if (nowMs() - startedMs > timeBudgetMs) {
        return { ok: true, windowHours, orgs, nextAfterOrgId: cursor };
      }
      await runOrg(nonprofitId);
      cursor = nonprofitId;
    }
  }
}
