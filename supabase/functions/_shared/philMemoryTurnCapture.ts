/**
 * Extract 0-3 candidate memory units from the latest chat turn, score each fact's
 * write-time importance (1..10) and confidence in the same extractor call, classify
 * REALM cognitive unit kinds (`entity | event | episode | fact`), embed via `BAAI/bge-m3`,
 * insert `phil_memory_entries` rows, and fail-softly link bounded initial edges.
 *
 * CAPTURE STAYS CANDIDATE. Confidence is not a source: turns write `status='candidate'`
 * only, carry `expires_at = now + CANDIDATE_TTL_DAYS`, and supersede only older
 * unreviewed candidates on the same subject (`philMemoryConflict.ts`).
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { getAuthenticatedActor } from './philApiSession.ts';
import { appendGovernanceEvent, getEffectiveOperatorRole } from './philEnterprise.ts';
import { buildMemoryInsertPayload } from './philGovernanceActionHandlers.ts';
import { createPhilEconomyInferenceBundle } from './philLlmClient.ts';
import {
  closeSupersededCandidate,
  findSupersedeTarget,
  loadCaptureSupersedablePool,
  normalizeSubject,
  resolveSupersedeSimThreshold,
} from './philMemoryConflict.ts';
import {
  deriveInitialBatchEdges,
  parseExtractedFacts,
  resolveMemoryUnitFields,
  writeExtractedMemoryEdges,
  type BatchMemoryNode,
  type CapturedFact,
  type MemoryNodeKind,
} from './philMemoryUnits.ts';
import { createMemoryGraphPort } from './philV3/memoryGraph/rebuild.ts';
import { writeWorkingMemory } from './philWorkingMemory.ts';
import { embedTextSovereignBatch, resolveSovereignEmbedModel } from './sovereignTextEmbedding.ts';

export { parseExtractedFacts, type CapturedFact, type MemoryNodeKind };

/** How long an unreviewed captured fact lives before the expiry sweep forgets it. */
export const CANDIDATE_TTL_DAYS = 14;

/** The review deadline a candidate captured at `now` carries. Pure. */
export function candidateExpiresAt(now: Date): string {
  return new Date(now.getTime() + CANDIDATE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/** The membership-verified actor the capture writes on behalf of. */
export interface CaptureActor {
  userId: string;
  membership: Record<string, unknown>;
  teamMemberId: string | null;
  actorName?: string | null;
  channel?: string | null;
}

/** The injectable seams `insertCapturedFacts` runs over (tests inject fakes). */
export interface InsertCapturedFactsArgs {
  client: SupabaseClient;
  nonprofitId: string;
  assistantKey: string;
  conversationId: string | null;
  actor: CaptureActor;
  facts: CapturedFact[];
  /** Document embedder (tests inject a fake). Default: the real sovereign batch path. */
  embedFacts?: (texts: string[]) => Promise<number[][]>;
  /** The model id stamped on embedded rows. Default: resolveSovereignEmbedModel(). */
  embeddingModel?: string;
  /** Clock seam for the candidate TTL (tests pin it). Default: now. */
  now?: Date;
  /** Reader seam for the supersede kill switch + threshold (tests inject a fake). */
  env?: (key: string) => string | undefined;
}

/**
 * Insert scored facts as candidate memory rows: embed (fail-soft), stamp REALM unit
 * metadata (`node_kind`, `keywords`, `event_time_start`, `event_time_end`), append
 * governance events, and fail-softly write bounded `origin: 'extracted'` edges.
 */
export async function insertCapturedFacts(args: InsertCapturedFactsArgs): Promise<number> {
  const usable = args.facts.filter((f) => f.text.length >= 12 && f.text.length <= 2000);
  if (usable.length === 0) return 0;

  const embedFacts =
    args.embedFacts ??
    ((texts: string[]) => embedTextSovereignBatch(texts, { inputType: 'document' }));
  let vectors: number[][] = [];
  try {
    vectors = await embedFacts(usable.map((f) => f.text));
  } catch {
    vectors = [];
  }
  const embeddingModel = args.embeddingModel ?? resolveSovereignEmbedModel();
  const expiresAt = candidateExpiresAt(args.now ?? new Date());
  const simThreshold = resolveSupersedeSimThreshold(args.env);
  const pool = await loadCaptureSupersedablePool(args.client, args, args.env);
  const actorRole = getEffectiveOperatorRole(args.actor.membership);
  const rawActorName =
    typeof args.actor.actorName === 'string' && args.actor.actorName.trim()
      ? args.actor.actorName.trim()
      : typeof args.actor.membership?.full_name === 'string' &&
          args.actor.membership.full_name.trim()
        ? args.actor.membership.full_name.trim()
        : typeof args.actor.membership?.name === 'string' && args.actor.membership.name.trim()
          ? args.actor.membership.name.trim()
          : null;
  const resolvedChannel =
    typeof args.actor.channel === 'string' && args.actor.channel.trim()
      ? args.actor.channel.trim()
      : 'workspace';

  let captured = 0;
  const batchNodes: BatchMemoryNode[] = [];
  const supersededIds = new Set<string>();

  for (let i = 0; i < usable.length; i += 1) {
    const fact = usable[i];
    const embedding = Array.isArray(vectors[i]) && vectors[i].length > 0 ? vectors[i] : null;
    const subject = normalizeSubject(fact.subject);
    const unit = resolveMemoryUnitFields(fact);
    const match = findSupersedeTarget(
      { text: fact.text, subject, embedding, confidence: fact.confidence },
      pool,
      { simThreshold, promoteThreshold: 0 },
    );

    const insertPayload = await buildMemoryInsertPayload({
      payload: {
        nonprofit_id: args.nonprofitId,
        assistant_key: args.assistantKey,
        conversation_id: args.conversationId,
        profile_id: args.actor.userId,
        team_member_id: args.actor.teamMemberId,
        memory_type: unit.memoryType,
        scope: 'nonprofit',
        status: 'candidate',
        content: fact.text,
        visibility: 'team',
        confidence: fact.confidence,
        importance: fact.importance,
        expires_at: expiresAt,
        ...(match ? { supersedes_id: match.id } : {}),
        ...(embedding ? { embedding, embedding_model: embeddingModel } : {}),
        source_refs: [{ source: 'phil-ops.memory-capture-from-turn', channel: resolvedChannel }],
        structured_payload: {
          source: 'conversation_turn_capture',
          channel: resolvedChannel,
          updated_by: args.actor.userId,
          ...(rawActorName ? { updated_by_name: rawActorName } : {}),
          capturedAt: new Date().toISOString(),
          conversation_id: args.conversationId,
          ...(subject ? { subject } : {}),
          node_kind: unit.nodeKind,
          keywords: unit.keywords,
          ...(unit.eventTimeStart ? { event_time_start: unit.eventTimeStart } : {}),
          ...(unit.eventTimeEnd ? { event_time_end: unit.eventTimeEnd } : {}),
        },
      },
      actorId: args.actor.userId,
      membership: args.actor.membership,
      runtimeVersion: null,
    });

    const inserted = await args.client
      .from('phil_memory_entries')
      .insert(insertPayload)
      .select('id')
      .single();

    if (inserted.error) continue;
    const newId = (inserted.data as { id?: string } | null)?.id;
    if (!newId) continue;

    captured += 1;
    if (match) {
      supersededIds.add(match.id);
      await closeSupersededCandidate({
        client: args.client,
        match,
        newEntryId: newId,
        nonprofitId: args.nonprofitId,
        assistantKey: args.assistantKey,
        conversationId: args.conversationId,
        actorId: args.actor.userId,
        actorTeamMemberId: args.actor.teamMemberId,
        actorRole,
        simThreshold,
      });
    }
    batchNodes.push({
      id: newId,
      text: fact.text,
      nodeKind: unit.nodeKind,
      subject,
      keywords: unit.keywords,
      eventTimeStart: unit.eventTimeStart,
      eventTimeEnd: unit.eventTimeEnd,
      conversationId: args.conversationId,
      embedding,
    });
    await appendGovernanceEvent(args.client, {
      nonprofit_id: args.nonprofitId,
      assistant_key: args.assistantKey,
      actor_id: args.actor.userId,
      actor_team_member_id: args.actor.teamMemberId,
      actor_role: actorRole,
      action_name: 'memory_turn_capture',
      target_type: 'phil_memory_entries',
      target_id: newId,
      runtime_version: null,
      payload: { conversationId: args.conversationId },
    });
  }

  if (batchNodes.length > 0) {
    const edges = deriveInitialBatchEdges(batchNodes, {
      recentNeighbors: pool,
      supersededIds,
      maxSim: simThreshold,
    });
    await writeExtractedMemoryEdges(args.client, args.nonprofitId, edges);
  }
  return captured;
}

export async function runMemoryCaptureFromTurn(
  body: Record<string, unknown>,
  req: Request,
): Promise<{ captured: number; skippedReason?: string; factsConsidered?: number }> {
  const nonprofitId = String(body.nonprofitId || '').trim();
  const lastUser = String(body.lastUserMessage || '').trim();
  const lastAssistant = String(body.lastAssistantMessage || '').trim();
  const conversationId =
    typeof body.conversationId === 'string' && body.conversationId.trim()
      ? body.conversationId.trim()
      : null;
  const assistantKey =
    typeof body.assistantKey === 'string' && body.assistantKey.trim()
      ? body.assistantKey.trim()
      : 'phil';

  if (!nonprofitId) throw new Error('nonprofitId is required');
  if (!lastUser || !lastAssistant) return { captured: 0, skippedReason: 'empty_turn' };

  const { serviceSupabase, user, membership } = await getAuthenticatedActor(
    req,
    nonprofitId,
    'viewer',
  );

  if (conversationId) {
    await writeWorkingMemory({
      supabase: serviceSupabase,
      nonprofitId,
      conversationId,
      assistantKey,
      profileId: user?.id ?? null,
      turn: { userMessage: lastUser, assistantMessage: lastAssistant, now: new Date() },
    });
  }

  if (lastUser.length + lastAssistant.length < 80)
    return { captured: 0, skippedReason: 'too_short' };

  let inference;
  try {
    inference = createPhilEconomyInferenceBundle();
  } catch {
    return { captured: 0, skippedReason: 'no_llm' };
  }

  const llmResult = await inference.llm.completeGeminiContents({
    contents: [
      {
        role: 'user',
        parts: [
          {
            text:
              'From this nonprofit staff chat excerpt, extract 0-3 durable operational units ' +
              '(entities, dated events, multi-step episodes, or durable facts). Return ONLY compact JSON: ' +
              '{"facts":[{"text":"...","subject":"...","node_kind":"entity|event|episode|fact",' +
              '"keywords":["..."],"event_time_start":"YYYY-MM-DD","event_time_end":"YYYY-MM-DD",' +
              '"importance":N,"confidence":C}]}. Each "text" is one standalone sentence. ' +
              '"subject" is an optional 2-6 word entity plus attribute key (e.g. "Maple Lodge launch budget"). ' +
              '"node_kind" is "entity" (person, program, funder, or partner role), "event" (single dated action), ' +
              '"episode" (multi-step activity across a date span), or "fact" (generalizable rule, figure, or commitment). ' +
              '"keywords" holds up to 5 surface anchor terms (names, acronyms, amounts, dates). ' +
              'Include "event_time_start" and optional "event_time_end" as ISO YYYY-MM-DD only when explicitly dated. ' +
              '"importance" is an integer 1-10 and "confidence" is 0.0-1.0 for certainty the statement is factual. ' +
              'Ignore greetings and speculation. If nothing concrete, return {"facts":[]}.\n\n' +
              `USER:\n${lastUser.slice(0, 4000)}\n\nASSISTANT:\n${lastAssistant.slice(0, 8000)}`,
          },
        ],
      },
    ],
    generationConfig: { temperature: 0.15, maxOutputTokens: 700 },
    modelId: inference.modelId,
  });

  const facts = parseExtractedFacts(llmResult.text || '');
  if (facts.length === 0) return { captured: 0, skippedReason: 'parse_failed' };

  const memberRow = membership as { id?: string };
  const captured = await insertCapturedFacts({
    client: serviceSupabase,
    nonprofitId,
    assistantKey,
    conversationId,
    actor: {
      userId: user.id,
      membership: membership as Record<string, unknown>,
      teamMemberId: typeof memberRow?.id === 'string' ? memberRow.id : null,
    },
    facts,
  });

  if (captured > 0) {
    try {
      await createMemoryGraphPort(serviceSupabase).rebuildGraph(nonprofitId);
    } catch {
      // Swallowed by contract: graph projection is a rebuildable cache.
    }
  }

  return { captured, factsConsidered: facts.length };
}
