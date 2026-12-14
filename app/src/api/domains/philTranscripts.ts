/**
 * Phil transcripts domain (read-only): one org's own verbatim Phil turns.
 *
 * WHY THIS EXISTS. `public.phil_turns` holds every completed Phil turn with the
 * question and the answer stored verbatim. It was created 2026-07-27 as
 * service-role only (RLS on, zero policies, grants revoked), so the online
 * graders read a customer's transcripts with the service key on a schedule and
 * the customer could not read their own at all. Migration
 * `20260903154933_phil_turns_org_admin_read.sql` closes that asymmetry with ONE
 * SELECT policy and ONE SELECT grant. This module is the browser-side read that
 * policy exists for.
 *
 * WHAT A READER MUST NOT ASSUME. This module enforces nothing. The browser
 * client goes through RLS, so the policy is the enforcement and this file is
 * only the shape of the request. Do not read the `nonprofitId` argument as a
 * security boundary: passing another org's id returns zero rows because the
 * policy rejects it, not because anything here checked. Equally, the
 * `canManageOrganizationSettings` gate on the surface that calls this is a
 * COURTESY, so a non-admin is not shown a door that returns nothing; it is not
 * the authorization and never was.
 *
 * WHAT IS NOT PROVEN HERE. Until a human applies that migration to production,
 * this read returns an empty list for every caller, because the grant does not
 * exist yet. Nothing in this file can tell you which state prod is in. Verify
 * by object (`npm run rls:truth -- public.phil_turns`), never by this comment
 * and never by the migration ledger.
 *
 * Read-only. This domain never writes: `phil_turns` is written fail-soft by the
 * phil Edge path with the service key, and that stays true.
 *
 * `fetchSavedTurn` is the one read that does not go through RLS here: a
 * member's own turn comes back through the phil `turn_result` action, because
 * the SELECT policy above admits org admins only and a dropped chat must
 * recover for every member, not only admins.
 */
import api from '@api/client';
import { PHIL_SUPABASE_FUNCTION } from './intelligence/philSupabaseFunctionNames';

/** One Phil turn, narrowed for the admin transcript view. */
export interface PhilTranscriptRow {
  id: string;
  /** ISO timestamp the turn completed (`phil_turns.created_at`). */
  createdAt: string;
  /** Profile / auth user id of the member who asked (`phil_turns.user_id`), when recorded. */
  userId?: string | null;
  /** What the member asked, verbatim. */
  question: string;
  /** What Phil answered, verbatim. */
  answer: string;
  /** Routed skill, when the turn resolved to one. */
  skill: string | null;
  /** Model that produced the answer, when recorded. */
  model: string | null;
  /** Turn status sentinel as the runtime wrote it. */
  status: string;
  /** Surface the turn arrived on (`web`, `sms`, ...). */
  channel: string;
}

export type PhilTranscriptsResult<T> = { data: T | null; error: Error | null };

/** Columns this domain reads. `phil_turns` carries more; the view needs these. */
export const PHIL_TRANSCRIPT_COLUMNS =
  'id, created_at, user_id, question, answer, skill, model, status, channel';

export const PHIL_TRANSCRIPT_DEFAULT_LIMIT = 25;
export const PHIL_TRANSCRIPT_MAX_LIMIT = 100;

export interface PhilTranscriptQueryInput {
  nonprofitId: string;
  /** Page size. Clamped to 1..100; defaults to 25. */
  limit?: number;
  /**
   * Cursor for the next page: the `createdAt` of the last row already shown.
   * Keyset rather than offset, so a turn written mid-scroll cannot shift a page.
   */
  before?: string | null;
}

/** The resolved request, with no client attached. Pure, so it is testable. */
export interface PhilTranscriptQueryPlan {
  nonprofitId: string;
  columns: string;
  limit: number;
  before: string | null;
  /** Always newest first. The view is a history, read from the top. */
  ascending: false;
}

/**
 * Resolve the request shape. Separated from the fetch so the clamp, the default
 * and the cursor can be asserted without a database, which is the only part of
 * this path a test can honestly prove.
 */
export function buildPhilTranscriptQueryPlan(
  input: PhilTranscriptQueryInput,
): PhilTranscriptQueryPlan {
  const requested = Math.floor(input.limit ?? PHIL_TRANSCRIPT_DEFAULT_LIMIT);
  const limit = Number.isFinite(requested)
    ? Math.max(1, Math.min(PHIL_TRANSCRIPT_MAX_LIMIT, requested))
    : PHIL_TRANSCRIPT_DEFAULT_LIMIT;
  const before = typeof input.before === 'string' && input.before.length > 0 ? input.before : null;
  return {
    nonprofitId: input.nonprofitId,
    columns: PHIL_TRANSCRIPT_COLUMNS,
    limit,
    before,
    ascending: false,
  };
}

function narrowRow(row: Record<string, unknown>): PhilTranscriptRow {
  const text = (v: unknown): string => (typeof v === 'string' ? v : '');
  const opt = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
  return {
    id: text(row.id) || String(row.id ?? ''),
    createdAt: text(row.created_at),
    userId: opt(row.user_id),
    question: text(row.question),
    answer: text(row.answer),
    skill: opt(row.skill),
    model: opt(row.model),
    status: text(row.status),
    channel: text(row.channel),
  };
}

/**
 * One saved turn read back for the member who sent it (the Edge `turn_result`
 * action). `envelope` is the chat envelope rebuilt from the saved row: the
 * answer text, status and model, without cards or citations.
 */
export type SavedPhilTurnLookup =
  | { found: false }
  | { found: true; turnId: string; savedAt: string; envelope: Record<string, unknown> };

/** How long one saved-turn lookup may take before it counts as a failed poll. */
export const SAVED_TURN_LOOKUP_TIMEOUT_MS = 10_000;

function narrowLookup(data: unknown): SavedPhilTurnLookup | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const rec = data as Record<string, unknown>;
  if (rec.found === false) return { found: false };
  const envelope = rec.envelope;
  if (rec.found === true && envelope && typeof envelope === 'object' && !Array.isArray(envelope)) {
    return {
      found: true,
      turnId: typeof rec.turnId === 'string' ? rec.turnId : '',
      savedAt: typeof rec.savedAt === 'string' ? rec.savedAt : '',
      envelope: envelope as Record<string, unknown>,
    };
  }
  return null;
}

export const philTranscriptsApi = {
  /**
   * Read the caller's OWN saved turn for a turn key (the `clientDebugId` sent
   * with the chat turn). Works for every member: the Edge reads the row pinned
   * to the caller's user id, org and key. `found: false` means nothing is saved
   * yet, and the turn may still be running.
   */
  async fetchSavedTurn(input: {
    nonprofitId: string;
    turnKey: string;
  }): Promise<PhilTranscriptsResult<SavedPhilTurnLookup>> {
    if (!input.nonprofitId || !input.turnKey) return { data: { found: false }, error: null };
    try {
      const { data, error } = await api.invoke(
        PHIL_SUPABASE_FUNCTION,
        { action: 'turn_result', nonprofitId: input.nonprofitId, turnKey: input.turnKey },
        { timeoutMs: SAVED_TURN_LOOKUP_TIMEOUT_MS },
      );
      if (error) {
        return { data: null, error: error instanceof Error ? error : new Error(String(error)) };
      }
      const lookup = narrowLookup(data);
      return lookup
        ? { data: lookup, error: null }
        : { data: null, error: new Error('Unexpected saved turn response') };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err : new Error(String(err)) };
    }
  },

  /**
   * List one org's Phil turns, newest first. Returns an empty list rather than
   * an error when the caller is not an admin of that org: RLS filters the rows
   * away, which reads as "nothing here", and that is the correct outcome.
   */
  async listOrgTranscripts(
    input: PhilTranscriptQueryInput,
  ): Promise<PhilTranscriptsResult<PhilTranscriptRow[]>> {
    const plan = buildPhilTranscriptQueryPlan(input);
    if (!plan.nonprofitId) {
      return { data: [], error: null };
    }
    try {
      let query = api.supabase
        .from('phil_turns')
        .select(plan.columns)
        .eq('nonprofit_id', plan.nonprofitId)
        .order('created_at', { ascending: plan.ascending })
        .limit(plan.limit);
      if (plan.before) {
        query = query.lt('created_at', plan.before);
      }
      const { data, error } = await query;
      if (error) {
        return {
          data: null,
          error: new Error(error.message ?? 'Failed to load Phil transcripts'),
        };
      }
      const rows = Array.isArray(data) ? (data as unknown as Record<string, unknown>[]) : [];
      return { data: rows.map(narrowRow), error: null };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err : new Error(String(err)) };
    }
  },
};
