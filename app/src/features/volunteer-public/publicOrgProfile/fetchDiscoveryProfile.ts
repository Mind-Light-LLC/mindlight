import { api } from '@api';
import { slugifyOrgName } from '@lib/publicProfileRoutes';

type CampaignNeed = {
  id: string;
  item_name?: string | null;
  item_unit_cost?: number | null;
  quantity_needed?: number | null;
  quantity_funded?: number | null;
  description?: string | null;
};

type DiscoveryCampaign = {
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

const PUBLISHED_STATUS = 'active';

type PublicationFields = { status?: string | null; is_hidden?: boolean | null };

function isPubliclyListed(row: PublicationFields): boolean {
  return row.status === PUBLISHED_STATUS && row.is_hidden !== true;
}

/**
 * Resolves a `/nonprofit/:idOrSlug` or `/volunteer/:orgRef` route to an id, or null.
 *
 * Exact id first, then an exact name slug (`slugifyOrgName(name) === slug`), then
 * nothing. There is deliberately no "closest name" fallback.
 */
export async function resolveNonprofitRouteId(idOrSlug: string): Promise<string | null> {
  const trimmed = idOrSlug.trim();
  if (!trimmed) return null;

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

const NONPROFIT_PUBLIC_COLUMNS =
  'id,name,category,ntee_code,description,issue,solution,tagline,mission_statement,ai_impact_summary,ein,ein_norm,tax_classification,irs_subsection,irs_classification,subsection,operating_scale,location,country,default_locale,supported_locales,logo_url,hero_image_url,video_url,secondary_videos,theme_color,appearance,public_profile_layout,gallery_images,mission_images,website_url,donation_url,guidestar_url,nccs_url,instagram_url,facebook_url,twitter_url,linkedin_url,youtube_url,blog_url,annual_revenue,annual_expenses,revenue,expenses,program_expense_percent,admin_expense_percent,fundraising_expense_percent,financial_grade,transparency_tier,impact_item_name,impact_item_cost,average_donation,executive_director_name,executive_director_image_url,executive_director_quote,contact_email,email,owner_id:is_claimed,status,is_hidden,created_at,last_enriched_at';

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
      api.query('nonprofit_programs', (q) =>
        q
          .select('*')
          .eq('nonprofit_id', actualId)
          .eq('status', 'active')
          .eq('show_in_public_profile', true),
      ),
      api.query('campaigns', (q) =>
        q.select(PUBLIC_CAMPAIGN_SELECT).eq('nonprofit_id', actualId).eq('status', 'active'),
      ),
      api.query('nonprofit_admins', (q) =>
        q.select('*').eq('nonprofit_id', actualId).eq('status', 'active'),
      ),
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
