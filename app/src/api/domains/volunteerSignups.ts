import api from '@api/client';

/**
 * Volunteer signups: who committed to a specific opportunity.
 *
 * TYPING NOTE, and it is temporary by construction. `public.volunteer_signups`
 * is created by migration 20260812001927, which is committed and staged on
 * `release` but has NOT been applied to production yet. Migrations reach prod
 * once per batch while cells land continuously, so the table is real in the
 * repo and absent from the generated `Database` type until someone applies it
 * and runs `npm run types:supabase`.
 *
 * That is the situation `.claude/rules/schema-truth.md` rule 4 describes, and
 * the attestation for this cell records it as `pending_migration`. The single
 * cast below is the whole cost of it: every row shape is declared here by hand,
 * and when the types regenerate this file loses the cast and keeps its
 * interface. Nothing else in `src/` touches the table directly.
 */

/** Mirrors the CHECK constraint in the migration. Keep the two in step. */
export type VolunteerSignupStatus = 'committed' | 'attended' | 'no_show' | 'withdrawn';

/** The statuses that occupy a place, matching the capacity trigger's filter. */
export const OCCUPYING_STATUSES: VolunteerSignupStatus[] = ['committed', 'attended'];

export interface VolunteerSignupRow {
  id: string;
  opportunity_id: string;
  profile_id: string;
  nonprofit_id: string;
  status: VolunteerSignupStatus;
  note: string | null;
  created_at: string;
  updated_at: string;
}

/** A signup joined to the person, which is what the workspace actually shows. */
export interface VolunteerSignupWithPerson extends VolunteerSignupRow {
  profiles: {
    id: string;
    full_name: string | null;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    avatar_url: string | null;
  } | null;
}

const PERSON_SELECT =
  '*, profiles:profile_id (id, full_name, first_name, last_name, email, avatar_url)';

/**
 * The one cast. `from()` is typed against the generated Database, which does not
 * know this table yet; see the note at the top of the file.
 */
const signupsTable = () =>
  (
    api.supabase as unknown as {
      from: (t: string) => ReturnType<typeof api.supabase.from>;
    }
  ).from('volunteer_signups');

export const volunteerSignupsApi = {
  /** Everyone who signed up for one opportunity, newest commitment first. */
  listForOpportunity: async (opportunityId: string) => {
    const { data, error } = await signupsTable()
      .select(PERSON_SELECT)
      .eq('opportunity_id', opportunityId)
      .order('created_at', { ascending: false });

    return {
      data: (data ?? []) as unknown as VolunteerSignupWithPerson[],
      error,
    };
  },

  /** Every signup across an organization, for the People subtab. */
  listForNonprofit: async (nonprofitId: string) => {
    const { data, error } = await signupsTable()
      .select(PERSON_SELECT)
      .eq('nonprofit_id', nonprofitId)
      .order('created_at', { ascending: false });

    return {
      data: (data ?? []) as unknown as VolunteerSignupWithPerson[],
      error,
    };
  },

  /**
   * Mark someone attended or absent. Organization staff only; the RLS UPDATE
   * policy scopes this to their own organization, so a wrong id fails at the
   * database rather than here.
   *
   * `volunteers_filled` is NOT touched: a trigger recomputes it by counting.
   */
  setStatus: async (signupId: string, status: VolunteerSignupStatus) => {
    const { data, error } = await signupsTable()
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', signupId)
      .select(PERSON_SELECT)
      .single();

    return { data: (data ?? null) as unknown as VolunteerSignupWithPerson | null, error };
  },
};

/** Display name with a sensible fall back through the columns that exist. */
export function signupPersonName(signup: VolunteerSignupWithPerson): string {
  const p = signup.profiles;
  if (!p) return 'Unknown volunteer';
  const joined = [p.first_name, p.last_name].filter(Boolean).join(' ').trim();
  return p.full_name?.trim() || joined || p.email || 'Unknown volunteer';
}
