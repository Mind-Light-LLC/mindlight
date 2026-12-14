/**
 * @module api/domains/designPartner
 *
 * Single write path for the public design partner application. Inserts into
 * `public.design_partner_applications` via the anon browser client. The table is
 * write-only from anon (no SELECT policy for anon), so this intentionally does
 * NOT chain `.select()` onto the insert.
 *
 * Interim types: `design_partner_applications` is created by the
 * `20260805143842_design_partner_applications` migration and is not in the
 * generated `Database` type until that migration is applied to the linked
 * project and `npm run types:supabase` has run. The structurally-typed insert
 * view below avoids `any` in the meantime; replace `DesignPartnerInsert` with
 * `Database['public']['Tables']['design_partner_applications']['Insert']` once
 * the generated type lands.
 *
 * Components must reach this through the `@api` barrel, never `@lib/supabaseClient`.
 */
import { supabase } from '@lib/supabaseClient';

/** Annual operating budget bands. Mirrors the table's check constraint. */
export type DesignPartnerBudgetBand =
  'under_1m' | '1m_5m' | '5m_25m' | '25m_100m' | 'over_100m' | 'prefer_not_to_say';

/** Development / advancement team size bands. Mirrors the check constraint. */
export type DesignPartnerTeamBand = '1_2' | '3_5' | '6_15' | '16_40' | 'over_40';

/** How soon they want to move. Mirrors the check constraint. */
export type DesignPartnerTimeline = 'now' | 'this_quarter' | 'this_year' | 'exploring';

/** Which term they picked on the pricing cards. Mirrors the check constraint. */
export type DesignPartnerTerm = 'six_month' | 'twelve_month';

export interface DesignPartnerApplicationArgs {
  fullName: string;
  email: string;
  title?: string;
  organizationName: string;
  organizationWebsite?: string;
  annualBudgetBand?: DesignPartnerBudgetBand | null;
  developmentTeamBand?: DesignPartnerTeamBand | null;
  systemsOfRecord?: string[];
  primaryChallenge?: string;
  desiredOutcome?: string;
  timeline?: DesignPartnerTimeline | null;
  decisionPath?: string;
  notes?: string;
  preferredTerm?: DesignPartnerTerm | null;
  source?: string;
}

export interface DesignPartnerApplicationResult {
  ok: boolean;
  error?: string;
}

/** The row this module writes. Local until the generated type lands. */
interface DesignPartnerInsert {
  full_name: string;
  email: string;
  title: string | null;
  organization_name: string;
  organization_website: string | null;
  annual_budget_band: DesignPartnerBudgetBand | null;
  development_team_band: DesignPartnerTeamBand | null;
  systems_of_record: string[] | null;
  primary_challenge: string | null;
  desired_outcome: string | null;
  timeline: DesignPartnerTimeline | null;
  decision_path: string | null;
  notes: string | null;
  preferred_term: DesignPartnerTerm | null;
  status: 'new';
  source: string;
}

/**
 * Structurally-typed view of the query builder for the not-yet-generated table.
 * Localized and narrow (no `any`); remove when the generated type lands.
 */
interface DesignPartnerInsertResult {
  error: { message: string } | null;
}
interface DesignPartnerTable {
  insert(payload: DesignPartnerInsert): PromiseLike<DesignPartnerInsertResult>;
}
interface DesignPartnerClient {
  from(table: 'design_partner_applications'): DesignPartnerTable;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENERIC_ERROR = 'Could not send your application. Please try again.';

/** Trim to a non-empty string, or null. Keeps optional columns genuinely null. */
function orNull(value: string | undefined, max: number): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

/**
 * Validate and record a design partner application. Returns a tagged result,
 * never throws, and never surfaces a database message to the visitor.
 */
export async function applyForDesignPartnership(
  args: DesignPartnerApplicationArgs,
): Promise<DesignPartnerApplicationResult> {
  const fullName = args.fullName.trim();
  if (!fullName) {
    return { ok: false, error: 'Enter your name.' };
  }

  const email = args.email.trim();
  if (!EMAIL_RE.test(email) || email.length > 320) {
    return { ok: false, error: 'Enter a valid work email address.' };
  }

  const organizationName = args.organizationName.trim();
  if (!organizationName) {
    return { ok: false, error: 'Enter your organization.' };
  }

  if (!supabase) {
    return { ok: false, error: 'Applications are unavailable right now. Please try again later.' };
  }

  const systems = args.systemsOfRecord?.filter((s) => s.trim().length > 0).slice(0, 20) ?? [];

  const payload: DesignPartnerInsert = {
    full_name: fullName.slice(0, 200),
    email,
    title: orNull(args.title, 200),
    organization_name: organizationName.slice(0, 300),
    organization_website: orNull(args.organizationWebsite, 500),
    annual_budget_band: args.annualBudgetBand ?? null,
    development_team_band: args.developmentTeamBand ?? null,
    systems_of_record: systems.length > 0 ? systems : null,
    primary_challenge: orNull(args.primaryChallenge, 4000),
    desired_outcome: orNull(args.desiredOutcome, 4000),
    timeline: args.timeline ?? null,
    decision_path: orNull(args.decisionPath, 2000),
    notes: orNull(args.notes, 4000),
    preferred_term: args.preferredTerm ?? null,
    status: 'new',
    source: orNull(args.source, 100) ?? 'design_partner_page',
  };

  try {
    const client = supabase as unknown as DesignPartnerClient;
    const { error } = await client.from('design_partner_applications').insert(payload);
    if (error) {
      return { ok: false, error: GENERIC_ERROR };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: GENERIC_ERROR };
  }
}
