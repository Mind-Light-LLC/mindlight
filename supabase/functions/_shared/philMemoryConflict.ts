/**
 * Capture-time same-subject conflict handling for `phil_memory_entries`
 * (memory-hardening slice, 2026-07-16).
 *
 * THE GAP THIS CLOSES: `content_hash`/`fingerprint` dedup only exact(-ish) text,
 * and the capture path never set `supersedes_id`, so two contradictory facts about
 * the SAME subject (a budget moving from $4,500 to $5,000) both stayed
 * recall-visible forever. This module gives `insertCapturedFacts` a CONSERVATIVE
 * same-subject detector plus the invalidate-don't-delete close: the new row
 * carries `supersedes_id`, the old row gets `status='superseded'` AND a closed
 * `valid_to` (both recall predicates), and a `memory_supersede` governance event
 * makes every machine supersession visible and reversible.
 *
 * WHAT TURN CAPTURE MAY CLOSE (2026-10-10): only older CANDIDATES. A turn writes
 * candidates, and a candidate never retires a row a person reviewed (7958e1e29), so
 * capture reads and closes `CAPTURE_SUPERSEDABLE_STATUSES` and passes a zero
 * promote threshold (both sides are unreviewed). `REVIEWED_STATUSES` remains the
 * default for any future reviewed-row caller.
 *
 * CONSERVATIVE BY CONSTRUCTION (every guard errs toward keeping both rows):
 *   - Only a fact at or above the caller's promote threshold may retire a row.
 *   - Same-subject means EITHER cosine similarity >= a HIGH threshold (default
 *     0.92, env-tunable but floored at 0.8) OR an exact normalized
 *     `structured_payload.subject` match backed by a moderate similarity floor
 *     when both vectors exist. "Related but different facet" pairs (site opening
 *     date vs launch budget) sit well below 0.92 and are kept.
 *   - Pinned rows and human-'provided' rows are NEVER machine-superseded (capture
 *     facts are 'inferred'; inferred never outranks provided).
 *   - Identical normalized content is NOT a conflict (that is the fingerprint
 *     dedup's job) and at most ONE row is superseded per new fact.
 *
 * FAIL-SOFT: the pure detector never throws; the I/O helpers are wrapped by the
 * caller so any read/write/event failure leaves capture byte-identical to the
 * pre-slice behavior. Kill switch: `PHIL_MEMORY_CAPTURE_SUPERSEDE_ENABLED=0`
 * (default ON, mirroring the recall-ranking flag posture).
 *
 * No `any`. No em dashes. Pure detection helpers are exported for Deno tests.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { cosineRelevance } from './philV3/agent/memoryScore.ts';
import { appendGovernanceEvent } from './philEnterprise.ts';

/** Kill-switch env var (DEFAULT ON; explicit `0`/`false` disables). Never VITE_-prefixed. */
export const CAPTURE_SUPERSEDE_FLAG = 'PHIL_MEMORY_CAPTURE_SUPERSEDE_ENABLED' as const;

/** Env var for the high cosine-similarity threshold override. */
export const SUPERSEDE_SIM_THRESHOLD_ENV = 'PHIL_MEMORY_SUPERSEDE_SIM_THRESHOLD' as const;

/** Default same-subject cosine threshold (a restated fact with a changed figure). */
export const DEFAULT_SUPERSEDE_SIM_THRESHOLD = 0.92;

/** Hard floor for the env override: the detector stays high-threshold by construction. */
export const MIN_SUPERSEDE_SIM_THRESHOLD = 0.8;

/** Similarity floor a subject match must also clear when BOTH vectors exist. */
export const SUBJECT_MATCH_SIM_FLOOR = 0.75;

/** Bounded candidate read: the most recent current+usable rows considered per capture. */
export const SUPERSEDE_CANDIDATE_LIMIT = 60;

/** The statuses a reviewed-row supersession may close (the recall-usable set). */
export const REVIEWED_STATUSES: readonly string[] = ['active', 'approved'] as const;

/**
 * The statuses turn capture may close: unreviewed candidates only. A turn never
 * retires a row a person reviewed (fix 7958e1e29), but a newer unreviewed fact on
 * the same subject replaces an older unreviewed one, so the review queue holds one
 * row per subject instead of every restatement.
 */
export const CAPTURE_SUPERSEDABLE_STATUSES: readonly string[] = ['candidate'] as const;

/** Env reader seam (tests inject a fake); mirrors the capture module's posture. */
type EnvGetter = (key: string) => string | undefined;
const defaultEnv: EnvGetter = (key) => Deno.env.get(key);

/** DEFAULT ON; only an explicit `0` / `false` disables (recall-ranking idiom). */
export function isCaptureSupersedeEnabled(env: EnvGetter = defaultEnv): boolean {
  const raw = env(CAPTURE_SUPERSEDE_FLAG)?.trim().toLowerCase();
  return raw !== '0' && raw !== 'false';
}

/** Resolve the similarity threshold: env override clamped to [floor, 1]; bad values fall back. */
export function resolveSupersedeSimThreshold(env: EnvGetter = defaultEnv): number {
  const raw = env(SUPERSEDE_SIM_THRESHOLD_ENV);
  if (raw === undefined) return DEFAULT_SUPERSEDE_SIM_THRESHOLD;
  const value = Number(raw.trim());
  if (!Number.isFinite(value) || value <= 0 || value > 1) return DEFAULT_SUPERSEDE_SIM_THRESHOLD;
  return Math.max(MIN_SUPERSEDE_SIM_THRESHOLD, value);
}

/** Normalize a subject key for exact matching: lowercase, collapsed whitespace; null if unusable. */
export function normalizeSubject(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().replace(/\s+/g, ' ').toLowerCase();
  if (normalized.length < 3 || normalized.length > 120) return null;
  return normalized;
}

/** Fingerprint-style content normalization (mirrors the generated `fingerprint` column). */
function normalizeContent(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Mirrors memoryRankPort.parseVectorValue: pgvector rides as a JSON-array string. */
function parseStoredVector(value: unknown): number[] | null {
  if (Array.isArray(value)) {
    return value.every((v) => typeof v === 'number' && Number.isFinite(v))
      ? (value as number[])
      : null;
  }
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed.every((v) => typeof v === 'number' && Number.isFinite(v))
      ? (parsed as number[])
      : null;
  } catch {
    return null;
  }
}

/** One existing row the detector may retire (already scope-filtered by the read). */
export interface ConflictCandidateRow {
  id: string;
  content: string;
  embedding: number[] | null;
  subject: string | null;
  pinned: boolean;
  providedOrInferred: string | null;
}

/** The new fact as the detector sees it (text + optional subject + fresh vector). */
export interface ConflictFact {
  text: string;
  subject: string | null;
  embedding: number[] | null;
  confidence: number;
}

/** A supersession decision: which row, how it matched, and how similar it was. */
export interface SupersedeMatch {
  id: string;
  matchedBy: 'embedding' | 'subject';
  similarity: number | null;
}

/** Defensively map raw DB rows into candidates; malformed rows are dropped, never thrown on. */
export function parseConflictCandidateRows(rows: unknown): ConflictCandidateRow[] {
  if (!Array.isArray(rows)) return [];
  const out: ConflictCandidateRow[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    const id = typeof row.id === 'string' ? row.id : '';
    const content = typeof row.content === 'string' ? row.content : '';
    if (!id || !content) continue;
    const payload =
      row.structured_payload && typeof row.structured_payload === 'object'
        ? (row.structured_payload as Record<string, unknown>)
        : {};
    out.push({
      id,
      content,
      embedding: parseStoredVector(row.embedding),
      subject: normalizeSubject(payload.subject),
      pinned: Boolean(row.pinned),
      providedOrInferred:
        typeof row.provided_or_inferred === 'string' ? row.provided_or_inferred : null,
    });
  }
  return out;
}

/**
 * Pick AT MOST ONE existing row the new fact supersedes, or null. Pure; never
 * throws. Guards (in order): the fact must clear the promote threshold; pinned and
 * 'provided' rows are untouchable; identical normalized content is a dup, not a
 * conflict. A row matches when cosine >= `simThreshold` (embedding path) or when
 * both subjects exist and are equal AND similarity does not argue against it
 * (>= `SUBJECT_MATCH_SIM_FLOOR` when both vectors exist; vector-less rows may
 * subject-match, e.g. the embed-fail capture path). The highest-similarity match
 * wins; subject-only matches (no comparable vectors) rank behind scored ones and
 * fall back to the caller's recency order.
 */
export function findSupersedeTarget(
  fact: ConflictFact,
  candidates: readonly ConflictCandidateRow[],
  opts: { simThreshold: number; promoteThreshold: number },
): SupersedeMatch | null {
  if (!(fact.confidence >= opts.promoteThreshold)) return null;
  const factContent = normalizeContent(fact.text);
  let best: SupersedeMatch | null = null;
  let bestScore = -1;
  for (const row of candidates) {
    if (row.pinned) continue;
    if (row.providedOrInferred === 'provided') continue;
    if (normalizeContent(row.content) === factContent) continue;

    const comparable = fact.embedding !== null && row.embedding !== null;
    const similarity = comparable ? cosineRelevance(fact.embedding, row.embedding) : null;

    let matchedBy: SupersedeMatch['matchedBy'] | null = null;
    if (similarity !== null && similarity >= opts.simThreshold) {
      matchedBy = 'embedding';
    } else if (
      fact.subject !== null &&
      row.subject !== null &&
      fact.subject === row.subject &&
      (similarity === null || similarity >= SUBJECT_MATCH_SIM_FLOOR)
    ) {
      matchedBy = 'subject';
    }
    if (matchedBy === null) continue;

    const score = similarity ?? 0;
    if (score > bestScore) {
      bestScore = score;
      best = { id: row.id, matchedBy, similarity };
    }
  }
  return best;
}

/**
 * The bounded candidate read: the org's most recent CURRENT + recall-usable rows
 * for this assistant. May throw (DB error); the capture caller wraps it fail-soft.
 */
export async function fetchSupersedeCandidates(
  client: SupabaseClient,
  scope: { nonprofitId: string; assistantKey: string },
  statuses: readonly string[] = REVIEWED_STATUSES,
): Promise<ConflictCandidateRow[]> {
  const { data, error } = await client
    .from('phil_memory_entries')
    .select('id, content, embedding, structured_payload, pinned, provided_or_inferred')
    .eq('nonprofit_id', scope.nonprofitId)
    .eq('assistant_key', scope.assistantKey)
    .in('status', [...statuses])
    .is('valid_to', null)
    .order('observed_at', { ascending: false })
    .limit(SUPERSEDE_CANDIDATE_LIMIT);
  if (error) throw new Error(`fetchSupersedeCandidates: ${error.message}`);
  return parseConflictCandidateRows(data);
}

/** Everything the close-and-audit step needs (the capture loop already holds it all). */
export interface ApplySupersessionArgs {
  client: SupabaseClient;
  match: SupersedeMatch;
  newEntryId: string;
  nonprofitId: string;
  assistantKey: string;
  conversationId: string | null;
  actorId: string;
  actorTeamMemberId: string | null;
  actorRole: string;
  simThreshold: number;
  /** The statuses the close may match (default: the reviewed set). */
  statuses?: readonly string[];
}

/**
 * Close the superseded row (invalidate-don't-delete: `status='superseded'` AND
 * `valid_to=now`, both recall predicates) and append the `memory_supersede`
 * governance event. The update is guarded on `valid_to IS NULL` + a usable status
 * so a row a human concurrently forgot/corrected is never clobbered. Returns
 * whether the close landed; NEVER throws (fail-soft by contract).
 */
export async function applyCaptureSupersession(args: ApplySupersessionArgs): Promise<boolean> {
  try {
    const closed = await args.client
      .from('phil_memory_entries')
      .update({ status: 'superseded', valid_to: new Date().toISOString() })
      .eq('id', args.match.id)
      .is('valid_to', null)
      .in('status', [...(args.statuses ?? REVIEWED_STATUSES)])
      .select('id');
    if (closed.error) return false;
    if (!Array.isArray(closed.data) || closed.data.length === 0) return false;

    await appendGovernanceEvent(args.client, {
      nonprofit_id: args.nonprofitId,
      assistant_key: args.assistantKey,
      actor_id: args.actorId,
      actor_team_member_id: args.actorTeamMemberId,
      actor_role: args.actorRole,
      action_name: 'memory_supersede',
      target_type: 'phil_memory_entries',
      target_id: args.match.id,
      runtime_version: null,
      payload: {
        supersededBy: args.newEntryId,
        matchedBy: args.match.matchedBy,
        similarity: args.match.similarity,
        threshold: args.simThreshold,
        conversationId: args.conversationId,
        source: 'phil-ops.memory-capture-from-turn',
      },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * The older CANDIDATES a turn capture may replace (kill switch honored).
 * Fail-soft: a disabled switch or any read error yields an empty pool, so capture
 * degrades to a plain append.
 */
export async function loadCaptureSupersedablePool(
  client: SupabaseClient,
  scope: { nonprofitId: string; assistantKey: string },
  env: EnvGetter = defaultEnv,
): Promise<ConflictCandidateRow[]> {
  if (!isCaptureSupersedeEnabled(env)) return [];
  try {
    return await fetchSupersedeCandidates(client, scope, CAPTURE_SUPERSEDABLE_STATUSES);
  } catch {
    return [];
  }
}

/**
 * Close the older candidate a new capture row replaces (candidate statuses only).
 * If the guarded close does not land (a person reviewed or forgot it meanwhile),
 * unlink the new row so it never claims to supersede a row that is still live.
 * Returns whether the close landed. Never throws.
 */
export async function closeSupersededCandidate(
  args: Omit<ApplySupersessionArgs, 'statuses'>,
): Promise<boolean> {
  const closed = await applyCaptureSupersession({
    ...args,
    statuses: CAPTURE_SUPERSEDABLE_STATUSES,
  });
  if (closed) return true;
  try {
    await args.client
      .from('phil_memory_entries')
      .update({ supersedes_id: null })
      .eq('id', args.newEntryId)
      .select('id');
  } catch {
    // Fail-soft: a dangling link is cosmetic; the old row stays live and visible.
  }
  return false;
}
