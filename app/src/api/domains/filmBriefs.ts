/**
 * @module api/domains/filmBriefs
 *
 * The saved service brief behind the /work-with-us login door. A film client
 * signs in with an email code and their three answers, the composed brief, and
 * the recommended service band are kept in `public.film_briefs`, one row per
 * user, so they can come back to the number instead of re-answering.
 *
 * RLS is owner-only per verb (SELECT/INSERT/UPDATE to authenticated, nothing
 * to anon, no DELETE granted at all), created by 20260818165309_film_briefs.sql
 * and attested against live in the cell's schema-attestation. The anonymous
 * "send it to us" path is a different table (waitlist_signups) and a different
 * domain (waitlist); this one is only ever called with a session.
 *
 * `film_briefs` lands with this cell's migration, so it is not yet in the
 * generated Database types; the calls below go through an untyped view of the
 * same client, scoped to this module, and the row shape is asserted at the
 * boundary instead. When /land applies the migration and `types:supabase`
 * regenerates, the cast can be deleted without changing any caller.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@lib/supabaseClient';

/** The three answers, exactly as the page's brief builder shapes them. */
export interface FilmBriefSelections {
  goal: string[];
  audience: string[];
  shape: string[];
}

export interface SaveFilmBriefArgs {
  /** auth user id; RLS refuses the write if it is not the caller's own. */
  ownerId: string;
  selections: FilmBriefSelections;
  briefText: string | null;
  bandId: string | null;
  confidence: 'stated' | 'derived' | null;
  orgName?: string;
}

export interface FilmBriefRecord {
  selections: FilmBriefSelections;
  briefText: string | null;
  bandId: string | null;
  confidence: 'stated' | 'derived' | null;
  orgName: string | null;
  updatedAt: string | null;
}

export interface SaveFilmBriefResult {
  ok: boolean;
  error?: string;
}

export interface GetFilmBriefResult {
  ok: boolean;
  /** Null when the user has no saved brief yet, which is not an error. */
  brief: FilmBriefRecord | null;
  error?: string;
}

/** See the module note: typed access arrives with the generated types. */
const untyped = (): SupabaseClient | null => supabase as unknown as SupabaseClient | null;

const asStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** Coerce a stored jsonb into the Selections shape without trusting it. */
function readSelections(value: unknown): FilmBriefSelections {
  const source = (value ?? {}) as Record<string, unknown>;
  return {
    goal: asStringArray(source.goal),
    audience: asStringArray(source.audience),
    shape: asStringArray(source.shape),
  };
}

const SAVE_FAILED = 'Could not save your brief. Please try again.';
const LOAD_FAILED = 'Could not load your saved brief.';

/** Upsert the caller's one saved brief. Returns a tagged result, never throws. */
export async function saveFilmBrief(args: SaveFilmBriefArgs): Promise<SaveFilmBriefResult> {
  const client = untyped();
  if (!client) return { ok: false, error: 'Saving is unavailable right now.' };
  if (!args.ownerId) return { ok: false, error: SAVE_FAILED };

  const orgName = args.orgName?.trim();
  try {
    const { error } = await client.from('film_briefs').upsert(
      {
        owner_id: args.ownerId,
        selections: args.selections,
        brief_text: args.briefText,
        band_id: args.bandId,
        confidence: args.confidence,
        org_name: orgName ? orgName.slice(0, 200) : null,
      },
      { onConflict: 'owner_id' },
    );
    if (error) return { ok: false, error: SAVE_FAILED };
    return { ok: true };
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
}

/** The caller's saved brief, or null when they have none yet. Never throws. */
export async function getMyFilmBrief(ownerId: string): Promise<GetFilmBriefResult> {
  const client = untyped();
  if (!client) return { ok: false, brief: null, error: LOAD_FAILED };
  if (!ownerId) return { ok: false, brief: null, error: LOAD_FAILED };

  try {
    const { data, error } = await client
      .from('film_briefs')
      .select('selections, brief_text, band_id, confidence, org_name, updated_at')
      .eq('owner_id', ownerId)
      .maybeSingle();
    if (error) return { ok: false, brief: null, error: LOAD_FAILED };
    if (!data) return { ok: true, brief: null };

    const row = data as Record<string, unknown>;
    const confidence =
      row.confidence === 'stated' || row.confidence === 'derived' ? row.confidence : null;
    return {
      ok: true,
      brief: {
        selections: readSelections(row.selections),
        briefText: typeof row.brief_text === 'string' ? row.brief_text : null,
        bandId: typeof row.band_id === 'string' ? row.band_id : null,
        confidence,
        orgName: typeof row.org_name === 'string' ? row.org_name : null,
        updatedAt: typeof row.updated_at === 'string' ? row.updated_at : null,
      },
    };
  } catch {
    return { ok: false, brief: null, error: LOAD_FAILED };
  }
}
