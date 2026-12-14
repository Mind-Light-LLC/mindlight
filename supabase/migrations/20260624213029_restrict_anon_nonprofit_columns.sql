-- 20260624213029_restrict_anon_nonprofit_columns.sql
-- SECURITY FIX (RED tier; reviewed via Software Factory /ship + CODEOWNERS).
--
-- Finding (security triage 2026-06-24): the public discovery profile sheet reads
-- public.nonprofits with select('*') from the anon RLS client, and the table has two
-- anon USING (true) SELECT row policies with no column filtering. RLS is row-level only,
-- so an anonymous caller (or any holder of the public anon key hitting PostgREST) reads
-- every column, including executive_director_email, phone, contact_phone, mailing_address,
-- stripe_account_id, outreach_notes, claim_details, intake_data, and agent_memory.
--
-- Fix: keep the USING (true) row policies (public profiles stay readable), but switch anon
-- from a table-level SELECT grant to a COLUMN-level grant on only the safe public columns
-- the discovery profile, the create-account typeahead, and the public verification lookup
-- actually render. PostgREST honors column grants, so anon can no longer read PII or internal
-- columns via the base table. This mirrors the in-repo nonprofit_team precedent
-- (20260602120000_revoke_anon_nonprofit_team_sensitive_columns.sql).
--
-- Scope: anon role only. The authenticated and service_role grants are untouched, so owner
-- and member full-row reads and Edge/service writes are unchanged.
--
-- Companion client change (same PR): fetchDiscoveryProfile and nonprofitFederatedSearch move
-- off select('*') and mailing_address to the safe column list; resolvePrimaryContact exposes
-- contact_email only.

revoke select on public.nonprofits from anon;

grant select (
  -- identity and classification
  id, name, category, ntee_code, description, issue, solution, tagline,
  mission_statement, ai_impact_summary,
  -- registration and tax (public IRS data)
  ein, ein_norm, tax_classification, irs_subsection, irs_classification, subsection,
  -- reach and locale (coarse, non-PII)
  operating_scale, location, default_locale, supported_locales,
  -- media and branding
  logo_url, hero_image_url, video_url, secondary_videos, theme_color,
  gallery_images, mission_images,
  -- public links
  website_url, donation_url, guidestar_url, nccs_url,
  instagram_url, facebook_url, twitter_url, linkedin_url, youtube_url, blog_url,
  -- financial summary (public 990 data already shown on the profile)
  annual_revenue, annual_expenses, revenue, expenses,
  program_expense_percent, admin_expense_percent, fundraising_expense_percent,
  financial_grade, transparency_tier,
  -- impact and donation display
  impact_item_name, impact_item_cost, average_donation,
  -- people: public names and images only, never ED email or phone
  executive_director_name, executive_director_image_url, executive_director_quote,
  -- general org contact (allowed) and gating fields the sheet needs
  contact_email, email, owner_id, status, is_hidden,
  -- timestamps
  created_at, last_enriched_at
) on public.nonprofits to anon;
