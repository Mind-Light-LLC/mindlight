-- 20261202144006_rank_grants_manager_program_coordinator.sql
--
-- Allocated by: npm run migrations:new -- rank_grants_manager_program_coordinator
--
-- Rank the grants_manager and program_coordinator roles so a grants manager
-- gets the grants feature by default (Dishant, 2026-12-02: "real grant manager
-- does get the grant feature").
--
-- Why. public.nonprofit_team_role_tier had no case for either role, so both
-- fell to tier 99 (external or unknown). Consequences, verified live
-- 2026-12-02: nonprofit_team_default_capabilities gave them only
-- feature:core_dashboard, so a grants manager could not read the org's grant
-- applications (RLS needs feature:grant_orchestrator), and
-- save_custom_view_widget refused them ("tier > 6") so they could not save a
-- card at all. Phil's own ladder (supabase/functions/_shared/philV3/toolPacks/
-- relationshipToolGate.ts) already ranks grants_manager 3 and
-- program_coordinator 4; this brings the database rule in line with it.
--
-- What the new ranks grant (every reader of the tier, checked live):
--   * Default capabilities, stamped only when an invitation is accepted
--     (accept_team_invitation):
--       grants_manager (3): core_dashboard, impact_crm, volunteer_management,
--         phil_ai, impact_reporting, grant_orchestrator, campaign_manager,
--         video_portal (the same set as 'manager').
--       program_coordinator (4): core_dashboard, impact_crm,
--         volunteer_management, phil_ai, impact_reporting (the same as 'staff').
--   * program_field_channels insert, update, delete (policies allow tier <= 4).
--   * save_custom_view_widget (allows tier <= 6).
--   * org_sso_domains.default_role may now name either role (check: 2 <= tier
--     < 99; the table holds 0 rows, so nothing existing is re-validated).
--   * Nothing else: every other tier-gated policy is tier <= 1 or <= 2, and
--     managing another member still needs tier <= 1 or feature:team_management.
--
-- What it does NOT change. No row is written. Existing seats keep their
-- explicit nonprofit_team.capabilities exactly as they are; this is a pure
-- function replacement. No index, generated column or view stores this
-- function's output (checked live).
--
-- Replaces the body live on prod (pg_get_functiondef, 2026-12-02), last defined
-- in 20260721143000_governance_approver_enforcement.sql, adding two cases.
-- CREATE OR REPLACE keeps the existing EXECUTE grants.

create or replace function public.nonprofit_team_role_tier(input_role text)
returns integer
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select case lower(coalesce(input_role, ''))
    when 'founder' then 0 when 'owner' then 0 when 'executive_director' then 0 when 'board_chair' then 0
    when 'admin' then 1 when 'board_member' then 1
    when 'director' then 2 when 'development_director' then 2 when 'program_director' then 2 when 'finance' then 2 when 'operations' then 2
    when 'manager' then 3 when 'grants_manager' then 3
    when 'staff' then 4 when 'member' then 4 when 'program_coordinator' then 4
    when 'volunteer' then 5
    when 'intern' then 6
    else 99 end;
$function$;
