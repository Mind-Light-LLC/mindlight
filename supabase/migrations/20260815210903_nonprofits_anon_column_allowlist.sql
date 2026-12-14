-- Restrict anon's SELECT on public.nonprofits to the columns the public map and
-- public profile sheet actually read.
--
-- WHY THIS EXISTS
--
-- public.nonprofits carries two permissive SELECT policies whose predicates end
-- in a bare OR true (nonprofits_select_anon_norm, nonprofits_select_authenticated_norm),
-- artifacts of the 2026-08-03 policy normalizer. The row filter therefore decides
-- nothing: every row of the table is returned to anon. Confirmed live on
-- 2026-08-15 with npm run rls:truth -- --norm-audit, which reports both policies
-- under "OR true, guard decides nothing".
--
-- Because the row filter is inert, COLUMN grants are the only boundary left, and
-- anon held SELECT on all 179 columns. An unauthenticated REST call proved it:
--
--   GET /rest/v1/nonprofits?select=id,name,stripe_account_id&stripe_account_id=not.is.null
--   -> 200, returning live Stripe Connect account IDs for real organizations.
--
-- src/api/domains/nonprofits.ts already declares the intended public surface as
-- PUBLIC_MAP_COLUMNS, and nonprofits.publicColumns.test.ts already asserts that
-- stripe_account_id, stripe_customer_id, executive_director_email, outreach_notes
-- and pending_owner_id must never reach an anonymous browser. That intent was
-- enforced only in the client query string, so anything issuing its own request
-- bypassed it entirely. This migration moves the same allowlist into the database,
-- where it holds regardless of who composes the query.
--
-- SCOPE, AND WHAT THIS DELIBERATELY DOES NOT DO
--
-- anon only. The `authenticated` role keeps full column access because a signed-in
-- staff member legitimately reads their own organization's complete row, and column
-- grants are role-wide rather than per-tenant. That leaves a separate, smaller hole:
-- nonprofits_select_authenticated_norm also ends in OR true, so any signed-in user
-- can read any other organization's row. Fixing that means narrowing the policy
-- predicate rather than the grants, which is a different change with a different
-- blast radius, and it is carried as its own cell rather than smuggled in here.
--
-- This migration is non-destructive: it changes privileges only. No data, column,
-- policy or table is dropped. Reversal is the inverse grant, recorded at the foot.

begin;

-- Revoke the blanket table-level SELECT, then re-grant exactly the public set.
-- Stating it declaratively (rather than revoking 106 columns by name) keeps this
-- file readable against PUBLIC_MAP_COLUMNS and cannot drift out of sync with it.
revoke select on public.nonprofits from anon;

grant select (
  id, name, category, description, mission_statement, tagline,
  location, city, state, country, county, latitude, longitude,
  logo_url, website_url, donation_url, video_url,
  instagram_url, twitter_url, linkedin_url, facebook_url, youtube_url,
  founded_year, review, issue, solution,
  executive_director_name, executive_director_image_url, executive_director_quote,
  ein, ntee_code, subsection, tax_classification, irs_subsection,
  status, is_priority, random_weight,
  quality_score, quality_tier, trust_score, discovery_tags, ai_impact_summary,
  revenue, annual_revenue, expenses, assets, liabilities, total_assets,
  estimated_budget_tier, estimated_staff_tier, operating_scale, service_geography,
  plan_type, subscription_status, verification_status,
  hero_image_url, impact_item_name, impact_item_cost,
  gallery_images, mission_images, social_accounts, active_campaigns,
  total_donations_received, donation_count, charges_enabled,
  is_pending_claim, slug, is_hidden,
  -- Read by shipped public features. See the note above PUBLIC_MAP_COLUMNS in
  -- src/api/domains/nonprofits.ts before removing any of these:
  --   contact_email / email / contact_phone / phone -> resolvePrimaryContact in
  --     the public profile sheet. These are addresses the organizations publish
  --     themselves.
  --   owner_id -> drives the "claim this organization" CTA. It is a profile UUID
  --     rather than a resolvable identifier, but it still links an org to an auth
  --     user; the right fix is a derived is_claimed boolean, which needs its own
  --     migration and is not this cell.
  contact_email, email, contact_phone, phone, owner_id
) on public.nonprofits to anon;

commit;

-- Verify (expects 73 granted, and 0 for each sensitive column):
--   select count(*) from information_schema.column_privileges
--    where table_schema='public' and table_name='nonprofits'
--      and grantee='anon' and privilege_type='SELECT';
--   select has_column_privilege('anon','public.nonprofits','stripe_account_id','SELECT');
--
-- Reverse (only if the public map is proven broken by this change):
--   grant select on public.nonprofits to anon;
