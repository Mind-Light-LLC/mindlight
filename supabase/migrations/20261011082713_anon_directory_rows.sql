-- 20261011082713_anon_directory_rows.sql
--
-- Public directory publication belongs in Postgres. Before this migration,
-- anon could read every nonprofit row through an OR true base-table policy.
-- The public projection hid non-active rows but not hidden rows, and the public
-- graph did not filter the joined organization at all. Preserve the current
-- columns and browser SELECT grants while enforcing the same publication rule
-- on every route.
--
-- Preflight: .claude/plans/anon-directory-rows/schema-attestation.md.
-- Apply atomically, one migration at a time, after object-level live review.

begin;

drop policy if exists nonprofits_select_anon_norm on public.nonprofits;
create policy nonprofits_select_anon_norm on public.nonprofits
  as permissive for select to anon
  using (status = 'active' and is_hidden is not true);

comment on policy nonprofits_select_anon_norm on public.nonprofits is
  'Anonymous callers read active, unhidden directory rows only.';

create or replace view public.nonprofits_public
with (security_invoker = false) as
SELECT id,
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
    owner_id IS NOT NULL AS is_claimed,
    pending_owner_id IS NOT NULL AS claim_pending,
    allow_donations IS TRUE AND charges_enabled IS TRUE AND stripe_account_id IS NOT NULL AS can_accept_gifts,
    -- appended 2026-10-05 (cross-org read fix). Every one is already granted to
    -- anon on public.nonprofits and selected by a live public reader.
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
    contact_phone,
    phone,
    appearance,
    public_profile_layout,
    tax_form_990_url,
    annual_report_url,
    compliance_990_url,
    people_served_annually
   FROM public.nonprofits n
  WHERE n.status = 'active'::text
    AND n.is_hidden IS NOT TRUE;

-- The public projection remains security-definer by design: it exposes only
-- its named columns. Reassert read-only browser grants after replacement.
revoke all privileges on public.nonprofits_public from public, anon, authenticated;
grant select on public.nonprofits_public to anon, authenticated;

create or replace view public.public_map_graph as
select
  a.id as assertion_id,
  a.nonprofit_id,
  o.slug as org_slug,
  o.ein as org_ein,
  o.name as org_name,
  a.entity_domain,
  a.entity_id,
  a.field_key,
  a.value_scalar,
  a.value_structured,
  a.verification_level,
  a.confidence,
  a.source_system,
  a.observed_at as freshness_timestamp,
  a.recorded_at
from public.org_assertions a
join public.nonprofits o on o.id = a.nonprofit_id
where a.publication_state = 'public'
  and a.valid_to is null
  and a.deleted_at is null
  and o.status = 'active'
  and o.is_hidden is not true;

revoke all privileges on public.public_map_graph from public, anon, authenticated;
grant select on public.public_map_graph to anon, authenticated;

do $$
declare
  v_policy text;
  v_public_def text;
  v_graph_def text;
  v_bad text;
  v_visible int;
  v_expected int;
begin
  select regexp_replace(pg_get_expr(polqual, polrelid), '\s+', ' ', 'g')
    into v_policy
    from pg_policy
   where polrelid = 'public.nonprofits'::regclass
     and polname = 'nonprofits_select_anon_norm';
  if v_policy is null
     or v_policy !~* 'status.*active.*is_hidden.*not true' then
    raise exception 'anonymous nonprofit row policy is not publication-gated: %', v_policy;
  end if;

  select regexp_replace(pg_get_viewdef('public.nonprofits_public'::regclass, true), '\s+', ' ', 'g')
    into v_public_def;
  if v_public_def !~* 'where.*status.*active.*is_hidden.*not true' then
    raise exception 'nonprofits_public lacks a publication row guard';
  end if;

  select regexp_replace(pg_get_viewdef('public.public_map_graph'::regclass, true), '\s+', ' ', 'g')
    into v_graph_def;
  if v_graph_def !~* 'where.*publication_state.*public.*status.*active.*is_hidden.*not true' then
    raise exception 'public_map_graph lacks a publication row guard';
  end if;

  select string_agg(role_name || ':' || privilege_name, ', ')
    into v_bad
    from unnest(array['anon', 'authenticated']) as roles(role_name)
    cross join unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) as verbs(privilege_name)
   where has_table_privilege(role_name, 'public.public_map_graph', privilege_name)
      or has_table_privilege(role_name, 'public.nonprofits_public', privilege_name);
  if v_bad is not null then
    raise exception 'public directory view still grants a browser write verb: %', v_bad;
  end if;

  select count(*) into v_expected
    from public.nonprofits
   where status = 'active' and is_hidden is not true;
  select count(*) into v_visible from public.nonprofits_public;
  if v_visible <> v_expected then
    raise exception 'public projection has % rows, expected %', v_visible, v_expected;
  end if;

  execute 'set local role anon';
  select count(*) into v_visible
    from public.nonprofits
   where status <> 'active' or is_hidden is true;
  execute 'reset role';
  if v_visible <> 0 then
    raise exception 'anonymous base-table read still exposes % unpublished rows', v_visible;
  end if;
end $$;

commit;
