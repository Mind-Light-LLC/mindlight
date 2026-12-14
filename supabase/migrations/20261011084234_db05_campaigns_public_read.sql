-- DB-05 (breach map 2026-10-11, medium): `Campaigns are readable by everyone`
-- is `FOR SELECT TO public USING (true)`, so anon reads every campaign in every
-- org, drafts included, with all 44 columns: case_builder_content,
-- document_content, team_assignments, checklist, milestone_reports,
-- reporting_recipients, creation_context, restricted_fund_name and the rest.
-- Signed-in users of any org read the same.
--
-- Live state read 2026-10-11 (`npm run rls:truth -- public.campaigns`):
-- 4 policies, no `_norm` copy, no overlapping permissive pair on SELECT, so
-- dropping the one open policy really removes the open predicate. status
-- holds 'active' (6) and 'draft' (1). anon holds table-level SELECT.
--
-- After this migration:
--   anon           reads campaigns with status = 'active', and only the
--                  columns a public profile renders (column grant below).
--   authenticated  reads active campaigns of any org (the public profile is
--                  the same page signed in), plus every campaign, drafts
--                  included, of an org it can access or manage.
--   service_role   unchanged (public-org-context, phil-public and
--                  donate-public read through it).
--
-- The one anon reader in the app is the public discovery profile
-- (fetchDiscoveryProfile.ts), changed in this cell from `select('*')` to the
-- named public columns, because `*` needs SELECT on every column.
--
-- Not changed here: authenticated still holds every column on the rows it can
-- read, so a signed-in member of org A reading org B's active campaign sees
-- its internal columns. Closing that needs a public view or RPC, a separate
-- cell. campaign_needs carries its own `true OR ...` select policy (also open).
--
-- No em dashes.

drop policy if exists "Campaigns are readable by everyone" on public.campaigns;

create policy campaigns_select_active_public
  on public.campaigns
  for select
  to anon, authenticated
  using (status = 'active');

comment on policy campaigns_select_active_public on public.campaigns is
  'DB-05 (2026-10-11): anyone may read an active campaign. Drafts are visible only through campaigns_select_member. anon is further limited to the public column set by column grants.';

create policy campaigns_select_member
  on public.campaigns
  for select
  to authenticated
  using (
    public.can_access_nonprofit_id(nonprofit_id)
    or public.user_has_capability(nonprofit_id, 'feature:campaign_manager'::text)
  );

comment on policy campaigns_select_member on public.campaigns is
  'DB-05 (2026-10-11): an active team member, a campaign manager, or a platform admin reads every campaign of the org, drafts included.';

-- anon: public columns only. A table-level grant would make a column revoke a
-- no-op, so the table grant goes and a column grant replaces it.
revoke select on public.campaigns from anon;
grant select (
  id,
  nonprofit_id,
  name,
  description,
  goal,
  raised,
  donor_count,
  status,
  start_date,
  end_date,
  created_at,
  updated_at,
  campaign_type,
  impact_statement,
  impact_summary,
  donation_tiers,
  show_on_map,
  map_description,
  transparency_level,
  total_units_goal,
  total_units_delivered,
  unit_name,
  public_giving_enabled,
  public_slug,
  giving_layout_variant,
  public_summary
) on public.campaigns to anon;
