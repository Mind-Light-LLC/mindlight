-- 20261005180748_nonprofits_public_extend.sql
--
-- Version allocated by: npm run migrations:new -- nonprofits_public_extend
-- (live ledger consulted). Rebuilt from the 2026-09-26 draft
-- .factory/patches/security-2026-09-26/cross-org-reads/01_nonprofits_public_extend.sql
-- against pg_get_viewdef read from prod on 2026-10-05.
--
-- STEP 1 OF 3 for the cross-org read fix on public.nonprofits. ADDITIVE.
-- Apply to prod BEFORE the frontend repoint (cells fix/gate2-np-repoint and
-- fix/gate2-np-repoint-b) reaches main: the repoint selects these columns from
-- the view, and PostgREST fails the whole request when one named column is
-- missing.
--
-- LIVE STATE (read-only, 2026-10-05)
--   public.nonprofits_public: view, owner postgres, security_invoker=false,
--   86 columns, WHERE status = 'active' (added by 20260930183043, which the
--   9/26 draft did not know about). 629 of 631 rows. anon and authenticated
--   hold SELECT and MAINTAIN only; no INSERT, UPDATE, DELETE (C1 closed by
--   20260930183628 and its sibling).
--
-- WHAT THIS DOES
--   1. Re-asserts that no browser role holds a write verb on the view.
--   2. Appends 19 columns. CREATE OR REPLACE VIEW may only add columns at the
--      end; the leading 86 and the WHERE clause are the live definition,
--      verbatim and in order.
--
-- WHY THIS IS NOT A NEW EXPOSURE
--   All 19 are granted to anon on public.nonprofits today
--   (has_column_privilege = true for 19 of 19, checked 2026-10-05) and are
--   read by the public map feed, discovery profile, federated search and
--   hidden-org filter. The view publishes nothing anon cannot already read.
--   It lets authenticated be narrowed on the base table later without public
--   surfaces going blank for signed-in visitors.
--
--   Deliberately not added: owner_id (clients alias is_claimed), charges_enabled
--   (clients alias can_accept_gifts), pending_owner_id, stripe_*,
--   subscription_status, mailing_address, postal_code, executive_director_email,
--   intake_data, agent_memory, claim_details, search_code, outreach_*,
--   team_settings, org_chart, module_config, embeddings.
--
-- ROW SET: unchanged, active orgs only. Readers that may target a
--   pending_review org by id (claim, join, onboarding) fall back to the base
--   table in the repoint cells, which keeps the caller's own orgs readable.
--
-- ROLLBACK: a view cannot drop trailing columns via replace. Drop the view and
--   re-run 20260806052347 then 20260930183043, then re-assert the grants below.

revoke insert, update, delete, truncate, references, trigger
  on public.nonprofits_public from anon, authenticated, public;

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
  WHERE n.status = 'active'::text;

grant select on public.nonprofits_public to anon, authenticated;

comment on view public.nonprofits_public is
  'Public projection of public.nonprofits: the one surface anon and signed-in '
  'non-members read. Active orgs only. security_invoker=false on purpose (derived '
  'booleans). This view, not base-table RLS, restricts cross-org reads; add row '
  'predicates here. Write verbs must never be granted. Extended 2026-10-05.';

-- Fail closed.
do $$
declare
  v_bad text;
  v_cols int;
  v_rows int;
begin
  select string_agg(r || ':' || p, ', ') into v_bad
  from unnest(array['anon', 'authenticated']) r
  cross join unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p
  where has_table_privilege(r, 'public.nonprofits_public', p);
  if v_bad is not null then
    raise exception 'nonprofits_public still grants write verbs: %', v_bad;
  end if;

  select count(*) into v_cols
  from pg_attribute
  where attrelid = 'public.nonprofits_public'::regclass and attnum > 0 and not attisdropped;
  if v_cols <> 105 then
    raise exception 'nonprofits_public has % columns, expected 105 (86 + 19)', v_cols;
  end if;

  if exists (
    select 1 from pg_attribute
    where attrelid = 'public.nonprofits_public'::regclass
      and attname in ('owner_id', 'pending_owner_id', 'stripe_account_id', 'stripe_customer_id',
                      'executive_director_email', 'intake_data', 'agent_memory', 'claim_details',
                      'search_code', 'mailing_address', 'team_settings', 'charges_enabled')
  ) then
    raise exception 'nonprofits_public exposes a withheld column';
  end if;

  select count(*) into v_rows from public.nonprofits_public;
  if v_rows <> (select count(*) from public.nonprofits where status = 'active') then
    raise exception 'nonprofits_public row set changed';
  end if;
end $$;
