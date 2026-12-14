-- 20260806052347_nonprofits_public_projection.sql
--
-- Creates public.nonprofits_public, the ONE public read surface for
-- public.nonprofits. Additive and safe to apply immediately: it grants anon a
-- strictly SMALLER surface than anon already holds, and it revokes nothing, so
-- no existing call site can break on it.
--
-- The breaking half (revoking anon's table grant on public.nonprofits) is
-- deliberately NOT in this file. See CUTOVER at the bottom.
--
-- Everything asserted below was introspected live against prod
-- (zdcbqrqriawuutsbambd) on 2026-08-06 through psql, not read out of migration
-- files.
--
-- ---------------------------------------------------------------------------
-- THE FINDING THIS SERVES
--
-- Live, verified by object on 2026-08-06:
--
--   policy nonprofits_select_anon_norm  FOR SELECT TO anon  USING (true OR true)
--   has_table_privilege('anon','public.nonprofits','SELECT')          = true
--   178 of 178 columns return true from has_column_privilege('anon', ...)
--
-- Anon therefore reads every column of every row, including stripe_account_id,
-- stripe_customer_id, executive_director_email, contact_email, contact_phone,
-- phone, mailing_address, owner_id, pending_owner_id, subscription_status and
-- outreach_notes. The count was 177 when 20260805011044 measured it one day
-- ago. It is 178 today. Nobody added a security hole; somebody added a column.
-- That one-column drift in twenty-four hours is the whole argument for a
-- projection: on a table grant, the public surface grows by itself.
--
-- ---------------------------------------------------------------------------
-- WHY A VIEW, AND WHY THIS VIEW IS security_invoker = false
--
-- Decided 2026-08-05 (Dishant): anon reads a named projection, and the same
-- projection feeds the public MCP server. One contract, not two.
--
-- The house pattern is security_invoker = true (20 of 23 views in public).
-- This view deliberately departs from it, for a reason that is forced rather
-- than stylistic:
--
--   Under security_invoker = true the view body executes with the CALLER's
--   privileges. is_claimed and can_accept_gifts are derived from owner_id,
--   pending_owner_id, stripe_account_id and charges_enabled. Deriving them as
--   the caller therefore requires granting anon SELECT on exactly the four
--   columns the projection exists to hide, and PostgreSQL raises 42501 on a
--   WHERE or a projection over an ungranted column. An invoker view cannot
--   both compute these booleans and withhold their inputs.
--
-- So the view runs as its owner, and the view IS the boundary.
--
-- WHAT THAT COSTS, STATED PLAINLY:
--
--   1. RLS on public.nonprofits does NOT apply to anon through this view.
--      Row-wise this changes nothing today, because the anon policy is
--      USING (true OR true), which is an identity, not a filter. The row set
--      this view returns is identical to the row set anon already sees. All of
--      the change is in which COLUMNS.
--
--   2. THE TRAP, and the reason this paragraph is long. From the moment this
--      view exists, the base table's anon policy is no longer what restricts
--      anon's rows. Tightening nonprofits_select_anon_norm will NOT tighten
--      this view. A future row restriction (soft-delete, suppression, embargo,
--      per-jurisdiction hiding) MUST be added to the WHERE clause below, or it
--      will silently not apply to the public surface. This is the same class of
--      mistake as the 2026-08-04 normalizer defeating a later RLS fix: a change
--      made at the layer that is no longer load-bearing.
--
--   3. Supabase's linter reports security_definer_view for this relation. That
--      finding is correct and is accepted here on the reasoning above. It is
--      not one of SEC-01/02/06, so it takes no entry in
--      security_posture_exemptions.json; that file is only for the live three.
--
-- The alternative considered and rejected: keep security_invoker = true and add
-- is_claimed / can_accept_gifts as STORED generated columns on the base table,
-- then grant those. It works, and it was rejected because it writes three
-- derived columns into a 178-column table to avoid a property (definer
-- semantics) that this table's own RLS makes a no-op, and because it puts the
-- derivation somewhere no reader of the public contract would look.
--
-- ---------------------------------------------------------------------------
-- WHAT THE PROJECTION DOES NOT EXPOSE, AND WHY THAT IS THE POINT
--
-- A column added to public.nonprofits next month does NOT appear here. It is
-- private by default and becomes public only when someone adds its name below,
-- in a diff, with a reviewer. That is the durable property; the current column
-- list is just today's instance of it.
--
-- Explicitly withheld, each of which anon can read today:
--   stripe_account_id, stripe_customer_id, charges_enabled,
--   subscription_status, plan_type, trial_ends_at  -> replaced by can_accept_gifts
--   owner_id, pending_owner_id                     -> replaced by is_claimed / claim_pending
--   executive_director_email, contact_phone, phone, mailing_address, postal_code
--   contact_email, email
--   outreach_status, outreach_notes, last_contacted_at
--   claim_details, intake_data, agent_memory, org_chart, team_settings,
--   module_config, search_code, and both embedding pairs
--
-- contact_email and email are withheld deliberately, carrying forward the
-- decision 20260805011044 made after live analysis. A public giving profile
-- arguably SHOULD show an org contact address, and June's superseded
-- 20260624213029 did grant it. That is a product decision, not a security one,
-- and it is a one-line addition below when somebody makes it. It is not being
-- made silently here.
--
-- The column list itself is carried over unchanged from 20260805011044, which
-- derived it against the live schema and against every anon-reachable call
-- site. It is not re-derived here; it is reused, and the reasoning for each
-- group lives in that file.
--
-- ---------------------------------------------------------------------------
-- VERB COVERAGE
--
--   SELECT  Covered. This is the only verb the file grants, and it grants it
--           on the view only.
--   INSERT / UPDATE / DELETE  Not granted on the view, to any role. The view is
--           simple enough that PostgreSQL would treat it as auto-updatable, so
--           the absence of a grant is what stops a write, and no grant is
--           issued below. anon holds no write grant on the base table either
--           (verified: has_table_privilege('anon','public.nonprofits','INSERT')
--           is false).

create or replace view public.nonprofits_public
with (security_invoker = false) as
select
  -- identity and classification
  n.id, n.name, n.slug, n.category, n.ntee_code, n.subsection,
  n.description, n.issue, n.solution, n.tagline, n.mission_statement,
  n.ai_impact_summary, n.map_sidebar_summary, n.review,
  n.discovery_tags, n.alternative_tags,
  -- registration and tax status (US federal public record)
  n.ein, n.ein_norm, n.tax_classification, n.irs_subsection, n.irs_classification,
  -- geography, coarse only. NOT mailing_address, NOT postal_code.
  n.location, n.city, n.state, n.country, n.county,
  n.service_area, n.service_geography, n.latitude, n.longitude,
  n.operating_scale, n.jurisdiction_code, n.jurisdiction_tier,
  -- locale
  n.default_locale, n.supported_locales,
  -- media and branding
  n.logo_url, n.hero_image_url, n.theme_color, n.video_url, n.secondary_videos,
  n.gallery_images, n.mission_images,
  -- public links
  n.website_url, n.donation_url, n.guidestar_url, n.nccs_url,
  n.instagram_url, n.facebook_url, n.twitter_url, n.linkedin_url,
  n.youtube_url, n.blog_url,
  -- financial summary from the public Form 990
  n.annual_revenue, n.annual_expenses, n.revenue, n.expenses,
  n.assets, n.liabilities,
  n.program_expense_percent, n.admin_expense_percent, n.fundraising_expense_percent,
  n.financial_grade, n.transparency_tier,
  n.estimated_budget_tier, n.estimated_staff_tier,
  -- impact and donation display
  n.impact_item_name, n.impact_item_cost, n.average_donation,
  n.allow_donations, n.giving_rail,
  -- people: public names and images only. NEVER executive_director_email.
  n.executive_director_name, n.executive_director_image_url, n.executive_director_quote,
  -- public status, the ranking inputs the map orders on, and timestamps
  n.status, n.verification_status, n.is_priority, n.quality_score, n.quality_tier,
  n.random_weight, n.founded_year, n.public_context_enabled,
  n.created_at, n.last_enriched_at,

  -- DERIVED BOOLEANS. These are the reason the view is not security_invoker.
  -- Each answers a question the public UI genuinely asks, without shipping the
  -- value the answer is computed from.

  -- "Is this organisation claimed?" Drives the claim / join call to action.
  (n.owner_id is not null) as is_claimed,
  -- "Is a claim already in flight?" Drives the pending-claim state.
  (n.pending_owner_id is not null) as claim_pending,
  -- "Can this organisation actually accept a gift right now?" All three
  -- conditions are required by the giving rail, and today this is false for
  -- every row in the table, which is a product fact and not a bug in this view.
  (
    n.allow_donations is true
    and n.charges_enabled is true
    and n.stripe_account_id is not null
  ) as can_accept_gifts

from public.nonprofits n;

-- No WHERE clause, on purpose. This reproduces the row set anon sees today
-- (nonprofits_select_anon_norm is USING (true OR true)). Anonymous callers must
-- still resolve non-active organisations by id: /onboarding, /claim, /join and
-- /pending-claim all look up an org BEFORE the visitor has an account, and a
-- freshly created org is exactly the one that is not yet active. Filtering to
-- status = 'active' here would break those flows, which is the trap
-- 20260805011044 documented and rejected. READ THE TRAP NOTE ABOVE before
-- adding a predicate here.

comment on view public.nonprofits_public is
  'Public projection of public.nonprofits. The ONE surface anon and the public '
  'MCP server may read. security_invoker=false on purpose: the derived booleans '
  'cannot be computed under caller privileges without granting the columns they '
  'hide. This view, not the base table RLS policy, is what restricts anon rows. '
  'Add a row predicate HERE, never only to nonprofits_select_anon_norm. '
  'See 20260806052347_nonprofits_public_projection.sql.';

grant select on public.nonprofits_public to anon, authenticated;

-- ---------------------------------------------------------------------------
-- CUTOVER. NOT IN THIS FILE, AND WHY
--
-- The end state is: anon holds NO grant on public.nonprofits and reads
-- public.nonprofits_public instead. That revoke is the breaking step, and it
-- 42501s every anon-reachable bare star the moment it lands. The seven call
-- sites that must move first are enumerated in the PREREQUISITE section of
-- 20260805011044_narrow_anon_read_on_nonprofits.sql.
--
-- This file is additive so that it can be applied NOW, ahead of that work,
-- and so the client cutover has something real to point at. The migration that
-- cannot be applied is how the June fix (20260624213029) sat unshipped for six
-- weeks; that lesson is why this one splits.
--
-- RELATIONSHIP TO 20260805011044, which is on disk, unapplied, and human-gated:
-- that file takes the OTHER approach to the same finding, a column-level grant
-- on the base table with no view. The two are alternatives, not a sequence, and
-- applying both would leave anon holding column grants this projection is meant
-- to make unnecessary. It should be retired rather than applied. Retiring it is
-- ESCALATE-class (RLS and grants over PII and financials) and is left to a
-- human, which is why this file does not delete it.
