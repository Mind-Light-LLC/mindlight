import { api } from '@api';
import { slugifyOrgName } from '../utils/discoveryProfileRouting';

export type CampaignNeed = {
  id: string;
  item_name?: string | null;
  item_unit_cost?: number | null;
  quantity_needed?: number | null;
  quantity_funded?: number | null;
  description?: string | null;
};

export type DiscoveryCampaign = {
  id: string;
  name: string;
  description?: string | null;
  status?: string | null;
  goal?: number | null;
  raised?: number | null;
  campaign_needs?: CampaignNeed[] | null;
};

/** The columns of DiscoveryCampaign, all inside anon's public campaign grant. */
const PUBLIC_CAMPAIGN_SELECT = 'id, name, description, status, goal, raised, campaign_needs(*)';

export type DiscoveryProfileRecord = {
  id: string;
  name?: string | null;
  category?: string | null;
  description?: string | null;
  issue?: string | null;
  theme_color?: string | null;
  operating_scale?: string | null;
  /** The view's is_claimed boolean under its old name; never the owner's UUID. */
  owner_id?: boolean | null;
  ein?: string | null;
  ntee_code?: string | null;
  guidestar_url?: string | null;
  nccs_url?: string | null;
  tax_classification?: string | null;
  program_expense_percent?: number | null;
  admin_expense_percent?: number | null;
  fundraising_expense_percent?: number | null;
  annual_revenue?: number | null;
  annual_expenses?: number | null;
  last_enriched_at?: string | null;
  impact_item_name?: string | null;
  impact_item_cost?: number | null;
  average_donation?: number | null;
  executive_director_name?: string | null;
  executive_director_image_url?: string | null;
  contact_email?: string | null;
  email?: string | null;
  logo_url?: string | null;
  logoUrl?: string | null;
  donationUrl?: string | null;
  websiteUrl?: string | null;
  video_url?: string | null;
  videoUrl?: string | null;
  live_campaigns?: DiscoveryCampaign[];
  live_programs?: unknown[];
  live_team?: unknown[];
  events?: unknown[];
  volunteer_opportunities?: unknown[];
  [key: string]: unknown;
};

/**
 * The publication rule, the same one the map applies (`nonprofitsMapFeed.ts` filters
 * `status = 'active'`). Prod 2026-09-24: the anon SELECT policy on `nonprofits` is
 * `(true OR true)`, so the database enforces nothing here, and 2 rows sit at
 * `pending_review` (the smoke org is one). Held rows are kept so an operator can fix and
 * promote them, never published. It is applied twice, as a query filter and again on the
 * returned row, so a builder that drops a filter still cannot publish a held row.
 */
const PUBLISHED_STATUS = 'active';

type PublicationFields = { status?: string | null; is_hidden?: boolean | null };

function isPubliclyListed(row: PublicationFields): boolean {
  return row.status === PUBLISHED_STATUS && row.is_hidden !== true;
}

/**
 * Resolves a `/nonprofit/:idOrSlug` route to an id, or null for the not-found page.
 *
 * Exact id first, then an exact name slug (`slugifyOrgName(name) === slug`), then
 * nothing. `slug` is null on all 629 published rows on prod, so the name slug is the
 * only slug there is. There is deliberately no "closest name" fallback: 83 published
 * names contain "foundation", and `/nonprofit/foundation` used to render whichever of
 * them PostgREST returned first.
 */
export async function resolveNonprofitRouteId(idOrSlug: string): Promise<string | null> {
  const trimmed = idOrSlug.trim();
  if (!trimmed) return null;

  // `in` rather than `ilike`: ilike reads `%` and `_` in the route as wildcards, so
  // `/nonprofit/%` matched every id. The lowercased form keeps a mixed-case link working.
  const idCandidates = Array.from(new Set([trimmed, trimmed.toLowerCase()]));
  const { data: directRows } = await api.query('nonprofits_public', (q) =>
    q
      .select('id, status, is_hidden')
      .in('id', idCandidates)
      .eq('status', PUBLISHED_STATUS)
      .not('is_hidden', 'is', true)
      .limit(idCandidates.length),
  );
  const direct = (directRows ?? []).filter(isPubliclyListed);
  const directMatch = direct.find((row) => row.id === trimmed) ?? direct[0];
  if (directMatch) return directMatch.id;

  const slug = slugifyOrgName(trimmed);
  if (!slug) return null;
  // The pattern only narrows the candidates; the exact slug comparison below decides.
  // Joining the slug's words with `%` lets "st-marys-house" reach "St. Mary's House",
  // whose punctuation a space-joined pattern could never match.
  const { data: rows } = await api.query('nonprofits_public', (q) =>
    q
      .select('id, name, status, is_hidden')
      .ilike('name', `%${slug.replace(/-/g, '%')}%`)
      .eq('status', PUBLISHED_STATUS)
      .not('is_hidden', 'is', true)
      .limit(100),
  );

  const slugMatch = (rows ?? [])
    .filter(isPubliclyListed)
    .find((row) => slugifyOrgName(row.name) === slug);
  return slugMatch?.id ?? null;
}

// Safe public column allowlist for anonymous reads of public.nonprofits. Mirrors the
// column grant in supabase/migrations/20260624213029_restrict_anon_nonprofit_columns.sql.
// Never includes executive_director_email, phone, contact_phone, mailing_address,
// stripe_account_id, outreach/claim/intake/agent_memory, embeddings, or internal scores.
// public_profile_layout carries the organization's composed section order. It holds no
// personal, financial or donor data, only block ids this repo defines, and it MUST be
// selected here or a composed profile silently renders in the built-in order instead.
// country decides how every identifier on the profile is LABELLED and which set of
// obligations renders. Without it every organization on earth resolves to the United States
// default and gets told about its EIN and its Form 990.
//
// `jurisdiction_code` IS DELIBERATELY ABSENT, and adding it would take the public profile
// down. It is the better field (a stamped resolution rather than a raw import), it is listed
// in 20260805011044_narrow_anon_read_on_nonprofits.sql, and it is nonetheless NOT readable by
// anon on prod: `20260815` narrowed the grant to exactly PUBLIC_MAP_COLUMNS, which does not
// include it. Introspected 2026-08-16:
//   has_column_privilege('anon','public.nonprofits','jurisdiction_code','SELECT') -> false
//   has_column_privilege('authenticated', ... ,'jurisdiction_code','SELECT')      -> true
// PostgREST rejects the WHOLE request when one named column is ungranted, so this select is
// the difference between every public profile rendering and none of them. The workspace
// preview reads the row as an authenticated owner and does resolve jurisdiction_code; see
// buildWorkspacePreviewModel.
//
// Read from `nonprofits_public` (2026-10-05), not the base table: a signed-in visitor's
// base-table read narrows to their own orgs and would 404 every other profile. The view
// lists active orgs only, which is what PUBLISHED_STATUS already asked for. `owner_id` is
// aliased onto the view's is_claimed boolean; the view never ships the owner's UUID.
const NONPROFIT_PUBLIC_COLUMNS =
  'id,name,category,ntee_code,description,issue,solution,tagline,mission_statement,ai_impact_summary,ein,ein_norm,tax_classification,irs_subsection,irs_classification,subsection,operating_scale,location,country,default_locale,supported_locales,logo_url,hero_image_url,video_url,secondary_videos,theme_color,appearance,public_profile_layout,gallery_images,mission_images,website_url,donation_url,guidestar_url,nccs_url,instagram_url,facebook_url,twitter_url,linkedin_url,youtube_url,blog_url,annual_revenue,annual_expenses,revenue,expenses,program_expense_percent,admin_expense_percent,fundraising_expense_percent,financial_grade,transparency_tier,impact_item_name,impact_item_cost,average_donation,executive_director_name,executive_director_image_url,executive_director_quote,contact_email,email,owner_id:is_claimed,status,is_hidden,created_at,last_enriched_at';

/**
 * Columns the Transparency block wants that anon CANNOT read today.
 *
 * Introspected 2026-08-26:
 *   has_column_privilege('anon','public.nonprofits','tax_form_990_url','SELECT') -> false
 *   ... and the same for annual_report_url, compliance_990_url, people_served_annually.
 *
 * **They are fetched separately, and that is the whole design.** PostgREST
 * rejects the WHOLE request when one named column is ungranted, so adding these
 * to NONPROFIT_PUBLIC_COLUMNS would take every public profile down the moment
 * the code shipped ahead of the grant. Migrations in this repo are applied by
 * hand AFTER the land, so "code and migration must arrive together" is not a
 * property anything enforces. A second, failing-soft query is: before the grant
 * the Transparency block renders without documents, after it they appear, and
 * no ordering of the two events can produce a broken page.
 *
 * `20260826..._grant_anon_transparency_columns.sql` is the grant.
 */
const NONPROFIT_EXTENDED_COLUMNS =
  'tax_form_990_url,annual_report_url,compliance_990_url,people_served_annually';

async function fetchExtendedColumns(nonprofitId: string): Promise<Record<string, unknown>> {
  try {
    const { data, error } = await api.query('nonprofits_public', (q) =>
      q.select(`id,${NONPROFIT_EXTENDED_COLUMNS}`).eq('id', nonprofitId).maybeSingle(),
    );
    if (error || !data) return {};
    return data as Record<string, unknown>;
  } catch {
    // Ungranted columns 400 as a whole request. That is the expected state
    // before the grant migration is applied, and it is not an error worth
    // showing anyone: the block simply has no documents to list.
    return {};
  }
}

export async function fetchDiscoveryProfile(nonprofitId: string): Promise<DiscoveryProfileRecord> {
  const { data: npData, error: npError } = await api.query('nonprofits_public', (q) =>
    q
      .select(NONPROFIT_PUBLIC_COLUMNS)
      .eq('id', nonprofitId)
      .eq('status', PUBLISHED_STATUS)
      .not('is_hidden', 'is', true)
      .single(),
  );

  if (npError || !npData) {
    throw npError || new Error(`Nonprofit not found: ${nonprofitId}`);
  }
  if (!isPubliclyListed(npData)) {
    throw new Error(`Nonprofit not found: ${nonprofitId}`);
  }

  const actualId = npData.id;

  const [extended, programsRes, campaignsRes, adminsRes, eventsRes, opportunitiesRes] =
    await Promise.all([
      fetchExtendedColumns(actualId),
      // RLS already limits an anonymous reader to active programs. show_in_public_profile is a
      // different question: it is the organization's own choice about what to show, so it is
      // filtered here rather than left to the policy.
      api.query('nonprofit_programs', (q) =>
        q
          .select('*')
          .eq('nonprofit_id', actualId)
          .eq('status', 'active')
          .eq('show_in_public_profile', true),
      ),
      // Named columns, not `*`: an anonymous reader holds SELECT only on the public
      // campaign columns (DB-05 migration), and `*` would be refused outright.
      api.query('campaigns', (q) =>
        q.select(PUBLIC_CAMPAIGN_SELECT).eq('nonprofit_id', actualId).eq('status', 'active'),
      ),
      // No profiles(...) embed here: the live database has no foreign key between
      // nonprofit_admins and profiles, so the embedded select 400s (PGRST200) and
      // this query silently returned nothing on every profile. Verified against
      // the live API 2026-08-12. Admin rows alone are what the sheet consumes;
      // profile rows are RLS-empty for an anonymous reader anyway.
      api.query('nonprofit_admins', (q) =>
        q.select('*').eq('nonprofit_id', actualId).eq('status', 'active'),
      ),
      // is_public MUST be filtered here. The nonprofit_events RLS policy is
      // "Events are viewable by everyone" with qual: true, so the database does not restrict
      // anything: a draft or internal event is readable by any anonymous caller. Until that
      // policy is tightened, this query is the only thing keeping a private event off a public
      // page. See the schema attestation for this cell.
      api.query('nonprofit_events', (q) =>
        q
          .select('*')
          .eq('nonprofit_id', actualId)
          .eq('is_public', true)
          .gte('event_date', new Date().toISOString())
          .order('event_date', { ascending: true }),
      ),
      api.query('volunteer_opportunities', (q) =>
        q
          .select('*')
          .eq('nonprofit_id', actualId)
          .eq('status', 'active')
          .order('start_date', { ascending: true }),
      ),
    ]);

  return {
    ...npData,
    ...extended,
    live_programs: programsRes.data || [],
    live_campaigns: (campaignsRes.data || []) as DiscoveryCampaign[],
    live_team: adminsRes.data || [],
    events: eventsRes.data || [],
    volunteer_opportunities: opportunitiesRes.data || [],
  };
}
