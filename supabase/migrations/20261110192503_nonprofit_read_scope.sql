-- 20261110192503_nonprofit_read_scope.sql
--
-- Allocated by: npm run migrations:new -- nonprofit_read_scope
-- Live database was not introspected. Not applied by the change that added
-- this file.
--
-- Authenticated SELECT on public.nonprofits was nonprofits_select_authenticated_norm
-- with (is_admin() OR true OR true), so any signed-in user could read every
-- organization's row. Directory reads belong on public.nonprofits_public, which
-- stays security definer and keeps its publication filter. The base table is
-- for members of that organization and platform admins.
--
-- get_nonprofits_in_viewport is security definer and was returning contact_email,
-- owner_id, annual_revenue, and revenue. Those outputs are dropped. Rows must
-- be active and not hidden.
--
-- nonprofits_public keeps contact_email, email, and plan_type. The public
-- profile sheet renders the organization's published email
-- (resolvePrimaryContact), and the public map badge treats plan_type
-- verified_partner as a public mark. contact_phone and phone are removed.
-- The profile sheet already refuses to select them.
--
-- crm_contacts.raw_data is no longer selectable by authenticated. The donor
-- list reads named columns and does not use raw_data.

drop policy if exists nonprofits_select_authenticated_norm on public.nonprofits;
create policy nonprofits_select_authenticated_norm on public.nonprofits
  as permissive for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (select _internal.is_platform_admin())
    or exists (
      select 1
      from public.nonprofit_team t
      where t.nonprofit_id = nonprofits.id
        and t.profile_id = (select auth.uid())
        and t.status = 'active'
    )
    or exists (
      select 1
      from public.nonprofit_admins a
      where a.nonprofit_id = nonprofits.id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
    )
  );

comment on policy nonprofits_select_authenticated_norm on public.nonprofits is
  'Signed-in callers read an organization only when they own it, belong to its '
  'active team, hold an active admin row, or are a platform admin. Public '
  'directory reads use nonprofits_public.';

-- Return type changes, so replace cannot be CREATE OR REPLACE.
drop function if exists public.get_nonprofits_in_viewport(
  double precision, double precision, double precision, double precision, integer, integer
);

create function public.get_nonprofits_in_viewport(
  min_lat double precision,
  max_lat double precision,
  min_lng double precision,
  max_lng double precision,
  zoom_level integer default 5,
  max_results integer default 500
)
returns table (
  id text,
  name text,
  category text,
  description text,
  location text,
  latitude double precision,
  longitude double precision,
  logo_url text,
  website_url text,
  donation_url text,
  video_url text,
  instagram_url text,
  founded_year integer,
  review text,
  issue text,
  solution text,
  executive_director_name text,
  executive_director_image_url text,
  ntee_code text,
  is_priority boolean,
  status text,
  quality_score integer,
  quality_tier text,
  ai_impact_summary text,
  discovery_tags text[],
  trust_score integer,
  google_rating double precision,
  google_review_count integer,
  plan_type text,
  ein text,
  is_claimed boolean,
  verification_status text,
  financial_grade text,
  theme_color text
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select
    n.id,
    n.name,
    n.category,
    n.description,
    n.location,
    n.latitude,
    n.longitude,
    n.logo_url,
    n.website_url,
    n.donation_url,
    n.video_url,
    n.instagram_url,
    n.founded_year,
    n.review,
    n.issue,
    n.solution,
    n.executive_director_name,
    n.executive_director_image_url,
    n.ntee_code,
    n.is_priority,
    n.status,
    n.quality_score,
    n.quality_tier,
    n.ai_impact_summary,
    n.discovery_tags,
    n.trust_score,
    n.google_rating,
    n.google_review_count,
    n.plan_type,
    n.ein,
    -- is_claimed is not a base-table column. The public view derives it the same way.
    (n.owner_id is not null),
    n.verification_status,
    n.financial_grade,
    n.theme_color
  from public.nonprofits n
  where n.status = 'active'
    and n.is_hidden is not true
    and n.latitude is not null
    and n.longitude is not null
    and n.website_url is not null
    and n.latitude between min_lat and max_lat
    and n.longitude between min_lng and max_lng
  order by n.is_priority desc, n.quality_score desc, n.name asc
  limit max_results;
$$;

comment on function public.get_nonprofits_in_viewport(
  double precision, double precision, double precision, double precision, integer, integer
) is
  'Active, visible nonprofits in a map box. Does not return contact_email, '
  'owner_id, or revenue. Directory pages should read nonprofits_public.';

revoke all on function public.get_nonprofits_in_viewport(
  double precision, double precision, double precision, double precision, integer, integer
) from public, anon;
grant execute on function public.get_nonprofits_in_viewport(
  double precision, double precision, double precision, double precision, integer, integer
) to authenticated, service_role;

-- CREATE OR REPLACE cannot drop columns. contact_phone and phone have to
-- leave the view, so replace the view outright. No other migration view
-- selects from this one.
drop view if exists public.nonprofits_public;
create view public.nonprofits_public
with (security_invoker = false) as
select
  id,
  name,
  slug,
  category,
  ntee_code,
  subsection,
  description,
  issue,
  solution,
  tagline,
  mission_statement,
  ai_impact_summary,
  map_sidebar_summary,
  review,
  discovery_tags,
  alternative_tags,
  ein,
  ein_norm,
  tax_classification,
  irs_subsection,
  irs_classification,
  location,
  city,
  state,
  country,
  county,
  service_area,
  service_geography,
  latitude,
  longitude,
  operating_scale,
  jurisdiction_code,
  jurisdiction_tier,
  default_locale,
  supported_locales,
  logo_url,
  hero_image_url,
  theme_color,
  video_url,
  secondary_videos,
  gallery_images,
  mission_images,
  website_url,
  donation_url,
  guidestar_url,
  nccs_url,
  instagram_url,
  facebook_url,
  twitter_url,
  linkedin_url,
  youtube_url,
  blog_url,
  annual_revenue,
  annual_expenses,
  revenue,
  expenses,
  assets,
  liabilities,
  program_expense_percent,
  admin_expense_percent,
  fundraising_expense_percent,
  financial_grade,
  transparency_tier,
  estimated_budget_tier,
  estimated_staff_tier,
  impact_item_name,
  impact_item_cost,
  average_donation,
  allow_donations,
  giving_rail,
  executive_director_name,
  executive_director_image_url,
  executive_director_quote,
  status,
  verification_status,
  is_priority,
  quality_score,
  quality_tier,
  random_weight,
  founded_year,
  public_context_enabled,
  created_at,
  last_enriched_at,
  owner_id is not null as is_claimed,
  pending_owner_id is not null as claim_pending,
  allow_donations is true and charges_enabled is true and stripe_account_id is not null as can_accept_gifts,
  trust_score,
  total_assets,
  social_accounts,
  active_campaigns,
  total_donations_received,
  donation_count,
  is_pending_claim,
  is_hidden,
  plan_type,
  contact_email,
  email,
  appearance,
  public_profile_layout,
  tax_form_990_url,
  annual_report_url,
  compliance_990_url,
  people_served_annually
from public.nonprofits n
where n.status = 'active'
  and n.is_hidden is not true;

revoke all privileges on public.nonprofits_public from public, anon, authenticated;
grant select on public.nonprofits_public to anon, authenticated;

revoke select (raw_data) on public.crm_contacts from authenticated, anon;

do $check$
declare
  v_expr text;
  v_view text;
  v_fn text;
begin
  select pg_get_expr(polqual, polrelid) into v_expr
    from pg_policy
   where polrelid = 'public.nonprofits'::regclass
     and polname = 'nonprofits_select_authenticated_norm';
  if v_expr is null
     or v_expr ~* '(^|\mor\M)\s+true\M|\mtrue\M\s+\mor\M'
     or btrim(v_expr) ~* '^\(?\s*true\s*\)?$'
  then
    raise exception 'authenticated nonprofit select is still open: %', v_expr;
  end if;

  select pg_get_viewdef('public.nonprofits_public'::regclass, true) into v_view;
  if v_view ~* 'contact_phone' or v_view ~* '\mphone\M' then
    raise exception 'nonprofits_public still exposes a phone column';
  end if;

  v_fn := pg_get_functiondef(
    'public.get_nonprofits_in_viewport(double precision, double precision, double precision, double precision, integer, integer)'::regprocedure
  );
  if pg_get_function_result(
    'public.get_nonprofits_in_viewport(double precision, double precision, double precision, double precision, integer, integer)'::regprocedure
  ) ~* 'contact_email|owner_id|revenue' then
    raise exception 'viewport function still returns contact_email, owner_id, or revenue';
  end if;
  if v_fn !~* 'is_hidden is not true' or v_fn !~* 'status = ''active''' then
    raise exception 'viewport function is not limited to active visible rows';
  end if;

  if has_column_privilege('authenticated', 'public.crm_contacts', 'raw_data', 'SELECT')
     or has_column_privilege('anon', 'public.crm_contacts', 'raw_data', 'SELECT')
  then
    raise exception 'crm_contacts.raw_data is still selectable by a browser role';
  end if;

  if has_function_privilege(
    'anon',
    'public.get_nonprofits_in_viewport(double precision, double precision, double precision, double precision, integer, integer)',
    'EXECUTE'
  ) then
    raise exception 'anon can still execute get_nonprofits_in_viewport';
  end if;
end;
$check$;
